import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { loadLedger } from "../lib/contract.js";

/**
 * Data jaringan yang dipakai halaman pelaku: daftar pelaku, semua batch, dan pengajuan yang menunggu.
 * Juga menyimpan banner hasil transaksi supaya tetap tampil saat pindah halaman.
 */
const LedgerContext = createContext(null);

export function LedgerProvider({ account, children }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);
  const reqRef = useRef(0);

  const refresh = useCallback(async () => {
    const req = ++reqRef.current;
    try {
      const next = await loadLedger();
      if (req === reqRef.current) {
        setData(next);
        setError(null);
      }
    } catch (e) {
      console.error(e);
      if (req === reqRef.current) setError(e);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, account]);

  const derived = useMemo(() => {
    if (!data || !account) return null;
    const mine = (a) => a?.toLowerCase() === account.toLowerCase();
    return {
      incoming: data.products.filter((p) => p.pending && mine(p.pending.to)),
      outgoing: data.products.filter((p) => p.pending && mine(p.currentOwner)),
      owned: data.products.filter((p) => mine(p.currentOwner)),
    };
  }, [data, account]);

  const value = useMemo(
    () => ({ data, error, refresh, banner, setBanner, ...(derived ?? { incoming: [], outgoing: [], owned: [] }) }),
    [data, error, refresh, banner, derived]
  );
  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error("useLedger harus dipakai di dalam LedgerProvider");
  return ctx;
}
