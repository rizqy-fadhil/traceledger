import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Notice } from "../../components/ui.jsx";
import { useWallet } from "../../wallet/WalletContext.jsx";
import { NETWORK, chainName } from "../../config.js";
import { shortAddress } from "../../lib/format.js";

/** Skenario 2 · Autentikasi pelaku (F1-F4). */
export default function SignIn() {
  const wallet = useWallet();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.startsWith("/app") ? location.state.from : "/app";

  useEffect(() => {
    if (wallet.status === "ready") navigate(from, { replace: true });
  }, [wallet.status, navigate, from]);

  return (
    <div className="auth">
      <aside className="brand-panel">
        <div>
          <div className="wordmark">TraceLedger</div>
          <div className="brand-sub">Rantai pasok kopi</div>
        </div>
        <div className="brand-foot stack-sm">
          <p className="micro" style={{ color: "var(--on-primary-muted)" }}>
            Yang dibuktikan TraceLedger
          </p>
          <p className="small">
            Riwayat produk di sini tidak bisa diubah setelah dicatat. Riwayat itu tidak membuktikan bahwa klaim asal
            produk benar.
          </p>
          <p className="mono">{NETWORK.isSample ? "Jaringan lokal. Data contoh." : "Jaringan uji. Data contoh."}</p>
        </div>
      </aside>
      <main className="auth-main">
        <Card wallet={wallet} />
      </main>
    </div>
  );
}

function Card({ wallet }) {
  switch (wallet.status) {
    case "connecting":
      return <Waiting onCancel={wallet.cancel} />;
    case "checking":
      return <Checking />;
    case "wrongNetwork":
      return <WrongNetwork wallet={wallet} />;
    case "unregistered":
      return <Unregistered wallet={wallet} />;
    case "revoked":
      return <Revoked wallet={wallet} />;
    case "error":
      return <ReadError wallet={wallet} />;
    case "noWallet":
      return <NoWallet />;
    default:
      return <Connect wallet={wallet} />;
  }
}

function Shell({ title, children }) {
  return (
    <section className="panel auth-card" aria-live="polite">
      <div className="panel-head">
        <h1 className="h3" style={{ fontSize: 16 }}>
          {title}
        </h1>
      </div>
      <div className="panel-body stack">{children}</div>
    </section>
  );
}

function InfoRows({ rows }) {
  return (
    <ul className="rows">
      {rows.map(([k, v, mono]) => (
        <li key={k}>
          <span className="small muted">{k}</span>
          <span className={mono ? "mono" : "small-strong"}>{v}</span>
        </li>
      ))}
    </ul>
  );
}

// F1
function Connect({ wallet }) {
  return (
    <Shell title="Masuk sebagai pelaku">
      <p className="small muted">
        Gunakan dompet yang alamatnya sudah didaftarkan admin jaringan. Konsumen tidak perlu masuk: pindai kode QR pada
        kemasan untuk memeriksa produk.
      </p>
      <p className="small muted" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        Jaringan <span className="badge">{NETWORK.badge}</span>
      </p>
      <div>
        <p className="small-strong" style={{ marginBottom: "var(--s-3)" }}>
          Yang terjadi saat Anda terhubung
        </p>
        <ol className="steps">
          <li>
            <span className="folio">1</span>Dompet MetaMask meminta izin melihat alamat Anda.
          </li>
          <li>
            <span className="folio">2</span>TraceLedger mencocokkan alamat dengan daftar pelaku.
          </li>
          <li>
            <span className="folio">3</span>Anda masuk sesuai peran: Produsen, Pengolah, Distributor, Toko, atau Admin.
          </li>
        </ol>
      </div>
      {wallet.message && (
        <Notice tone="danger" role="alert">
          {wallet.message}
        </Notice>
      )}
      <button className="btn btn-block" onClick={wallet.connect}>
        Hubungkan dompet
      </button>
      <p className="small">
        <Link to="/periksa">Saya konsumen. Cara memeriksa produk</Link>
      </p>
    </Shell>
  );
}

// F2
function Waiting({ onCancel }) {
  return (
    <Shell title="Menunggu dompet">
      <p className="small muted">
        Dompet meminta izin untuk melihat alamat Anda. Langkah ini tidak memakai biaya dan tidak mencatat transaksi.
      </p>
      <Notice title="Menunggu persetujuan di dompet.">
        Buka jendela MetaMask lalu setujui permintaan melihat alamat. Jendela ini akan berpindah sendiri setelah Anda
        setuju.
      </Notice>
      <div className="btn btn-block btn-waiting" aria-disabled="true">
        Menunggu dompet
      </div>
      <button className="btn btn-secondary btn-block" onClick={onCancel}>
        Batal
      </button>
    </Shell>
  );
}

