import { useMemo, useState } from "react";
import { getAddress, isAddress } from "ethers";
import { useWallet } from "../../../wallet/WalletContext.jsx";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { ConfirmDialog } from "../../../components/dashboard.jsx";
import { Notice, SkeletonRows } from "../../../components/ui.jsx";
import { getWriteContract } from "../../../lib/contract.js";
import { describeTxError, isUserRejection, sendTx } from "../../../lib/tx.js";
import { formatNumber, shortAddress, shortHash } from "../../../lib/format.js";
import { Role, roleLabel } from "../../../lib/roles.js";
import { NETWORK } from "../../../config.js";

const SCOPE = "/app/pelaku";
const ROLE_OPTIONS = [Role.Producer, Role.Processor, Role.Distributor, Role.Retailer];
const NAME_MAX = 80;

/** Urutkan dari skor terendah; pelaku tanpa riwayat di bawah, pelaku yang dicabut paling bawah. */
function compareActors(a, b) {
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
  if (a.hasHistory !== b.hasHistory) return a.hasHistory ? -1 : 1;
  if (a.hasHistory && a.score !== b.score) return a.score - b.score;
  return a.name.localeCompare(b.name, "id");
}

/** E9 Pelaku + K5 Konfirmasi cabut peran. */
export default function Actors() {
  const wallet = useWallet();
  const ledger = useLedger();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [revoking, setRevoking] = useState(null); // pelaku yang sedang dikonfirmasi
  const [busy, setBusy] = useState(null); // { address, phase }

  const actors = useMemo(
    () => (ledger.data?.actorList ?? []).filter((a) => a.role !== Role.Admin).sort(compareActors),
    [ledger.data]
  );
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return actors.filter(
      (a) =>
        (role === "all" || String(a.role) === role) &&
        (!q || a.name.toLowerCase().includes(q) || a.address.toLowerCase().includes(q))
    );
  }, [actors, query, role]);

  async function revoke(actor) {
    setRevoking(null);
    const contract = getWriteContract(await wallet.getSigner());
    try {
      const receipt = await sendTx(() => contract.revokeRole(actor.address), {
        onSigning: () => setBusy({ address: actor.address, phase: "signing" }),
        onSubmitted: (hash) => {
          setBusy({ address: actor.address, phase: "mining" });
          ledger.setBanner({
            scope: SCOPE,
            tone: "info",
            title: "Menunggu konfirmasi blok.",
            body: `Transaksi ${shortHash(hash)} sudah dikirim. Peran ${actor.name} dicabut setelah transaksi masuk blok.`,
          });
        },
      });
      ledger.setBanner({
        scope: SCOPE,
        tone: "info",
        title: `Peran ${actor.name} dicabut.`,
        body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(receipt.blockNumber)}. Catatan lamanya tetap ada di blockchain dan tetap tampil di riwayat produk.`,
      });
      await ledger.refresh();
    } catch (error) {
      console.error(error);
      ledger.setBanner({
        scope: SCOPE,
        tone: "danger",
        title: isUserRejection(error) ? "Transaksi dibatalkan di dompet." : "Pencabutan tidak diproses.",
        body: isUserRejection(error)
          ? `Anda menolak permintaan tanda tangan di MetaMask. Peran ${actor.name} tidak berubah.`
          : describeTxError(error, contract),
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Pelaku</h1>
        <p className="small muted">Diurutkan dari skor terendah, supaya pelaku yang perlu diperiksa muncul lebih dulu.</p>
      </div>

      <div className="grid-main-side actors-layout">
        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Pelaku terdaftar</h2>
            <span className="small muted">{actors.filter((a) => a.isActive).length} pelaku</span>
          </div>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor="cari-pelaku">Cari</label>
              <input
                id="cari-pelaku"
                className="input"
                placeholder="Nama usaha atau alamat"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="peran">Peran</label>
              <select id="peran" className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="all">Semua peran</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {ledger.error && !ledger.data ? (
            <div className="panel-body">
              <Notice tone="danger" title="Daftar pelaku belum bisa dibaca.">
                Jaringan {NETWORK.name} tidak terjangkau.{" "}
                <button className="link" onClick={ledger.refresh}>
                  Coba lagi
                </button>
              </Notice>
            </div>
          ) : !ledger.data ? (
            <div className="panel-body">
              <SkeletonRows count={3} />
            </div>
          ) : actors.length === 0 ? (
            <div className="panel-item">
              <p className="h3">Belum ada pelaku terdaftar.</p>
              <p className="small muted" style={{ marginTop: 4 }}>
                Daftarkan alamat dompet pelaku lewat panel Tambah pelaku.
              </p>
            </div>
          ) : (
            <div className="actors-table-scroll" role="region" aria-label="Pelaku terdaftar" tabIndex={0}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Pelaku</th>
                    <th>Peran</th>
                    <th className="num">Skor</th>
                    <th className="num">Diterima</th>
                    <th className="num">Ditolak</th>
                    <th className="num">Terlambat</th>
                    <th aria-label="Tindakan" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => {
                    const mine = busy?.address === a.address;
                    return (
                      <tr key={a.address}>
                        <td>
                          {a.name}
                          <div className="mono muted">{shortAddress(a.address)}</div>
                        </td>
                        <td>{roleLabel(a.role)}</td>
                        <td className="num">{a.hasHistory ? a.score : "-"}</td>
                        <td className="num">{a.accepted}</td>
                        <td className={`num ${a.rejected > 0 ? "red" : ""}`}>{a.rejected}</td>
                        <td className={`num ${a.late > 0 ? "red" : ""}`}>{a.late}</td>
                        <td style={{ textAlign: "right" }}>
                          {!a.isActive ? (
                            <span className="chip chip-muted">Dicabut</span>
                          ) : mine ? (
                            <span className="btn btn-busy" aria-disabled="true">
                              {busy.phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
                            </span>
                          ) : (
                            <button className="btn btn-danger" disabled={Boolean(busy)} onClick={() => setRevoking(a)}>
                              Cabut peran
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="muted">
                        Tidak ada pelaku yang cocok dengan pencarian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <div className="panel-foot" style={{ display: "block" }}>
            Toko tidak mengajukan serah terima, sehingga belum memiliki skor. Rumus skor belum mencegah dua pelaku yang
            bersekongkol saling menaikkan skor; periksa pola serah terima bila skor naik tidak wajar.
          </div>
        </section>

        <AddActor />
      </div>

      {revoking && (
        <ConfirmDialog
          title={`Cabut peran ${revoking.name}?`}
          confirmLabel="Cabut peran"
          onCancel={() => setRevoking(null)}
          onConfirm={() => revoke(revoking)}
        >
          Alamat {shortAddress(revoking.address)} tidak bisa lagi menerima atau mengajukan serah terima. Catatan lamanya
          tetap ada di blockchain dan tetap tampil di riwayat produk. Alamat yang sudah dicabut tidak bisa didaftarkan
          ulang.
        </ConfirmDialog>
      )}
    </>
  );
}

/** Panel Tambah pelaku: daftarkan alamat dompet dengan nama usaha dan peran. */
function AddActor() {
  const wallet = useWallet();
  const ledger = useLedger();
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState(null);
  const [errors, setErrors] = useState({});
  const [phase, setPhase] = useState("idle");
  const [failure, setFailure] = useState(null);

  function validate() {
    const e = {};
    const raw = address.trim();
    if (!raw) e.address = "Isi alamat dompet pelaku.";
    else if (!isAddress(raw)) e.address = "Alamat tidak valid. Alamat dompet diawali 0x dan terdiri dari 42 karakter.";
    else {
      const existing = ledger.data?.actors[getAddress(raw)];
      if (existing && existing.role !== Role.None) {
        e.address = existing.isActive
          ? `Alamat ini sudah terdaftar sebagai ${existing.name} (${roleLabel(existing.role)}).`
          : `Alamat ini pernah didaftarkan sebagai ${existing.name} dan perannya sudah dicabut. Minta pelaku memakai alamat baru.`;
      }
    }
    if (!name.trim()) e.name = "Isi nama usaha yang akan tampil ke konsumen.";
    if (role == null) e.role = "Pilih peran pelaku.";
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    setFailure(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    const account = getAddress(address.trim());
    const trimmed = name.trim();
    const contract = getWriteContract(await wallet.getSigner());
    try {
      const receipt = await sendTx(() => contract.registerActor(account, trimmed, role), {
        onSigning: () => setPhase("signing"),
        onSubmitted: (hash) => {
          setPhase("mining");
          ledger.setBanner({
            scope: SCOPE,
            tone: "info",
            title: "Menunggu konfirmasi blok.",
            body: `Transaksi ${shortHash(hash)} sudah dikirim. ${trimmed} terdaftar setelah transaksi masuk blok.`,
          });
        },
      });
      ledger.setBanner({
        scope: SCOPE,
        tone: "info",
        title: `${trimmed} terdaftar sebagai ${roleLabel(role)}.`,
        body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(receipt.blockNumber)}. Alamat ${shortAddress(
          account
        )} sekarang bisa masuk ke TraceLedger.`,
      });
      setAddress("");
      setName("");
      setRole(null);
      setErrors({});
      await ledger.refresh();
    } catch (error) {
      console.error(error);
      ledger.setBanner(null);
      setFailure(
        isUserRejection(error)
          ? {
              title: "Transaksi dibatalkan di dompet.",
              body: "Anda menolak permintaan tanda tangan di MetaMask. Pelaku belum terdaftar; data form masih tersimpan.",
            }
          : { title: "Pelaku belum bisa didaftarkan.", body: describeTxError(error, contract) }
      );
    } finally {
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Tambah pelaku</h2>
      </div>
      <form className="panel-body stack-lg" onSubmit={submit} noValidate>
        {failure && (
          <Notice tone="danger" title={failure.title} role="alert">
            {failure.body}
          </Notice>
        )}
        <div className="field">
          <label htmlFor="alamat">Alamat dompet</label>
          <input
            id="alamat"
            className={`input mono ${errors.address ? "input-error" : ""}`}
            style={{ fontSize: 14 }}
            placeholder="0x…"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={busy}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(errors.address)}
            aria-describedby={errors.address ? "alamat-error" : undefined}
          />
          {errors.address && (
            <p id="alamat-error" className="field-error">
              {errors.address}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="nama">Nama usaha</label>
          <input
            id="nama"
            className={`input ${errors.name ? "input-error" : ""}`}
            placeholder="Nama yang tampil ke konsumen"
            value={name}
            maxLength={NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "nama-error" : undefined}
          />
          {errors.name && (
            <p id="nama-error" className="field-error">
              {errors.name}
            </p>
          )}
        </div>
        <div className="field">
          <span id="peran-label" className="small-strong">
            Peran
          </span>
          <div className="radio-grid" role="radiogroup" aria-labelledby="peran-label">
            {ROLE_OPTIONS.map((r) => (
              <label key={r} className="radio-card">
                <input
                  type="radio"
                  name="peran"
                  value={r}
                  checked={role === r}
                  onChange={() => setRole(r)}
                  disabled={busy}
                />
                {roleLabel(r)}
              </label>
            ))}
          </div>
          {errors.role && <p className="field-error">{errors.role}</p>}
        </div>
        <div>
          {busy ? (
            <span className="btn btn-busy" aria-disabled="true">
              {phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
            </span>
          ) : (
            <button className="btn" type="submit">
              Daftarkan pelaku
            </button>
          )}
        </div>
        <p className="small muted">Identitas usaha diverifikasi di luar sistem sebelum alamat didaftarkan.</p>
      </form>
    </section>
  );
}
