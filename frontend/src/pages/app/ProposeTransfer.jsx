import { useMemo, useState } from "react";
import { Navigate, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { useLedger } from "../../wallet/LedgerContext.jsx";
import { Notice, SkeletonRows } from "../../components/ui.jsx";
import { getWriteContract } from "../../lib/contract.js";
import { describeTxError, isUserRejection, sendTx } from "../../lib/tx.js";
import { batchLabel, formatNumber, shortAddress, shortHash } from "../../lib/format.js";
import { NEXT_ROLE, Status, roleLabel } from "../../lib/roles.js";
import { NETWORK } from "../../config.js";

const LIST = "/app/serah-terima";
const NOTE_MAX = 200;

/** E3 Ajukan serah terima, dengan H4 (validasi gagal) dan K3 (dibatalkan di dompet). */
export default function ProposeTransfer() {
  const { actor } = useOutletContext();
  const wallet = useWallet();
  const ledger = useLedger();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = NEXT_ROLE[actor.role];

  const [batchId, setBatchId] = useState(params.get("batch") ?? "");
  const [receiver, setReceiver] = useState("");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | signing | mining
  const [failure, setFailure] = useState(null); // { title, body }
  const [attempted, setAttempted] = useState(false);

  const data = ledger.data;
  const eligible = useMemo(
    () => ledger.owned.filter((p) => p.status === Status.Owned),
    [ledger.owned]
  );
  const receivers = useMemo(
    () => (data ? data.actorList.filter((a) => a.isActive && a.role === next) : []),
    [data, next]
  );

  if (next == null) return <Navigate to={LIST} replace />;
  if (!data) {
    return (
      <section className="panel panel-body">
        <SkeletonRows count={3} />
      </section>
    );
  }

  const product = data.products.find((p) => String(p.id) === String(batchId));
  const target = receiver ? data.actors[receiver] : null;
  const label = product ? batchLabel(product.id) : "batch";

  // Aturan yang sama dengan initiateTransfer di kontrak, diperiksa sebelum membayar gas
  const checks = [
    {
      ok: product ? product.currentOwner.toLowerCase() === wallet.account.toLowerCase() : null,
      pass: `Anda pemilik sah ${label}.`,
      fail: `Anda bukan pemilik sah ${label}.`,
      idle: "Anda pemilik sah batch yang dipilih.",
    },
    {
      ok: target ? target.isActive : null,
      pass: "Penerima terdaftar oleh admin.",
      fail: "Penerima belum terdaftar atau perannya sudah dicabut.",
      idle: "Penerima terdaftar oleh admin.",
    },
    {
      ok: target ? target.role === next : null,
      pass: "Peran penerima adalah tahap berikutnya.",
      fail: `Urutan tahap salah: ${roleLabel(actor.role)} ke ${roleLabel(target?.role)} ${
        target && target.role > next ? `melewati ${roleLabel(next)}` : "tidak diizinkan"
      }.`,
      idle: "Peran penerima adalah tahap berikutnya.",
    },
    {
      ok: product ? product.status === Status.Owned : null,
      pass: `${label} tidak sedang menunggu keputusan lain.`,
      fail:
        product?.status === Status.Delivered
          ? `${label} sudah sampai di toko.`
          : `${label} sedang menunggu keputusan penerima lain.`,
      idle: "Batch tidak sedang menunggu keputusan lain.",
    },
  ];
  const allOk = checks.every((c) => c.ok === true);
  const busy = phase !== "idle";

  async function submit(e) {
    e.preventDefault();
    setAttempted(true);
    setFailure(null);
    if (!allOk) {
      setFailure({
        title: "Serah terima belum bisa diajukan.",
        body: !product
          ? "Pilih batch yang akan diajukan."
          : !target
            ? `Pilih penerima berperan ${roleLabel(next)}.`
            : checks.find((c) => c.ok === false)?.fail,
      });
      return;
    }
    const contract = getWriteContract(await wallet.getSigner());
    try {
      const receipt = await sendTx(() => contract.initiateTransfer(product.id, target.address, note.trim()), {
        onSigning: () => setPhase("signing"),
        onSubmitted: (hash) => {
          setPhase("mining");
          ledger.setBanner({
            scope: LIST,
            tone: "info",
            title: "Menunggu konfirmasi blok.",
            body: `Transaksi ${shortHash(hash)} sudah dikirim. Pengajuan ${label} ke ${target.name} tercatat setelah transaksi masuk blok.`,
          });
          navigate(`${LIST}?tab=keluar`);
        },
      });
      ledger.setBanner({
        scope: LIST,
        tone: "info",
        title: `${label} diajukan ke ${target.name}.`,
        body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(receipt.blockNumber)}. Batch tetap milik Anda sampai ${target.name} menerimanya.`,
      });
      await ledger.refresh();
    } catch (error) {
      console.error(error);
      setPhase("idle");
      if (isUserRejection(error)) {
        setFailure({
          title: "Transaksi dibatalkan di dompet.",
          body: `Anda menolak permintaan tanda tangan di MetaMask. Tidak ada yang dicatat: ${label} tetap milik Anda dan belum diajukan. Data form masih tersimpan.`,
        });
      } else {
        // Bila form sudah dipindah halaman (transaksi terkirim lalu gagal di blok), tampilkan di daftar
        const body = describeTxError(error, contract);
        setFailure({ title: "Serah terima belum bisa diajukan.", body });
        ledger.setBanner({ scope: LIST, tone: "danger", title: `Pengajuan ${label} gagal.`, body });
        ledger.refresh();
      }
    }
  }

  const receiverInvalid = attempted && target && target.role !== next;

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Ajukan serah terima</h1>
        <p className="small muted">Setelah diajukan, batch tetap milik Anda sampai penerima menerimanya.</p>
      </div>

      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Data serah terima</h2>
          </div>
          <form className="panel-body stack-lg" onSubmit={submit} noValidate>
            {failure && (
              <Notice tone="danger" title={failure.title} role="alert">
                {failure.body}
              </Notice>
            )}
            {eligible.length === 0 && !product && (
              <Notice title="Belum ada batch yang bisa diajukan.">
                Batch muncul di sini setelah Anda menerimanya dan selama batch itu tidak sedang menunggu keputusan
                penerima.
              </Notice>
            )}

            <div className="field form-narrow">
              <label htmlFor="batch">Batch milik Anda</label>
              <select
                id="batch"
                className="select"
                value={batchId}
                onChange={(e) => {
                  setBatchId(e.target.value);
                  setFailure(null);
                }}
                disabled={busy}
              >
                <option value="">Pilih batch</option>
                {eligible.map((p) => (
                  <option key={p.id} value={p.id}>
                    {batchLabel(p.id)} · {p.name}, {formatNumber(p.weightKg)} kg
                  </option>
                ))}
                {product && !eligible.includes(product) && (
                  <option value={product.id}>
                    {batchLabel(product.id)} · {product.name} (tidak bisa diajukan)
                  </option>
                )}
              </select>
            </div>

            <div className="field form-narrow">
              <label htmlFor="receiver">Penerima ({roleLabel(next)} terdaftar)</label>
              <select
                id="receiver"
                className={`select ${receiverInvalid ? "input-error" : ""}`}
                value={receiver}
                onChange={(e) => {
                  setReceiver(e.target.value);
                  setFailure(null);
                }}
                disabled={busy}
                aria-describedby="receiver-hint"
              >
                <option value="">Pilih penerima</option>
                {receivers.map((a) => (
                  <option key={a.address} value={a.address}>
                    {a.name} · {shortAddress(a.address)}
                  </option>
                ))}
              </select>
              <p id="receiver-hint" className={receiverInvalid ? "field-error" : "field-hint"}>
                {receivers.length === 0
                  ? `Belum ada pelaku berperan ${roleLabel(next)} yang aktif. Minta admin mendaftarkannya.`
                  : `Hanya pelaku berperan ${roleLabel(next)} yang tampil, karena itu tahap setelah ${roleLabel(actor.role)}.`}
              </p>
            </div>

            <div className="field form-narrow">
              <label htmlFor="note">Catatan untuk penerima (opsional)</label>
              <input
                id="note"
                className="input"
                placeholder="Misalnya kondisi barang saat dikirim"
                value={note}
                maxLength={NOTE_MAX}
                onChange={(e) => setNote(e.target.value)}
                disabled={busy}
              />
              <p className="field-hint">Catatan ikut tercatat di blockchain dan bisa dibaca publik.</p>
            </div>

            <div className="form-actions">
              {busy ? (
                <span className="btn btn-busy" aria-disabled="true">
                  {phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
                </span>
              ) : (
                <button className={`btn ${allOk ? "" : "btn-busy"}`} type="submit">
                  {failure?.title === "Transaksi dibatalkan di dompet." ? "Ajukan lagi" : "Ajukan serah terima"}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => navigate(LIST)} disabled={busy}>
                Batal
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Yang diperiksa smart contract</h2>
          </div>
          <div className="panel-body">
            <ol className="checklist">
              {checks.map((c, i) => (
                <li key={i} className={c.ok === false ? "fail" : undefined}>
                  <span className="num">{i + 1}</span>
                  <span>{c.ok === null ? c.idle : c.ok ? c.pass : c.fail}</span>
                </li>
              ))}
            </ol>
            <p className="small muted" style={{ marginTop: "var(--s-4)" }}>
              Form memeriksa aturan yang sama sebelum transaksi dikirim, supaya penolakan tidak baru ketahuan setelah
              membayar gas{NETWORK.isSample ? "" : " di " + NETWORK.name}.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
