// Pengiriman transaksi dan penerjemahan galat kontrak ke bahasa pengguna.

const REVERT_MESSAGES = {
  NotActiveActor: "Alamat Anda tidak aktif sebagai pelaku.",
  WrongRole: "Peran Anda tidak boleh menjalankan tindakan ini.",
  ProductNotFound: "Batch tidak ditemukan.",
  NotOwner: "Anda bukan pemilik sah batch ini.",
  TransferAlreadyPending: "Batch ini sedang menunggu keputusan penerima lain.",
  ReceiverNotActive: "Penerima belum terdaftar atau perannya sudah dicabut.",
  InvalidTransition: "Penerima yang dipilih tidak sesuai urutan tahap.",
  NoPendingTransfer: "Serah terima ini sudah tidak menunggu keputusan. Mungkin sudah diputuskan.",
  NotPendingReceiver: "Serah terima ini tidak ditujukan ke alamat Anda.",
  ReceiverStillActive: "Penerima masih aktif, jadi pengajuan belum bisa dibatalkan.",
  NotAdmin: "Hanya admin yang boleh menjalankan tindakan ini.",
  InvalidDeadline: "Batas waktu harus bilangan bulat 1 sampai 30 hari.",
  ActorAlreadyRegistered: "Alamat ini sudah pernah didaftarkan.",
  InvalidRole: "Peran tidak valid.",
  ZeroAddress: "Alamat dompet tidak valid.",
  EmptyField: "Ada data wajib yang masih kosong.",
  InvalidFileCount: "Jumlah berkas harus 1 sampai 10.",
  CannotRevokeAdmin: "Peran admin tidak bisa dicabut.",
};

/** true bila pengguna menolak tanda tangan di MetaMask. */
export function isUserRejection(error) {
  return (
    error?.code === "ACTION_REJECTED" ||
    error?.code === 4001 ||
    error?.info?.error?.code === 4001 ||
    error?.error?.code === 4001
  );
}

/** Pesan yang bisa dibaca pengguna untuk galat transaksi. */
export function describeTxError(error, contract) {
  if (isUserRejection(error)) return "Anda menolak permintaan tanda tangan di MetaMask.";

  let name = error?.revert?.name;
  if (!name && contract) {
    const data = error?.data ?? error?.info?.error?.data ?? error?.error?.data;
    try {
      name = data ? contract.interface.parseError(typeof data === "string" ? data : data.data)?.name : undefined;
    } catch {
      /* data galat bukan dari kontrak ini */
    }
  }
  if (name && REVERT_MESSAGES[name]) return REVERT_MESSAGES[name];
  if (error?.code === "INSUFFICIENT_FUNDS") return "Saldo dompet tidak cukup untuk membayar biaya gas.";
  if (error?.code === "NETWORK_ERROR" || error?.code === "TIMEOUT") return "Jaringan tidak terjangkau. Coba lagi.";
  return "Transaksi gagal diproses. Coba lagi.";
}

/**
 * Kirim transaksi dan laporkan tahapannya:
 *   onSigning()          jendela MetaMask terbuka
 *   onSubmitted(hash)    transaksi terkirim, menunggu blok
 * Mengembalikan receipt setelah transaksi masuk blok.
 */
export async function sendTx(send, { onSigning, onSubmitted } = {}) {
  onSigning?.();
  const tx = await send();
  onSubmitted?.(tx.hash);
  const receipt = await tx.wait();
  return receipt;
}
