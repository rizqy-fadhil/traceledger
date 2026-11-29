import { useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useLedger } from "../../wallet/LedgerContext.jsx";
import { OwnedStatusChip, ownedStatusKey } from "../../components/ledgerText.jsx";
import { Notice, SkeletonRows } from "../../components/ui.jsx";
import { batchLabel, formatDateShort, formatNumber, shortAddress } from "../../lib/format.js";
import { NEXT_ROLE, Status, roleLabel } from "../../lib/roles.js";
import { NETWORK } from "../../config.js";

/** E11 Batch dimiliki: batch yang dipegang pelaku, termasuk yang sedang diajukan ke tahap berikutnya. */
export default function OwnedBatches() {
  const { actor, account } = useOutletContext();
  const ledger = useLedger();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const next = NEXT_ROLE[actor.role];

  const all = useMemo(() => [...ledger.owned].sort((a, b) => b.id - a.id), [ledger.owned]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((p) => {
      if (status !== "all" && ownedStatusKey(p) !== status) return false;
      if (!q) return true;
      return batchLabel(p.id).toLowerCase().includes(q) || String(p.id) === q || p.name.toLowerCase().includes(q);
    });
  }, [all, query, status]);

  return (
    <>
      <div className="page-head-row">
        <div>
          <h1 className="h1">Batch dimiliki</h1>
          <p className="small muted">Batch yang sedang Anda pegang atau sedang Anda serahkan ke tahap berikutnya.</p>
        </div>
        {next != null && (
          <Link className="btn" to="/app/serah-terima/ajukan">
            Ajukan serah terima
          </Link>
        )}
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
              <select
                id="status-batch"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="all">Semua status</option>
                <option value="owned">Belum diajukan</option>
                <option value="waiting">Menunggu penerima</option>
                <option value="late">Lewat batas</option>
              </select>
            </div>
          </div>
          {all.length === 0 ? (
            <div className="panel-item">
              <p className="h3">Belum ada batch yang Anda pegang.</p>
              <p className="small muted" style={{ marginTop: 4 }}>
                Batch muncul di sini setelah Anda menerima serah terima.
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
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="table-link" to={`/p/${p.id}`} target="_blank" title="Buka halaman verifikasi">
                        {batchLabel(p.id)}
                      </Link>
                      <div className="mono muted">{formatNumber(p.weightKg)} kg</div>
                    </td>
                    <td>{p.name}</td>
                    <td>{p.harvestDate > 0 ? formatDateShort(p.harvestDate) : "–"}</td>
                    <td>{roleLabel(actor.role)}</td>
                    <td>
                      Anda
                      <div className="mono muted">{shortAddress(account)}</div>
                    </td>
                    <td>
                      <OwnedStatusChip product={p} actors={ledger.data.actors} />
                      {p.status === Status.Owned && next != null && (
                        <div style={{ marginTop: 6 }}>
                          <Link className="small" to={`/app/serah-terima/ajukan?batch=${p.id}`}>
                            Ajukan
                          </Link>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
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
