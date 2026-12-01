import { Role } from "../../lib/roles.js";

// Menu samping per peran, mengikuti prototipe Figma (Skenario 3-7).
// "scenario" menandai skenario Figma tempat layar itu dirancang.
const PAGES = {
  ringkasan: { label: "Ringkasan", title: "Ringkasan" },
  batch: { label: "Batch produk", title: "Batch produk" },
  "serah-terima": { label: "Serah terima", title: "Serah terima" },
  "batch-dimiliki": { label: "Batch dimiliki", title: "Batch dimiliki" },
  stok: { label: "Stok toko", title: "Stok toko" },
  riwayat: { label: "Riwayat", title: "Riwayat serah terima" },
  pelaku: { label: "Pelaku", title: "Pelaku" },
  "batas-waktu": { label: "Batas waktu", title: "Batas waktu serah terima" },
  akun: { label: "Akun saya", title: "Akun saya" },
};

const NAV = {
  [Role.Admin]: {
    scenario: 5,
    groups: [
      { label: "Administrasi", items: ["pelaku", "batas-waktu"] },
      { label: "Akun", items: ["akun"] },
    ],
  },
  [Role.Producer]: {
    scenario: 4,
    groups: [
      { label: "Operasional", items: ["ringkasan", "batch", "serah-terima"] },
      { label: "Akun", items: ["riwayat", "akun"] },
    ],
  },
  [Role.Processor]: {
    scenario: 3,
    groups: [
      { label: "Operasional", items: ["ringkasan", "serah-terima", "batch-dimiliki"] },
      { label: "Akun", items: ["riwayat", "akun"] },
    ],
  },
  [Role.Distributor]: {
    scenario: 6,
    groups: [
      { label: "Operasional", items: ["ringkasan", "serah-terima", "batch-dimiliki"] },
      { label: "Akun", items: ["riwayat", "akun"] },
    ],
  },
  [Role.Retailer]: {
    scenario: 7,
    groups: [
      { label: "Operasional", items: ["ringkasan", "serah-terima", "stok"] },
      { label: "Akun", items: ["riwayat", "akun"] },
    ],
  },
};

export function navFor(role) {
  const nav = NAV[role];
  if (!nav) return { scenario: null, groups: [] };
  return {
    scenario: nav.scenario,
    groups: nav.groups.map((g) => ({ label: g.label, items: g.items.map((key) => ({ key, ...PAGES[key] })) })),
  };
}

export function homePathFor(role) {
  return role === Role.Admin ? "pelaku" : "ringkasan";
}

export function pageInfo(key) {
  return PAGES[key];
}

/** Path halaman pelaku yang masih memakai Placeholder. */
const IMPLEMENTED = ["akun", "serah-terima", "ringkasan", "batch-dimiliki", "riwayat", "pelaku", "batas-waktu", "batch", "stok"];
export const roleRoutes = Object.keys(PAGES)
  .filter((k) => !IMPLEMENTED.includes(k))
  .map((path) => ({ path }));
