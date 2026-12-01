import { Link, useOutletContext } from "react-router-dom";
import { useLedger } from "../../wallet/LedgerContext.jsx";
import { DeadlineChip, ScorePanel, isLate } from "../../components/dashboard.jsx";
import { OwnedStatusChip, activitySentence } from "../../components/ledgerText.jsx";
import { Notice, SkeletonRows } from "../../components/ui.jsx";
import { RetailerScoreInfo, retailerStock, sortStock } from "../../components/retailer.jsx";
import { batchLabel, formatDateShort, formatDateTime, formatNumber, shortAddress } from "../../lib/format.js";
import { NEXT_ROLE, Role } from "../../lib/roles.js";
import { NETWORK } from "../../config.js";

const OWNED_PREVIEW = 5;
const ACTIVITY_PREVIEW = 5;

/** G1 Ringkasan: yang perlu diputuskan, batch yang dipegang, skor, dan aktivitas terakhir. */
export default function Overview() {
  const { actor } = useOutletContext();
  const ledger = useLedger();
  const canSend = NEXT_ROLE[actor.role] != null;
  const ownedPage = actor.role === Role.Retailer ? "stok" : actor.role === Role.Producer ? "batch" : "batch-dimiliki";

  return (
    <>
      <div className="page-head-row">
        <div>
          <h1 className="h1">Ringkasan</h1>
          <p className="small muted">
            Yang perlu Anda putuskan atau periksa di {NETWORK.isSample ? "jaringan lokal" : "jaringan uji"}.
          </p>
        </div>
        {canSend && (
          <Link className="btn" to="/app/serah-terima/ajukan">
            Ajukan serah terima
          </Link>
        )}
      </div>

      {ledger.error && !ledger.data ? (
        <Notice tone="danger" title="Data belum bisa dibaca.">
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
          <div className="stack-side">
            <ActionItems ledger={ledger} />
            {actor.role === Role.Retailer ? (
              <StockPreview ledger={ledger} />
            ) : (
              <OwnedPreview ledger={ledger} ownedPage={ownedPage} />
            )}
          </div>
          <div className="stack-side">
            {actor.role === Role.Retailer ? (
              <RetailerScoreInfo />
            ) : (
              <ScorePanel
                actor={actor}
                footnote="Skor dihitung dari serah terima yang Anda ajukan. Pengajuan yang masih menunggu penerima ada di halaman Serah terima."
              />
            )}
            <RecentActivity ledger={ledger} />
          </div>
        </div>
      )}
    </>
  );
}

