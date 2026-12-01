// Isi kontrak di jaringan lokal dengan data contoh yang sama dengan prototipe Figma.
// Jalankan setelah deploy:
//   npx hardhat run scripts/seed.js --network localhost
//
// Akun yang dipakai:
// - Bila contracts/actors.local.json ada (mode demo): alamat MetaMask di file itu, dipinjam lewat
//   impersonation dan diisi 100 ETH, jadi tidak perlu impor private key.
// - Bila tidak ada: akun Hardhat #0 Admin, #1 Produsen, #2 Pengolah, #3 Distributor, #4 Toko.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { assertLocalChain, impersonate, loadLocalActors } = require("./lib/local-actors");

const Role = { Producer: 2, Processor: 3, Distributor: 4, Retailer: 5 };
// CID contoh (bukan berkas sungguhan). Formatnya sama dengan hasil unggah frontend:
// "<cid>?filename=<nama-berkas>", sehingga nama berkas ikut tercatat.
const SAMPLE_CIDS = [
  "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi?filename=foto-panen.jpg",
  "bafybeibkf7r4x2kvkxpzq7mfhs3nhjpkumpo7jxzm2wq3ynhehbxlttpqy?filename=sertifikat.pdf",
];

async function main() {
  if (hre.network.name === "amoy") throw new Error("Seed hanya untuk jaringan lokal.");
  await assertLocalChain(hre);
  const file = path.join(__dirname, "..", "deployments", `${hre.network.name}.json`);
  const { address } = JSON.parse(fs.readFileSync(file, "utf8"));

  const local = loadLocalActors(hre.ethers);
  let admin, producer, processor, distributor, retailer;
  let names = ["Kebun Contoh 01", "Pengolahan Contoh", "Distributor Contoh", "Toko Contoh"];
  if (local) {
    console.log(`Mode demo: alamat dari ${path.basename(local.file)}`);
    const r = local.byRole;
    admin = await impersonate(hre, local.admin);
    [producer, processor, distributor, retailer] = await Promise.all(
      [r.Producer, r.Processor, r.Distributor, r.Retailer].map((a) => impersonate(hre, a.address))
    );
    names = [r.Producer.name, r.Processor.name, r.Distributor.name, r.Retailer.name];
  } else {
    [admin, producer, processor, distributor, retailer] = await hre.ethers.getSigners();
  }

  const tl = await hre.ethers.getContractAt("TraceLedger", address, admin);
  const contractAdmin = await tl.admin();
  if (contractAdmin !== admin.address) {
    throw new Error(
      `Admin kontrak ${contractAdmin} berbeda dengan ${admin.address}. Jalankan deploy:local lagi (atau npm run demo:reset).`
    );
  }

  const actors = [
    [producer, names[0], Role.Producer],
    [processor, names[1], Role.Processor],
    [distributor, names[2], Role.Distributor],
    [retailer, names[3], Role.Retailer],
  ];
  for (const [signer, name, role] of actors) {
    await (await tl.registerActor(signer.address, name, role)).wait();
    console.log(`Pelaku terdaftar: ${name} ${signer.address}`);
  }

  const harvest = Math.floor(new Date("2026-08-14").getTime() / 1000);
  const p = tl.connect(producer);

  // Batch 1: perjalanan lengkap sampai Toko
  await (await p.createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 100, harvest, SAMPLE_CIDS)).wait();
  await (await p.initiateTransfer(1, processor.address, "Kondisi baik")).wait();
  await (await tl.connect(processor).acceptTransfer(1)).wait();
  await (await tl.connect(processor).initiateTransfer(1, distributor.address, "")).wait();
  await (await tl.connect(distributor).acceptTransfer(1)).wait();
  await (await tl.connect(distributor).initiateTransfer(1, retailer.address, "")).wait();
  await (await tl.connect(retailer).acceptTransfer(1)).wait();
  console.log("Batch 1: Produsen -> Pengolah -> Distributor -> Toko (selesai)");

  // Batch 2: menunggu keputusan Pengolah
  await (await p.createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 95, harvest, SAMPLE_CIDS)).wait();
  await (await p.initiateTransfer(2, processor.address, "Panen pagi, kadar air 12%")).wait();
  console.log("Batch 2: diajukan ke Pengolah, menunggu keputusan");

  // Batch 3: baru terdaftar, belum diajukan
  await (await p.createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 120, harvest, SAMPLE_CIDS)).wait();
  console.log("Batch 3: terdaftar, belum diajukan");

  // Batch 4: sudah di Pengolah, diajukan ke Distributor (tab Keluar Pengolah)
  await (await p.createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 100, harvest, SAMPLE_CIDS)).wait();
  await (await p.initiateTransfer(4, processor.address, "")).wait();
  await (await tl.connect(processor).acceptTransfer(4)).wait();
  await (await tl.connect(processor).initiateTransfer(4, distributor.address, "Sudah disortir")).wait();
  console.log("Batch 4: di Pengolah, diajukan ke Distributor");

  // Batch 5: di Pengolah, belum diajukan (bisa dicoba di form Ajukan serah terima)
  await (await p.createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 110, harvest, SAMPLE_CIDS)).wait();
  await (await p.initiateTransfer(5, processor.address, "")).wait();
  await (await tl.connect(processor).acceptTransfer(5)).wait();
  console.log("Batch 5: di Pengolah, belum diajukan");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
