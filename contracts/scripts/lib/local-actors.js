// Mode demo lokal: pakai alamat MetaMask sendiri sebagai Admin dan pelaku, tanpa impor private key.
// Node Hardhat lokal bisa "meminjam" alamat apa pun lewat hardhat_impersonateAccount, jadi transaksi
// seed dikirim atas nama alamat itu. Semua fungsi di sini hanya boleh jalan di chain 31337.
const fs = require("fs");
const path = require("path");

const LOCAL_CHAIN_ID = 31337;
const LOCAL_NETWORKS = ["localhost", "hardhat"];
const ROLES = ["Producer", "Processor", "Distributor", "Retailer"];
const DEMO_BALANCE = 100n * 10n ** 18n; // 100 ETH

/** Path file alamat demo. ACTORS_LOCAL_FILE bisa dipakai untuk menunjuk file lain. */
function localActorsPath() {
  return process.env.ACTORS_LOCAL_FILE
    ? path.resolve(process.env.ACTORS_LOCAL_FILE)
    : path.join(__dirname, "..", "..", "actors.local.json");
}

/**
 * Baca contracts/actors.local.json. Mengembalikan null bila file tidak ada.
 * Format: { "admin": "0x...", "actors": [{ "address", "name", "role" }] }, satu pelaku untuk tiap peran.
 */
function loadLocalActors(ethers) {
  const file = localActorsPath();
  if (!fs.existsSync(file)) return null;
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const where = path.basename(file);

  if (!raw || !ethers.isAddress(raw.admin)) throw new Error(`${where}: "admin" harus alamat yang valid.`);
  const admin = ethers.getAddress(raw.admin);
  if (!Array.isArray(raw.actors)) throw new Error(`${where}: "actors" harus berupa array.`);

  const seen = new Set([admin]);
  const byRole = {};
  for (const [i, a] of raw.actors.entries()) {
    const at = `${where} actors[${i}]`;
    if (!a || !ethers.isAddress(a.address)) throw new Error(`${at}: alamat tidak valid.`);
    const address = ethers.getAddress(a.address);
    if (seen.has(address)) throw new Error(`${at}: alamat ${address} dipakai lebih dari sekali (termasuk admin).`);
    seen.add(address);
    const name = typeof a.name === "string" ? a.name.trim() : "";
    if (!name) throw new Error(`${at}: nama kosong.`);
    if (!ROLES.includes(a.role)) throw new Error(`${at}: role harus salah satu dari ${ROLES.join(", ")}.`);
    if (byRole[a.role]) throw new Error(`${at}: role ${a.role} muncul lebih dari sekali.`);
    byRole[a.role] = { address, name };
  }
  const missing = ROLES.filter((r) => !byRole[r]);
  if (missing.length) throw new Error(`${where}: belum ada pelaku untuk role ${missing.join(", ")}.`);
  return { file, admin, byRole };
}

/** Hentikan skrip bila bukan node Hardhat lokal (chain 31337). */
async function assertLocalChain(hre) {
  const chainId = Number(await hre.network.provider.send("eth_chainId"));
  if (!LOCAL_NETWORKS.includes(hre.network.name) || chainId !== LOCAL_CHAIN_ID) {
    throw new Error(
      `Impersonation hanya untuk node Hardhat lokal (chain ${LOCAL_CHAIN_ID}). Jaringan sekarang: ${hre.network.name}, chain ${chainId}.`
    );
  }
}

/** Pinjam alamat di node lokal dan isi saldonya 100 ETH. Mengembalikan signer untuk alamat itu. */
async function impersonate(hre, address) {
  await assertLocalChain(hre);
  await hre.network.provider.send("hardhat_impersonateAccount", [address]);
  await hre.network.provider.send("hardhat_setBalance", [address, "0x" + DEMO_BALANCE.toString(16)]);
  return hre.ethers.getSigner(address);
}

module.exports = { loadLocalActors, assertLocalChain, impersonate, localActorsPath, LOCAL_NETWORKS };
