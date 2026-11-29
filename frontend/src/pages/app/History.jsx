import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useLedger } from "../../wallet/LedgerContext.jsx";
import { ScorePanel } from "../../components/dashboard.jsx";
import { HistoryStatusChip, historyStatusKey } from "../../components/ledgerText.jsx";
import { Notice, SkeletonRows } from "../../components/ui.jsx";
import { batchLabel, formatDateShort, formatTime, shortAddress } from "../../lib/format.js";
import { NEXT_ROLE, PREV_ROLE, Role } from "../../lib/roles.js";
import { NETWORK } from "../../config.js";

const PAGE = 6;
const FINISHED = ["accepted", "rejected", "cancelled"];

/** G2 Riwayat: serah terima yang sudah selesai (diterima, ditolak, lewat batas, dibatalkan). */
export default function History() {
  const { actor } = useOutletContext();
  const ledger = useLedger();
  const [direction, setDirection] = useState("all");
  const [status, setStatus] = useState("all");
  const [limit, setLimit] = useState(PAGE);

  const canSend = NEXT_ROLE[actor.role] != null;
  const canReceive = PREV_ROLE[actor.role] != null;

  const all = useMemo(() => (ledger.activity ?? []).filter((e) => FINISHED.includes(e.kind)), [ledger.activity]);
  const rows = useMemo(
    () =>
      all.filter(
        (e) =>
          (direction === "all" || e.direction === direction) && (status === "all" || historyStatusKey(e) === status)
      ),
    [all, direction, status]
  );
  const shown = rows.slice(0, limit);
  const products = useMemo(
    () => Object.fromEntries((ledger.data?.products ?? []).map((p) => [p.id, p])),
    [ledger.data]
  );

  const loading = !ledger.activity || !ledger.data;
  const failed = (ledger.activityError && !ledger.activity) || (ledger.error && !ledger.data);

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Riwayat</h1>
        <p className="small muted">Serah terima yang sudah selesai: diterima, ditolak, atau lewat batas.</p>
      </div>

      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Catatan serah terima</h2>
            <span className="small muted">{all.length} catatan</span>
          </div>
          <div className="filter-bar filter-bar-2">
            {canSend && canReceive && (
              <div className="field">
                <label htmlFor="arah">Arah</label>
                <select
                  id="arah"
                  className="select"
                  value={direction}
                  onChange={(e) => {
                    setDirection(e.target.value);
                    setLimit(PAGE);
                  }}
                >
                  <option value="all">Semua arah</option>
                  <option value="in">Masuk</option>
                  <option value="out">Keluar</option>
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="status-riwayat">Status</label>
              <select
                id="status-riwayat"
                className="select"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setLimit(PAGE);
                }}
              >
                <option value="all">Semua status</option>
                <option value="accepted">Diterima</option>
                <option value="late">Lewat batas</option>
                <option value="rejected">Ditolak</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
            </div>
          </div>

          {failed ? (
            <div className="panel-body">
              <Notice tone="danger" title="Riwayat belum bisa dibaca.">
                Jaringan {NETWORK.name} tidak terjangkau.{" "}
                <button className="link" onClick={ledger.refresh}>
                  Coba lagi
                </button>
              </Notice>
            </div>
          ) : loading ? (
            <div className="panel-body">
              <SkeletonRows count={3} />
            </div>
          ) : all.length === 0 ? (
            <div className="panel-item">
              <p className="h3">Belum ada serah terima yang selesai.</p>
              <p className="small muted" style={{ marginTop: 4 }}>
                Serah terima muncul di sini setelah penerima menerima atau menolaknya.
              </p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Arah</th>
                  <th>Produk</th>
                  <th>Pihak lain</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => {
                  const other = e.direction === "out" ? e.to : e.from;
                  const otherActor = ledger.data.actors[other];
                  return (
                    <tr key={`${e.hash}-${e.logIndex}`}>
                      <td>
                        {formatDateShort(e.timestamp)}
                        <div className="mono muted">{formatTime(e.timestamp)}</div>
                      </td>
                      <td>{e.direction === "out" ? "Keluar" : "Masuk"}</td>
                      <td>
                        {products[e.productId]?.name ?? "Batch"}
                        <div className="mono muted">{batchLabel(e.productId)}</div>
                      </td>
                      <td>
                        {otherActor?.name ?? "Tidak dikenal"}
                        <div className="mono muted">{shortAddress(other)}</div>
                      </td>
                      <td>
                        <HistoryStatusChip event={e} />
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Tidak ada catatan yang cocok dengan saringan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {!loading && rows.length > 0 && (
            <div className="panel-foot">
              <span>
                Menampilkan {shown.length} dari {rows.length} catatan
              </span>
              {rows.length > shown.length && (
                <button className="link" onClick={() => setLimit((n) => n + PAGE)}>
                  Tampilkan {Math.min(PAGE, rows.length - shown.length)} berikutnya
                </button>
              )}
            </div>
          )}
        </section>

        <div className="stack-side">
          {actor.role !== Role.Retailer && (
            <ScorePanel
              actor={actor}
              footnote="Skor dihitung dari serah terima yang Anda ajukan. Pengajuan yang masih menunggu penerima ada di halaman Serah terima."
            />
          )}
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Tentang riwayat ini</h2>
            </div>
            <div className="panel-body stack small">
              <p>
                Penolakan hanya tampil di sini. Riwayat produk yang dilihat konsumen tidak menampilkan serah terima yang
                ditolak.
              </p>
              {canSend && canReceive && (
                <p className="muted">
                  Skor dihitung dari serah terima keluar saja, jadi baris Masuk tidak mengubah skor Anda.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
