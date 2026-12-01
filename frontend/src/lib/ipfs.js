import { IPFS_GATEWAY, PINATA_JWT } from "../config.js";

// Format CID yang dicatat di kontrak:
//   "<cid>?filename=<nama>"  unggahan lewat Pinata v3 (satu berkas per CID; gateway memakai ?filename=)
//   "<cid>/<nama>"           unggahan yang dibungkus folder
//   "<cid>"                  tanpa nama berkas

export function parseFileCid(entry, index = 0) {
  const raw = String(entry);
  let cid = raw;
  let name = "";
  const q = raw.indexOf("?filename=");
  if (q >= 0) {
    cid = raw.slice(0, q);
    name = safeDecode(raw.slice(q + "?filename=".length));
  } else if (raw.includes("/")) {
    const [head, ...rest] = raw.split("/");
    cid = head;
    name = safeDecode(rest.join("/"));
  }
  if (!name) name = `Berkas ${index + 1}`;
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const kind = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext) ? "image" : ext === "pdf" ? "pdf" : "other";
  return { entry: raw, cid, name, kind, url: `${IPFS_GATEWAY}${raw}` };
}

/** Bentuk entri yang dicatat ke kontrak dari hasil unggah. */
export function fileEntry(cid, name) {
  return `${cid}?filename=${encodeURIComponent(name)}`;
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Ukuran berkas dari header gateway. Mengembalikan null bila gateway tidak menjawab. */
export async function fetchFileSize(url, signal) {
  try {
    const res = await fetch(url, { method: "HEAD", signal });
    const len = res.headers.get("content-length");
    return res.ok && len ? Number(len) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Unggah ke Pinata (versi demo: JWT dibaca dari variabel VITE_, jadi ikut terkirim ke browser)
// ---------------------------------------------------------------------------

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_TYPES = ".jpg,.jpeg,.png,.webp,.pdf";

export function pinataConfigured() {
  return Boolean(PINATA_JWT);
}

export class UploadError extends Error {}

/**
 * Unggah satu berkas ke jaringan IPFS publik lewat Pinata. Berkas yang diunggah otomatis disematkan (pin).
 * Mengembalikan CID.
 */
export async function uploadToPinata(file, { signal } = {}) {
  if (!PINATA_JWT) throw new UploadError("JWT Pinata belum diatur di frontend/.env.local (VITE_PINATA_JWT).");
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("network", "public");
  form.append("name", file.name);

  let res;
  try {
    res = await fetch("https://uploads.pinata.cloud/v3/files", {
      method: "POST",
      headers: { Authorization: `Bearer ${PINATA_JWT}` },
      body: form,
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new UploadError("Layanan IPFS tidak terjangkau. Periksa koneksi internet lalu coba lagi.");
  }
  if (res.status === 401 || res.status === 403) {
    throw new UploadError("JWT Pinata ditolak. Pastikan key masih aktif dan punya izin Files: Write.");
  }
  if (res.status === 413) throw new UploadError("Berkas terlalu besar untuk diunggah.");
  if (!res.ok) throw new UploadError(`Pinata menolak unggahan (kode ${res.status}). Coba lagi.`);

  const json = await res.json().catch(() => null);
  const cid = json?.data?.cid;
  if (!cid) throw new UploadError("Pinata tidak mengembalikan CID. Coba lagi.");
  return cid;
}
