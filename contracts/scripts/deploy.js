// Deploy TraceLedger lalu simpan alamat + ABI ke deployments/<network>.json
// supaya frontend bisa membacanya.
//
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia
//   npx hardhat run scripts/deploy.js --network amoy
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { LOCAL_NETWORKS, impersonate, loadLocalActors } = require("./lib/local-actors");
const { PUBLIC_NETWORKS, nativeSymbol, assertExpectedChain } = require("./lib/network");

const ADMIN_NAME = process.env.ADMIN_NAME || "Admin jaringan";
const DEADLINE_DAYS = Number(process.env.TRANSFER_DEADLINE_DAYS || 3);

/**
 * Deployer = Admin kontrak. Di jaringan lokal, bila contracts/actors.local.json berisi "admin",
 * alamat itu dipinjam lewat impersonation supaya akun MetaMask sendiri menjadi Admin.
 */
async function getDeployer() {
  if (LOCAL_NETWORKS.includes(hre.network.name)) {
    const local = loadLocalActors(hre.ethers);
    if (local) {
      console.log(`Mode demo: Admin dari ${path.basename(local.file)}`);
      return impersonate(hre, local.admin);
    }
  }
  const [deployer] = await hre.ethers.getSigners();
  return deployer;
}

async function main() {
  const deployer = await getDeployer();
  if (!deployer) {
    throw new Error("Tidak ada akun deployer. Isi DEPLOYER_PRIVATE_KEY di contracts/.env");
  }
  const network = hre.network.name;
  const isPublic = PUBLIC_NETWORKS.includes(network);
  const chainId = await assertExpectedChain(hre);
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`Jaringan : ${network} (chainId ${chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  console.log(`Saldo    : ${hre.ethers.formatEther(balance)} ${nativeSymbol(network)}`);

  const TraceLedger = await hre.ethers.getContractFactory("TraceLedger", deployer);
  const tl = await TraceLedger.deploy(ADMIN_NAME, DEADLINE_DAYS);
  await tl.waitForDeployment();
  const address = await tl.getAddress();
  const receipt = await tl.deploymentTransaction().wait();
  console.log(`TraceLedger di-deploy ke ${address} (blok ${receipt.blockNumber})`);

  const artifact = await hre.artifacts.readArtifact("TraceLedger");
  const out = {
    network,
    chainId: hre.network.config.chainId,
    address,
    deployer: deployer.address,
    deployBlock: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${network}.json`), JSON.stringify(out, null, 2));
  console.log(`Disimpan ke deployments/${network}.json`);

  // Bagikan ABI dan alamat ke frontend
  const frontendDir = path.join(__dirname, "..", "..", "frontend");
  if (fs.existsSync(frontendDir)) {
    const abiDir = path.join(frontendDir, "src", "contracts");
    fs.mkdirSync(abiDir, { recursive: true });
    // Tulis ABI hanya bila isinya berubah. Akhir baris disamakan dulu supaya
    // checkout CRLF di Windows tidak memunculkan diff palsu setiap deploy.
    const abiPath = path.join(abiDir, "TraceLedger.abi.json");
    const abiJson = JSON.stringify(artifact.abi, null, 2) + "\n";
    const normalize = (s) => s.replace(/\r\n/g, "\n");
    const currentAbi = fs.existsSync(abiPath) ? fs.readFileSync(abiPath, "utf8") : null;
    if (currentAbi === null || normalize(currentAbi) !== abiJson) {
      fs.writeFileSync(abiPath, abiJson);
    }

    // localhost -> .env.local (tidak di-commit); sepolia/amoy -> .env.production (alamat kontrak publik, di-commit)
    const envFile = isPublic ? ".env.production" : ".env.local";
    // Hanya tiga nilai ini yang diperbarui; baris lain (misalnya VITE_PINATA_JWT) dibiarkan
    const updates = {
      VITE_NETWORK: isPublic ? network : "localhost",
      VITE_CONTRACT_ADDRESS: address,
      VITE_DEPLOY_BLOCK: String(receipt.blockNumber),
    };
    const envPath = path.join(frontendDir, envFile);
    const lines = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8").split(/\r?\n/) : [];
    const seen = new Set();
    const merged = lines.map((line) => {
      const key = line.split("=")[0].trim();
      if (key in updates) {
        seen.add(key);
        return `${key}=${updates[key]}`;
      }
      return line;
    });
    while (merged.length && merged[merged.length - 1].trim() === "") merged.pop();
    for (const [key, value] of Object.entries(updates)) if (!seen.has(key)) merged.push(`${key}=${value}`);
    fs.writeFileSync(envPath, merged.join("\n") + "\n");
    console.log(`ABI disalin ke frontend/src/contracts/, alamat ditulis ke frontend/${envFile}`);
  }

  if (isPublic) {
    console.log("\nVerifikasi kode di block explorer (setelah beberapa blok):");
    console.log(`  npx hardhat verify --network ${network} ${address} "${ADMIN_NAME}" ${DEADLINE_DAYS}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
