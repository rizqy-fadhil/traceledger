// Isi saldo gas pelaku dari dompet deployer.
//
//   npx hardhat run scripts/fund-actors.js --network sepolia
//
// Membaca contracts/actors.<network>.json (atau ACTORS_FILE). Tiap pelaku yang saldonya di bawah
// MIN_BALANCE dikirimi TOP_UP. Deployer selalu disisakan minimal RESERVE. Rencana (jumlah transaksi
// dan total) ditampilkan dulu sebelum mengirim. Aman dijalankan ulang.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { nativeSymbol, assertExpectedChain } = require("./lib/network");

const { parseEther, formatEther } = hre.ethers;
const TOP_UP = parseEther(process.env.FUND_TOP_UP || "0.005");
const MIN_BALANCE = parseEther(process.env.FUND_MIN_BALANCE || "0.003");
const RESERVE = parseEther(process.env.FUND_RESERVE || "0.01");
// Perkiraan biaya gas transfer biasa, dipakai untuk memastikan cadangan deployer tetap aman
const TRANSFER_GAS = 21000n;

async function main() {
  const network = hre.network.name;
  const symbol = nativeSymbol(network);
  const chainId = await assertExpectedChain(hre);

  const file = process.env.ACTORS_FILE
    ? path.resolve(process.env.ACTORS_FILE)
    : path.join(__dirname, "..", `actors.${network}.json`);
  if (!fs.existsSync(file)) throw new Error(`File ${path.relative(process.cwd(), file)} tidak ada.`);
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(list) || list.length === 0) throw new Error("Isi file pelaku harus array yang tidak kosong.");
  const actors = list.map((a, i) => {
    if (!a || !hre.ethers.isAddress(a.address)) throw new Error(`Baris ${i + 1}: alamat tidak valid.`);
    return { address: hre.ethers.getAddress(a.address), name: a.name ?? "" };
  });

  const [deployer] = await hre.ethers.getSigners();
  if (!deployer) throw new Error("Tidak ada akun deployer. Isi DEPLOYER_PRIVATE_KEY di contracts/.env");
  const provider = hre.ethers.provider;

  console.log(`Jaringan : ${network} (chainId ${chainId})`);
  console.log(`Deployer : ${deployer.address}`);
  const deployerBalance = await provider.getBalance(deployer.address);
  console.log(`Saldo    : ${formatEther(deployerBalance)} ${symbol}\n`);

  const plan = [];
  for (const a of actors) {
    const balance = await provider.getBalance(a.address);
    const needs = balance < MIN_BALANCE;
    console.log(
      `${needs ? "Isi    " : "Cukup  "} ${a.address}  ${a.name.padEnd(20)} saldo ${formatEther(balance)} ${symbol}`
    );
    if (needs) plan.push(a);
  }

  if (plan.length === 0) {
    console.log("\nSemua pelaku sudah punya saldo cukup. Tidak ada transaksi.");
    return;
  }

  const fee = await provider.getFeeData();
  const gasPrice = fee.maxFeePerGas ?? fee.gasPrice ?? 0n;
  const total = TOP_UP * BigInt(plan.length);
  const gasCost = gasPrice * TRANSFER_GAS * BigInt(plan.length);
  console.log(
    `\nRencana: ${plan.length} transaksi x ${formatEther(TOP_UP)} = ${formatEther(total)} ${symbol}` +
      ` (+ perkiraan gas maks ${formatEther(gasCost)} ${symbol})`
  );
  const remaining = deployerBalance - total - gasCost;
  if (remaining < RESERVE) {
    throw new Error(
      `Saldo deployer akan tersisa ${formatEther(remaining)} ${symbol}, di bawah cadangan ${formatEther(RESERVE)}. Dibatalkan.`
    );
  }
  console.log(`Sisa deployer setelah kirim: sekitar ${formatEther(remaining)} ${symbol} (cadangan minimal ${formatEther(RESERVE)})\n`);

  for (const a of plan) {
    const tx = await deployer.sendTransaction({ to: a.address, value: TOP_UP });
    console.log(`Kirim ${formatEther(TOP_UP)} ${symbol} ke ${a.address}  tx ${tx.hash}`);
    const receipt = await tx.wait();
    console.log(`      masuk blok ${receipt.blockNumber}`);
  }

  console.log("\nSaldo akhir:");
  for (const a of actors) {
    console.log(`  ${a.address}  ${a.name.padEnd(20)} ${formatEther(await provider.getBalance(a.address))} ${symbol}`);
  }
  console.log(`  ${deployer.address}  ${"(deployer)".padEnd(20)} ${formatEther(await provider.getBalance(deployer.address))} ${symbol}`);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exitCode = 1;
});
