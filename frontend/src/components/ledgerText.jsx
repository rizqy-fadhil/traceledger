import { isLate } from "./dashboard.jsx";
import { batchLabel, shortAddress } from "../lib/format.js";
import { Status, roleLabel } from "../lib/roles.js";

/** Chip status untuk batch yang dipegang pelaku. */
export function OwnedStatusChip({ product, actors }) {
  if (product.status === Status.Delivered) return <span className="chip chip-muted">Sampai di toko</span>;
  if (product.status === Status.Pending) {
    const to = actors[product.pending.to];
    if (to && !to.isActive) return <span className="chip chip-red">Penerima dicabut</span>;
    if (isLate(product.pending.deadline)) return <span className="chip chip-red">Lewat batas</span>;
    return <span className="chip chip-wait">Menunggu {roleLabel(to?.role)}</span>;
  }
  return <span className="chip">Belum diajukan</span>;
}

export function ownedStatusKey(product) {
  if (product.status === Status.Delivered) return "delivered";
  if (product.status === Status.Pending) return isLate(product.pending.deadline) ? "late" : "waiting";
  return "owned";
}

const nameOf = (actors, address) => actors[address]?.name ?? shortAddress(address);

/** Kalimat aktivitas dari sudut pandang pelaku yang sedang masuk. */
export function activitySentence(e, actors) {
  const label = batchLabel(e.productId);
  const other = e.direction === "out" ? nameOf(actors, e.to) : nameOf(actors, e.from);
  switch (`${e.kind}:${e.direction}`) {
    case "initiated:out":
      return `Anda mengajukan ${label} ke ${other}.`;
    case "initiated:in":
      return `${other} mengajukan ${label} ke Anda.`;
    case "accepted:out":
      return `${other} menerima ${label} dari Anda${e.late ? ", terlambat" : ""}.`;
    case "accepted:in":
      return `Anda menerima ${label} dari ${other}${e.late ? ", terlambat" : ""}.`;
    case "rejected:out":
      return `${other} menolak ${label} dari Anda.`;
    case "rejected:in":
      return `Anda menolak ${label} dari ${other}.`;
    case "cancelled:out":
      return `Anda membatalkan pengajuan ${label} ke ${other}.`;
    case "cancelled:in":
      return `${other} membatalkan pengajuan ${label} ke Anda.`;
    default:
      return `${label}: ${e.kind}`;
  }
}

/** Chip status untuk baris riwayat serah terima yang sudah selesai. */
export function HistoryStatusChip({ event }) {
  if (event.kind === "rejected") return <span className="chip chip-red">Ditolak</span>;
  if (event.kind === "cancelled") return <span className="chip chip-muted">Dibatalkan</span>;
  if (event.late) return <span className="chip chip-red">Lewat batas</span>;
  return <span className="chip chip-done">Diterima</span>;
}

export function historyStatusKey(event) {
  if (event.kind === "rejected") return "rejected";
  if (event.kind === "cancelled") return "cancelled";
  return event.late ? "late" : "accepted";
}
