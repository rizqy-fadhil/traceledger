const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

// Harus sama dengan enum di kontrak
const Role = { None: 0, Admin: 1, Producer: 2, Processor: 3, Distributor: 4, Retailer: 5 };
const Status = { Owned: 0, Pending: 1, Delivered: 2 };
const DAY = 24 * 60 * 60;
const CIDS = ["bafybeih4examplefotopanen", "bafybeic7examplesertifikat"];

async function deployFixture() {
  const [admin, producer, processor, distributor, retailer, outsider, producer2] = await ethers.getSigners();
  const TraceLedger = await ethers.getContractFactory("TraceLedger");
  const tl = await TraceLedger.deploy("Admin jaringan", 3);

  await tl.registerActor(producer.address, "Kebun Contoh 01", Role.Producer);
  await tl.registerActor(processor.address, "Pengolahan Contoh", Role.Processor);
  await tl.registerActor(distributor.address, "Distributor Contoh", Role.Distributor);
  await tl.registerActor(retailer.address, "Toko Contoh", Role.Retailer);

  return { tl, admin, producer, processor, distributor, retailer, outsider, producer2 };
}

async function withProductFixture() {
  const f = await deployFixture();
  await f.tl
    .connect(f.producer)
    .createProduct("Kopi Arabika Gayo, gabah kering", "Kebun Contoh 01, Aceh Tengah", 120, 1786924800, CIDS);
  return { ...f, productId: 1n };
}

