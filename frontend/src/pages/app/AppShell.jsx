import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { NETWORK } from "../../config.js";
import { roleLabel, Role } from "../../lib/roles.js";
import { shortAddress } from "../../lib/format.js";
import { homePathFor, navFor, pageInfo } from "./roleNav.js";

/** Kerangka halaman pelaku: menu samping per peran + bilah atas (jaringan, alamat, peran). */
export default function AppShell() {
  const wallet = useWallet();
  const location = useLocation();

  if (wallet.status === "checking" && wallet.actor == null) {
    return null; // sesi sedang dipulihkan
  }
  if (wallet.status !== "ready") return <Navigate to="/masuk" replace />;

  const { actor, account } = wallet;
  const nav = navFor(actor.role);
  const key = location.pathname.split("/")[2] ?? "";
  const allowed = nav.groups.some((g) => g.items.some((i) => i.key === key));
  if (!allowed) return <Navigate to={`/app/${homePathFor(actor.role)}`} replace />;

  const section = nav.groups.find((g) => g.items.some((i) => i.key === key))?.label;
  const page = pageInfo(key);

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
            {section && section !== "Akun" && section !== "Operasional" ? (
              <>
                {section}
                <span className="sep">/</span>
              </>
            ) : null}
            <strong>{page?.label}</strong>
          </div>
          <div className="topbar-badges">
            <span className="badge">{NETWORK.badge}</span>
            <span className="badge badge-mono">{shortAddress(account)}</span>
            <span className="badge badge-role">{actor.role === Role.Admin ? "Admin" : roleLabel(actor.role)}</span>
          </div>
        </header>
        <main className="content">
          <Outlet context={{ actor, account, scenario: nav.scenario, page }} />
        </main>
      </div>
    </div>
  );
}
