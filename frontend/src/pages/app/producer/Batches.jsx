import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { producerStatus } from "../../../components/ledgerText.jsx";
import { Notice, SkeletonRows } from "../../../components/ui.jsx";
import { batchLabel, formatDateShort, formatNumber, shortAddress } from "../../../lib/format.js";
import { roleLabel } from "../../../lib/roles.js";
import { NETWORK } from "../../../config.js";

/** E6 Batch produk: semua batch yang didaftarkan produsen, dari panen sampai toko. */
export default function Batches() {
  const { account } = useOutletContext();
  const ledger = useLedger();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const all = useMemo(() => {
    if (!ledger.data) return [];
    return ledger.data.products
      .filter((p) => p.producer.toLowerCase() === account.toLowerCase())
      .sort((a, b) => b.id - a.id)
      .map((p) => ({ product: p, status: producerStatus(p, ledger.data.actors, ledger.activity, account) }));
  }, [ledger.data, ledger.activity, account]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      ({ product: p, status: s }) =>
        (status === "all" || s.key === status) &&
        (!q || batchLabel(p.id).toLowerCase().includes(q) || String(p.id) === q || p.name.toLowerCase().includes(q))
    );
  }, [all, query, status]);

  return (
    <>
      <div className="page-head-row">
        <div>
          <h1 className="h1">Batch produk</h1>
          <p className="small muted">Semua batch yang Anda daftarkan, dari panen sampai toko.</p>
        </div>
        <Link className="btn" to="/app/batch/daftar">
          Daftarkan batch
        </Link>
      </div>

      {ledger.error && !ledger.data ? (
        <Notice tone="danger" title="Daftar batch belum bisa dibaca.">
          Jaringan {NETWORK.name} tidak terjangkau.{" "}
          <button className="link" onClick={ledger.refresh}>
            Coba lagi
          </button>
        </Notice>
      ) : !ledger.data ? (
        <section className="panel panel-body">
          <SkeletonRows count={3} />
        </section>
      ) : (
        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Daftar batch</h2>
            <span className="small muted">{all.length} batch</span>
          </div>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor="cari-batch">Cari</label>
              <input
                id="cari-batch"
                className="input"
                placeholder="ID batch atau nama produk"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="status-batch">Status</label>
              <select id="status-batch" className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Semua status</option>
                <option value="owned">Belum diajukan</option>
                <option value="waiting">Menunggu penerima</option>
                <option value="late">Lewat batas</option>
                <option value="rejected">Ditolak</option>
                <option value="moving">Di tahap berikutnya</option>
                <option value="delivered">Sampai di toko</option>
              </select>
            </div>
          </div>
          {all.length === 0 ? (
            <div className="panel-item">
              <p className="h3">Belum ada batch.</p>
              <p className="small muted" style={{ marginTop: 4 }}>
                Daftarkan batch pertama Anda. Setiap batch mendapat ID dan QR sendiri.
              </p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Produk</th>
                  <th>Tanggal panen</th>
                  <th>Tahap</th>
                  <th>Pemilik sekarang</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ product: p, status: s }) => {
                  const owner = ledger.data.actors[p.currentOwner];
                  const mine = p.currentOwner.toLowerCase() === account.toLowerCase();
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link className="table-link" to={`/app/batch/${p.id}`}>
                          {batchLabel(p.id)}
                        </Link>
                        <div className="mono muted">{formatNumber(p.weightKg)} kg</div>
                      </td>
                      <td>{p.name}</td>
                      <td>{p.harvestDate > 0 ? formatDateShort(p.harvestDate) : "–"}</td>
                      <td>{roleLabel(owner?.role)}</td>
                      <td>
                        {mine ? "Anda" : owner?.name ?? "Tidak dikenal"}
                        <div className="mono muted">{shortAddress(p.currentOwner)}</div>
                      </td>
                      <td>
                        <span className={`chip ${s.cls}`}>{s.text}</span>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted">
                      Tidak ada batch yang cocok dengan pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
          {all.length > 0 && (
            <div className="panel-foot">
              Menampilkan {rows.length} dari {all.length} batch
            </div>
          )}
        </section>
      )}
    </>
  );
}
