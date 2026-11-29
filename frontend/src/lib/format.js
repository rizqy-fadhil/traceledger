// Format tampilan sesuai prototipe: "14 Agt 2026, 09.12", "14 Agustus 2026", "TL-0007", "0x8a3F…21cE"

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const pad = (n) => String(n).padStart(2, "0");
const toDate = (unixSeconds) => new Date(Number(unixSeconds) * 1000);

export function formatDateTime(unixSeconds) {
  const d = toDate(unixSeconds);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}.${pad(d.getMinutes())}`;
}

export function formatDateLong(unixSeconds) {
  const d = toDate(unixSeconds);
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatNumber(n) {
  return new Intl.NumberFormat("id-ID").format(Number(n));
}

/** ID batch on-chain (1, 2, ...) -> label "TL-0001" */
export function batchLabel(id) {
  return `TL-${String(id).padStart(4, "0")}`;
}

/** Menerima "7", "0007", "TL-0007", "tl-7" -> 7. Mengembalikan null bila tidak valid. */
export function parseBatchId(raw) {
  const m = String(raw ?? "")
    .trim()
    .match(/^(?:tl-?)?0*(\d{1,9})$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

export function shortAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function shortHash(hash) {
  if (!hash) return "";
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

export function shortCid(cid) {
  if (!cid) return "";
  return cid.length > 18 ? `${cid.slice(0, 11)}…${cid.slice(-6)}` : cid;
}

export function formatBytes(bytes) {
  if (bytes == null) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** "30 Sep 2026" */
export function formatDateShort(unixSeconds) {
  const d = toDate(unixSeconds);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** "15.20" */
export function formatTime(unixSeconds) {
  const d = toDate(unixSeconds);
  return `${pad(d.getHours())}.${pad(d.getMinutes())}`;
}
