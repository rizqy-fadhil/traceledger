import { Status } from "../lib/roles.js";

/**
 * Batch yang sudah sampai di toko milik akun ini, lengkap dengan kapan diterima dan dari siapa.
 * `receivedAt` dan `from` diambil dari event TransferAccepted yang masuk ke akun ini; nilainya
 * null selama aktivitas belum selesai dibaca.
 */
export function retailerStock(ledger) {
  const accepted = new Map();
  // activity terurut terbaru lebih dulu, jadi event pertama per batch adalah penerimaan terakhir
  for (const e of ledger.activity ?? []) {
    if (e.kind === "accepted" && e.direction === "in" && !accepted.has(e.productId)) accepted.set(e.productId, e);
  }
  return ledger.owned
    .filter((p) => p.status === Status.Delivered)
    .map((p) => {
      const e = accepted.get(p.id);
      return { product: p, receivedAt: e?.timestamp ?? null, from: e?.from ?? null };
    });
}

/** Urutkan baris stok. Baris tanpa tanggal (aktivitas belum terbaca) ditaruh di akhir. */
export function sortStock(rows, order) {
  const byId = (a, b) => a.product.id - b.product.id;
  if (order === "id") return [...rows].sort(byId);
  const dir = order === "oldest" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (a.receivedAt == null || b.receivedAt == null) {
      return a.receivedAt == null && b.receivedAt == null ? byId(a, b) : a.receivedAt == null ? 1 : -1;
    }
    return dir * (a.receivedAt - b.receivedAt) || byId(a, b);
  });
}

/** Penjelasan mengapa Toko tidak punya skor (Ringkasan dan Serah terima Toko). */
export function RetailerScoreInfo({ title = "Tentang skor" }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2 className="h2">{title}</h2>
      </div>
      <div className="panel-body stack">
        <p className="small">Toko adalah tahap terakhir dan tidak mengajukan serah terima, jadi tidak punya skor.</p>
        <p className="small muted">
          Keputusan Anda dihitung ke skor Distributor: terima menambah Diterima, tolak menambah Ditolak, dan
          membiarkan lewat batas menambah Terlambat.
        </p>
      </div>
    </section>
  );
}
