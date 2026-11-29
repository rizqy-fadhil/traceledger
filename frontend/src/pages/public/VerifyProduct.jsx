import { Link, useOutletContext } from "react-router-dom";
import { PublicLayout, Notice, Stamp } from "../../components/ui.jsx";
import { formatDateLong, formatDateTime, formatNumber, shortAddress } from "../../lib/format.js";
import { parseFileCid } from "../../lib/ipfs.js";
import { roleLabel, TOTAL_STAGES } from "../../lib/roles.js";

/** A1 Verifikasi produk: halaman yang dibuka konsumen setelah memindai QR. */
export default function VerifyProduct() {
  const { product, steps, label } = useOutletContext();
  const files = product.fileCids.map(parseFileCid);
  const base = `/p/${product.id}`;
  const complete = steps.length >= TOTAL_STAGES;

  return (
    <PublicLayout>
      <article className="stack-lg">
        <section className="stack">
          <div className="stack-sm">
            <p className="mono muted">{label}</p>
            <h1 className="h1-mobile">{product.name}</h1>
          </div>
          <dl className="kv">
            <dt>Asal</dt>
            <dd>{product.origin}</dd>
            <dt>Berat batch</dt>
            <dd>{formatNumber(product.weightKg)} kg</dd>
            {product.harvestDate > 0 && (
              <>
                <dt>Panen</dt>
                <dd>{formatDateLong(product.harvestDate)}</dd>
              </>
            )}
          </dl>
        </section>

        <hr className="rule rule-ink" />

        <section className="stack">
          <div>
            <Stamp>
              {steps.length} dari {TOTAL_STAGES} tahap tercatat
            </Stamp>
          </div>
          <p>
            Catatan ini tersimpan di blockchain dan tidak dapat diubah atau dihapus oleh siapa pun.
            {!complete && " Batch ini belum sampai di toko; tahap berikutnya akan muncul setelah dicatat."}
          </p>
        </section>

        <section>
          <h2 className="h2" style={{ marginBottom: "var(--s-3)" }}>
            Riwayat perjalanan
          </h2>
          <ol className="folio-list">
            {steps.map((step, i) => (
              <li className="folio-item" key={i}>
                <div className="folio-num folio">{i + 1}</div>
                <div className="folio-body">
                  <p className="micro muted">
                    {roleLabel(step.role)}, {step.kind === "created" ? "mendaftarkan produk" : "menerima serah terima"}
                  </p>
                  <p className="h3" style={{ marginTop: 6 }}>
                    {step.actor.name}
                  </p>
                  <p className="mono muted" style={{ marginTop: 2 }}>
                    {shortAddress(step.actor.address)}
                  </p>
                  <div className="folio-meta">
                    <span>{formatDateTime(step.timestamp)}</span>
                    {step.actor.hasHistory ? (
                      <Link to={`${base}/pelaku/${step.actor.address}`}>Skor {step.actor.score}</Link>
                    ) : (
                      <span className="small-strong muted">Belum ada riwayat</span>
                    )}
                  </div>
                  {step.kind === "created" && files.length > 0 && (
                    <p className="small muted" style={{ marginTop: 4 }}>
                      Berkas di IPFS: <Link to={`${base}/berkas`}>{files.map((f) => f.name).join(", ")}</Link>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <Notice tone="plain" title="Yang dibuktikan halaman ini">
          Riwayat di atas tidak berubah sejak dicatat. Kebenaran klaim asal, misalnya asli Gayo, tetap bergantung pada
          kejujuran produsen.
        </Notice>

        <p>
          <Link to={`${base}/bukti`}>Lihat bukti di blockchain</Link>
        </p>
      </article>
    </PublicLayout>
  );
}
