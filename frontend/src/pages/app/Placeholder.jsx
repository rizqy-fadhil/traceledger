import { useOutletContext } from "react-router-dom";
import { roleLabel } from "../../lib/roles.js";

/** Penanda halaman yang belum dikerjakan. Diganti satu per satu saat Skenario 3-7 dibangun. */
export default function Placeholder() {
  const { actor, page, scenario } = useOutletContext();
  return (
    <>
      <div className="page-head">
        <h1 className="h1">{page?.title}</h1>
        <p className="small muted">
          Halaman {roleLabel(actor.role)} ini mengikuti Skenario {scenario} di prototipe dan sedang dikerjakan.
        </p>
      </div>
      <section className="panel">
        <div className="panel-body">
          <p className="small muted">Belum ada isi.</p>
        </div>
      </section>
    </>
  );
}
