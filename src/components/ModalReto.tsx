import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "../lib/auth";
import { db } from "../lib/firebase";
import { retos } from "../config";
import { useAhora, useConfigTrack, useLider, useOcupados } from "../lib/track";

const VISTO = "dl-modal-reto";

/**
 * Aviso al entrar a la web cuando la elección de retos está abierta.
 * Líder aprobado que aún no eligió: botón directo. Sin sesión: invita a iniciar sesión.
 * Integrantes, equipos que ya eligieron o elección cerrada: no se muestra. Se cierra una vez por pestaña.
 */
export default function ModalReto() {
  const ref = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { user, loading, signInGoogle } = useAuth();
  const lider = useLider(user);
  const cfg = useConfigTrack();
  const ahora = useAhora();
  const ocupados = useOcupados();
  const [yaEligio, setYaEligio] = useState<boolean | undefined>(undefined);
  const [cerrado, setCerrado] = useState(() => sessionStorage.getItem(VISTO) === "1");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!user || !db || !lider?.ok) { setYaEligio(undefined); return; }
    getDoc(doc(db, "eleccionesTrack", user.uid)).then((s) => setYaEligio(s.exists())).catch(() => setYaEligio(false));
  }, [user, lider]);

  const abierta = !cfg.cerrada && ahora >= cfg.desde.getTime();
  const libres = retos.reduce((n, r) => n + Math.max(0, cfg.cupo - (ocupados[r.id] ?? 0)), 0);
  const modo: "lider" | "visita" | null = !abierta || loading || cerrado || libres === 0 ? null
    : !user ? "visita"
    : lider?.ok && yaEligio === false ? "lider"
    : null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (modo && !d.open) d.showModal();
    if (!modo && d.open) d.close();
  }, [modo]);

  function cerrar() { sessionStorage.setItem(VISTO, "1"); setCerrado(true); }
  function ir() { sessionStorage.setItem(VISTO, "1"); navigate("/elegir-track"); }
  async function entrar() {
    setBusy(true); setMsg("");
    const err = await signInGoogle();
    setBusy(false);
    if (err) setMsg(err); else ir();
  }

  return (
    <dialog ref={ref} className="auth-modal" aria-labelledby="mr-title" onClose={cerrar}
      onClick={(e) => { if (e.target === ref.current) cerrar(); }}>
      <div className="auth-box">
        <button type="button" className="auth-x" aria-label="Cerrar" onClick={cerrar}>×</button>
        <p className="text-[0.8rem] font-black uppercase tracking-[0.16em] text-accent"><span className="trk-dot mr-2 inline-block animate-pulse" aria-hidden="true" />En vivo</p>
        <h2 id="mr-title" className="title mt-2 text-[clamp(1.9rem,5.5vw,2.75rem)]">
          {modo === "lider" ? "¡Ya puedes elegir tu reto!" : "¡La elección de retos está abierta!"}
        </h2>
        <p className="mt-4 text-ink">
          {modo === "lider"
            ? <>Tu equipo{lider?.nombreEquipo ? <> <b>{lider.nombreEquipo}</b></> : null} ya puede elegir. Las vacantes se acaban: el primero que confirma, se la lleva.</>
            : <>Si lideras un equipo aprobado, inicia sesión con tu cuenta de Google para elegir el reto de tu equipo.</>}
        </p>
        <ul className="mt-6 grid gap-2">
          {retos.map((r) => {
            const l = Math.max(0, cfg.cupo - (ocupados[r.id] ?? 0));
            return (
              <li key={r.id} className="flex items-center justify-between gap-4 border-b border-line pb-2">
                <span className="min-w-0 text-soft"><b className="text-ink">Reto {r.id}</b> · {r.nombre}</span>
                <span className={`shrink-0 font-bold ${l === 0 ? "text-muted" : l <= 5 ? "text-danger" : "text-accent"}`}>{l === 0 ? "Lleno" : `${l} vacantes`}</span>
              </li>
            );
          })}
        </ul>
        {modo === "lider"
          ? <button type="button" className="btn mt-8 w-full" onClick={ir}>Elegir mi reto</button>
          : <button type="button" className="btn mt-8 w-full" disabled={busy} onClick={() => void entrar()}>{busy ? "Abriendo Google…" : "Soy líder: iniciar sesión"}</button>}
        {msg && <p role="alert" className="err mt-4">{msg}</p>}
        <button type="button" className="link-btn mt-5" onClick={cerrar}>Ahora no</button>
      </div>
    </dialog>
  );
}
