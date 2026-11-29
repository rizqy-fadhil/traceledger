import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BrowserProvider, getAddress, toBeHex } from "ethers";
import { NETWORK } from "../config.js";
import { loadActor } from "../lib/contract.js";
import { Role } from "../lib/roles.js";

/**
 * Status masuk pelaku (Skenario 2):
 *   idle          belum terhubung                         (F1)
 *   connecting    menunggu persetujuan di MetaMask        (F2)
 *   checking      membaca peran dari kontrak
 *   wrongNetwork  dompet di jaringan lain                 (F3)
 *   unregistered  alamat belum didaftarkan admin          (F4)
 *   revoked       peran alamat ini sudah dicabut
 *   ready         masuk sesuai peran
 *   noWallet      MetaMask tidak terpasang
 *   error         gagal membaca kontrak
 */
const WalletContext = createContext(null);
const REMEMBER_KEY = "traceledger:connected";

function getEthereum() {
  return typeof window !== "undefined" ? window.ethereum : undefined;
}

function remember(on) {
  try {
    if (on) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    /* penyimpanan peramban tidak tersedia */
  }
}

function remembered() {
  try {
    return localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return false;
  }
}

export function WalletProvider({ children }) {
  // Bila sesi sebelumnya diingat, mulai dari "checking" agar halaman /app tidak sempat dialihkan ke /masuk
  const [state, setState] = useState(() => (getEthereum() && remembered() ? { status: "checking" } : { status: "idle" }));
  const attemptRef = useRef(0);

  /** Cocokkan alamat dan jaringan dompet dengan daftar pelaku di kontrak. */
  const evaluate = useCallback(async (rawAccount, attempt) => {
    const eth = getEthereum();
    const account = getAddress(rawAccount);
    const chainId = Number(await eth.request({ method: "eth_chainId" }));
    if (attempt !== attemptRef.current) return;

    if (chainId !== NETWORK.chainId) {
      setState({ status: "wrongNetwork", account, chainId });
      return;
    }
    setState({ status: "checking", account, chainId });
    try {
      const actor = await loadActor(account);
      if (attempt !== attemptRef.current) return;
      if (actor.role === Role.None) setState({ status: "unregistered", account, chainId });
      else if (!actor.isActive) setState({ status: "revoked", account, chainId, actor });
      else setState({ status: "ready", account, chainId, actor });
    } catch (error) {
      if (attempt !== attemptRef.current) return;
      console.error(error);
      setState({ status: "error", account, chainId, error });
    }
  }, []);

  const connect = useCallback(async () => {
    const eth = getEthereum();
    if (!eth) {
      setState({ status: "noWallet" });
      return;
    }
    const attempt = ++attemptRef.current;
    setState({ status: "connecting" });
    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      if (attempt !== attemptRef.current) return;
      if (!accounts?.length) {
        setState({ status: "idle" });
        return;
      }
      remember(true);
      await evaluate(accounts[0], attempt);
    } catch (error) {
      if (attempt !== attemptRef.current) return;
      // 4001 = pengguna menolak di MetaMask; -32002 = permintaan sebelumnya masih terbuka
      const message =
        error?.code === 4001
          ? "Permintaan ditolak di dompet. Hubungkan lagi bila ingin masuk."
          : error?.code === -32002
            ? "Jendela MetaMask masih terbuka. Selesaikan permintaan di sana dulu."
            : "Dompet tidak merespons. Coba lagi.";
      setState({ status: "idle", message });
    }
  }, [evaluate]);

  /** Batal di layar F2. Permintaan di MetaMask tetap terbuka, tetapi hasilnya diabaikan. */
  const cancel = useCallback(() => {
    attemptRef.current++;
    setState({ status: "idle" });
  }, []);

  const disconnect = useCallback(async () => {
    attemptRef.current++;
    remember(false);
    setState({ status: "idle" });
    try {
      await getEthereum()?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    } catch {
      /* dompet lama tidak mendukung pencabutan izin; status lokal sudah dibersihkan */
    }
  }, []);

  const switchNetwork = useCallback(async () => {
    const eth = getEthereum();
    const chainIdHex = toBeHex(NETWORK.chainId);
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainIdHex }] });
    } catch (error) {
      // 4902 = jaringan belum dikenal dompet, tambahkan dulu
      if (error?.code === 4902 || error?.data?.originalError?.code === 4902) {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: chainIdHex,
              chainName: NETWORK.name,
              rpcUrls: [NETWORK.rpcUrl],
              nativeCurrency: NETWORK.nativeCurrency,
              blockExplorerUrls: NETWORK.explorer ? [NETWORK.explorer] : undefined,
            },
          ],
        });
      } else if (error?.code !== 4001) {
        throw error;
      }
    }
  }, []);

  const refreshActor = useCallback(async () => {
    const eth = getEthereum();
    const accounts = await eth?.request({ method: "eth_accounts" });
    if (accounts?.length) await evaluate(accounts[0], ++attemptRef.current);
  }, [evaluate]);

  /** Perbarui data pelaku (skor, status) tanpa mengubah status masuk, dipakai setelah transaksi. */
  const reloadActor = useCallback(async () => {
    const account = state.account;
    if (!account) return;
    try {
      const actor = await loadActor(account);
      setState((s) => {
        if (s.account !== account) return s;
        if (!actor.isActive) return { ...s, status: "revoked", actor };
        return { ...s, actor };
      });
    } catch {
      /* data lama tetap dipakai */
    }
  }, [state.account]);

  /** Signer MetaMask untuk transaksi tulis (dipakai halaman Skenario 3-7). */
  const getSigner = useCallback(async () => {
    const provider = new BrowserProvider(getEthereum());
    return provider.getSigner();
  }, []);

  // Pulihkan sesi tanpa memunculkan jendela MetaMask, lalu ikuti perubahan akun/jaringan.
  useEffect(() => {
    const eth = getEthereum();
    if (!eth) return;

    if (remembered()) {
      const attempt = ++attemptRef.current;
      setState({ status: "checking" });
      eth
        .request({ method: "eth_accounts" })
        .then((accounts) => (accounts?.length ? evaluate(accounts[0], attempt) : setState({ status: "idle" })))
        .catch(() => setState({ status: "idle" }));
    }

    const onAccounts = (accounts) => {
      const attempt = ++attemptRef.current;
      if (!accounts?.length) {
        remember(false);
        setState({ status: "idle" });
      } else if (remembered()) {
        evaluate(accounts[0], attempt);
      }
    };
    const onChain = () => {
      if (!remembered()) return;
      const attempt = ++attemptRef.current;
      eth.request({ method: "eth_accounts" }).then((a) => a?.length && evaluate(a[0], attempt));
    };
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, [evaluate]);

  const value = useMemo(
    () => ({ ...state, connect, cancel, disconnect, switchNetwork, refreshActor, reloadActor, getSigner }),
    [state, connect, cancel, disconnect, switchNetwork, refreshActor, reloadActor, getSigner]
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet harus dipakai di dalam WalletProvider");
  return ctx;
}
