import { useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import { getAddress, isAddress } from "ethers";
import { PublicLayout, SkeletonRows } from "../../components/ui.jsx";
import { loadActor } from "../../lib/contract.js";
import { formatDateLong } from "../../lib/format.js";
import { Role, roleLabel } from "../../lib/roles.js";

/** A2 Rincian skor pelaku. */
export default function ActorScore() {
  const { address: raw } = useParams();
  const { actors, deadlineDays, product, label } = useOutletContext();
  const address = isAddress(raw) ? getAddress(raw) : null;
  const [actor, setActor] = useState(address ? actors[address] : null);
  const [failed, setFailed] = useState(false);

  // Pelaku di luar riwayat batch ini tetap bisa dibuka lewat URL
  useEffect(() => {
    if (!address || actors[address]) return;
    loadActor(address)
      .then(setActor)
      .catch(() => setFailed(true));
  }, [address, actors]);

  const back = (
    <p>
      <Link to={`/p/${product.id}`}>Kembali ke riwayat {label}</Link>
    </p>
  );

  if (!address || failed || (actor && actor.role === Role.None)) {
    return (
      <PublicLayout>
        <div className="stack-lg">
          {back}
          <p>Alamat ini tidak terdaftar sebagai pelaku TraceLedger.</p>
        </div>
      </PublicLayout>
    );
  }
  if (!actor) {
    return (
      <PublicLayout>
        <div className="stack-lg">
          {back}
          <SkeletonRows count={3} />
        </div>
      </PublicLayout>
    );
  }

  const { accepted: A, rejected: R, late: L } = actor;
  const exact = A + R > 0 ? (100 * (A - L)) / (A + R) : 0;
  const exactText = exact.toLocaleString("id-ID", { maximumFractionDigits: 1 });

  return (
    <PublicLayout>
      <article className="stack-lg">
        {back}

        <section className="stack-sm">
          <p className="micro muted">{roleLabel(actor.role)}</p>
          <h1 className="h1-mobile">{actor.name}</h1>
          <p className="mono muted break">{actor.address}</p>
          <p className="muted">
            Terdaftar sejak {formatDateLong(actor.registeredAt)}
            {!actor.isActive && ". Peran pelaku ini sudah dicabut admin."}
          </p>
        </section>

        <section className="stack-sm">
          {actor.hasHistory ? (
            <>
              <p className="display">{actor.score}</p>
              <p className="small muted">dari 100, dihitung dari serah terima yang diajukan pelaku ini</p>
            </>
          ) : (
            <>
              <p className="h2">Belum ada riwayat</p>
              <p className="small muted">
                Skor dihitung dari serah terima yang diajukan pelaku. Pelaku ini belum pernah mengajukan serah terima.
              </p>
            </>
          )}
        </section>

        <section>
          <ul className="rows">
            <li>
              <span>Diterima</span>
              <span>{A}</span>
            </li>
            <li>
              <span>Ditolak</span>
              <span className={R > 0 ? "red" : undefined}>{R}</span>
            </li>
            <li>
              <span>Terlambat</span>
              <span className={L > 0 ? "red" : undefined}>{L}</span>
            </li>
            <li className="row-total">
              <span>Skor</span>
              <span>{actor.hasHistory ? actor.score : "–"}</span>
            </li>
          </ul>
          {actor.hasHistory && (
            <p className="mono muted" style={{ marginTop: "var(--s-3)" }}>
              100 × ({A} − {L}) / ({A} + {R}) = {exactText}
              {Number.isInteger(exact) ? "" : ", dibulatkan ke bawah"}
            </p>
          )}
        </section>

        <p className="small muted">Batas waktu serah terima: {deadlineDays} hari, ditetapkan admin.</p>
      </article>
    </PublicLayout>
  );
}
