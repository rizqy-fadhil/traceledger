// Konfigurasi jaringan dan kontrak. Nilai diambil dari variabel lingkungan Vite (.env.local / .env.production).

export const NETWORKS = {
  localhost: {
    key: "localhost",
    chainId: 31337,
    name: "Hardhat lokal",
    badge: "Hardhat lokal, chain 31337",
    publicLabel: "Jaringan lokal Hardhat",
    rpcUrl: "http://127.0.0.1:8545",
    explorer: null,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    isSample: true,
  },
  amoy: {
    key: "amoy",
    chainId: 80002,
    name: "Polygon Amoy",
    badge: "Polygon Amoy, chain 80002",
    publicLabel: "Jaringan uji Polygon Amoy",
    rpcUrl: "https://rpc-amoy.polygon.technology",
    explorer: "https://amoy.polygonscan.com",
    nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
    isSample: false,
  },
};

const env = import.meta.env;
const base = NETWORKS[env.VITE_NETWORK] ?? NETWORKS.localhost;

export const NETWORK = {
  ...base,
  rpcUrl: env.VITE_RPC_URL || base.rpcUrl,
};

export const CONTRACT_ADDRESS = env.VITE_CONTRACT_ADDRESS || "";
export const DEPLOY_BLOCK = Number(env.VITE_DEPLOY_BLOCK || 0);
export const IPFS_GATEWAY = (env.VITE_IPFS_GATEWAY || "https://ipfs.io/ipfs/").replace(/\/?$/, "/");

// Nama jaringan yang mungkin dipakai dompet, untuk pesan "jaringan salah"
const KNOWN_CHAINS = {
  1: "Ethereum Mainnet",
  10: "Optimism",
  56: "BNB Smart Chain",
  137: "Polygon PoS",
  8453: "Base",
  42161: "Arbitrum One",
  11155111: "Sepolia",
  80002: "Polygon Amoy",
  31337: "Hardhat lokal",
};

export function chainName(chainId) {
  return KNOWN_CHAINS[chainId] ?? `Chain ${chainId}`;
}

export function explorerTx(hash) {
  return NETWORK.explorer ? `${NETWORK.explorer}/tx/${hash}` : null;
}

export function explorerAddress(address) {
  return NETWORK.explorer ? `${NETWORK.explorer}/address/${address}` : null;
}
