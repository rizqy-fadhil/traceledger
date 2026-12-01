import { Navigate, Route, Routes } from "react-router-dom";
import ProductRoute from "./pages/public/ProductRoute.jsx";
import VerifyProduct from "./pages/public/VerifyProduct.jsx";
import ActorScore from "./pages/public/ActorScore.jsx";
import SupportingFiles from "./pages/public/SupportingFiles.jsx";
import ChainProof from "./pages/public/ChainProof.jsx";
import CheckProduct from "./pages/public/CheckProduct.jsx";
import SignIn from "./pages/auth/SignIn.jsx";
import AppShell from "./pages/app/AppShell.jsx";
import { roleRoutes } from "./pages/app/roleNav.js";
import Placeholder from "./pages/app/Placeholder.jsx";
import MyAccount from "./pages/app/MyAccount.jsx";
import Transfers from "./pages/app/Transfers.jsx";
import ProposeTransfer from "./pages/app/ProposeTransfer.jsx";
import Overview from "./pages/app/Overview.jsx";
import OwnedBatches from "./pages/app/OwnedBatches.jsx";
import History from "./pages/app/History.jsx";
import Actors from "./pages/app/admin/Actors.jsx";
import Deadline from "./pages/app/admin/Deadline.jsx";
import Batches from "./pages/app/producer/Batches.jsx";
import BatchDetail from "./pages/app/producer/BatchDetail.jsx";
import RegisterBatch from "./pages/app/producer/RegisterBatch.jsx";
import Stock from "./pages/app/retailer/Stock.jsx";

export default function App() {
  return (
    <Routes>
      {/* Konsumen: tanpa akun, tanpa dompet. QR Code berisi URL /p/<id>. */}
      <Route path="/periksa" element={<CheckProduct />} />
      <Route path="/p/:batchId" element={<ProductRoute />}>
        <Route index element={<VerifyProduct />} />
        <Route path="pelaku/:address" element={<ActorScore />} />
        <Route path="berkas" element={<SupportingFiles />} />
        <Route path="bukti" element={<ChainProof />} />
      </Route>

      {/* Pelaku rantai pasok: masuk dengan MetaMask */}
      <Route path="/masuk" element={<SignIn />} />
      <Route path="/app" element={<AppShell />}>
        <Route index element={<Navigate to="ringkasan" replace />} />
        <Route path="akun" element={<MyAccount />} />
        <Route path="serah-terima" element={<Transfers />} />
        <Route path="serah-terima/ajukan" element={<ProposeTransfer />} />
        <Route path="ringkasan" element={<Overview />} />
        <Route path="batch-dimiliki" element={<OwnedBatches />} />
        <Route path="riwayat" element={<History />} />
        <Route path="pelaku" element={<Actors />} />
        <Route path="batas-waktu" element={<Deadline />} />
        <Route path="batch" element={<Batches />} />
        <Route path="batch/daftar" element={<RegisterBatch />} />
        <Route path="batch/:batchId" element={<BatchDetail />} />
        <Route path="stok" element={<Stock />} />
        {roleRoutes.map((r) => (
          <Route key={r.path} path={r.path} element={<Placeholder />} />
        ))}
      </Route>

      <Route path="/" element={<Navigate to="/masuk" replace />} />
      <Route path="*" element={<Navigate to="/masuk" replace />} />
    </Routes>
  );
}
