import { Contract, JsonRpcProvider } from "ethers";
import abi from "../contracts/TraceLedger.abi.json";
import { CONTRACT_ADDRESS, DEPLOY_BLOCK, NETWORK } from "../config.js";
import { Role } from "./roles.js";

let readProvider;
let readContract;

/** Koneksi read-only lewat RPC. Konsumen tidak butuh dompet. */
export function getReadContract() {
  if (!CONTRACT_ADDRESS) throw new ConfigError("Alamat kontrak belum diatur (VITE_CONTRACT_ADDRESS).");
  if (!readContract) {
    readProvider = new JsonRpcProvider(NETWORK.rpcUrl, NETWORK.chainId, { staticNetwork: true });
    readContract = new Contract(CONTRACT_ADDRESS, abi, readProvider);
  }
  return readContract;
}

/** Kontrak yang ditandatangani dompet pengguna, untuk fungsi tulis. */
export function getWriteContract(signer) {
  return new Contract(CONTRACT_ADDRESS, abi, signer);
}

export class ConfigError extends Error {}

// ---------------------------------------------------------------------------
// Jam rantai: "lewat batas" dinilai kontrak dengan waktu blok, bukan jam komputer pengguna
// ---------------------------------------------------------------------------

let lastBlockTime = 0;
let syncedAt = 0;

function syncChainClock(blockTimestamp) {
  lastBlockTime = blockTimestamp;
  syncedAt = Date.now();
}

/** Perkiraan waktu blok berikutnya (detik). Sama dengan jam komputer kecuali waktu jaringan lebih maju. */
export function chainNow() {
  const wall = Date.now() / 1000;
  if (!syncedAt) return wall;
  return Math.max(wall, lastBlockTime + (Date.now() - syncedAt) / 1000);
}

// ---------------------------------------------------------------------------
// Konversi hasil ethers (Result + BigInt) ke objek biasa
// ---------------------------------------------------------------------------

function toActor(address, a, score) {
  return {
    address,
    name: a.name,
    role: Number(a.role),
    isActive: a.isActive,
    registeredAt: Number(a.registeredAt),
    accepted: Number(a.accepted),
    rejected: Number(a.rejected),
    late: Number(a.late),
    hasHistory: score[0],
    score: Number(score[1]),
  };
}

function toProduct(p) {
  return {
    id: Number(p.id),
    name: p.name,
    origin: p.origin,
    weightKg: Number(p.weightKg),
    harvestDate: Number(p.harvestDate),
    fileCids: [...p.fileCids],
    producer: p.producer,
    currentOwner: p.currentOwner,
    createdAt: Number(p.createdAt),
    createdBlock: Number(p.createdBlock),
    status: Number(p.status),
  };
}

// ---------------------------------------------------------------------------
// Pembacaan data
// ---------------------------------------------------------------------------

export async function loadActor(address) {
  const c = getReadContract();
  const [a, score] = await Promise.all([c.getActor(address), c.getTrustScore(address)]);
  return toActor(address, a, score);
}

/**
 * Data lengkap satu batch untuk halaman verifikasi.
 * Mengembalikan { notFound: true } bila ID tidak tercatat.
 * Melempar error bila jaringan tidak terjangkau.
 */
export async function loadProductRecord(id) {
  const c = getReadContract();
  const count = Number(await c.productCount());
  if (!id || id > count) return { notFound: true };

  const [p, history, deadlineDays] = await Promise.all([
    c.getProduct(id),
    c.getTransferHistory(id),
    c.transferDeadlineDays(),
  ]);
  const product = toProduct(p);

  const addresses = [...new Set([product.producer, ...history.map((h) => h.to)])];
  const actorList = await Promise.all(addresses.map(loadActor));
  const actors = Object.fromEntries(actorList.map((a) => [a.address, a]));

  // Tahap 1 = pendaftaran oleh produsen, tahap berikutnya = setiap serah terima yang diterima
  const steps = [
    {
      kind: "created",
      actor: actors[product.producer],
      role: Role.Producer,
      timestamp: product.createdAt,
      blockNumber: product.createdBlock,
    },
    ...history.map((h) => ({
      kind: "transfer",
      actor: actors[h.to],
      role: actors[h.to].role,
      from: h.from,
      timestamp: Number(h.acceptedAt),
      initiatedAt: Number(h.initiatedAt),
      blockNumber: Number(h.blockNumber),
      late: h.late,
    })),
  ];

  return { notFound: false, product, steps, actors, deadlineDays: Number(deadlineDays) };
}

/**
 * Semua pelaku dan semua batch beserta pengajuan yang menunggu, untuk dasbor pelaku.
 * Cukup untuk skala MVP (puluhan sampai ratusan batch); skala lebih besar sebaiknya memakai indeks event.
 */
