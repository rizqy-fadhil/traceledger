import { useEffect, useState } from "react";
import { useWallet } from "../../../wallet/WalletContext.jsx";
import { useLedger } from "../../../wallet/LedgerContext.jsx";
import { Notice, SkeletonRows } from "../../../components/ui.jsx";
import { getWriteContract } from "../../../lib/contract.js";
import { describeTxError, isUserRejection, sendTx } from "../../../lib/tx.js";
import { formatNumber, shortHash } from "../../../lib/format.js";

const SCOPE = "/app/batas-waktu";
const MIN = 1;
const MAX = 30;

/** E10 Batas waktu serah terima. */
export default function Deadline() {
  const wallet = useWallet();
  const ledger = useLedger();
  const current = ledger.data?.deadlineDays;
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("idle");
  const [failure, setFailure] = useState(null);

  useEffect(() => {
    if (current != null) setValue(String(current));
  }, [current]);

  async function submit(e) {
    e.preventDefault();
    setFailure(null);
    const days = Number(value);
    if (!/^\d+$/.test(value.trim()) || days < MIN || days > MAX) {
      setError(`Isi bilangan bulat ${MIN} sampai ${MAX}.`);
      return;
    }
    if (days === current) {
      setError(`Batas waktu sudah ${current} hari.`);
      return;
    }
    setError("");
    const contract = getWriteContract(await wallet.getSigner());
    try {
      const receipt = await sendTx(() => contract.setTransferDeadline(days), {
        onSigning: () => setPhase("signing"),
        onSubmitted: (hash) => {
          setPhase("mining");
          ledger.setBanner({
            scope: SCOPE,
            tone: "info",
            title: "Menunggu konfirmasi blok.",
            body: `Transaksi ${shortHash(hash)} sudah dikirim. Batas waktu baru berlaku setelah transaksi masuk blok.`,
          });
        },
      });
      ledger.setBanner({
        scope: SCOPE,
        tone: "info",
        title: `Batas waktu diubah dari ${current} menjadi ${days} hari.`,
        body: `Transaksi ${shortHash(receipt.hash)} masuk blok ${formatNumber(
          receipt.blockNumber
        )}. Berlaku untuk serah terima yang diajukan mulai sekarang.`,
      });
      await ledger.refresh();
    } catch (err) {
      console.error(err);
      ledger.setBanner(null);
      setFailure(
        isUserRejection(err)
          ? {
              title: "Transaksi dibatalkan di dompet.",
              body: `Anda menolak permintaan tanda tangan di MetaMask. Batas waktu tetap ${current} hari.`,
            }
          : { title: "Batas waktu belum bisa diubah.", body: describeTxError(err, contract) }
      );
    } finally {
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";

  return (
    <>
      <div className="page-head">
        <h1 className="h1">Batas waktu serah terima</h1>
        <p className="small muted">
          Jangka waktu maksimal antara pengajuan dan penerimaan sebelum serah terima dihitung terlambat.
        </p>
      </div>

      <div className="grid-main-side">
        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Pengaturan</h2>
            {current != null && <span className="small muted">Nilai saat ini: {current} hari</span>}
          </div>
          {current == null ? (
            <div className="panel-body">
              {ledger.error ? (
                <Notice tone="danger" title="Pengaturan belum bisa dibaca.">
                  <button className="link" onClick={ledger.refresh}>
                    Coba lagi
                  </button>
                </Notice>
              ) : (
                <SkeletonRows count={1} />
              )}
            </div>
          ) : (
            <form className="panel-body stack" onSubmit={submit} noValidate>
              {failure && (
                <Notice tone="danger" title={failure.title} role="alert">
                  {failure.body}
                </Notice>
              )}
              <div className="field">
                <label htmlFor="hari">Batas waktu (hari)</label>
                <input
                  id="hari"
                  className={`input input-num ${error ? "input-error" : ""}`}
                  inputMode="numeric"
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError("");
                  }}
                  disabled={busy}
                  aria-invalid={Boolean(error)}
                  aria-describedby="hari-hint"
                />
                <p id="hari-hint" className={error ? "field-error" : "field-hint"}>
                  {error || `Bilangan bulat ${MIN} sampai ${MAX}.`}
                </p>
              </div>
              <div className="form-actions">
                {busy ? (
                  <span className="btn btn-busy" aria-disabled="true">
                    {phase === "signing" ? "Menunggu dompet" : "Menunggu blok"}
                  </span>
                ) : (
                  <button className="btn" type="submit">
                    Simpan perubahan
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => {
                    setValue(String(current));
                    setError("");
                    setFailure(null);
                  }}
                >
                  Batal
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="h2">Dampak perubahan</h2>
          </div>
          <div className="panel-body stack small">
            <p>
              Berlaku untuk serah terima yang diajukan setelah perubahan disimpan. Serah terima yang sudah diajukan memakai
              batas lama.
            </p>
            <p>Menyimpan perubahan mengirim transaksi dari dompet admin dan memerlukan tanda tangan di MetaMask.</p>
            <p>
              Batas yang terlalu pendek membuat skor pelaku turun karena keterlambatan yang wajar, misalnya pengiriman
              antarpulau.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
