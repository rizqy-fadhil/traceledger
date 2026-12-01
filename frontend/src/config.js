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
    rpcUrl: "https://polygon-amoy-bor-rpc.publicnode.com",
    explorer: "https://amoy.polygonscan.com",
    explorerName: "Polygonscan Amoy",
    nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
    isSample: false,
  },
  sepolia: {
    key: "sepolia",
    chainId: 11155111,
    name: "Ethereum Sepolia",
    badge: "Sepolia, chain 11155111",
    publicLabel: "Jaringan uji Ethereum Sepolia",
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
    explorerName: "Etherscan Sepolia",
    nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    isSample: false,
  },
};

const env = import.meta.env;
const base = NETWORKS[env.VITE_NETWORK] ?? NETWORKS.localhost;

/**
 * Node Hardhat lokal dibaca di host yang sama dengan halaman: laptop yang membuka localhost:5173 memakai
 * localhost:8545, HP yang membuka 192.168.x.x:5173 memakai 192.168.x.x:8545 (mode demo LAN).
 */
function defaultRpcUrl(network) {
  if (network.key === "localhost" && typeof window !== "undefined" && window.location.hostname) {
    return `http://${window.location.hostname}:8545`;
  }
  return network.rpcUrl;
}

export const NETWORK = {
  ...base,
  rpcUrl: env.VITE_RPC_URL || defaultRpcUrl(base),
};

export const CONTRACT_ADDRESS = env.VITE_CONTRACT_ADDRESS || "";
export const DEPLOY_BLOCK = Number(env.VITE_DEPLOY_BLOCK || 0);
export const IPFS_GATEWAY = (env.VITE_IPFS_GATEWAY || "https://ipfs.io/ipfs/").replace(/\/?$/, "/");
// Versi demo lokal: JWT dibaca di browser. Jangan dipakai untuk situs publik.
export const PINATA_JWT = env.VITE_PINATA_JWT || "";

// Alamat situs yang dipakai di QR Code. Default: alamat yang sedang dibuka.
export const PUBLIC_URL = (env.VITE_PUBLIC_URL || (typeof window !== "undefined" ? window.location.origin : "")).replace(
  /\/$/,
  ""
);

export function verifyUrl(productId) {
  return `${PUBLIC_URL}/p/${productId}`;
}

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
