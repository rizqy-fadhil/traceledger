import { useNavigate, useOutletContext } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { NETWORK } from "../../config.js";
import { Role, roleLabel } from "../../lib/roles.js";
import { formatDateLong } from "../../lib/format.js";
import { Notice } from "../../components/ui.jsx";

/** G3 / I4 / I5 / J5 / J10 Akun saya. */
export default function MyAccount() {
  const { actor, account } = useOutletContext();
  const wallet = useWallet();
  const navigate = useNavigate();
  const showScore = actor.role !== Role.Admin;

  async function disconnect() {
    await wallet.disconnect();
    navigate("/masuk", { replace: true });
  }

  if (actor.role === Role.Admin) return <AdminAccount actor={actor} account={account} onDisconnect={disconnect} />;

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Akun saya</h1>
        <p className="small muted">Identitas Anda di jaringan TraceLedger. Data ini diatur oleh admin.</p>
      </div>
      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-head">
            <h2 className="h3">Identitas</h2>
          </div>
          <div className="panel-body">
            <ul className="rows">
              <Row k="Nama usaha" v={actor.name} />
              <Row k="Peran" v={roleLabel(actor.role)} />
              <Row k="Alamat dompet" v={account} mono />
              <Row k="Jaringan" v={NETWORK.badge} />
              <Row k="Terdaftar sejak" v={formatDateLong(actor.registeredAt)} />
              {showScore && (
                <Row
                  k="Skor saat ini"
                  v={actor.hasHistory ? `${actor.score} dari 100` : "Belum ada riwayat"}
                />
              )}
            </ul>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2 className="h3">Dompet</h2>
          </div>
          <div className="panel-body stack">
            <p className="small muted">
              Memutuskan dompet hanya mengeluarkan Anda dari sesi ini. Batch dan catatan serah terima Anda di blockchain
              tetap ada dan tidak bisa dihapus.
            </p>
            <button className="btn btn-secondary btn-block" onClick={disconnect}>
              Putuskan dompet
            </button>
          </div>
        </section>
      </div>
    </>
  );
}

function Row({ k, v, mono }) {
  return (
    <li>
      <span className="small muted">{k}</span>
      <span className={mono ? "mono break" : "small-strong"} style={{ textAlign: "right" }}>
        {v}
      </span>
    </li>
  );
}

const ADMIN_CAN = [
  "Mendaftarkan pelaku dan menetapkan perannya.",
  "Mencabut peran pelaku.",
  "Menetapkan batas waktu serah terima.",
];
const ADMIN_CANNOT = [
  "Mengubah atau menghapus catatan serah terima. Tidak ada peran yang bisa.",
  "Mendaftarkan batch atau menerima serah terima.",
];

/** I5 Akun saya untuk Admin. */
function AdminAccount({ actor, account, onDisconnect }) {
  return (
    <>
      <div className="page-head">
        <h1 className="h1">Akun saya</h1>
        <p className="small muted">
          Alamat ini memegang peran Admin di smart contract {NETWORK.isSample ? "jaringan lokal" : "jaringan uji"}.
        </p>
      </div>
      <div className="grid-main-side">
        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Identitas</h2>
            </div>
            <ul className="kv-table">
              <li>
                <span className="k">Nama</span>
                <span>{actor.name}</span>
              </li>
              <li>
                <span className="k">Peran</span>
                <span>
                  <span className="chip">Admin</span>
                </span>
              </li>
              <li>
                <span className="k">Alamat dompet</span>
                <span className="mono break">{account}</span>
              </li>
              <li>
                <span className="k">Jaringan</span>
                <span>{NETWORK.badge}</span>
              </li>
              <li>
                <span className="k">Skor</span>
                <span className="muted">Tidak berlaku. Admin tidak mengajukan serah terima.</span>
              </li>
            </ul>
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Dompet</h2>
            </div>
            <div className="panel-body stack">
              <p className="small">
                Memutuskan dompet hanya mengeluarkan Anda dari sesi ini. Pendaftaran pelaku dan pencabutan peran yang
                sudah Anda catat tetap ada di blockchain.
              </p>
              <div>
                <button className="btn btn-secondary" onClick={onDisconnect}>
                  Putuskan dompet
                </button>
              </div>
            </div>
          </section>
        </div>
        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Wewenang peran Admin</h2>
            </div>
            <div className="panel-body">
              <ol className="checklist">
                {ADMIN_CAN.map((t, i) => (
                  <li key={t}>
                    <span className="num">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
                {ADMIN_CANNOT.map((t, i) => (
                  <li key={t} className="fail">
                    <span className="num">{ADMIN_CAN.length + i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted" style={{ marginTop: "var(--s-3)" }}>
                Nomor merah adalah tindakan yang tidak bisa dilakukan Admin.
              </p>
            </div>
          </section>
          <Notice tone="danger" title="Hanya ada satu alamat Admin.">
            Bila akses dompet ini hilang, pelaku baru tidak bisa didaftarkan dan peran tidak bisa dicabut.
          </Notice>
        </div>
      </div>
    </>
  );
}
