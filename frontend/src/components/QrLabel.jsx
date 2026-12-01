import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { verifyUrl } from "../config.js";

const QR_SIZE = 176;

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/**
 * Label QR berisi tautan ke halaman verifikasi, bisa diunduh sebagai PNG atau SVG untuk dicetak.
 * `note` (opsional) tampil tepat di bawah QR; `title` (opsional) mengganti judul panel.
 */
export default function QrLabel({ productId, label, note, title = "Label QR" }) {
  const ref = useRef(null);
  const url = verifyUrl(productId);
  const host = hostOf(url);
  const isLocal = host === "localhost" || host === "[::1]" || host.startsWith("127.");
  const isLan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

  function labelSvg() {
    const qr = new XMLSerializer().serializeToString(ref.current);
    const w = QR_SIZE + 32;
    const h = QR_SIZE + 64;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="100%" height="100%" fill="#ffffff"/>
<g transform="translate(16 16)">${qr}</g>
<text x="16" y="${QR_SIZE + 44}" font-family="IBM Plex Mono, monospace" font-size="14" fill="#1b2333">${label}</text>
</svg>`;
  }

  function download(blob, ext) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${label}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function downloadSvg() {
    download(new Blob([labelSvg()], { type: "image/svg+xml" }), "svg");
  }

  function downloadPng() {
    const scale = 4; // cukup tajam untuk dicetak
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob && download(blob, "png"), "image/png");
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(labelSvg())}`;
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">{title}</h2>
      </div>
      <div className="panel-body stack">
        <div style={{ border: "1px solid var(--ink)", padding: 12, width: "fit-content" }}>
          <QRCodeSVG ref={ref} value={url} size={QR_SIZE} level="M" marginSize={0} fgColor="#1b2333" />
          <p className="mono" style={{ marginTop: 8 }}>
            {label}
          </p>
        </div>
        {note && <p className="small">{note}</p>}
        <p className="small muted">Berisi tautan ke halaman verifikasi {label}. Cetak minimal 25 mm.</p>
        {isLocal && (
          <p className="small red">
            QR ini berisi alamat {host}, jadi HP tidak bisa membukanya. Untuk demo dari HP, jalankan frontend dengan{" "}
            <span className="mono">npm run dev:lan</span>.
          </p>
        )}
        {isLan && <p className="small">HP harus terhubung ke Wi-Fi yang sama dengan laptop ini.</p>}
        <p className="mono muted break" style={{ fontSize: 11 }}>
          {url}
        </p>
        <div className="form-actions">
          <button className="btn" onClick={downloadPng}>
            Unduh PNG
          </button>
          <button className="btn btn-secondary" onClick={downloadSvg}>
            Unduh SVG
          </button>
        </div>
      </div>
    </section>
  );
}
