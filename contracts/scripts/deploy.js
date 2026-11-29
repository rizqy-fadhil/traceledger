// Deploy TraceLedger lalu simpan alamat + ABI ke deployments/<network>.json
// supaya frontend bisa membacanya.
//
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network amoy
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const ADMIN_NAME = process.env.ADMIN_NAME || "Admin jaringan";
const DEADLINE_DAYS = Number(process.env.TRANSFER_DEADLINE_DAYS || 3);

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  if (!deployer) {
    throw new Error("Tidak ada akun deployer. Isi DEPLOYER_PRIVATE_KEY di contracts/.env");
  }
  const network = hre.network.name;
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`Jaringan : ${network} (chainId ${hre.network.config.chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  console.log(`Saldo    : ${hre.ethers.formatEther(balance)} ${network === "amoy" ? "POL" : "ETH"}`);

  const TraceLedger = await hre.ethers.getContractFactory("TraceLedger");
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

  if (network === "amoy") {
    console.log("\nVerifikasi kode di block explorer (setelah beberapa blok):");
    console.log(`  npx hardhat verify --network amoy ${address} "${ADMIN_NAME}" ${DEADLINE_DAYS}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
