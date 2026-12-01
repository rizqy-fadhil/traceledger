import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ExternalLink, Notice, PublicLayout } from "../../components/ui.jsx";
import { loadStepTransactions } from "../../lib/contract.js";
import { formatDateTime, formatNumber, shortAddress, shortHash } from "../../lib/format.js";
import { roleLabel } from "../../lib/roles.js";
import { CONTRACT_ADDRESS, NETWORK, explorerAddress, explorerTx } from "../../config.js";

/** A8 Bukti di blockchain: hash transaksi tiap tahap untuk dicocokkan sendiri di block explorer. */
export default function ChainProof() {
  const { product, steps, label } = useOutletContext();
  const [hashes, setHashes] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadStepTransactions(product.id, steps)
      .then(setHashes)
      .catch((e) => {
        console.error(e);
        setFailed(true);
      });
  }, [product.id, steps]);

  const contractUrl = explorerAddress(CONTRACT_ADDRESS);

  return (
    <PublicLayout>
      <article className="stack-lg">
        <p>
          <Link to={`/p/${product.id}`}>Kembali ke riwayat {label}</Link>
        </p>

        <div className="stack-sm">
          <p className="micro muted">{label} · Bukti teknis</p>
          <h1 className="h1-mobile">Catatan di blockchain</h1>
          <p className="muted">
            Untuk pemeriksa yang ingin mencocokkan sendiri. Setiap baris adalah satu transaksi yang bisa dicari di
            penjelajah blok.
          </p>
        </div>

        <ul className="rows rows-top">
          <li>
            <span className="muted">Jaringan</span>
            <span className="strong">{NETWORK.isSample ? NETWORK.name : `${NETWORK.name} (uji)`}</span>
          </li>
          <li>
            <span className="muted">Kontrak</span>
            <span className="mono" title={CONTRACT_ADDRESS}>
              {shortAddress(CONTRACT_ADDRESS)}
            </span>
          </li>
        </ul>

        <section>
          <h2 className="h3" style={{ marginBottom: "var(--s-3)" }}>
            Transaksi per tahap
          </h2>
          {failed && (
            <Notice tone="danger">Hash transaksi belum bisa dibaca dari jaringan. Coba muat ulang halaman.</Notice>
          )}
          <ol className="steps">
            {steps.map((s, i) => {
              const hash = hashes?.[i];
              const url = hash ? explorerTx(hash) : null;
              return (
                <li key={i}>
                  <span className="folio">{i + 1}</span>
                  <div className="stack-sm">
                    <p className="small-strong">
                      {roleLabel(s.role)}, {s.kind === "created" ? "mendaftarkan produk" : "menerima serah terima"}
                    </p>
                    <p className="mono" title={hash ?? undefined}>
                      {hash ? url ? <ExternalLink href={url}>{shortHash(hash)}</ExternalLink> : shortHash(hash) : "…"}
                    </p>
                    <p className="small muted">
                      Blok {formatNumber(s.blockNumber)} · {formatDateTime(s.timestamp)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <p>
          {contractUrl ? (
            <ExternalLink href={contractUrl}>Lihat kontrak di {NETWORK.explorerName}</ExternalLink>
          ) : (
            <span className="small muted">Jaringan lokal Hardhat tidak punya penjelajah blok publik.</span>
          )}
        </p>

        <Notice tone="plain" title="Yang dibuktikan halaman ini">
          Hash di atas membuktikan urutan dan waktu catatan tidak berubah. Hash tidak membuktikan bahwa klaim asal produk
          benar.
        </Notice>
      </article>
    </PublicLayout>
  );
}
