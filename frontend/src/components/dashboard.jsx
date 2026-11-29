import { useEffect, useRef } from "react";
import { chainNow } from "../lib/contract.js";

/** Sisa waktu sampai batas terima, dalam bentuk chip. */
export function DeadlineChip({ deadline, now = chainNow() }) {
  const left = deadline - now;
  if (left <= 0) return <span className="chip chip-red">Lewat batas</span>;
  const days = Math.floor(left / 86400);
  const hours = Math.ceil(left / 3600);
  const text = days >= 1 ? `Sisa ${days} hari` : `Sisa ${hours} jam`;
  return <span className="chip chip-wait">{text}</span>;
}

export function isLate(deadline, now = chainNow()) {
  return deadline - now <= 0;
}

/** Panel "Skor Anda", dihitung dari serah terima yang diajukan pelaku. */
export function ScorePanel({ actor, footnote }) {
  const { accepted: A, rejected: R, late: L } = actor;
  const exact = A + R > 0 ? (100 * (A - L)) / (A + R) : 0;
  const exactText = exact.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">Skor Anda</h2>
        <span className="small muted">Sebagai pengirim</span>
      </div>
      <div className="panel-body">
        <ul className="rows">
          <li>
            <span>Diterima</span>
            <span>{A}</span>
          </li>
          <li>
            <span>Ditolak</span>
            <span className={R > 0 ? "red" : undefined}>{R}</span>
          </li>
          <li>
            <span>Terlambat</span>
            <span className={L > 0 ? "red" : undefined}>{L}</span>
          </li>
          <li className="row-total">
            <span>Skor</span>
            <span>{actor.hasHistory ? actor.score : "–"}</span>
          </li>
        </ul>
        <p className="mono muted" style={{ marginTop: "var(--s-3)" }}>
          {actor.hasHistory
            ? `100 × (${A} − ${L}) / (${A} + ${R}) = ${exactText}${Number.isInteger(exact) ? "" : ", dibulatkan ke bawah"}`
            : "Belum ada riwayat: skor muncul setelah serah terima pertama yang Anda ajukan diputuskan."}
        </p>
        {footnote && (
          <p className="small muted" style={{ marginTop: "var(--s-4)" }}>
            {footnote}
          </p>
        )}
      </div>
    </section>
  );
}

/** Dialog konfirmasi sederhana: fokus ke tombol aman, Esc menutup. */
export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onCancel, tone = "danger" }) {
  const cancelRef = useRef(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-head">
          <h2 id="dialog-title" className="h2">
            {title}
          </h2>
          <button className="dialog-close" onClick={onCancel} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="small">{children}</div>
        <div className="dialog-actions">
          <button ref={cancelRef} className="btn btn-secondary" onClick={onCancel}>
            Batal
          </button>
          <button className={`btn ${tone === "danger" ? "btn-danger" : ""}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
