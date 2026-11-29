import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PublicLayout } from "../../components/ui.jsx";
import { parseBatchId } from "../../lib/format.js";

/** Pintu masuk konsumen bila tidak memindai QR: ketik ID batch yang tertera di kemasan. */
export default function CheckProduct() {
  const navigate = useNavigate();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function submit(e) {
    e.preventDefault();
    const id = parseBatchId(value);
    if (!id) {
      setError("Tulis ID seperti pada label, misalnya TL-0007.");
      return;
    }
    navigate(`/p/${id}`);
  }

  return (
    <PublicLayout centered footer={false}>
      <div className="stack-lg">
        <div className="stack-sm">
          <h1 className="h1-mobile">Periksa asal produk</h1>
          <p>
            Pindai kode QR pada kemasan dengan kamera ponsel. Halaman riwayat produk akan terbuka tanpa perlu akun atau
            aplikasi.
          </p>
        </div>

        <form className="stack" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="batch">Atau ketik ID batch di label</label>
            <input
              id="batch"
              className={`input ${error ? "input-error" : ""}`}
              placeholder="TL-0007"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError("");
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "batch-error" : undefined}
              autoComplete="off"
            />
            {error && (
              <p id="batch-error" className="small red">
                {error}
              </p>
            )}
          </div>
          <div>
            <button className="btn" type="submit">
              Periksa
            </button>
          </div>
        </form>

        <p className="small muted">
          Pelaku rantai pasok? <Link to="/masuk">Masuk dengan dompet</Link>
        </p>
      </div>
    </PublicLayout>
  );
}
