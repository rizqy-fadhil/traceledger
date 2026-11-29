import { Contract, JsonRpcProvider } from "ethers";
import abi from "../contracts/TraceLedger.abi.json";
import { CONTRACT_ADDRESS, NETWORK } from "../config.js";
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
