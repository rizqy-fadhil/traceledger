import { useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { Notice, SkeletonRows, Stamp } from "../../../components/ui.jsx";
import QrLabel from "../../../components/QrLabel.jsx";
import { loadProductRecord, loadStepTransactions } from "../../../lib/contract.js";
import { parseFileCid } from "../../../lib/ipfs.js";
import { batchLabel, formatDateLong, formatDateTime, formatNumber, shortCid, shortHash } from "../../../lib/format.js";
import { NEXT_ROLE, Status, roleLabel } from "../../../lib/roles.js";
import { NETWORK } from "../../../config.js";

/** E8 Detail batch: status catatan, rincian transaksi, dan label QR. */
export default function BatchDetail() {
  const { batchId } = useParams();
  const { account, actor } = useOutletContext();
  const ledger = useLedger();
  const id = Number(batchId);
  const [record, setRecord] = useState(null);
  const [txHash, setTxHash] = useState(null);
  const [failed, setFailed] = useState(false);

  // Muat ulang setiap data ledger berubah (misalnya setelah serah terima)
  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadProductRecord(id)
      .then(async (r) => {
        if (!alive) return;
        setRecord(r);
        if (!r.notFound) {
          const [hash] = await loadStepTransactions(id, r.steps.slice(0, 1));
          if (alive) setTxHash(hash);
        }
      })
      .catch((e) => {
        console.error(e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [id, ledger.data]);

  if (failed) {
    return (
      <Notice tone="danger" title="Batch belum bisa dibaca.">
        Jaringan {NETWORK.name} tidak terjangkau.
      </Notice>
    );
  }
  if (!record) {
    return (
      <section className="panel panel-body">
        <SkeletonRows count={3} />
      </section>
    );
  }
  if (record.notFound || record.product.producer.toLowerCase() !== account.toLowerCase()) {
    return (
      <Notice title={`${batchLabel(id)} bukan batch yang Anda daftarkan.`}>
        <Link to="/app/batch">Kembali ke daftar batch</Link>
      </Notice>
    );
  }

  const { product: p, steps, actors } = record;
  const label = batchLabel(p.id);
  const owner = actors[p.currentOwner] ?? ledger.data?.actors[p.currentOwner];
  const mine = p.currentOwner.toLowerCase() === account.toLowerCase();
  const canPropose = mine && p.status === Status.Owned;
  const files = p.fileCids.map(parseFileCid);
  const lastEvent = ledger.activity?.find((e) => e.productId === p.id);
  const pendingTo = p.status === Status.Pending ? ledger.data?.products.find((x) => x.id === p.id)?.pending : null;

  let statusText;
  if (p.status === Status.Delivered) {
    statusText = `Batch sudah sampai di ${owner?.name ?? "toko"}. Perjalanan batch ini selesai.`;
  } else if (pendingTo) {
    const to = ledger.data.actors[pendingTo.to];
    statusText = `Batch diajukan ke ${to?.name ?? "penerima"} dan masih milik Anda sampai diterima. Batas terima ${formatDateTime(
      pendingTo.deadline
    )}.`;
  } else if (!mine) {
    statusText = `Batch sudah diterima ${owner?.name ?? "pelaku berikutnya"} (${roleLabel(owner?.role)}).`;
  } else if (lastEvent?.kind === "rejected" && lastEvent.direction === "out") {
    statusText = `Pengajuan terakhir ditolak ${ledger.data?.actors[lastEvent.to]?.name ?? "penerima"}. Batch tetap milik Anda; ajukan ulang setelah masalahnya diselesaikan.`;
  } else {
    statusText = `Batch ini sudah tercatat di blockchain dan masih dimiliki Anda. Langkah berikutnya: ajukan serah terima ke ${roleLabel(
      NEXT_ROLE[actor.role]
    )}.`;
  }

  return (
    <>
      <div className="page-head-row">
        <div>
          <h1 className="h1">
            {label} · {p.name}
          </h1>
          <p className="small muted">
            {formatNumber(p.weightKg)} kg dari {p.origin}
            {p.harvestDate > 0 ? `, panen ${formatDateLong(p.harvestDate)}` : ""}.
          </p>
        </div>
        <div className="form-actions">
          <a className="btn btn-secondary" href={`/p/${p.id}`} target="_blank" rel="noreferrer">
            Pratinjau halaman konsumen
          </a>
          {canPropose && (
            <Link className="btn" to={`/app/serah-terima/ajukan?batch=${p.id}`}>
              Ajukan serah terima
            </Link>
          )}
        </div>
      </div>

      <div className="grid-main-side">
        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Status catatan</h2>
            </div>
            <div className="panel-body stack">
              <div>
                <Stamp>Tercatat, folio {steps.length}</Stamp>
              </div>
              <p className="small">{statusText}</p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Rincian transaksi</h2>
              <span className="small muted">Blok {formatNumber(p.createdBlock)}</span>
            </div>
            <ul className="kv-table">
              <li>
                <span className="k">Transaksi</span>
                <span className="mono" title={txHash ?? undefined}>
                  {txHash ? shortHash(txHash) : "…"}
                </span>
              </li>
              {files.map((f) => (
                <li key={f.entry}>
                  <span className="k">{f.name}</span>
                  <span className="mono" title={f.cid}>
                    <a href={f.url} target="_blank" rel="noreferrer" className="table-link">
                      {shortCid(f.cid)}
                    </a>
                  </span>
                </li>
              ))}
              <li>
                <span className="k">Pemilik sekarang</span>
                <span>{mine ? `Anda (${roleLabel(actor.role)})` : `${owner?.name} (${roleLabel(owner?.role)})`}</span>
              </li>
              <li>
                <span className="k">Dicatat</span>
                <span>{formatDateTime(p.createdAt)}</span>
              </li>
            </ul>
          </section>
        </div>

        <QrLabel productId={p.id} label={label} />
      </div>
    </>
  );
}
