import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ExternalLink, Notice, PublicLayout } from "../../components/ui.jsx";
import { fetchFileSize, parseFileCid } from "../../lib/ipfs.js";
import { formatBytes, formatDateTime, shortCid } from "../../lib/format.js";

/** A7 Berkas pendukung: foto dan sertifikat yang diunggah produsen ke IPFS. */
export default function SupportingFiles() {
  const { product, actors, label } = useOutletContext();
  const files = product.fileCids.map(parseFileCid);
  const producer = actors[product.producer];
  const [sizes, setSizes] = useState({});

  useEffect(() => {
    const ctrl = new AbortController();
    files.forEach((f) =>
      fetchFileSize(f.url, ctrl.signal).then((size) => size != null && setSizes((s) => ({ ...s, [f.entry]: size })))
    );
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  return (
    <PublicLayout>
      <article className="stack-lg">
        <p>
          <Link to={`/p/${product.id}`}>Kembali ke riwayat {label}</Link>
        </p>

        <div className="stack-sm">
          <p className="micro muted">{label} · Berkas pendukung</p>
          <h1 className="h1-mobile">Foto dan sertifikat dari Produsen</h1>
        </div>

        <Notice title="Sertifikat tidak diverifikasi sistem.">
          TraceLedger hanya mencatat alamat berkas (CID). Isi foto dan sertifikat adalah klaim {producer?.name ?? "produsen"}.
        </Notice>

        {files.map((f) => (
          <section key={f.entry} className="stack-sm" style={{ paddingBottom: "var(--s-6)", borderBottom: "1px solid var(--rule)" }}>
            <FilePreview file={f} />
            <p className="h3" style={{ marginTop: "var(--s-4)" }}>
              {f.name}
            </p>
            <p className="small muted">
              {[formatBytes(sizes[f.entry]), `diunggah ${formatDateTime(product.createdAt)}`].filter(Boolean).join(" · ")}
            </p>
            <p className="mono">
              <span className="strong">CID</span>&nbsp;&nbsp;
              <span title={f.cid}>{shortCid(f.cid)}</span>
            </p>
            <p style={{ marginTop: "var(--s-4)" }}>
              <ExternalLink href={f.url}>Buka berkas dari IPFS</ExternalLink>
            </p>
          </section>
        ))}
      </article>
    </PublicLayout>
  );
}

function FilePreview({ file }) {
  const [broken, setBroken] = useState(false);
  if (file.kind === "image" && !broken) {
    return (
      <div className="preview-box">
        <img src={file.url} alt={`Pratinjau ${file.name}`} loading="lazy" onError={() => setBroken(true)} />
      </div>
    );
  }
  const text =
    file.kind === "image"
      ? "Pratinjau gambar belum tersedia dari IPFS"
      : file.kind === "pdf"
        ? "Pratinjau dokumen PDF dari IPFS"
        : "Berkas dari IPFS";
  return <div className="preview-box">{text}</div>;
}
