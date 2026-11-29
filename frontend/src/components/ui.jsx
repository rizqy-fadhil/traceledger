import { Link } from "react-router-dom";
import { NETWORK } from "../config.js";

export function Stamp({ children, tone = "primary" }) {
  return (
    <div className={`stamp ${tone === "red" ? "stamp-red" : ""}`}>
      <span>{children}</span>
    </div>
  );
}

export function Notice({ title, children, tone = "info", role }) {
  const cls = tone === "danger" ? "notice notice-danger" : tone === "plain" ? "notice notice-plain" : "notice";
  return (
    <div className={cls} role={role}>
      {title && <p className="notice-title">{title}</p>}
      {children}
    </div>
  );
}

/** Kerangka halaman publik untuk konsumen (lebar mobile). */
export function PublicLayout({ children, centered = false, footer = true }) {
  return (
    <div className="public">
      <header className="public-header">
        <div className="public-header-inner">
          <Link to="/periksa" className="wordmark">
            TraceLedger
          </Link>
          <span className="micro muted">{NETWORK.publicLabel}</span>
        </div>
      </header>
      <main className={`public-main ${centered ? "centered" : ""}`}>{children}</main>
      {footer && NETWORK.isSample && (
        <footer className="public-footer">
          <div className="public-footer-inner">Data contoh untuk prototipe.</div>
        </footer>
      )}
    </div>
  );
}

export function SkeletonRows({ count = 4 }) {
  return (
    <div aria-hidden="true" style={{ borderTop: "1px solid var(--rule)" }}>
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton-row" key={i}>
          <div className="skeleton-block" />
          <div>
            <div className="skeleton-line" style={{ width: "70%" }} />
            <div className="skeleton-line" style={{ width: "100%", marginBottom: 0 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Tautan eksternal (block explorer, IPFS). */
export function ExternalLink({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}
