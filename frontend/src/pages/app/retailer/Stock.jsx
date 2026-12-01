import { useMemo, useState } from "react";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { Notice, SkeletonRows } from "../../../components/ui.jsx";
import QrLabel from "../../../components/QrLabel.jsx";
import { retailerStock, sortStock } from "../../../components/retailer.jsx";
import { batchLabel, formatDateShort, formatNumber, shortAddress } from "../../../lib/format.js";
import { NETWORK } from "../../../config.js";

const QR_NOTE = "Periksa label masih utuh sebelum barang dipajang. Bila label rusak, cetak ulang dari sini.";

/** J8 Stok toko: batch yang sudah diterima Toko beserta label QR untuk dicetak ulang. */
export default function Stock() {
  const ledger = useLedger();
  const [order, setOrder] = useState("newest");
  const [selectedId, setSelectedId] = useState(null);

  const rows = useMemo(
    () => (ledger.data ? sortStock(retailerStock(ledger), order) : []),
    [ledger, order]
  );
  const selected = rows.find((r) => r.product.id === selectedId) ?? rows[0];
  const actors = ledger.data?.actors ?? {};

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Stok toko</h1>
        <p className="small muted">Batch yang sudah Anda terima. Konsumen memindai label QR batch ini di kemasan.</p>
      </div>

      {ledger.error && !ledger.data ? (
        <Notice tone="danger" title="Stok belum bisa dibaca.">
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
        <div className="grid-main-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Batch di toko</h2>
              <span className="small muted">{rows.length} batch</span>
            </div>
            {rows.length === 0 ? (
              <div className="panel-item">
                <p className="h3">Belum ada batch di toko.</p>
                <p className="small muted" style={{ marginTop: 4 }}>
                  Batch muncul di sini setelah Anda menerima serah terima dari Distributor.
                </p>
              </div>
            ) : (
              <>
                <div className="filter-bar filter-bar-end">
                  <div className="field">
                    <label htmlFor="urutkan-stok">Urutkan</label>
                    <select id="urutkan-stok" className="select" value={order} onChange={(e) => setOrder(e.target.value)}>
                      <option value="newest">Diterima terbaru</option>
                      <option value="oldest">Diterima terlama</option>
                      <option value="id">ID batch</option>
                    </select>
                  </div>
                </div>
                <table className="table table-select">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Produk</th>
                      <th>Diterima</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ product: p, receivedAt, from }) => {
                      const isSelected = selected?.product.id === p.id;
                      const select = () => setSelectedId(p.id);
                      return (
                        <tr
                          key={p.id}
                          tabIndex={0}
                          aria-selected={isSelected}
                          onClick={select}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              select();
                            }
                          }}
                        >
                          <td>
                            {batchLabel(p.id)}
                            <div className="mono muted">{formatNumber(p.weightKg)} kg</div>
                          </td>
                          <td>
                            {p.name}
                            {from && <div className="mono muted">Dari {actors[from]?.name ?? shortAddress(from)}</div>}
                          </td>
                          <td>{receivedAt != null ? formatDateShort(receivedAt) : "…"}</td>
                          <td>
                            <span className="chip chip-done">Di toko</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="small muted" style={{ padding: "var(--s-3)" }}>
                  Jumlah pindai konsumen belum tersedia di versi ini.
                </p>
              </>
            )}
            {rows.length > 0 && (
              <div className="panel-foot">
                Menampilkan {rows.length} dari {rows.length} batch
              </div>
            )}
          </section>

          {selected && (
            <QrLabel
              key={selected.product.id}
              productId={selected.product.id}
              label={batchLabel(selected.product.id)}
              title={`Label QR ${batchLabel(selected.product.id)}`}
              note={QR_NOTE}
            />
          )}
        </div>
      )}
    </>
  );
}
