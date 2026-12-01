import os from "node:os";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const PORT = 5173;

// Adapter yang tidak bisa dijangkau HP: mesin virtual, WSL/Hyper-V, VPN, dan sejenisnya.
const VIRTUAL = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth|docker|Tailscale|ZeroTier|vpn/i;
// Mobile hotspot Windows muncul sebagai "Local Area Connection* N" dengan IP 192.168.137.1.
const isHotspot = (name, address) => /Local Area Connection\*/i.test(name) || address.startsWith("192.168.137.");
const isWifi = (name) => /Wi-?Fi|WLAN|Wireless|^wl/i.test(name);

/**
 * IPv4 LAN yang bisa dibuka HP. Hotspot laptop didahulukan (bila dinyalakan, HP memang tersambung ke
 * sana), lalu Wi-Fi, lalu adapter fisik lain.
 */
export function detectLanAddress() {
  const candidates = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" && a.family !== 4) continue;
      if (a.internal || a.address.startsWith("169.254.")) continue;
      // Host-only VirtualBox memakai 192.168.56.x walaupun nama adapternya hanya "Ethernet 2"
      if (a.address.startsWith("192.168.56.")) continue;
      const rank = isHotspot(name, a.address) ? 0 : isWifi(name) ? 1 : 2;
      candidates.push({ name, address: a.address, rank });
    }
  }
  candidates.sort((x, y) => x.rank - y.rank);
  return candidates[0] ?? null;
}

// Dev server diekspos ke jaringan (npm run dev:lan = vite --host)
const exposed = process.argv.some((a) => a === "--host" || a.startsWith("--host="));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const define = {};
  let lan = null;

  // Hanya saat dev:lan dan VITE_PUBLIC_URL kosong: QR berisi IP laptop walaupun halaman dibuka lewat localhost.
  // Build produksi tidak tersentuh.
  if (command === "serve" && exposed && !env.VITE_PUBLIC_URL) {
    lan = detectLanAddress();
    if (lan) define["import.meta.env.VITE_PUBLIC_URL"] = JSON.stringify(`http://${lan.address}:${PORT}`);
  }

  return {
    plugins: [
      react(),
      {
        name: "traceledger-lan-url",
        configureServer(server) {
          if (!exposed) return;
          server.httpServer?.once("listening", () => {
            setTimeout(() => {
              const log = server.config.logger;
              if (env.VITE_PUBLIC_URL) {
                log.info(`\n  Alamat di QR: ${env.VITE_PUBLIC_URL} (dari VITE_PUBLIC_URL)\n`);
              } else if (lan) {
                log.info(`\n  Buka dari HP: http://${lan.address}:${PORT}  (adapter "${lan.name}")`);
                log.info(`  QR berisi alamat ini. HP harus terhubung ke Wi-Fi yang sama dengan laptop.\n`);
              } else {
                log.warn("\n  Alamat LAN tidak ditemukan. Sambungkan laptop ke Wi-Fi atau nyalakan Mobile hotspot.\n");
              }
            }, 50);
          });
        },
      },
    ],
    define,
    // Port tetap supaya alamat di QR tidak meleset bila 5173 sedang dipakai
    server: { port: PORT, strictPort: true },
  };
});
