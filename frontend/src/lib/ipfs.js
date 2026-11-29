import { IPFS_GATEWAY } from "../config.js";

// CID dicatat sebagai "<cid>" atau "<cid>/<nama-berkas>" (unggahan dibungkus folder agar nama berkas ikut tercatat).

export function parseFileCid(entry, index) {
  const [cid, ...rest] = String(entry).split("/");
  const name = rest.length ? decodeURIComponent(rest.join("/")) : `Berkas ${index + 1}`;
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const kind = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext) ? "image" : ext === "pdf" ? "pdf" : "other";
  return { entry, cid, name, kind, url: `${IPFS_GATEWAY}${entry}` };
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
