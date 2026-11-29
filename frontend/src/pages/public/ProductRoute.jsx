import { useCallback, useEffect, useState } from "react";
import { Outlet, useNavigate, useParams } from "react-router-dom";
import { PublicLayout, Notice, SkeletonRows, Stamp } from "../../components/ui.jsx";
import { loadProductRecord } from "../../lib/contract.js";
import { batchLabel, parseBatchId } from "../../lib/format.js";
import { NETWORK } from "../../config.js";

/**
 * Memuat data satu batch dari blockchain lalu meneruskannya ke halaman anak
 * (riwayat, skor pelaku, berkas, bukti). Menangani keadaan A5 memuat, A3 tidak tercatat, A6 galat jaringan.
 */
export default function ProductRoute() {
  const { batchId: raw } = useParams();
  const id = parseBatchId(raw);
  const label = id ? batchLabel(id) : String(raw).toUpperCase();
  const [state, setState] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    if (!id) {
      setState({ status: "notFound" });
      return;
    }
    loadProductRecord(id)
      .then((record) => {
        if (cancelled) return;
        setState(record.notFound ? { status: "notFound" } : { status: "ready", record });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error(error);
        setState({ status: "error", error });
      });
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (state.status === "loading") return <Loading label={label} />;
  if (state.status === "notFound") return <NotFound label={label} />;
  if (state.status === "error") return <NetworkError label={label} onRetry={retry} />;

  return <Outlet context={{ ...state.record, label }} />;
}

function Loading({ label }) {
  return (
    <PublicLayout centered footer={false}>
      <div className="stack" aria-live="polite" aria-busy="true">
        <h1 className="h1-mobile">Memeriksa {label} di buku besar</h1>
        <p>Membaca catatan dari {NETWORK.name}. Biasanya selesai dalam beberapa detik.</p>
        <SkeletonRows />
      </div>
    </PublicLayout>
  );
}

function NotFound({ label }) {
  const navigate = useNavigate();
  return (
    <PublicLayout centered footer={false}>
      <div className="stack">
        <div>
          <Stamp tone="red">Tidak tercatat</Stamp>
        </div>
        <h1 className="h1-mobile">ID {label} tidak ada di buku besar</h1>
        <p>Kemungkinan penyebabnya:</p>
        <ul className="rows rows-top">
          <li>QR rusak atau terpotong saat dipindai.</li>
          <li>Label tidak dibuat oleh TraceLedger.</li>
        </ul>
        <p className="muted">Bila pindai ulang tetap gagal, jangan anggap produk ini terlacak.</p>
        <div>
          <button className="btn" onClick={() => navigate("/periksa")}>
            Pindai ulang
          </button>
        </div>
      </div>
    </PublicLayout>
  );
}

function NetworkError({ label, onRetry }) {
  return (
    <PublicLayout centered footer={false}>
      <div className="stack">
        <h1 className="h1-mobile">Catatan belum bisa dibaca</h1>
        <Notice tone="danger" title="Koneksi ke jaringan gagal." role="alert">
          {label} belum bisa diperiksa karena {NETWORK.name} tidak terjangkau. Ini tidak berarti produknya palsu.
        </Notice>
        <p className="muted">
          Coba lagi beberapa saat. Bila tetap gagal, pindai ulang kode QR atau periksa koneksi internet Anda.
        </p>
        <div>
          <button className="btn" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      </div>
    </PublicLayout>
  );
}