function ActionItems({ ledger }) {
  const actors = ledger.data.actors;
  const lateOutgoing = ledger.outgoing.filter((p) => isLate(p.pending.deadline));
  const total = ledger.incoming.length + lateOutgoing.length;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Perlu tindakan</h2>
        <span className="small muted">{total} hal</span>
      </div>
      {total === 0 ? (
        <div className="panel-item">
          <p className="h3">Tidak ada yang perlu Anda putuskan.</p>
          <p className="small muted" style={{ marginTop: 4 }}>
            Serah terima yang diajukan ke Anda dan pengajuan Anda yang lewat batas akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="panel-list">
          {ledger.incoming.map((p) => {
            const sender = actors[p.currentOwner];
            return (
              <article className="panel-item item-grid" key={`in-${p.id}`}>
                <div>
                  <div className="item-top">
                    <span className="mono muted">{batchLabel(p.id)}</span>
                    <DeadlineChip deadline={p.pending.deadline} />
                  </div>
                  <p className="h3" style={{ marginTop: 6 }}>
                    {p.name}, {formatNumber(p.weightKg)} kg
                  </p>
                  <p className="small muted">
                    {sender?.name ?? "Pelaku sebelumnya"} mengajukan serah terima ke Anda. Terima atau tolak sebelum{" "}
                    {formatDateTime(p.pending.deadline)}.
                  </p>
                </div>
                <Link to="/app/serah-terima">Buka serah terima</Link>
              </article>
            );
          })}
          {lateOutgoing.map((p) => {
            const to = actors[p.pending.to];
            return (
              <article className="panel-item item-grid" key={`late-${p.id}`}>
                <div>
                  <div className="item-top">
                    <span className="mono muted">{batchLabel(p.id)}</span>
                    <span className="chip chip-red">Lewat batas</span>
                  </div>
                  <p className="h3" style={{ marginTop: 6 }}>
                    {p.name}, {formatNumber(p.weightKg)} kg
                  </p>
                  <p className="small muted">
                    {to?.name ?? "Penerima"} belum menerima sampai {formatDateShort(p.pending.deadline)}. Batch tetap
                    milik Anda; bila diterima sekarang, serah terima ini dihitung terlambat pada skor Anda.
                  </p>
                </div>
                <Link to="/app/serah-terima?tab=keluar">Lihat pengajuan</Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function OwnedPreview({ ledger, ownedPage }) {
  const owned = [...ledger.owned].sort((a, b) => b.id - a.id);
  const shown = owned.slice(0, OWNED_PREVIEW);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Batch dimiliki</h2>
        <span className="small muted">{owned.length} batch</span>
      </div>
      {owned.length === 0 ? (
        <div className="panel-item small muted">Belum ada batch yang Anda pegang.</div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Batch</th>
              <th>Produk</th>
              <th style={{ textAlign: "right" }}>Berat</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}>
                <td>{batchLabel(p.id)}</td>
                <td>
                  {p.name}
                  {p.harvestDate > 0 && <div className="mono muted">Panen {formatDateShort(p.harvestDate)}</div>}
                </td>
                <td style={{ textAlign: "right" }}>{formatNumber(p.weightKg)} kg</td>
                <td>
                  <OwnedStatusChip product={p} actors={ledger.data.actors} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {owned.length > OWNED_PREVIEW && (
        <div className="panel-foot">
          <span>
            Menampilkan {OWNED_PREVIEW} dari {owned.length} batch
          </span>
          <Link to={`/app/${ownedPage}`}>Lihat semua</Link>
        </div>
      )}
    </section>
  );
}

/** J6 Ringkasan Toko: batch yang sudah diterima, terbaru lebih dulu. */
function StockPreview({ ledger }) {
  const rows = sortStock(retailerStock(ledger), "newest");
  const shown = rows.slice(0, OWNED_PREVIEW);
  const actors = ledger.data.actors;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Stok toko</h2>
        <span className="small muted">{rows.length} batch</span>
      </div>
      {rows.length === 0 ? (
        <div className="panel-item small muted">
          Belum ada batch di toko. Batch muncul di sini setelah Anda menerima serah terima dari Distributor.
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Batch</th>
              <th>Produk</th>
              <th>Diterima</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ product: p, receivedAt, from }) => (
              <tr key={p.id}>
                <td>{batchLabel(p.id)}</td>
                <td>
                  {p.name}
                  {from && <div className="mono muted">Dari {actors[from]?.name ?? shortAddress(from)}</div>}
                </td>
                <td>{receivedAt != null ? formatDateShort(receivedAt) : "…"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 0 && (
        <div className="panel-foot">
          <span>
            Menampilkan {shown.length} dari {rows.length} batch
          </span>
          <Link to="/app/stok">Lihat semua</Link>
        </div>
      )}
    </section>
  );
}

function RecentActivity({ ledger }) {
  const events = ledger.activity?.slice(0, ACTIVITY_PREVIEW);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Aktivitas terakhir</h2>
      </div>
      {ledger.activityError && !ledger.activity ? (
        <div className="panel-item small muted">Aktivitas belum bisa dibaca dari jaringan.</div>
      ) : !events ? (
        <div className="panel-body">
          <SkeletonRows count={2} />
        </div>
      ) : events.length === 0 ? (
        <div className="panel-item small muted">Belum ada aktivitas serah terima.</div>
      ) : (
        <ul className="activity-list">
          {events.map((e) => (
            <li key={`${e.hash}-${e.logIndex}`}>
              <p className="mono muted">{formatDateShort(e.timestamp)}</p>
              <p style={{ marginTop: 4 }}>{activitySentence(e, ledger.data.actors)}</p>
            </li>
          ))}
        </ul>
      )}
      {ledger.activity?.length > ACTIVITY_PREVIEW && (
        <div className="panel-foot">
          <Link to="/app/riwayat">Lihat riwayat</Link>
        </div>
      )}
    </section>
  );
}

