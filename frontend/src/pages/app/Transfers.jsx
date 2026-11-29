import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { useLedger } from "../../wallet/LedgerContext.jsx";
import { ConfirmDialog, DeadlineChip, ScorePanel, isLate } from "../../components/dashboard.jsx";
import { Notice, SkeletonRows } from "../../components/ui.jsx";
import { getWriteContract, loadTransferNote } from "../../lib/contract.js";
import { describeTxError, isUserRejection, sendTx } from "../../lib/tx.js";
import { batchLabel, formatDateTime, formatNumber, shortAddress, shortHash } from "../../lib/format.js";
import { NEXT_ROLE, PREV_ROLE, Role, isValidTransition, roleLabel } from "../../lib/roles.js";
import { NETWORK } from "../../config.js";

const SCOPE = "/app/serah-terima";
const blockWait = NETWORK.isSample ? "biasanya beberapa detik di jaringan lokal" : "biasanya beberapa detik";

/** E1/E2 Serah terima: tab Masuk (terima/tolak) dan Keluar (pengajuan yang menunggu penerima). */
export default function Transfers() {
  const { actor } = useOutletContext();
  const ledger = useLedger();
  const [params, setParams] = useSearchParams();

  const canReceive = actor.role !== Role.Producer;
  const canSend = actor.role !== Role.Retailer;
  const tab = !canReceive ? "keluar" : !canSend ? "masuk" : params.get("tab") === "keluar" ? "keluar" : "masuk";

  return (
    <>
      <div className="page-head-row">
        <div>
          <h1 className="h1">Serah terima</h1>
          <p className="small muted">
            {canReceive
              ? "Barang yang dikirim ke Anda belum menjadi milik Anda sampai Anda menerimanya."
              : "Batch yang Anda ajukan tetap milik Anda sampai penerima menerimanya."}
          </p>
        </div>
        {canSend && (
          <Link className="btn" to="/app/serah-terima/ajukan">
            Ajukan serah terima
          </Link>
        )}
      </div>

      {canReceive && canSend && (
        <div className="tabs" role="tablist">
          <button
            className="tab"
            role="tab"
            aria-selected={tab === "masuk"}
            onClick={() => setParams({}, { replace: true })}
          >
            Masuk ({ledger.incoming.length})
          </button>
          <button
            className="tab"
            role="tab"
            aria-selected={tab === "keluar"}
            onClick={() => setParams({ tab: "keluar" }, { replace: true })}
          >
            Keluar ({ledger.outgoing.length})
          </button>
        </div>
      )}

      <div className="grid-main-side">
        <div>
          {ledger.error && !ledger.data ? (
            <Notice tone="danger" title="Data serah terima belum bisa dibaca.">
              Jaringan {NETWORK.name} tidak terjangkau.{" "}
              <button className="link" onClick={ledger.refresh}>
                Coba lagi
              </button>
            </Notice>
          ) : !ledger.data ? (
            <section className="panel panel-body">
              <SkeletonRows count={2} />
            </section>
          ) : tab === "masuk" ? (
            <Incoming actor={actor} />
          ) : (
            <Outgoing actor={actor} />
          )}
        </div>
        {actor.role === Role.Retailer ? (
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Skor</h2>
            </div>
            <div className="panel-body small muted">
              Toko tidak mengajukan serah terima, jadi tidak memiliki skor. Skor hanya dihitung untuk pengirim.
            </div>
          </section>
        ) : (
          <ScorePanel actor={actor} footnote={scoreFootnote(tab, ledger, actor)} />
        )}
      </div>
    </>
  );
}

function scoreFootnote(tab, ledger, actor) {
  if (tab === "keluar") {
    const late = ledger.outgoing.filter((p) => isLate(p.pending.deadline));
    if (late.length) {
      const to = ledger.data?.actors[late[0].pending.to];
      return `${late.map((p) => batchLabel(p.id)).join(", ")} sudah lewat batas. Bila ${
        to?.name ?? "penerima"
      } menerimanya sekarang, serah terima itu dihitung terlambat.`;
    }
  }
  if (actor.role === Role.Producer) {
    return "Skor dihitung dari serah terima yang Anda ajukan. Penolakan dan penerimaan yang lewat batas waktu menurunkan skor.";
  }
  return "Skor dihitung dari serah terima yang Anda ajukan, jadi menerima barang tidak mengubah skor Anda. Lihat tab Keluar untuk serah terima yang masih menunggu penerima.";
}

// ---------------------------------------------------------------------------
// Tab Masuk
// ---------------------------------------------------------------------------