describe("TraceLedger", function () {
  describe("Deployment", function () {
    it("menetapkan deployer sebagai admin aktif dengan batas waktu awal", async function () {
      const { tl, admin } = await loadFixture(deployFixture);
      expect(await tl.admin()).to.equal(admin.address);
      expect(await tl.transferDeadlineDays()).to.equal(3);
      const a = await tl.getActor(admin.address);
      expect(a.role).to.equal(Role.Admin);
      expect(a.isActive).to.equal(true);
    });

    it("menolak batas waktu awal di luar 1-30 hari", async function () {
      const TraceLedger = await ethers.getContractFactory("TraceLedger");
      await expect(TraceLedger.deploy("Admin", 0)).to.be.revertedWithCustomError(TraceLedger, "InvalidDeadline");
      await expect(TraceLedger.deploy("Admin", 31)).to.be.revertedWithCustomError(TraceLedger, "InvalidDeadline");
    });
  });

  describe("Registrasi pelaku dan RBAC", function () {
    it("[3.9] admin mendaftarkan pelaku baru, event ActorRegistered dipancarkan", async function () {
      const { tl, outsider } = await loadFixture(deployFixture);
      await expect(tl.registerActor(outsider.address, "Kebun Baru", Role.Producer))
        .to.emit(tl, "ActorRegistered")
        .withArgs(outsider.address, Role.Producer, "Kebun Baru");
      const a = await tl.getActor(outsider.address);
      expect(a.name).to.equal("Kebun Baru");
      expect(a.isActive).to.equal(true);
      expect(await tl.getActors()).to.include(outsider.address);
    });

    it("hanya admin yang bisa mendaftarkan pelaku", async function () {
      const { tl, producer, outsider } = await loadFixture(deployFixture);
      await expect(
        tl.connect(producer).registerActor(outsider.address, "X", Role.Producer)
      ).to.be.revertedWithCustomError(tl, "NotAdmin");
    });

    it("menolak alamat nol, peran tidak valid, nama kosong, dan alamat yang sudah terdaftar", async function () {
      const { tl, producer, outsider } = await loadFixture(deployFixture);
      await expect(tl.registerActor(ethers.ZeroAddress, "X", Role.Producer)).to.be.revertedWithCustomError(
        tl,
        "ZeroAddress"
      );
      await expect(tl.registerActor(outsider.address, "X", Role.Admin)).to.be.revertedWithCustomError(
        tl,
        "InvalidRole"
      );
      await expect(tl.registerActor(outsider.address, "X", Role.None)).to.be.revertedWithCustomError(
        tl,
        "InvalidRole"
      );
      await expect(tl.registerActor(outsider.address, "", Role.Producer)).to.be.revertedWithCustomError(
        tl,
        "EmptyField"
      );
      await expect(tl.registerActor(producer.address, "Lagi", Role.Producer))
        .to.be.revertedWithCustomError(tl, "ActorAlreadyRegistered")
        .withArgs(producer.address);
    });

    it("admin mencabut peran; pelaku yang dicabut tidak bisa didaftarkan ulang", async function () {
      const { tl, producer } = await loadFixture(deployFixture);
      await expect(tl.revokeRole(producer.address)).to.emit(tl, "RoleRevoked").withArgs(producer.address, Role.Producer);
      expect((await tl.getActor(producer.address)).isActive).to.equal(false);
      await expect(tl.revokeRole(producer.address)).to.be.revertedWithCustomError(tl, "NotActiveActor");
      await expect(tl.registerActor(producer.address, "Lagi", Role.Producer)).to.be.revertedWithCustomError(
        tl,
        "ActorAlreadyRegistered"
      );
    });

    it("admin tidak bisa mencabut perannya sendiri; non-admin tidak bisa mencabut", async function () {
      const { tl, admin, producer, processor } = await loadFixture(deployFixture);
      await expect(tl.revokeRole(admin.address)).to.be.revertedWithCustomError(tl, "CannotRevokeAdmin");
      await expect(tl.connect(producer).revokeRole(processor.address)).to.be.revertedWithCustomError(tl, "NotAdmin");
    });

    it("admin mengubah batas waktu serah terima dalam rentang 1-30 hari", async function () {
      const { tl, producer } = await loadFixture(deployFixture);
      await expect(tl.setTransferDeadline(7)).to.emit(tl, "TransferDeadlineUpdated").withArgs(3, 7);
      expect(await tl.transferDeadline()).to.equal(7 * DAY);
      await expect(tl.setTransferDeadline(0)).to.be.revertedWithCustomError(tl, "InvalidDeadline");
      await expect(tl.setTransferDeadline(31)).to.be.revertedWithCustomError(tl, "InvalidDeadline");
      await expect(tl.connect(producer).setTransferDeadline(5)).to.be.revertedWithCustomError(tl, "NotAdmin");
    });
  });

  describe("Pendaftaran produk", function () {
    it("[3.9] alamat tidak terdaftar mendaftarkan produk -> ditolak", async function () {
      const { tl, outsider } = await loadFixture(deployFixture);
      await expect(tl.connect(outsider).createProduct("Kopi", "Kebun", 10, 0, CIDS))
        .to.be.revertedWithCustomError(tl, "NotActiveActor")
        .withArgs(outsider.address);
    });

    it("pelaku terdaftar selain produsen tidak bisa mendaftarkan produk", async function () {
      const { tl, retailer } = await loadFixture(deployFixture);
      await expect(tl.connect(retailer).createProduct("Kopi", "Kebun", 10, 0, CIDS))
        .to.be.revertedWithCustomError(tl, "WrongRole")
        .withArgs(Role.Producer, Role.Retailer);
    });

    it("produsen yang dicabut tidak bisa mendaftarkan produk", async function () {
      const { tl, producer } = await loadFixture(deployFixture);
      await tl.revokeRole(producer.address);
      await expect(tl.connect(producer).createProduct("Kopi", "Kebun", 10, 0, CIDS)).to.be.revertedWithCustomError(
        tl,
        "NotActiveActor"
      );
    });

    it("[3.9] produsen mendaftarkan produk dengan CID, ID unik dibuat, event ProductCreated", async function () {
      const { tl, producer } = await loadFixture(deployFixture);
      await expect(tl.connect(producer).createProduct("Kopi Arabika Gayo", "Aceh Tengah", 120, 1786924800, CIDS))
        .to.emit(tl, "ProductCreated")
        .withArgs(1, producer.address, "Kopi Arabika Gayo", CIDS);
      await tl.connect(producer).createProduct("Kopi Arabika Gayo", "Aceh Tengah", 95, 1786924800, CIDS);
      expect(await tl.productCount()).to.equal(2);

      const p = await tl.getProduct(1);
      expect(p.id).to.equal(1);
      expect(p.weightKg).to.equal(120);
      expect(p.fileCids).to.deep.equal(CIDS);
      expect(p.producer).to.equal(producer.address);
      expect(p.currentOwner).to.equal(producer.address);
      expect(p.status).to.equal(Status.Owned);
      expect(p.createdBlock).to.be.greaterThan(0);
      const created = await tl.queryFilter(tl.filters.ProductCreated(1), p.createdBlock, p.createdBlock);
      expect(created).to.have.length(1);
      expect((await tl.getProduct(2)).id).to.equal(2);
    });

    it("menolak data produk kosong dan jumlah berkas tidak valid", async function () {
      const { tl, producer } = await loadFixture(deployFixture);
      const c = tl.connect(producer);
      await expect(c.createProduct("", "Kebun", 10, 0, CIDS)).to.be.revertedWithCustomError(tl, "EmptyField");
      await expect(c.createProduct("Kopi", "", 10, 0, CIDS)).to.be.revertedWithCustomError(tl, "EmptyField");
      await expect(c.createProduct("Kopi", "Kebun", 0, 0, CIDS)).to.be.revertedWithCustomError(tl, "EmptyField");
      await expect(c.createProduct("Kopi", "Kebun", 10, 0, [])).to.be.revertedWithCustomError(tl, "InvalidFileCount");
      await expect(c.createProduct("Kopi", "Kebun", 10, 0, Array(11).fill("cid"))).to.be.revertedWithCustomError(
        tl,
        "InvalidFileCount"
      );
      await expect(c.createProduct("Kopi", "Kebun", 10, 0, ["cid", ""])).to.be.revertedWithCustomError(
        tl,
        "EmptyField"
      );
    });

    it("membaca produk yang tidak ada -> ProductNotFound (halaman verifikasi 'produk tidak tercatat')", async function () {
      const { tl } = await loadFixture(deployFixture);
      await expect(tl.getProduct(0)).to.be.revertedWithCustomError(tl, "ProductNotFound").withArgs(0);
      await expect(tl.getProduct(99)).to.be.revertedWithCustomError(tl, "ProductNotFound").withArgs(99);
    });
  });

  describe("Pengajuan serah terima (initiateTransfer)", function () {
    it("pemilik sah mengajukan ke tahap berikutnya; batch tetap milik pengirim", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(producer).initiateTransfer(productId, processor.address, "Kondisi baik"))
        .to.emit(tl, "TransferInitiated")
        .withArgs(productId, producer.address, processor.address, anyValue, "Kondisi baik");

      const p = await tl.getProduct(productId);
      expect(p.currentOwner).to.equal(producer.address);
      expect(p.status).to.equal(Status.Pending);
      const pt = await tl.getPendingTransfer(productId);
      expect(pt.to).to.equal(processor.address);
      expect(pt.deadline - pt.initiatedAt).to.equal(3n * BigInt(DAY));
      const ev = await tl.queryFilter(tl.filters.TransferInitiated(productId), pt.initiatedBlock, pt.initiatedBlock);
      expect(ev[0].args.note).to.equal("Kondisi baik");
    });

    it("[3.9] pengirim bukan pemilik mengajukan serah terima -> ditolak", async function () {
      const { tl, processor, distributor, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(processor).initiateTransfer(productId, distributor.address, ""))
        .to.be.revertedWithCustomError(tl, "NotOwner")
        .withArgs(productId);
    });

    it("[3.9] produsen mengajukan langsung ke Toko -> ditolak karena urutan tahap", async function () {
      const { tl, producer, retailer, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(producer).initiateTransfer(productId, retailer.address, ""))
        .to.be.revertedWithCustomError(tl, "InvalidTransition")
        .withArgs(Role.Producer, Role.Retailer);
    });

    it("menolak penerima yang tidak terdaftar atau sudah dicabut", async function () {
      const { tl, producer, processor, outsider, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(producer).initiateTransfer(productId, outsider.address, ""))
        .to.be.revertedWithCustomError(tl, "ReceiverNotActive")
        .withArgs(outsider.address);
      await tl.revokeRole(processor.address);
      await expect(tl.connect(producer).initiateTransfer(productId, processor.address, "")).to.be.revertedWithCustomError(
        tl,
        "ReceiverNotActive"
      );
    });

    it("menolak pengajuan kedua selagi masih menunggu keputusan", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await expect(tl.connect(producer).initiateTransfer(productId, processor.address, ""))
        .to.be.revertedWithCustomError(tl, "TransferAlreadyPending")
        .withArgs(productId);
    });

    it("menolak pengajuan untuk produk yang tidak ada dan dari alamat tidak terdaftar", async function () {
      const { tl, producer, processor, outsider } = await loadFixture(withProductFixture);
      await expect(tl.connect(producer).initiateTransfer(42, processor.address, "")).to.be.revertedWithCustomError(
        tl,
        "ProductNotFound"
      );
      await expect(tl.connect(outsider).initiateTransfer(1, processor.address, "")).to.be.revertedWithCustomError(
        tl,
        "NotActiveActor"
      );
    });

    it("isValidTransition hanya mengizinkan Produsen->Pengolah->Distributor->Toko", async function () {
      const { tl } = await loadFixture(deployFixture);
      expect(await tl.isValidTransition(Role.Producer, Role.Processor)).to.equal(true);
      expect(await tl.isValidTransition(Role.Processor, Role.Distributor)).to.equal(true);
      expect(await tl.isValidTransition(Role.Distributor, Role.Retailer)).to.equal(true);
      expect(await tl.isValidTransition(Role.Producer, Role.Distributor)).to.equal(false);
      expect(await tl.isValidTransition(Role.Processor, Role.Producer)).to.equal(false);
      expect(await tl.isValidTransition(Role.Retailer, Role.Retailer)).to.equal(false);
      expect(await tl.isValidTransition(Role.Admin, Role.Producer)).to.equal(false);
    });
  });

  describe("Keputusan penerima (acceptTransfer / rejectTransfer)", function () {
    it("[3.9] pihak selain penerima yang ditunjuk menerima serah terima -> ditolak", async function () {
      const { tl, producer, processor, distributor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await expect(tl.connect(distributor).acceptTransfer(productId))
        .to.be.revertedWithCustomError(tl, "NotPendingReceiver")
        .withArgs(productId);
      await expect(tl.connect(producer).acceptTransfer(productId)).to.be.revertedWithCustomError(
        tl,
        "NotPendingReceiver"
      );
      await expect(tl.connect(distributor).rejectTransfer(productId, "")).to.be.revertedWithCustomError(
        tl,
        "NotPendingReceiver"
      );
    });

    it("menerima/menolak tanpa pengajuan aktif -> NoPendingTransfer", async function () {
      const { tl, processor, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(processor).acceptTransfer(productId)).to.be.revertedWithCustomError(
        tl,
        "NoPendingTransfer"
      );
      await expect(tl.connect(processor).rejectTransfer(productId, "")).to.be.revertedWithCustomError(
        tl,
        "NoPendingTransfer"
      );
    });

    it("[3.9] penerima menerima sebelum batas waktu: kepemilikan pindah, A pengirim bertambah", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await time.increase(2 * DAY);

      await expect(tl.connect(processor).acceptTransfer(productId))
        .to.emit(tl, "TransferAccepted")
        .withArgs(productId, producer.address, processor.address, false)
        .and.to.emit(tl, "ProductTransferred")
        .withArgs(productId, producer.address, processor.address, anyValue, false);

      const p = await tl.getProduct(productId);
      expect(p.currentOwner).to.equal(processor.address);
      expect(p.status).to.equal(Status.Owned);

      const a = await tl.getActor(producer.address);
      expect(a.accepted).to.equal(1);
      expect(a.late).to.equal(0);
      expect(a.rejected).to.equal(0);

      const h = await tl.getTransferHistory(productId);
      expect(h.length).to.equal(1);
      expect(h[0].from).to.equal(producer.address);
      expect(h[0].to).to.equal(processor.address);
      expect(h[0].late).to.equal(false);
      expect(h[0].blockNumber).to.be.greaterThan(0);
      expect((await tl.getPendingTransfer(productId)).to).to.equal(ethers.ZeroAddress);
    });

    it("[3.9] penerima menerima setelah batas waktu: kepemilikan pindah, A dan L bertambah", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await time.increase(3 * DAY + 1);

      await expect(tl.connect(processor).acceptTransfer(productId))
        .to.emit(tl, "TransferAccepted")
        .withArgs(productId, producer.address, processor.address, true);

      expect((await tl.getProduct(productId)).currentOwner).to.equal(processor.address);
      const a = await tl.getActor(producer.address);
      expect(a.accepted).to.equal(1);
      expect(a.late).to.equal(1);
      expect((await tl.getTransferHistory(productId))[0].late).to.equal(true);
    });

    it("[3.9] penerima menolak: kepemilikan tetap pada pengirim, R bertambah, tidak masuk riwayat", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await expect(tl.connect(processor).rejectTransfer(productId, "Berat tidak sesuai"))
        .to.emit(tl, "TransferRejected")
        .withArgs(productId, producer.address, processor.address, "Berat tidak sesuai");

      const p = await tl.getProduct(productId);
      expect(p.currentOwner).to.equal(producer.address);
      expect(p.status).to.equal(Status.Owned);
      expect((await tl.getActor(producer.address)).rejected).to.equal(1);
      expect(await tl.getTransferHistory(productId)).to.have.length(0);

      // pengirim boleh mengajukan lagi setelah ditolak
      await expect(tl.connect(producer).initiateTransfer(productId, processor.address, "")).to.emit(
        tl,
        "TransferInitiated"
      );
    });

    it("perubahan batas waktu oleh admin tidak berlaku surut untuk pengajuan yang sudah ada", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, ""); // batas 3 hari
      await tl.setTransferDeadline(10);
      await time.increase(5 * DAY);
      await expect(tl.connect(processor).acceptTransfer(productId))
        .to.emit(tl, "TransferAccepted")
        .withArgs(productId, producer.address, processor.address, true);
    });

    it("penerima yang perannya dicabut tidak bisa memutuskan; pengirim boleh membatalkan", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");

      // pembatalan tidak boleh dipakai selama penerima masih aktif
      await expect(tl.connect(producer).cancelTransfer(productId))
        .to.be.revertedWithCustomError(tl, "ReceiverStillActive")
        .withArgs(processor.address);

      await tl.revokeRole(processor.address);
      await expect(tl.connect(processor).acceptTransfer(productId)).to.be.revertedWithCustomError(
        tl,
        "NotActiveActor"
      );
      await expect(tl.connect(processor).cancelTransfer(productId)).to.be.revertedWithCustomError(tl, "NotOwner");
      await expect(tl.connect(producer).cancelTransfer(productId))
        .to.emit(tl, "TransferCancelled")
        .withArgs(productId, producer.address, processor.address);

      expect((await tl.getProduct(productId)).status).to.equal(Status.Owned);
      const a = await tl.getActor(producer.address);
      expect(a.accepted + a.rejected).to.equal(0); // pembatalan tidak mengubah skor
    });

    it("cancelTransfer tanpa pengajuan aktif -> NoPendingTransfer", async function () {
      const { tl, producer, productId } = await loadFixture(withProductFixture);
      await expect(tl.connect(producer).cancelTransfer(productId)).to.be.revertedWithCustomError(
        tl,
        "NoPendingTransfer"
      );
    });
  });

  describe("Alur lengkap satu batch (kriteria MVP)", function () {
    it("batch kopi berjalan Produsen -> Pengolah -> Distributor -> Toko dan riwayatnya utuh", async function () {
      const { tl, producer, processor, distributor, retailer, productId } = await loadFixture(withProductFixture);

      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await tl.connect(processor).acceptTransfer(productId);
      await tl.connect(processor).initiateTransfer(productId, distributor.address, "");
      await tl.connect(distributor).acceptTransfer(productId);
      await tl.connect(distributor).initiateTransfer(productId, retailer.address, "");
      await tl.connect(retailer).acceptTransfer(productId);

      const p = await tl.getProduct(productId);
      expect(p.currentOwner).to.equal(retailer.address);
      expect(p.status).to.equal(Status.Delivered);

      const h = await tl.getTransferHistory(productId);
      expect(h.map((r) => [r.from, r.to])).to.deep.equal([
        [producer.address, processor.address],
        [processor.address, distributor.address],
        [distributor.address, retailer.address],
      ]);

      // Toko adalah ujung rantai: tidak ada tahap berikutnya
      await expect(tl.connect(retailer).initiateTransfer(productId, retailer.address, "")).to.be.revertedWithCustomError(
        tl,
        "InvalidTransition"
      );

      // Riwayat bisa direkonstruksi dari event (cara halaman verifikasi membaca data)
      const logs = await tl.queryFilter(tl.filters.ProductTransferred(productId));
      expect(logs).to.have.length(3);
    });
  });

  describe("Trust score", function () {
    it("pelaku tanpa riwayat -> hasHistory false ('belum ada riwayat')", async function () {
      const { tl, retailer, outsider } = await loadFixture(deployFixture);
      expect(await tl.getTrustScore(retailer.address)).to.deep.equal([false, 0n]);
      expect(await tl.getTrustScore(outsider.address)).to.deep.equal([false, 0n]);
    });

    it("[3.9] contoh laporan: A=12, R=1, L=2 -> TS = floor(100*(12-2)/13) = 76", async function () {
      const { tl, producer, processor } = await loadFixture(deployFixture);
      const prod = tl.connect(producer);
      const proc = tl.connect(processor);

      // 12 serah terima diterima, 2 di antaranya terlambat
      for (let i = 1; i <= 12; i++) {
        await prod.createProduct(`Batch ${i}`, "Kebun", 100, 0, CIDS);
        await prod.initiateTransfer(i, processor.address, "");
        if (i <= 2) await time.increase(3 * DAY + 1);
        await proc.acceptTransfer(i);
      }
      // 1 serah terima ditolak
      await prod.createProduct("Batch 13", "Kebun", 100, 0, CIDS);
      await prod.initiateTransfer(13, processor.address, "");
      await proc.rejectTransfer(13, "");

      const a = await tl.getActor(producer.address);
      expect([a.accepted, a.rejected, a.late]).to.deep.equal([12n, 1n, 2n]);
      expect(await tl.getTrustScore(producer.address)).to.deep.equal([true, 76n]);
    });

    it("skor 100 bila semua tepat waktu, 0 bila semua ditolak", async function () {
      const { tl, producer, processor, producer2 } = await loadFixture(deployFixture);
      await tl.registerActor(producer2.address, "Kebun Dua", Role.Producer);

      await tl.connect(producer).createProduct("A", "K", 1, 0, CIDS);
      await tl.connect(producer).initiateTransfer(1, processor.address, "");
      await tl.connect(processor).acceptTransfer(1);
      expect(await tl.getTrustScore(producer.address)).to.deep.equal([true, 100n]);

      await tl.connect(producer2).createProduct("B", "K", 1, 0, CIDS);
      await tl.connect(producer2).initiateTransfer(2, processor.address, "");
      await tl.connect(processor).rejectTransfer(2, "");
      expect(await tl.getTrustScore(producer2.address)).to.deep.equal([true, 0n]);
    });

    it("skor dihitung dari sisi pengirim; penerima tidak berubah skornya", async function () {
      const { tl, producer, processor, productId } = await loadFixture(withProductFixture);
      await tl.connect(producer).initiateTransfer(productId, processor.address, "");
      await tl.connect(processor).acceptTransfer(productId);
      expect(await tl.getTrustScore(processor.address)).to.deep.equal([false, 0n]);
    });
  });
});
