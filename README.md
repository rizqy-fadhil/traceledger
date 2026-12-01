# TraceLedger

Sistem pelacakan rantai pasok kopi berbasis blockchain dan smart contract.
Proyek Inovasi Sistem Informasi dan Teknologi (ISIT), Kelompok 8, S1 Sistem Informasi Universitas Airlangga.

Setiap batch kopi dicatat dari **Produsen → Pengolah → Distributor → Toko**. Konsumen cukup memindai QR Code
di kemasan untuk melihat riwayatnya, tanpa akun dan tanpa dompet.

- Prototipe: [Figma](https://www.figma.com/design/vCanxnsyD6sq4Wk6EDAa51/Traceledger---ISIT-I1-KELOMPOK-08?node-id=2212-5073)
- Jaringan: Ethereum Sepolia (testnet), situs publik di Vercel
- Stack: Solidity + Hardhat, IPFS, React + Ethers.js

## Struktur

```
traceledger/
├── contracts/   # smart contract, unit test, skrip deploy (Hardhat)
├── frontend/    # aplikasi React + Ethers.js (Vite)
└── docs/        # dokumen pendukung (menyusul)
```

## Smart contract

Kode ada di [`contracts/contracts/TraceLedger.sol`](contracts/contracts/TraceLedger.sol), mengikuti Bab III laporan.

| Fungsi | Siapa | Keterangan |
|---|---|---|
| `registerActor(addr, nama, peran)` | Admin | Mendaftarkan dompet pelaku. Alamat yang pernah terdaftar tidak bisa didaftarkan ulang. |
| `revokeRole(addr)` | Admin | Mencabut peran. Data dan riwayat pelaku tetap ada. |
| `setTransferDeadline(hari)` | Admin | Batas waktu serah terima, 1–30 hari. Hanya berlaku untuk pengajuan baru. |
| `createProduct(nama, asal, beratKg, tglPanen, cids[])` | Produsen | Mendaftarkan batch. Berkas di IPFS, hanya CID yang dicatat. |
| `initiateTransfer(id, penerima, catatan)` | Pemilik batch | Mengajukan serah terima ke tahap berikutnya. Batch tetap milik pengirim. |
| `acceptTransfer(id)` | Penerima yang ditunjuk | Kepemilikan berpindah; trust score pengirim diperbarui. |
| `rejectTransfer(id, alasan)` | Penerima yang ditunjuk | Batch tetap milik pengirim; penolakan tidak masuk riwayat publik. |
| `cancelTransfer(id)` | Pemilik batch | Hanya bila peran penerima sudah dicabut (pengajuan macet). |
| `getProduct`, `getTransferHistory`, `getPendingTransfer`, `getTrustScore`, `getActor`, `getActors` | Publik | Fungsi baca. |

Trust score: `TS = 100 × (A − L) / (A + R)`, dibulatkan ke bawah, dihitung dari sisi pengirim
(A = diterima, R = ditolak, L = diterima terlambat). Bila `A + R = 0`, `getTrustScore` mengembalikan
`hasHistory = false` ("belum ada riwayat").

### Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
cd contracts
npm install
npm test             # unit test (skenario Tabel 3.9)
npm run test:gas     # unit test + laporan biaya gas per fungsi
```

Jaringan lokal dengan data contoh seperti di prototipe:

```bash
# terminal 1
npm run node
# terminal 2
npm run deploy:local
npm run seed:local
```

Akun Hardhat yang dipakai seed: #0 Admin, #1 Produsen, #2 Pengolah, #3 Distributor, #4 Toko.
Private key-nya tercetak saat `npm run node`; impor ke MetaMask (jaringan `http://127.0.0.1:8545`, chain ID 31337)
untuk mencoba tiap peran. Akun-akun ini publik, jangan pernah dipakai di jaringan sungguhan.

### Deployment publik (Ethereum Sepolia + Vercel)

Kontrak berjalan di jaringan uji **Ethereum Sepolia** (chain ID 11155111), dan situs publiknya di Vercel membaca
kontrak ini.

| | |
|---|---|
| Alamat kontrak | [`0x80e0F1775652fd9839d9c67F692F5b12750D5A93`](https://sepolia.etherscan.io/address/0x80e0F1775652fd9839d9c67F692F5b12750D5A93) |
| Blok deploy | 12249166 |
| Admin | `0xeC92B6c1D8B8821Fd26b552CA14ABab49c34D799` |
| Verifikasi kode | Terverifikasi di [Etherscan Sepolia](https://sepolia.etherscan.io/address/0x80e0F1775652fd9839d9c67F692F5b12750D5A93#code) |

Pelaku demo (dari [`contracts/actors.sepolia.json`](contracts/actors.sepolia.json)), masing-masing sudah diberi
0,005 Sepolia ETH untuk gas:

| Nama | Peran | Alamat |
|---|---|---|
| Kebun Contoh 01 | Produsen | `0x19890EbcCd451E78c693e94e120AB05EE6A5A2b5` |
| Pengolahan Contoh | Pengolah | `0x73Eaa2b2747B2dEd80e5DeefE1f94Fb3fCf3229A` |
| Distributor Contoh | Distributor | `0x2a1dc2397eB0bb56EBd46804c46c15E4049856a5` |
| Toko Contoh | Toko | `0x2B22787315d75e2625F5fbcdc42E5422A31ced9f` |

Di MetaMask, pilih jaringan Sepolia (aktifkan "Show test networks" bila belum terlihat).

#### Deploy ulang

1. Salin `contracts/.env.example` menjadi `contracts/.env`, lalu isi `DEPLOYER_PRIVATE_KEY` (dompet **khusus
   testnet**; dompet ini menjadi Admin) dan `ETHERSCAN_API_KEY` (satu key Etherscan v2 berlaku untuk Sepolia dan
   Amoy). `SEPOLIA_RPC_URL` boleh kosong (default `https://ethereum-sepolia-rpc.publicnode.com`).
2. Isi saldo Sepolia ETH dompet deployer. Sekitar 0,03 ETH cukup untuk deploy, pendaftaran, dan isi gas pelaku.
3. Jalankan berurutan di `contracts/`:

   ```bash
   npm run deploy:sepolia     # deployments/sepolia.json + frontend/.env.production
   npx hardhat verify --network sepolia <alamat> "Admin jaringan" 3   # perintah lengkap dicetak di akhir deploy
   npm run register:sepolia   # daftarkan pelaku dari actors.sepolia.json (idempoten)
   npm run fund:sepolia       # kirim 0,005 ETH ke pelaku yang saldonya < 0,003 ETH, sisakan 0,01 ETH di deployer
   ```

   Semua skrip berhenti bila chain ID dari RPC tidak sama dengan yang tertulis di `hardhat.config.js`.
4. Commit `contracts/deployments/sepolia.json` dan `frontend/.env.production`. Alamat kontrak bersifat publik.
   Jangan masukkan `VITE_PINATA_JWT` ke `.env.production`.

#### Vercel

1. **Add New → Project**, lalu import repo `traceledger`.
2. Set **Root Directory** ke `frontend`. Framework preset terdeteksi sebagai **Vite**.
3. Klik **Deploy**.

Environment Variables tidak wajib, karena alamat kontrak dibaca dari `frontend/.env.production`. `VITE_PUBLIC_URL`
juga tidak perlu karena QR otomatis memakai domain Vercel yang sedang dibuka. `frontend/vercel.json` berisi rewrite
SPA, jadi URL QR seperti `/p/7` tidak 404.

`VITE_PINATA_JWT` opsional, untuk unggah foto dan sertifikat oleh Produsen. **Nilainya ikut terkirim ke browser dan
bisa dibaca siapa pun.** Pakai key khusus dengan izin **Files: Write** saja, lalu cabut setelah penilaian.

Saat build lokal, Vite juga membaca `frontend/.env.local`. Tiga nilai jaringan tetap diambil dari `.env.production`,
tetapi `VITE_PINATA_JWT` dari `.env.local` ikut masuk ke hasil build. Build di Vercel tidak terpengaruh karena
`.env.local` tidak di-commit.

Polygon Amoy tetap didukung lewat `npm run deploy:amoy`, `register:amoy`, dan `fund:amoy` bila punya saldo POL testnet.

## Frontend

Aplikasi React di folder [`frontend/`](frontend/), dengan tampilan mengikuti prototipe Figma.

| Halaman | URL | Skenario Figma |
|---|---|---|
| Verifikasi produk (tujuan QR Code) | `/p/<id>`, misalnya `/p/7` atau `/p/TL-0007` | 1 · A1, A3, A5, A6 |
| Rincian skor pelaku | `/p/<id>/pelaku/<alamat>` | 1 · A2 |
| Berkas pendukung (IPFS) | `/p/<id>/berkas` | 1 · A7 |
| Bukti di blockchain | `/p/<id>/bukti` | 1 · A8 |
| Periksa produk (ketik ID manual) | `/periksa` | |
| Masuk dengan MetaMask | `/masuk` | 2 · F1–F4 |
| Serah terima: tab Masuk (terima/tolak) dan Keluar | `/app/serah-terima` | 3 · E1, E2, E4, E5, K1, K2 |
| Ajukan serah terima | `/app/serah-terima/ajukan` | 3 · E3, H4, K3 |
| Ringkasan: perlu tindakan, batch dimiliki, skor, aktivitas terakhir | `/app/ringkasan` | 3 · G1 |
| Batch dimiliki | `/app/batch-dimiliki` | 3 · E11 |
| Riwayat serah terima (termasuk penolakan) | `/app/riwayat` | 3 · G2 |
| Akun saya | `/app/akun` | 3 · G3 |
| Admin: daftar pelaku, tambah pelaku, cabut peran | `/app/pelaku` | 5 · E9, K5 |
| Admin: batas waktu serah terima | `/app/batas-waktu` | 5 · E10 |
| Admin: akun saya | `/app/akun` | 5 · I5 |
| Produsen: batch produk | `/app/batch` | 4 · E6 |
| Produsen: daftarkan batch, unggah ke IPFS | `/app/batch/daftar` | 4 · E7, K4, H6 |
| Produsen: detail batch dan label QR | `/app/batch/<id>` | 4 · E8 |
| Stok toko | `/app/stok` | 7 (sedang dikerjakan) |

Halaman konsumen hanya membaca data lewat RPC, jadi tidak butuh dompet. Riwayat dan aktivitas pelaku dibaca dari
event kontrak; bila RPC menolak rentang blok yang terlalu besar, pencarian dipecah otomatis. CID berkas dicatat sebagai
`<cid>/<nama-berkas>` supaya nama berkas ikut tampil.

### Menjalankan bersama jaringan lokal

```bash
# terminal 1
cd contracts && npm run node
# terminal 2
cd contracts && npm run deploy:local && npm run seed:local
cd ../frontend && npm install && npm run dev
```

`deploy:local` otomatis menyalin ABI ke `frontend/src/contracts/` dan menulis alamat kontrak ke `frontend/.env.local`.
Buka http://localhost:5173/p/1 untuk batch yang sudah sampai di Toko, `/p/2` untuk batch yang masih menunggu
Pengolah, dan `/masuk` untuk masuk sebagai pelaku. Masuk sebagai Pengolah (akun #2) untuk mencoba terima/tolak TL-0002,
melihat TL-0004 di tab Keluar, dan mengajukan TL-0005 ke Distributor. Masuk sebagai Admin (akun #0) untuk
mendaftarkan pelaku baru, misalnya akun #5, mencabut peran, dan mengubah batas waktu. Setiap kali node di-restart, ulangi `deploy:local` dan `seed:local`.

Untuk masuk di MetaMask: tambahkan jaringan `http://127.0.0.1:8545` (chain ID 31337), lalu impor private key akun
Hardhat #0–#4 yang tercetak di terminal 1. Bila MetaMask menolak transaksi setelah node di-restart, buka
Settings → Advanced → Clear activity tab data.

### Unggah berkas ke IPFS (Pinata)

Produsen mengunggah foto dan sertifikat ke IPFS lewat [Pinata](https://pinata.cloud) sebelum batch dicatat.

1. Buat akun di https://app.pinata.cloud, buka **API Keys**, klik **New Key**.
2. Matikan Admin dan beri izin **Files: Write** saja. Simpan JWT yang muncul; JWT tidak bisa dilihat lagi.
3. Tambahkan baris ini ke `frontend/.env.local`, lalu jalankan ulang `npm run dev`:

   ```
   VITE_PINATA_JWT=eyJhbGciOi...
   ```

`deploy:local` hanya memperbarui `VITE_NETWORK`, `VITE_CONTRACT_ADDRESS`, dan `VITE_DEPLOY_BLOCK`, jadi baris JWT
tetap ada setelah deploy ulang.

> **Versi demo.** Variabel `VITE_` ikut terkirim ke browser, sehingga JWT bisa dibaca siapa pun yang membuka
> aplikasinya. Ini cukup untuk demo lokal. Untuk situs yang dipublikasikan, unggahan sebaiknya lewat server yang
> membuat signed upload URL agar JWT tidak keluar dari server.

Berkas diunggah ke jaringan IPFS publik dan dicatat di kontrak sebagai `<cid>?filename=<nama>`. Label QR di halaman
detail batch berisi alamat situs yang sedang dibuka; atur `VITE_PUBLIC_URL` bila situs sudah punya alamat publik.

## Demo di jaringan lokal (HP + laptop)

Node Hardhat berjalan di laptop dan bisa dibuka HP lewat Wi-Fi yang sama, jadi QR di kemasan bisa dipindai dari HP.
Akun MetaMask Anda sendiri langsung dipakai sebagai Admin dan pelaku, tanpa impor private key: node lokal "meminjam"
alamat itu (impersonation) dan mengisinya 100 ETH. Ini hanya berlaku di chain 31337; skrip berhenti di jaringan lain.

1. **Isi alamat.** Salin `contracts/actors.local.example.json` menjadi `contracts/actors.local.json`, lalu isi alamat
   lengkap Account 1 (`admin`) dan keempat pelaku. File ini tidak ikut di-commit. Tanpa file ini, skrip memakai akun
   Hardhat #0–#4 seperti biasa.
2. **Jalankan.**

   ```powershell
   # terminal 1
   cd contracts; npm run node:lan
   # terminal 2
   cd contracts; npm run demo:reset
   cd ..\frontend; npm run dev:lan
   ```

   `dev:lan` mencetak alamat untuk HP, misalnya `Buka dari HP: http://192.168.1.56:5173`. QR di halaman detail batch
   berisi alamat ini walaupun laptop membuka `localhost:5173`. Halaman yang dibuka dari HP otomatis membaca node di IP
   yang sama (`http://<ip>:8545`).
3. **MetaMask di laptop.** Tambahkan jaringan manual: nama "TraceLedger Lokal", RPC `http://127.0.0.1:8545`,
   Chain ID `31337`, simbol `ETH`. Account 1, Produsen, dan seterusnya langsung bisa dipakai; saldo ETH-nya sudah
   diisi oleh `demo:reset`.
4. **Setiap kali node di-restart:** jalankan `npm run demo:reset` lagi, lalu di MetaMask buka
   **Settings → Advanced → Clear activity tab data** (atau cari "clear activity" di Settings). Tanpa langkah ini,
   MetaMask menolak transaksi karena nonce lama.
5. **Windows Firewall.** Node.js harus diizinkan menerima koneksi masuk di profil jaringan yang sedang dipakai, dan
   profil Wi-Fi laptop sebaiknya **Private**. Cek dulu (perintah ini hanya membaca):

   ```powershell
   Get-NetConnectionProfile | Select-Object InterfaceAlias, Name, NetworkCategory
   Get-NetFirewallRule -Enabled True -Direction Inbound -Action Allow |
     Where-Object DisplayName -match "node" | Select-Object DisplayName, Profile
   ```

   Bila profil Wi-Fi masih Public, ubah di **Settings → Network & internet → Wi-Fi → (nama jaringan) → Network profile
   type → Private**. Bila Windows memunculkan dialog firewall saat `node:lan` atau `dev:lan` pertama kali jalan, centang
   **Private networks**.
6. **HP tidak bisa membuka alamat laptop?** Wi-Fi kampus sering memblokir koneksi antarperangkat. Nyalakan
   **Mobile hotspot** di Windows, sambungkan HP ke hotspot itu, lalu jalankan ulang `npm run dev:lan` supaya IP di QR
   ikut berubah (hotspot didahulukan, biasanya `192.168.137.1`). Untuk memaksa alamat tertentu, isi
   `VITE_PUBLIC_URL` di `frontend/.env.local`.
7. **Keterbatasan.** Data hilang saat node dimatikan, dan demo hanya jalan selama laptop menyala. Untuk jaringan uji
   publik, lihat bagian [Deployment publik](#deployment-publik-ethereum-sepolia--vercel).

## Biaya gas (jaringan lokal Hardhat)

| Fungsi | Rata-rata gas |
|---|---|
| Deploy kontrak | 2.595.745 |
| `createProduct` (2 CID) | 278.769 |
| `acceptTransfer` | 160.563 |
| `registerActor` | 98.739 |
| `initiateTransfer` | 104.994 |
| `rejectTransfer` | 42.189 |
| `cancelTransfer` | 36.432 |
| `revokeRole` | 28.696 |
| `setTransferDeadline` | 28.083 |

Angka diambil dari `npm run test:gas`. `initiateTransfer` ikut mencatat nomor blok pengajuan supaya catatan pengirim
bisa dibaca penerima tanpa memindai log, dan ini menambah sekitar 19 ribu gas. Biaya di Sepolia dalam ETH bergantung pada harga gas saat transaksi.

## Tim

| Nama | NIM |
|---|---|
| Vito Ramadhan Dwi Liman Jaya | 187241015 |
| M. Rizky Hidayatullah | 187241031 |
| Nessa Agatha Simaremare | 187241063 |
| Rizqy Fadhil Athallah | 187241097 |
