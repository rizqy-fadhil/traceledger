// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title TraceLedger - pelacakan rantai pasok kopi berbasis smart contract
/// @notice Mencatat batch produk dari Produsen -> Pengolah -> Distributor -> Toko
///         dengan serah terima dua langkah (ajukan -> terima/tolak) dan trust score otomatis.
/// @dev    Rancangan mengikuti Laporan ISIT Kelompok 8, Bab III (Subbab 3.3 - 3.7).
contract TraceLedger {
    // ---------------------------------------------------------------------
    // Tipe data
    // ---------------------------------------------------------------------

    /// @dev None = alamat belum pernah didaftarkan.
    enum Role {
        None,
        Admin,
        Producer,
        Processor,
        Distributor,
        Retailer
    }

    /// @dev Owned     : batch dipegang pemilik saat ini, belum diajukan ke tahap berikutnya.
    ///      Pending   : serah terima sedang menunggu keputusan penerima.
    ///      Delivered : batch sudah diterima Toko, perjalanan selesai.
    enum Status {
        Owned,
        Pending,
        Delivered
    }

    struct Actor {
        string name; // nama usaha yang tampil ke konsumen
        Role role;
        bool isActive;
        uint64 registeredAt;
        uint32 accepted; // A: serah terima yang diajukan aktor dan diterima penerima
        uint32 rejected; // R: serah terima yang diajukan aktor dan ditolak penerima
        uint32 late; // L: bagian dari A yang diterima setelah batas waktu
    }

    struct Product {
        uint256 id;
        string name; // contoh: "Kopi Arabika Gayo, gabah kering"
        string origin; // asal kebun
        uint256 weightKg;
        uint64 harvestDate; // unix timestamp tanggal panen
        string[] fileCids; // CID IPFS foto & sertifikat
        address producer;
        address currentOwner;
        uint64 createdAt;
        uint256 createdBlock; // untuk mencari transaksi pendaftaran di block explorer
        Status status;
    }

    struct PendingTransfer {
        address to;
        uint64 initiatedAt;
        uint64 deadline; // batas waktu dicatat saat pengajuan, perubahan admin tidak berlaku surut
        uint64 initiatedBlock; // untuk membaca catatan pengirim dari event TransferInitiated
    }

    struct TransferRecord {
        address from;
        address to;
        uint64 initiatedAt;
        uint64 acceptedAt;
        uint256 blockNumber;
        bool late;
    }

    // ---------------------------------------------------------------------
    // State
    // ---------------------------------------------------------------------

    uint32 public constant MIN_DEADLINE_DAYS = 1;
    uint32 public constant MAX_DEADLINE_DAYS = 30;
    uint256 public constant MAX_FILES = 10;

    address public immutable admin;
    uint32 public transferDeadlineDays;
    uint256 public productCount;

    mapping(address => Actor) private _actors;
    address[] private _actorList;

    mapping(uint256 => Product) private _products;
    mapping(uint256 => PendingTransfer) private _pending;
    mapping(uint256 => TransferRecord[]) private _history;

    // ---------------------------------------------------------------------
    // Event
    // ---------------------------------------------------------------------

    event ActorRegistered(address indexed actor, Role role, string name);
    event RoleRevoked(address indexed actor, Role role);
    event TransferDeadlineUpdated(uint32 oldDays, uint32 newDays);
    event ProductCreated(uint256 indexed productId, address indexed producer, string name, string[] fileCids);
    event TransferInitiated(
        uint256 indexed productId,
        address indexed from,
        address indexed to,
        uint64 deadline,
        string note
    );
    event TransferAccepted(uint256 indexed productId, address indexed from, address indexed to, bool late);
    event TransferRejected(uint256 indexed productId, address indexed from, address indexed to, string reason);
    event TransferCancelled(uint256 indexed productId, address indexed from, address indexed to);
    /// @dev Dipancarkan saat kepemilikan benar-benar berpindah (dipakai halaman verifikasi konsumen).
    event ProductTransferred(
        uint256 indexed productId,
        address indexed from,
        address indexed to,
        uint256 timestamp,
        bool late
    );

    // ---------------------------------------------------------------------
    // Error
    // ---------------------------------------------------------------------

    error NotAdmin();
    error NotActiveActor(address account);
    error WrongRole(Role required, Role actual);
    error ZeroAddress();
    error InvalidRole();
    error ActorAlreadyRegistered(address account);
    error CannotRevokeAdmin();
    error InvalidDeadline(uint32 days_);
    error EmptyField(string field);
    error InvalidFileCount(uint256 count);
    error ProductNotFound(uint256 productId);
    error NotOwner(uint256 productId);
    error TransferAlreadyPending(uint256 productId);
    error ReceiverNotActive(address receiver);
    error InvalidTransition(Role from, Role to);
    error NoPendingTransfer(uint256 productId);
    error NotPendingReceiver(uint256 productId);
    error ReceiverStillActive(address receiver);

    // ---------------------------------------------------------------------
    // Modifier
    // ---------------------------------------------------------------------

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    modifier onlyActive() {
        if (!_actors[msg.sender].isActive) revert NotActiveActor(msg.sender);
        _;
    }

    modifier onlyProducer() {
        Role r = _actors[msg.sender].role;
        if (r != Role.Producer) revert WrongRole(Role.Producer, r);
        _;
    }

    modifier productExists(uint256 productId) {
        if (productId == 0 || productId > productCount) revert ProductNotFound(productId);
        _;
    }

    modifier onlyOwnerOf(uint256 productId) {
        if (_products[productId].currentOwner != msg.sender) revert NotOwner(productId);
        _;
    }

    modifier onlyPendingReceiver(uint256 productId) {
        if (_products[productId].status != Status.Pending) revert NoPendingTransfer(productId);
        if (_pending[productId].to != msg.sender) revert NotPendingReceiver(productId);
        _;
    }

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    constructor(string memory adminName, uint32 deadlineDays) {
        if (deadlineDays < MIN_DEADLINE_DAYS || deadlineDays > MAX_DEADLINE_DAYS) {
            revert InvalidDeadline(deadlineDays);
        }
        admin = msg.sender;
        transferDeadlineDays = deadlineDays;
        _actors[msg.sender] = Actor({
            name: adminName,
            role: Role.Admin,
            isActive: true,
            registeredAt: uint64(block.timestamp),
            accepted: 0,
            rejected: 0,
            late: 0
        });
        _actorList.push(msg.sender);
        emit ActorRegistered(msg.sender, Role.Admin, adminName);
    }

    // ---------------------------------------------------------------------
    // Administrasi
    // ---------------------------------------------------------------------

    /// @notice Admin mendaftarkan alamat dompet pelaku beserta perannya.
    /// @dev Alamat yang pernah didaftarkan (termasuk yang sudah dicabut) tidak bisa didaftarkan ulang,
    ///      supaya penghitung trust score tidak bisa di-reset dengan cabut lalu daftar lagi.
    function registerActor(address account, string calldata name, Role role) external onlyAdmin {
        if (account == address(0)) revert ZeroAddress();
        if (role == Role.None || role == Role.Admin) revert InvalidRole();
        if (bytes(name).length == 0) revert EmptyField("name");
        if (_actors[account].role != Role.None) revert ActorAlreadyRegistered(account);

        _actors[account] = Actor({
            name: name,
            role: role,
            isActive: true,
            registeredAt: uint64(block.timestamp),
            accepted: 0,
            rejected: 0,
            late: 0
        });
        _actorList.push(account);
        emit ActorRegistered(account, role, name);
    }

    /// @notice Admin mencabut peran pelaku. Data dan riwayatnya tetap tersimpan.
    function revokeRole(address account) external onlyAdmin {
        if (account == admin) revert CannotRevokeAdmin();
        Actor storage a = _actors[account];
        if (!a.isActive) revert NotActiveActor(account);
        a.isActive = false;
        emit RoleRevoked(account, a.role);
    }

    /// @notice Admin menetapkan batas waktu serah terima (hari). Hanya berlaku untuk pengajuan baru.
    function setTransferDeadline(uint32 days_) external onlyAdmin {
        if (days_ < MIN_DEADLINE_DAYS || days_ > MAX_DEADLINE_DAYS) revert InvalidDeadline(days_);
        emit TransferDeadlineUpdated(transferDeadlineDays, days_);
        transferDeadlineDays = days_;
    }

    // ---------------------------------------------------------------------
    // Produk
    // ---------------------------------------------------------------------

    /// @notice Produsen mendaftarkan satu batch. Berkas sudah diunggah ke IPFS, hanya CID-nya yang dicatat.
    function createProduct(
        string calldata name,
        string calldata origin,
        uint256 weightKg,
        uint64 harvestDate,
        string[] calldata fileCids
    ) external onlyActive onlyProducer returns (uint256 productId) {
        if (bytes(name).length == 0) revert EmptyField("name");
        if (bytes(origin).length == 0) revert EmptyField("origin");
        if (weightKg == 0) revert EmptyField("weightKg");
        if (fileCids.length == 0 || fileCids.length > MAX_FILES) revert InvalidFileCount(fileCids.length);
        for (uint256 i = 0; i < fileCids.length; i++) {
            if (bytes(fileCids[i]).length == 0) revert EmptyField("fileCid");
        }

        productId = ++productCount;
        Product storage p = _products[productId];
        p.id = productId;
        p.name = name;
        p.origin = origin;
        p.weightKg = weightKg;
        p.harvestDate = harvestDate;
        for (uint256 i = 0; i < fileCids.length; i++) {
            p.fileCids.push(fileCids[i]);
        }
        p.producer = msg.sender;
        p.currentOwner = msg.sender;
        p.createdAt = uint64(block.timestamp);
        p.createdBlock = block.number;
        p.status = Status.Owned;

        emit ProductCreated(productId, msg.sender, name, fileCids);
    }

    // ---------------------------------------------------------------------
    // Serah terima dua langkah
    // ---------------------------------------------------------------------

    /// @notice Pemilik sah mengajukan serah terima ke pelaku pada tahap berikutnya.
    ///         Batch tetap milik pengirim sampai penerima menerimanya.
    function initiateTransfer(
        uint256 productId,
        address to,
        string calldata note
    ) external onlyActive productExists(productId) onlyOwnerOf(productId) {
        Product storage p = _products[productId];
        if (p.status == Status.Pending) revert TransferAlreadyPending(productId);
        if (!_actors[to].isActive) revert ReceiverNotActive(to);
        Role fromRole = _actors[msg.sender].role;
        Role toRole = _actors[to].role;
        if (!isValidTransition(fromRole, toRole)) revert InvalidTransition(fromRole, toRole);

        uint64 deadline = uint64(block.timestamp) + uint64(transferDeadlineDays) * 1 days;
        _pending[productId] = PendingTransfer({
            to: to,
            initiatedAt: uint64(block.timestamp),
            deadline: deadline,
            initiatedBlock: uint64(block.number)
        });
        p.status = Status.Pending;

        emit TransferInitiated(productId, msg.sender, to, deadline, note);
    }

    /// @notice Penerima yang ditunjuk menerima serah terima. Kepemilikan berpindah di sini.
    function acceptTransfer(
        uint256 productId
    ) external onlyActive productExists(productId) onlyPendingReceiver(productId) {
        Product storage p = _products[productId];
        PendingTransfer memory pt = _pending[productId];
        address from = p.currentOwner;
        bool isLate = block.timestamp > pt.deadline;

        _updateTrustScore(from, true, isLate);

        p.currentOwner = msg.sender;
        p.status = _actors[msg.sender].role == Role.Retailer ? Status.Delivered : Status.Owned;
        _history[productId].push(
            TransferRecord({
                from: from,
                to: msg.sender,
                initiatedAt: pt.initiatedAt,
                acceptedAt: uint64(block.timestamp),
                blockNumber: block.number,
                late: isLate
            })
        );
        delete _pending[productId];

        emit TransferAccepted(productId, from, msg.sender, isLate);
        emit ProductTransferred(productId, from, msg.sender, block.timestamp, isLate);
    }

    /// @notice Penerima yang ditunjuk menolak serah terima. Batch tetap milik pengirim.
    /// @dev Penolakan hanya dicatat sebagai event, tidak masuk riwayat produk yang dilihat konsumen.
    function rejectTransfer(
        uint256 productId,
        string calldata reason
    ) external onlyActive productExists(productId) onlyPendingReceiver(productId) {
        Product storage p = _products[productId];
        address from = p.currentOwner;

        _updateTrustScore(from, false, false);

        p.status = Status.Owned;
        delete _pending[productId];

        emit TransferRejected(productId, from, msg.sender, reason);
    }

    /// @notice Pengirim membatalkan pengajuan yang macet karena peran penerima sudah dicabut admin.
    /// @dev Dibatasi pada kasus itu saja agar pembatalan tidak dipakai untuk menghindari penolakan.
    function cancelTransfer(uint256 productId) external productExists(productId) onlyOwnerOf(productId) {
        Product storage p = _products[productId];
        if (p.status != Status.Pending) revert NoPendingTransfer(productId);
        address to = _pending[productId].to;
        if (_actors[to].isActive) revert ReceiverStillActive(to);

        p.status = Status.Owned;
        delete _pending[productId];

        emit TransferCancelled(productId, msg.sender, to);
    }

    // ---------------------------------------------------------------------
    // Trust score
    // ---------------------------------------------------------------------

    /// @dev Dipanggil di dalam acceptTransfer/rejectTransfer, dalam transaksi yang sama dengan serah terima.
    function _updateTrustScore(address sender, bool wasAccepted, bool wasLate) internal {
        Actor storage a = _actors[sender];
        if (wasAccepted) {
            a.accepted += 1;
            if (wasLate) a.late += 1;
        } else {
            a.rejected += 1;
        }
    }

    /// @notice TS = 100 x (A - L) / (A + R), dibulatkan ke bawah.
    /// @return hasHistory false bila A + R = 0 ("belum ada riwayat")
    /// @return score nilai 0 - 100 (0 bila hasHistory false)
    function getTrustScore(address account) public view returns (bool hasHistory, uint256 score) {
        Actor storage a = _actors[account];
        uint256 total = uint256(a.accepted) + uint256(a.rejected);
        if (total == 0) return (false, 0);
        return (true, (100 * (uint256(a.accepted) - uint256(a.late))) / total);
    }

    // ---------------------------------------------------------------------
    // View
    // ---------------------------------------------------------------------

    /// @notice Urutan tahap rantai pasok yang diizinkan (alur lurus, tanpa pemecahan batch).
    function isValidTransition(Role from, Role to) public pure returns (bool) {
        return
            (from == Role.Producer && to == Role.Processor) ||
            (from == Role.Processor && to == Role.Distributor) ||
            (from == Role.Distributor && to == Role.Retailer);
    }

    function getActor(address account) external view returns (Actor memory) {
        return _actors[account];
    }

    function getActors() external view returns (address[] memory) {
        return _actorList;
    }

    function actorCount() external view returns (uint256) {
        return _actorList.length;
    }

    function getProduct(uint256 productId) external view productExists(productId) returns (Product memory) {
        return _products[productId];
    }

    function getPendingTransfer(
        uint256 productId
    ) external view productExists(productId) returns (PendingTransfer memory) {
        return _pending[productId];
    }

    function getTransferHistory(
        uint256 productId
    ) external view productExists(productId) returns (TransferRecord[] memory) {
        return _history[productId];
    }

    function transferDeadline() external view returns (uint256) {
        return uint256(transferDeadlineDays) * 1 days;
    }
}
