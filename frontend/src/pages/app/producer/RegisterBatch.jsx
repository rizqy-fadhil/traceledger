import { useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useWallet } from "../../../wallet/WalletContext.jsx";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { Notice } from "../../../components/ui.jsx";
import { getWriteContract } from "../../../lib/contract.js";
import { describeTxError, isUserRejection, sendTx } from "../../../lib/tx.js";
import {
  ACCEPTED_TYPES,
  MAX_FILE_BYTES,
  UploadError,
  fileEntry,
  pinataConfigured,
  uploadToPinata,
} from "../../../lib/ipfs.js";
import { batchLabel, formatBytes, formatNumber, shortAddress, shortHash } from "../../../lib/format.js";

const SCOPE = "/app/batch/daftar";
const MAX_FILES = 10;
const MAX_WEIGHT = 1_000_000;

let nextFileId = 1;

/** E7 Daftarkan batch, dengan K4 (menunggu blok) dan H6 (unggah gagal). */
export default function RegisterBatch() {
  const { account } = useOutletContext();
  const wallet = useWallet();
  const ledger = useLedger();
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const [name, setName] = useState("");
  const [origin, setOrigin] = useState(ledger.data?.actors[account]?.name ?? "");
  const [weight, setWeight] = useState("");
  const [harvest, setHarvest] = useState("");
  const [files, setFiles] = useState([]); // { id, file, status: uploading|done|failed, cid, error }
  const [errors, setErrors] = useState({});
  const [phase, setPhase] = useState("idle");
  const [failure, setFailure] = useState(null);

  const busy = phase !== "idle";
  const ready = pinataConfigured();
  const done = files.filter((f) => f.status === "done");
  const anyUploading = files.some((f) => f.status === "uploading");
  const anyFailed = files.some((f) => f.status === "failed");
  const today = new Date().toISOString().slice(0, 10);

  function clearError(key) {
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  }

  function patchFile(id, patch) {
    setFiles((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }

  async function upload(item) {
    patchFile(item.id, { status: "uploading", error: null });
    try {
      const cid = await uploadToPinata(item.file);
      patchFile(item.id, { status: "done", cid });
    } catch (error) {
      console.error(error);
      patchFile(item.id, {
        status: "failed",
        error: error instanceof UploadError ? error.message : "Unggahan gagal. Coba lagi.",
      });
    }
  }

  function addFiles(list) {
    const room = MAX_FILES - files.length;
    const picked = Array.from(list).slice(0, Math.max(0, room));
    const items = picked.map((file) => ({
      id: nextFileId++,
      file,
      status: file.size > MAX_FILE_BYTES ? "failed" : "uploading",
      error: file.size > MAX_FILE_BYTES ? `Ukuran melebihi ${formatBytes(MAX_FILE_BYTES)}.` : null,
      cid: null,
    }));
    setFiles((cur) => [...cur, ...items]);
    setErrors((e) => ({ ...e, files: undefined }));
    items.filter((i) => i.status === "uploading").forEach(upload);
  }

  function validate() {
    const e = {};
    if (!name.trim()) e.name = "Isi nama produk.";
    if (!origin.trim()) e.origin = "Isi asal kebun.";
    const w = Number(weight);
    if (!/^\d+$/.test(weight.trim()) || w < 1 || w > MAX_WEIGHT) e.weight = "Isi berat dalam kg, bilangan bulat.";
    if (!harvest) e.harvest = "Pilih tanggal panen.";
    else if (harvest > today) e.harvest = "Tanggal panen tidak boleh di masa depan.";
    if (done.length === 0) e.files = "Unggah minimal satu berkas, misalnya foto panen atau sertifikat.";
    return e;
  }

  async function submit(ev) {
    ev.preventDefault();
    setFailure(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length || anyUploading || anyFailed) return;

    const [y, m, d] = harvest.split("-").map(Number);
    const harvestTs = Math.floor(new Date(y, m - 1, d).getTime() / 1000);
    const entries = done.map((f) => fileEntry(f.cid, f.file.name));
    const contract = getWriteContract(await wallet.getSigner());

    try {
      const receipt = await sendTx(
        () => contract.createProduct(name.trim(), origin.trim(), Number(weight), harvestTs, entries),
        {
          onSigning: () => setPhase("signing"),
          onSubmitted: (hash) => {
            setPhase("mining");
            ledger.setBanner({
              scope: SCOPE,
              tone: "info",
              title: "Menunggu konfirmasi blok.",
              body: `Transaksi ${shortHash(hash)} sudah dikirim. Batch mendapat ID setelah transaksi masuk blok.`,
            });
          },
        }
      );
      const created = receipt.logs
        .map((log) => {
          try {
            return contract.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find((l) => l?.name === "ProductCreated");
      const id = Number(created.args.productId);
      const target = `/app/batch/${id}`;
      ledger.setBanner({
        scope: target,
        tone: "info",
        title: `${batchLabel(id)} tercatat.`,
        body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(
          receipt.blockNumber
        )}. Cetak label QR di bawah lalu tempel pada kemasan batch ini.`,
      });
      await ledger.refresh();
      navigate(target);
    } catch (error) {
      console.error(error);
      setPhase("idle");
      ledger.setBanner(null);
      setFailure(
        isUserRejection(error)
          ? {
              title: "Transaksi dibatalkan di dompet.",
              body: "Anda menolak permintaan tanda tangan di MetaMask. Batch belum tercatat; data form dan berkas yang sudah diunggah masih tersimpan.",
            }
          : { title: "Batch belum bisa dicatat.", body: describeTxError(error, contract) }
      );
    }
  }

  const blocked = busy || anyUploading || anyFailed;
  const filesNote = anyFailed
    ? `${files
        .filter((f) => f.status === "failed")
        .map((f) => f.file.name)
        .join(", ")} gagal diunggah ke IPFS. Batch belum bisa dicatat sampai semua berkas berhasil diunggah atau dihapus dari daftar.`
    : "Foto dan sertifikat disimpan di IPFS. Hanya alamat berkasnya (CID) yang dicatat di blockchain.";

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Daftarkan batch</h1>
        <p className="small muted">Satu pendaftaran untuk satu batch. Setiap batch mendapat ID dan QR sendiri.</p>
      </div>

      <div className="grid-main-side">
        <form className="stack-side" onSubmit={submit} noValidate>
          {failure && (
            <Notice tone="danger" title={failure.title} role="alert">
              {failure.body}
            </Notice>
          )}

          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Data batch</h2>
            </div>
            <div className="panel-body stack-lg">
              <Field id="nama" label="Nama produk" error={errors.name}>
                <input
                  id="nama"
                  className={`input ${errors.name ? "input-error" : ""}`}
                  placeholder="Misalnya Kopi Arabika Gayo, gabah kering"
                  value={name}
                  maxLength={120}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearError("name");
                  }}
                  disabled={busy}
                />
              </Field>
              <div className="form-row">
                <Field id="asal" label="Asal kebun" error={errors.origin}>
                  <input
                    id="asal"
                    className={`input ${errors.origin ? "input-error" : ""}`}
                    placeholder="Nama kebun, kabupaten"
                    value={origin}
                    maxLength={120}
                    onChange={(e) => {
                      setOrigin(e.target.value);
                      clearError("origin");
                    }}
                    disabled={busy}
                  />
                </Field>
                <Field id="berat" label="Berat batch (kg)" error={errors.weight}>
                  <input
                    id="berat"
                    className={`input ${errors.weight ? "input-error" : ""}`}
                    inputMode="numeric"
                    value={weight}
                    onChange={(e) => {
                      setWeight(e.target.value);
                      clearError("weight");
                    }}
                    disabled={busy}
                  />
                </Field>
                <Field id="panen" label="Tanggal panen" error={errors.harvest}>
                  <input
                    id="panen"
                    type="date"
                    className={`input ${errors.harvest ? "input-error" : ""}`}
                    value={harvest}
                    max={today}
                    onChange={(e) => {
                      setHarvest(e.target.value);
                      clearError("harvest");
                    }}
                    disabled={busy}
                  />
                </Field>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Berkas pendukung</h2>
              <span className="small muted">
                {files.length > 0 && done.length < files.length ? `${done.length} dari ${files.length}` : files.length}{" "}
                berkas
              </span>
            </div>
            {!ready && (
              <div className="panel-body">
                <Notice tone="danger" title="Unggah IPFS belum diatur.">
                  Tambahkan <span className="mono">VITE_PINATA_JWT=…</span> ke <span className="mono">frontend/.env.local</span>
                  , lalu jalankan ulang <span className="mono">npm run dev</span>. Lihat README bagian Pinata.
                </Notice>
              </div>
            )}
            {files.length > 0 && (
              <ul className="file-list">
                {files.map((f) => (
                  <li key={f.id}>
                    <span>
                      {f.file.name} <span className="muted">{formatBytes(f.file.size)}</span>
                      {f.status === "failed" && f.error && <span className="field-error file-error">{f.error}</span>}
                    </span>
                    <span className="file-actions">
                      {f.status === "uploading" && <span className="chip chip-wait">Mengunggah…</span>}
                      {f.status === "done" && <span className="chip chip-done">Tersimpan di IPFS, dipin</span>}
                      {f.status === "failed" && <span className="chip chip-red">Unggah gagal</span>}
                      {f.status === "failed" && f.file.size <= MAX_FILE_BYTES && ready && (
                        <button type="button" className="link" onClick={() => upload(f)} disabled={busy}>
                          Coba lagi
                        </button>
                      )}
                      {f.status !== "uploading" && (
                        <button
                          type="button"
                          className="link muted-link"
                          onClick={() => setFiles((list) => list.filter((x) => x.id !== f.id))}
                          disabled={busy}
                        >
                          Hapus
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="panel-body stack-sm" style={files.length ? { borderTop: "1px solid var(--rule)" } : undefined}>
              <p className={`small ${anyFailed ? "" : "muted"}`}>{filesNote}</p>
              {errors.files && <p className="field-error">{errors.files}</p>}
              <div>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPTED_TYPES}
                  multiple
                  hidden
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => inputRef.current?.click()}
                  disabled={!ready || busy || files.length >= MAX_FILES}
                >
                  Pilih berkas
                </button>
                <span className="small muted" style={{ marginLeft: 12 }}>
                  JPG, PNG, WEBP, atau PDF, maksimal {formatBytes(MAX_FILE_BYTES)} per berkas.
                </span>
              </div>
            </div>
          </section>

          <div className="form-actions">
            {busy ? (
              <span className="btn btn-busy" aria-disabled="true">
                {phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
              </span>
            ) : (
              <button type="submit" className={`btn ${blocked ? "btn-busy" : ""}`}>
                Catat ke blockchain
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => navigate("/app/batch")} disabled={busy}>
              Batal
            </button>
          </div>
        </form>

        <div className="stack-side">
          <section className="panel">
            <div className="panel-head">
              <h2 className="h2">Yang masuk ke blockchain</h2>
            </div>
            <ul className="kv-table kv-compact">
              <li>
                <span className="k">ID batch</span>
                <span>Dibuat otomatis</span>
              </li>
              <li>
                <span className="k">Pemilik awal</span>
                <span className="mono">{shortAddress(account)}</span>
              </li>
              <li>
                <span className="k">Tahap</span>
                <span>Produsen</span>
              </li>
              <li>
                <span className="k">Alamat berkas (CID)</span>
                <span>{done.length} berkas</span>
              </li>
            </ul>
          </section>
          <Notice title="Sertifikat tidak diverifikasi sistem.">
            Konsumen akan melihat berkasnya, bukan jaminan kebenarannya.
          </Notice>
        </div>
      </div>
    </>
  );
}

function Field({ id, label, error, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