export async function loadLedger() {
  const c = getReadContract();
  const [addresses, count, deadlineDays, latest] = await Promise.all([
    c.getActors(),
    c.productCount(),
    c.transferDeadlineDays(),
    readProvider.getBlock("latest"),
  ]);
  syncChainClock(Number(latest.timestamp));
  const actorList = await Promise.all(addresses.map(loadActor));
  const ids = Array.from({ length: Number(count) }, (_, i) => i + 1);
  const products = await Promise.all(
    ids.map(async (id) => {
      const [p, pt] = await Promise.all([c.getProduct(id), c.getPendingTransfer(id)]);
      const product = toProduct(p);
      product.pending =
        product.status === 1
          ? {
              to: pt.to,
              initiatedAt: Number(pt.initiatedAt),
              deadline: Number(pt.deadline),
              initiatedBlock: Number(pt.initiatedBlock),
            }
          : null;
      return product;
    })
  );
  return {
    actors: Object.fromEntries(actorList.map((a) => [a.address, a])),
    actorList,
    products,
    deadlineDays: Number(deadlineDays),
  };
}

/** Catatan pengirim pada pengajuan yang sedang menunggu (disimpan di event, bukan di storage). */
export async function loadTransferNote(productId, from, to, block) {
  const c = getReadContract();
  const logs = await c.queryFilter(c.filters.TransferInitiated(productId, from, to), block, block);
  return logs.at(-1)?.args?.note ?? "";
}

/** Hash transaksi tiap tahap, dicari dari event pada blok yang sudah diketahui. */
export async function loadStepTransactions(productId, steps) {
  const c = getReadContract();
  return Promise.all(
    steps.map(async (s) => {
      const filter =
        s.kind === "created"
          ? c.filters.ProductCreated(productId)
          : c.filters.ProductTransferred(productId, s.from, s.actor.address);
      const logs = await c.queryFilter(filter, s.blockNumber, s.blockNumber);
      return logs[0]?.transactionHash ?? null;
    })
  );
}

// ---------------------------------------------------------------------------
// Aktivitas pelaku dari event (dipakai Ringkasan dan Riwayat)
// ---------------------------------------------------------------------------

/**
 * queryFilter dengan pemecahan rentang otomatis: RPC publik (misalnya Sepolia atau Amoy)
 * menolak eth_getLogs untuk rentang blok yang terlalu besar.
 */
async function queryLogs(contract, filter, fromBlock, toBlock) {
  try {
    return await contract.queryFilter(filter, fromBlock, toBlock);
  } catch (error) {
    if (toBlock <= fromBlock) throw error;
    const mid = Math.floor((fromBlock + toBlock) / 2);
    const left = await queryLogs(contract, filter, fromBlock, mid);
    const right = await queryLogs(contract, filter, mid + 1, toBlock);
    return [...left, ...right];
  }
}

const blockTimes = new Map();
async function blockTimestamp(blockNumber) {
  if (!blockTimes.has(blockNumber)) {
    blockTimes.set(
      blockNumber,
      readProvider.getBlock(blockNumber).then((b) => Number(b.timestamp))
    );
  }
  return blockTimes.get(blockNumber);
}

/**
 * Semua kejadian serah terima yang melibatkan `account`, terbaru lebih dulu.
 * kind: "initiated" | "accepted" | "rejected" | "cancelled"
 * direction: "out" bila account pengirim, "in" bila account penerima.
 */
export async function loadActivity(account) {
  const c = getReadContract();
  const latest = await readProvider.getBlockNumber();
  const from = DEPLOY_BLOCK;
  const f = c.filters;
  const queries = [
    ["initiated", "out", f.TransferInitiated(null, account)],
    ["initiated", "in", f.TransferInitiated(null, null, account)],
    ["accepted", "out", f.TransferAccepted(null, account)],
    ["accepted", "in", f.TransferAccepted(null, null, account)],
    ["rejected", "out", f.TransferRejected(null, account)],
    ["rejected", "in", f.TransferRejected(null, null, account)],
    ["cancelled", "out", f.TransferCancelled(null, account)],
    ["cancelled", "in", f.TransferCancelled(null, null, account)],
  ];
  const groups = await Promise.all(
    queries.map(async ([kind, direction, filter]) => {
      const logs = await queryLogs(c, filter, from, latest);
      return logs.map((log) => ({
        kind,
        direction,
        productId: Number(log.args.productId),
        from: log.args.from,
        to: log.args.to,
        late: kind === "accepted" ? log.args.late : false,
        note: kind === "initiated" ? log.args.note : kind === "rejected" ? log.args.reason : "",
        blockNumber: log.blockNumber,
        logIndex: log.index,
        hash: log.transactionHash,
      }));
    })
  );
  // Pengiriman ke diri sendiri tidak mungkin (urutan tahap), jadi tidak ada duplikat in/out
  const events = groups.flat();
  await Promise.all(
    events.map(async (e) => {
      e.timestamp = await blockTimestamp(e.blockNumber);
    })
  );
  return events.sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex);
}
