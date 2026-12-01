// Daftarkan pelaku rantai pasok dari file JSON lewat dompet admin.
// Idempoten: alamat yang sudah terdaftar (role != None) dilewati, jadi aman dijalankan ulang.
//
//   npx hardhat run scripts/register-actors.js --network sepolia
//
// File yang dibaca sesuai hre.network.name: contracts/actors.<network>.json dan
// contracts/deployments/<network>.json (misalnya actors.sepolia.json), atau file pelaku lain
// lewat ACTORS_FILE. Format: lihat actors.example.json.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { assertExpectedChain } = require("./lib/network");

const Role = { Producer: 2, Processor: 3, Distributor: 4, Retailer: 5 };
const ROLE_LABEL = { 1: "Admin", 2: "Produsen", 3: "Pengolah", 4: "Distributor", 5: "Toko" };

function loadActors(file) {
  if (!fs.existsSync(file)) {
    throw new Error(`File ${path.relative(process.cwd(), file)} tidak ada. Salin actors.example.json lalu isi alamatnya.`);
  }
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(list) || list.length === 0) throw new Error("Isi file harus berupa array pelaku yang tidak kosong.");

  // Validasi semua baris dulu supaya tidak ada transaksi terkirim bila salah satu baris salah
  const seen = new Set();
  return list.map((a, i) => {
    const where = `Baris ${i + 1}`;
    if (!a || typeof a !== "object") throw new Error(`${where}: harus berupa objek.`);
    if (!hre.ethers.isAddress(a.address)) throw new Error(`${where}: alamat "${a.address}" tidak valid.`);
    const address = hre.ethers.getAddress(a.address);
    if (address === hre.ethers.ZeroAddress) throw new Error(`${where}: alamat nol tidak boleh dipakai.`);
    if (seen.has(address)) throw new Error(`${where}: alamat ${address} muncul lebih dari sekali.`);
    seen.add(address);
    const name = typeof a.name === "string" ? a.name.trim() : "";
    if (!name) throw new Error(`${where}: nama kosong.`);
    if (!(a.role in Role)) throw new Error(`${where}: role "${a.role}" harus Producer, Processor, Distributor, atau Retailer.`);
    return { address, name, role: Role[a.role] };
  });
}

async function main() {
  const network = hre.network.name;
  await assertExpectedChain(hre);
  const deployment = path.join(__dirname, "..", "deployments", `${network}.json`);
  if (!fs.existsSync(deployment)) throw new Error(`deployments/${network}.json tidak ada. Deploy kontrak dulu.`);
  const { address } = JSON.parse(fs.readFileSync(deployment, "utf8"));

  const file = process.env.ACTORS_FILE
    ? path.resolve(process.env.ACTORS_FILE)
    : path.join(__dirname, "..", `actors.${network}.json`);
  const actors = loadActors(file);

  const [signer] = await hre.ethers.getSigners();
  if (!signer) throw new Error("Tidak ada akun admin. Isi DEPLOYER_PRIVATE_KEY di contracts/.env");
  const tl = await hre.ethers.getContractAt("TraceLedger", address, signer);
  const admin = await tl.admin();
  if (admin.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Dompet ${signer.address} bukan admin kontrak (admin: ${admin}).`);
  }

  console.log(`Jaringan : ${network}`);
  console.log(`Kontrak  : ${address}`);
  console.log(`Admin    : ${signer.address}`);
  console.log(`File     : ${path.relative(process.cwd(), file)} (${actors.length} pelaku)\n`);

  const summary = [];
  for (const a of actors) {
    const existing = await tl.getActor(a.address);
    const current = Number(existing.role);
    if (current !== 0) {
      const note = current === a.role ? "" : ` (peran di file: ${ROLE_LABEL[a.role]})`;
      console.log(`Lewati   ${a.address}  sudah terdaftar sebagai ${ROLE_LABEL[current]} "${existing.name}"${note}`);
      summary.push({ ...a, status: "dilewati" });
      continue;
    }
    const tx = await tl.registerActor(a.address, a.name, a.role);
    console.log(`Kirim    ${a.address}  ${ROLE_LABEL[a.role]} "${a.name}"  tx ${tx.hash}`);
    const receipt = await tx.wait();
    console.log(`         masuk blok ${receipt.blockNumber}`);
    summary.push({ ...a, status: "didaftarkan" });
  }

  const added = summary.filter((s) => s.status === "didaftarkan").length;
  console.log(`\nRingkasan: ${added} didaftarkan, ${summary.length - added} dilewati.`);
  console.table(summary.map((s) => ({ alamat: s.address, nama: s.name, peran: ROLE_LABEL[s.role], status: s.status })));
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exitCode = 1;
});