function Checking() {
  return (
    <Shell title="Memeriksa daftar pelaku">
      <p className="small muted">Mencocokkan alamat dompet dengan daftar pelaku di {NETWORK.name}.</p>
      <div className="btn btn-block btn-waiting" aria-disabled="true">
        Memeriksa…
      </div>
    </Shell>
  );
}

// F3
function WrongNetwork({ wallet }) {
  const [error, setError] = useState("");
  async function onSwitch() {
    setError("");
    try {
      await wallet.switchNetwork();
    } catch (e) {
      console.error(e);
      setError(`Dompet belum bisa pindah ke ${NETWORK.name}. Pindah jaringan langsung dari MetaMask.`);
    }
  }
  return (
    <Shell title="Pindah jaringan">
      <p className="small muted">
        Pelaku hanya bisa masuk dari jaringan yang dipakai TraceLedger. Pindah jaringan dulu, lalu hubungkan dompet lagi.
      </p>
      <Notice tone="danger" title="Dompet berada di jaringan lain." role="alert">
        TraceLedger berjalan di {NETWORK.name}. Dompet Anda sekarang terhubung ke {chainName(wallet.chainId)}.
      </Notice>
      <InfoRows
        rows={[
          ["Jaringan dompet", chainName(wallet.chainId)],
          ["Jaringan yang dibutuhkan", NETWORK.name],
        ]}
      />
      {error && <p className="small red">{error}</p>}
      <button className="btn btn-block" onClick={onSwitch}>
        Pindah ke {NETWORK.name}
      </button>
      <button className="btn btn-secondary btn-block" onClick={wallet.disconnect}>
        Putuskan dompet
      </button>
    </Shell>
  );
}

// F4
function Unregistered({ wallet }) {
  return (
    <Shell title="Alamat belum terdaftar">
      <p className="small muted">
        Dompet terhubung, tetapi alamatnya tidak ada di daftar pelaku. Admin jaringan yang menambahkan alamat.
      </p>
      <Notice tone="danger" title="Alamat ini belum terdaftar sebagai pelaku." role="alert">
        Minta admin jaringan mendaftarkan alamat ini, lalu hubungkan dompet lagi. Identitas usaha diverifikasi admin di
        luar sistem.
      </Notice>
      <InfoRows
        rows={[
          ["Alamat terhubung", shortAddress(wallet.account), true],
          ["Jaringan", NETWORK.name],
        ]}
      />
      <button className="btn btn-secondary btn-block" onClick={wallet.disconnect}>
        Putuskan dompet
      </button>
      <p className="small">
        <Link to="/periksa">Periksa produk sebagai konsumen</Link>
      </p>
    </Shell>
  );
}

function Revoked({ wallet }) {
  return (
    <Shell title="Peran sudah dicabut">
      <Notice tone="danger" title="Alamat ini tidak lagi aktif sebagai pelaku." role="alert">
        Admin jaringan sudah mencabut peran {wallet.actor?.name ?? "alamat ini"}. Batch dan catatan serah terima yang
        pernah dibuat tetap tersimpan di blockchain.
      </Notice>
      <InfoRows
        rows={[
          ["Alamat terhubung", shortAddress(wallet.account), true],
          ["Jaringan", NETWORK.name],
        ]}
      />
      <button className="btn btn-secondary btn-block" onClick={wallet.disconnect}>
        Putuskan dompet
      </button>
    </Shell>
  );
}

function ReadError({ wallet }) {
  return (
    <Shell title="Daftar pelaku belum bisa dibaca">
      <Notice tone="danger" title="Koneksi ke jaringan gagal." role="alert">
        Alamat dompet sudah didapat, tetapi daftar pelaku di {NETWORK.name} tidak terjangkau.
      </Notice>
      <button className="btn btn-block" onClick={wallet.refreshActor}>
        Coba lagi
      </button>
      <button className="btn btn-secondary btn-block" onClick={wallet.disconnect}>
        Putuskan dompet
      </button>
    </Shell>
  );
}

function NoWallet() {
  return (
    <Shell title="MetaMask belum terpasang">
      <p className="small muted">
        Pelaku masuk memakai dompet MetaMask. Pasang ekstensi MetaMask di peramban ini, lalu muat ulang halaman.
      </p>
      <a className="btn btn-block" href="https://metamask.io/download/" target="_blank" rel="noreferrer noopener">
        Unduh MetaMask
      </a>
      <p className="small">
        <Link to="/periksa">Saya konsumen. Cara memeriksa produk</Link>
      </p>
    </Shell>
  );
}
