import { useNavigate, useOutletContext } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { NETWORK } from "../../config.js";
import { Role, roleLabel } from "../../lib/roles.js";
import { formatDateLong } from "../../lib/format.js";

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
