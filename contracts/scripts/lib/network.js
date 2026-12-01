// Utilitas jaringan bersama untuk skrip deploy, register, dan fund.

// Jaringan publik yang hasil deploy-nya dipakai build produksi frontend
const PUBLIC_NETWORKS = ["amoy", "sepolia"];

const NATIVE_SYMBOL = { amoy: "POL" };

function nativeSymbol(network) {
  return NATIVE_SYMBOL[network] ?? "ETH";
}

/**
 * Pastikan RPC benar-benar terhubung ke chainId yang tertulis di hardhat.config.js.
 * Dipanggil sebelum transaksi apa pun supaya salah RPC (misalnya mainnet) langsung berhenti.
 */
async function assertExpectedChain(hre) {
  const expected = hre.network.config.chainId;
  const actual = Number(await hre.network.provider.send("eth_chainId"));
  if (expected !== undefined && actual !== expected) {
    throw new Error(
      `RPC jaringan "${hre.network.name}" mengembalikan chainId ${actual}, padahal seharusnya ${expected}. Dihentikan.`
    );
  }
  return actual;
}

module.exports = { PUBLIC_NETWORKS, nativeSymbol, assertExpectedChain };