function Incoming({ actor }) {
  const wallet = useWallet();
  const ledger = useLedger();
  const [busy, setBusy] = useState(null); // { id, action: "accept"|"reject", phase: "signing"|"mining" }
  const [confirmReject, setConfirmReject] = useState(null);
  const actors = ledger.data.actors;
  const items = ledger.incoming;

  async function run(product, action) {
    const label = batchLabel(product.id);
    const sender = actors[product.currentOwner];
    const late = isLate(product.pending.deadline);
    const signer = await wallet.getSigner();
    const contract = getWriteContract(signer);
    try {
      const receipt = await sendTx(
        () => (action === "accept" ? contract.acceptTransfer(product.id) : contract.rejectTransfer(product.id, "")),
        {
          onSigning: () => setBusy({ id: product.id, action, phase: "signing" }),
          onSubmitted: (hash) => {
            setBusy({ id: product.id, action, phase: "mining" });
            ledger.setBanner({
              scope: SCOPE,
              tone: "info",
              title: "Menunggu konfirmasi blok.",
              body:
                action === "accept"
                  ? `Transaksi ${shortHash(hash)} sudah dikirim. ${label} menjadi milik Anda setelah transaksi masuk blok, ${blockWait}. Anda boleh meninggalkan halaman ini.`
                  : `Transaksi ${shortHash(hash)} sudah dikirim. Penolakan ${label} tercatat setelah transaksi masuk blok, ${blockWait}.`,
            });
          },
        }
      );
      ledger.setBanner(
        action === "accept"
          ? {
              scope: SCOPE,
              tone: "info",
              title: `${label} sekarang milik Anda.`,
              body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(receipt.blockNumber)}.${
                late ? ` Serah terima ini melewati batas waktu, jadi dihitung terlambat untuk ${sender?.name ?? "pengirim"}.` : ""
              }`,
            }
          : {
              scope: SCOPE,
              tone: "info",
              title: `${label} ditolak.`,
              body: `Kepemilikan tetap pada ${sender?.name ?? "pengirim"}. Penolakan tercatat di transaksi ${shortHash(
                receipt.hash
              )} dan dihitung ke skor ${sender?.name ?? "pengirim"}.`,
            }
      );
      await Promise.all([ledger.refresh(), wallet.reloadActor()]);
    } catch (error) {
      console.error(error);
      ledger.setBanner({
        scope: SCOPE,
        tone: "danger",
        title: isUserRejection(error) ? "Transaksi dibatalkan di dompet." : "Transaksi tidak diproses.",
        body: isUserRejection(error)
          ? `Anda menolak permintaan tanda tangan di MetaMask. Tidak ada yang dicatat: ${label} masih menunggu keputusan Anda.`
          : describeTxError(error, contract),
      });
      ledger.refresh();
    } finally {
      setBusy(null);
    }
  }

  const prev = PREV_ROLE[actor.role];

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Menunggu keputusan Anda</h2>
        <span className="small muted">{items.length} serah terima</span>
      </div>
      {items.length === 0 ? (
        <div className="panel-item">
          <p className="h3">Tidak ada serah terima masuk.</p>
          <p className="small muted" style={{ marginTop: 4 }}>
            Bila {prev ? roleLabel(prev) : "pelaku tahap sebelumnya"} mengajukan barang ke alamat Anda, barang itu
            muncul di sini untuk Anda terima atau tolak.
          </p>
        </div>
      ) : (
        <div className="panel-list">
          {items.map((p) => {
            const sender = actors[p.currentOwner];
            const validOrder = sender && isValidTransition(sender.role, actor.role);
            const mine = busy?.id === p.id;
            const anyBusy = Boolean(busy);
            return (
              <article className="panel-item" key={p.id}>
                <div className="item-grid">
                  <div>
                    <div className="item-top">
                      <span className="mono muted">{batchLabel(p.id)}</span>
                      <DeadlineChip deadline={p.pending.deadline} />
                    </div>
                    <p className="h3" style={{ marginTop: 6 }}>
                      {p.name}, {formatNumber(p.weightKg)} kg
                    </p>
                    <p className="small" style={{ marginTop: 2 }}>
                      Dari {sender?.name ?? shortAddress(p.currentOwner)} ({roleLabel(sender?.role)}
                      {sender?.hasHistory ? `, skor ${sender.score}` : ", belum ada skor"})
                    </p>
                    <p className="small muted">
                      Diajukan {formatDateTime(p.pending.initiatedAt)}. Batas terima {formatDateTime(p.pending.deadline)}.
                    </p>
                    <SenderNote product={p} />
                  </div>
                  <div className="item-actions">
                    {mine ? (
                      <>
                        <span className="btn btn-busy" aria-disabled="true">
                          Tolak
                        </span>
                        <span className="btn btn-busy" aria-disabled="true">
                          {busy.phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
                        </span>
                      </>
                    ) : (
                      <>
                        <button className="btn btn-danger" disabled={anyBusy} onClick={() => setConfirmReject(p)}>
                          Tolak
                        </button>
                        <button className="btn" disabled={anyBusy} onClick={() => run(p, "accept")}>
                          Terima
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="checks-line">
                  <span>Pengirim pemilik sah: ya</span>
                  <span>
                    Urutan tahap: {roleLabel(sender?.role)} ke {roleLabel(actor.role)},{" "}
                    {validOrder ? "sesuai" : <span className="red">tidak sesuai</span>}
                  </span>
                </div>
                {isLate(p.pending.deadline) && (
                  <p className="small muted" style={{ marginTop: "var(--s-2)" }}>
                    Sudah lewat batas. Bila diterima sekarang, serah terima ini dihitung terlambat untuk pengirim.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {confirmReject && (
        <ConfirmDialog
          title={`Tolak serah terima ${batchLabel(confirmReject.id)}?`}
          confirmLabel="Tolak serah terima"
          onCancel={() => setConfirmReject(null)}
          onConfirm={() => {
            const p = confirmReject;
            setConfirmReject(null);
            run(p, "reject");
          }}
        >
          Kepemilikan tetap pada {actors[confirmReject.currentOwner]?.name ?? "pengirim"}, dan penolakan menambah
          hitungan ditolak pada skor pengirim. Tindakan ini tidak dapat dibatalkan.
        </ConfirmDialog>
      )}
    </section>
  );
}

function SenderNote({ product }) {
  const [note, setNote] = useState("");
  const { id, currentOwner, pending } = product;
  useEffect(() => {
    let alive = true;
    loadTransferNote(id, currentOwner, pending.to, pending.initiatedBlock)
      .then((n) => alive && setNote(n))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, currentOwner, pending.to, pending.initiatedBlock]);
  if (!note) return null;
  return (
    <p className="small" style={{ marginTop: "var(--s-2)" }}>
      Catatan pengirim: “{note}”
    </p>
  );
}

// ---------------------------------------------------------------------------
// Tab Keluar
// ---------------------------------------------------------------------------

function Outgoing({ actor }) {
  const wallet = useWallet();
  const ledger = useLedger();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [cancelling, setCancelling] = useState(null);
  const actors = ledger.data.actors;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ledger.outgoing.filter((p) => {
      const to = actors[p.pending.to];
      const late = isLate(p.pending.deadline);
      if (status === "late" && !late) return false;
      if (status === "waiting" && late) return false;
      if (!q) return true;
      return (
        batchLabel(p.id).toLowerCase().includes(q) ||
        String(p.id) === q ||
        to?.name.toLowerCase().includes(q) ||
        p.pending.to.toLowerCase().includes(q)
      );
    });
  }, [ledger.outgoing, actors, query, status]);

  async function cancel(p) {
    const label = batchLabel(p.id);
    const contract = getWriteContract(await wallet.getSigner());
    setCancelling(p.id);
    try {
      const receipt = await sendTx(() => contract.cancelTransfer(p.id));
      ledger.setBanner({
        scope: SCOPE,
        tone: "info",
        title: `Pengajuan ${label} dibatalkan.`,
        body: `Peran penerima sudah dicabut admin, jadi pengajuan dibatalkan di transaksi ${shortHash(
          receipt.hash
        )}. ${label} bisa diajukan ke penerima lain.`,
      });
      await ledger.refresh();
    } catch (error) {
      ledger.setBanner({ scope: SCOPE, tone: "danger", title: "Pembatalan tidak diproses.", body: describeTxError(error, contract) });
    } finally {
      setCancelling(null);
    }
  }

  const next = NEXT_ROLE[actor.role];

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Anda ajukan, menunggu penerima</h2>
        <span className="small muted">{ledger.outgoing.length} serah terima</span>
      </div>
      {ledger.outgoing.length === 0 ? (
        <div className="panel-item">
          <p className="h3">Tidak ada pengajuan yang menunggu.</p>
          <p className="small muted" style={{ marginTop: 4 }}>
            Batch yang Anda ajukan ke {next ? roleLabel(next) : "tahap berikutnya"} muncul di sini sampai penerima
            memutuskan.
          </p>
        </div>
      ) : (
        <>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor="cari">Cari</label>
              <input
                id="cari"
                className="input"
                placeholder="ID batch atau nama penerima"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select id="status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Semua status</option>
                <option value="waiting">Menunggu</option>
                <option value="late">Lewat batas</option>
              </select>
            </div>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Penerima</th>
                <th>Diajukan</th>
                <th>Batas terima</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const to = actors[p.pending.to];
                const late = isLate(p.pending.deadline);
                return (
                  <tr key={p.id}>
                    <td>
                      {batchLabel(p.id)}
                      <div className="mono muted">{formatNumber(p.weightKg)} kg</div>
                    </td>
                    <td>
                      {to?.name ?? "Tidak dikenal"}
                      <div className="mono muted">{shortAddress(p.pending.to)}</div>
                    </td>
                    <td>{formatDateTime(p.pending.initiatedAt).split(",")[0]}</td>
                    <td>{formatDateTime(p.pending.deadline).split(",")[0]}</td>
                    <td>
                      {to && !to.isActive ? (
                        <div className="stack-sm">
                          <span className="chip chip-red">Penerima dicabut</span>
                          <button className="link small" disabled={cancelling === p.id} onClick={() => cancel(p)}>
                            {cancelling === p.id ? "Membatalkan…" : "Batalkan pengajuan"}
                          </button>
                        </div>
                      ) : late ? (
                        <span className="chip chip-red">Lewat batas</span>
                      ) : (
                        <span className="chip chip-wait">Menunggu</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    Tidak ada yang cocok dengan pencarian.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
