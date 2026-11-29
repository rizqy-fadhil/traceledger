// Harus sama dengan enum Role dan Status di TraceLedger.sol
export const Role = { None: 0, Admin: 1, Producer: 2, Processor: 3, Distributor: 4, Retailer: 5 };
export const Status = { Owned: 0, Pending: 1, Delivered: 2 };

export const ROLE_LABEL = {
  [Role.None]: "Belum terdaftar",
  [Role.Admin]: "Admin",
  [Role.Producer]: "Produsen",
  [Role.Processor]: "Pengolah",
  [Role.Distributor]: "Distributor",
  [Role.Retailer]: "Toko",
};

/** Jumlah tahap dalam alur lurus Produsen -> Pengolah -> Distributor -> Toko */
export const TOTAL_STAGES = 4;

export const roleLabel = (role) => ROLE_LABEL[Number(role)] ?? "Tidak dikenal";
