import { useNavigate, useOutletContext } from "react-router-dom";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { NETWORK } from "../../config.js";
import { Role, roleLabel } from "../../lib/roles.js";
import { Notice } from "../../components/ui.jsx";

const ONLY_ADMIN = "Mengubah peran atau mencabut pelaku. Hanya Admin.";
const ONLY_PRODUCER = "Mendaftarkan batch baru. Hanya Produsen.";
const WALLET_TEXT =
  "Memutuskan dompet hanya mengeluarkan Anda dari sesi ini. Catatan serah terima Anda di blockchain tetap ada dan tidak bisa dihapus.";

/**
 * Isi halaman per peran. `can` tampil sebagai butir biasa, `cannot` sebagai butir merah.
 * Admin memakai subjudul, label, dan teks dompetnya sendiri.
 */
const ACCOUNT = {
  [Role.Admin]: {
    nameLabel: "Nama",
    scoreLabel: "Skor",
    wallet:
      "Memutuskan dompet hanya mengeluarkan Anda dari sesi ini. Pendaftaran pelaku dan pencabutan peran yang sudah Anda catat tetap ada di blockchain.",
    can: ["Mendaftarkan pelaku dan menetapkan perannya.", "Mencabut peran pelaku.", "Menetapkan batas waktu serah terima."],
    cannot: [
      "Mengubah atau menghapus catatan serah terima. Tidak ada peran yang bisa.",
      "Mendaftarkan batch atau menerima serah terima.",
    ],
  },
  [Role.Producer]: {
    wallet:
      "Memutuskan dompet hanya mengeluarkan Anda dari sesi ini. Batch dan catatan serah terima Anda di blockchain tetap ada dan tidak bisa dihapus.",
    can: [
      "Mendaftarkan batch baru beserta foto dan sertifikat.",
      "Mengajukan serah terima ke Pengolah.",
      "Melihat riwayat dan skor sendiri.",
    ],
    cannot: ["Menerima serah terima. Produsen adalah tahap pertama.", ONLY_ADMIN],
  },
  [Role.Processor]: {
    can: [
      "Menerima atau menolak serah terima masuk.",
      "Mengajukan serah terima batch yang Anda miliki.",
      "Melihat riwayat dan skor sendiri.",
    ],
    cannot: [ONLY_PRODUCER, ONLY_ADMIN],
  },
  [Role.Distributor]: {
    can: [
      "Menerima atau menolak serah terima dari Pengolah.",
      "Mengajukan serah terima batch milik Anda ke Toko.",
      "Melihat riwayat dan skor sendiri.",
    ],
    cannot: [ONLY_PRODUCER, ONLY_ADMIN],
  },
  [Role.Retailer]: {
    can: [
      "Menerima atau menolak serah terima dari Distributor.",
      "Melihat stok toko dan label QR batch.",
      "Melihat riwayat sendiri.",
    ],
    cannot: ["Mengajukan serah terima. Toko adalah tahap terakhir.", ONLY_PRODUCER],
  },
};

function scoreText(actor) {
  if (actor.role === Role.Admin) return { text: "Tidak berlaku. Admin tidak mengajukan serah terima.", muted: true };
  if (actor.role === Role.Retailer) return { text: "Tidak berlaku. Toko tidak mengajukan serah terima.", muted: true };
  return actor.hasHistory ? { text: String(actor.score) } : { text: "Belum ada riwayat", muted: true };
}

/** G3 / I4 / I5 / J5 / J10 Akun saya. */
export default function MyAccount() {
  const { actor, account } = useOutletContext();
  const wallet = useWallet();
  const navigate = useNavigate();
  const isAdmin = actor.role === Role.Admin;
  const role = roleLabel(actor.role);
  const info = ACCOUNT[actor.role] ?? { can: [], cannot: [] };
  const score = scoreText(actor);

  async function disconnect() {
    await wallet.disconnect();
    navigate("/masuk", { replace: true });
  }

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Akun saya</h1>
        <p className="small muted">
          {isAdmin
            ? `Alamat ini memegang peran Admin di smart contract ${NETWORK.isSample ? "jaringan lokal" : "jaringan uji"}.`
            : "Identitas dan peran ditetapkan admin jaringan. Anda tidak bisa mengubahnya sendiri."}
        </p>
      </div>
      <div className="grid-main-side">
        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Identitas</h2>
              {!isAdmin && <span className="small muted">Dari daftar pelaku</span>}
            </div>
            <ul className="kv-table">
              <li>
                <span className="k">{info.nameLabel ?? "Nama usaha"}</span>
                <span>{actor.name}</span>
              </li>
              <li>
                <span className="k">Peran</span>
                <span>
                  <span className="chip">{role}</span>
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
                <span className="k">{info.scoreLabel ?? "Skor saat ini"}</span>
                <span className={score.muted ? "muted" : undefined}>{score.text}</span>
              </li>
            </ul>
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Dompet</h2>
            </div>
            <div className="panel-body stack">
              <p className="small">{info.wallet ?? WALLET_TEXT}</p>
              <div>
                <button className="btn btn-secondary" onClick={disconnect}>
                  Putuskan dompet
                </button>
              </div>
            </div>
          </section>
        </div>
        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Wewenang peran {role}</h2>
            </div>
            <div className="panel-body">
              <ol className="checklist">
                {info.can.map((t, i) => (
                  <li key={t}>
                    <span className="num">{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
                {info.cannot.map((t, i) => (
                  <li key={t} className="fail">
                    <span className="num">{info.can.length + i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>
              <p className="small muted" style={{ marginTop: "var(--s-3)" }}>
                Nomor merah adalah tindakan yang tidak bisa dilakukan {role}.
              </p>
            </div>
          </section>
          {isAdmin && (
            <Notice tone="danger" title="Hanya ada satu alamat Admin.">
              Bila akses dompet ini hilang, pelaku baru tidak bisa didaftarkan dan peran tidak bisa dicabut.
            </Notice>
          )}
        </div>
      </div>
    </>
  );
}
