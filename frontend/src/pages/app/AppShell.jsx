import { useEffect } from "react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { LedgerProvider, useLedger } from "../../wallet/LedgerContext.jsx";
import { Notice } from "../../components/ui.jsx";
import { NETWORK } from "../../config.js";
import { roleLabel } from "../../lib/roles.js";
import { batchLabel, shortAddress } from "../../lib/format.js";
import { homePathFor, navFor, pageInfo } from "./roleNav.js";

/** Kerangka halaman pelaku: menu samping per peran + bilah atas (jaringan, alamat, peran). */
export default function AppShell() {
  const wallet = useWallet();
  const location = useLocation();

  if (wallet.status === "checking" && wallet.actor == null) {
    return null; // sesi sedang dipulihkan
  }
  if (wallet.status !== "ready") return <Navigate to="/masuk" replace state={{ from: location.pathname + location.search }} />;

  const { actor, account } = wallet;
  const nav = navFor(actor.role);
  const [, , key = "", sub] = location.pathname.split("/");
  const allowed = nav.groups.some((g) => g.items.some((i) => i.key === key));
  if (!allowed) return <Navigate to={`/app/${homePathFor(actor.role)}`} replace />;

  return (
    <LedgerProvider account={account}>
      <Shell actor={actor} account={account} nav={nav} pageKey={key} sub={sub} />
    </LedgerProvider>
  );
}

const SUB_PAGES = { ajukan: "Ajukan serah terima", daftar: "Daftarkan batch" };
const subLabel = (sub) => SUB_PAGES[sub] ?? (/^\d+$/.test(sub ?? "") ? batchLabel(sub) : null);

function Shell({ actor, account, nav, pageKey, sub }) {
  const location = useLocation();
  const { incoming, banner, setBanner } = useLedger();
  const section = nav.groups.find((g) => g.items.some((i) => i.key === pageKey))?.label;
  const page = pageInfo(pageKey);

  // Banner hasil transaksi hanya tampil di halaman tempat ia dibuat
  useEffect(() => {
    if (banner && banner.scope !== location.pathname) setBanner(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="wordmark">TraceLedger</div>
        <div className="brand-sub">Rantai pasok kopi</div>
        <div className="sidebar-sep" />
        <nav aria-label="Menu utama">
          {nav.groups.map((g, gi) => (
            <div key={g.label} style={gi > 0 ? { marginTop: "var(--s-5)" } : undefined}>
              <div className="nav-group">{g.label}</div>
              {g.items.map((item) => (
                <NavLink key={item.key} to={`/app/${item.key}`} className="nav-link">
                  {item.label}
                  {item.key === "serah-terima" && incoming.length > 0 && (
                    <span className="nav-count" aria-label={`${incoming.length} menunggu keputusan`}>
                      {incoming.length}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-who">
          <p className="h3">{actor.name}</p>
          <p className="micro">{roleLabel(actor.role)}</p>
          <p className="mono">{shortAddress(account)}</p>
        </div>
      </aside>

      <div>
        <header className="topbar">
          <div className="crumbs">
            {subLabel(sub) ? (
              <>
                {page?.label}
                <span className="sep">/</span>
                <strong>{subLabel(sub)}</strong>
              </>
            ) : (
              <>
                {section}
                <span className="sep">/</span>
                <strong>{page?.label}</strong>
              </>
            )}
          </div>
          <div className="topbar-badges">
            <span className="badge">{NETWORK.badge}</span>
            <span className="badge badge-mono">{shortAddress(account)}</span>
            <span className="badge badge-role">{roleLabel(actor.role)}</span>
          </div>
        </header>
        <main className="content">
          {banner && banner.scope === location.pathname && (
            <div style={{ marginBottom: "var(--s-6)" }} aria-live="polite">
              <Notice tone={banner.tone} title={banner.title} role={banner.tone === "danger" ? "alert" : "status"}>
                {banner.body}
              </Notice>
            </div>
          )}
          <Outlet context={{ actor, account, scenario: nav.scenario, page }} />
        </main>
      </div>
    </div>
  );
}
