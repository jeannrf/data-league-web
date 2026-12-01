import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import Shell from "../components/Shell";
import AuthModal from "../components/AuthModal";
import { BASES_RETOS, REPO_RETOS, retos } from "../config";
import { useAuth } from "../lib/auth";
import { firebaseConfigured } from "../lib/firebase";
import { TrackLleno, YaEligio, elegirTrack, useAhora, useConfigTrack, useElecciones, useLider, useOcupados, type Eleccion } from "../lib/track";

const dos = (n: number) => String(n).padStart(2, "0");
function faltan(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h > 0 ? `${h}:` : ""}${dos(m)}:${dos(s % 60)}`;
}
const nombreReto = (id: string) => retos.find((r) => r.id === id)?.nombre ?? id;

/** Número que «salta» cada vez que cambia: se nota cuando otro equipo toma una vacante. */
function Vivo({ valor, className = "" }: { valor: number; className?: string }) {
  const [k, setK] = useState(0);
  const prev = useRef(valor);
  useEffect(() => { if (prev.current !== valor) { prev.current = valor; setK((x) => x + 1); } }, [valor]);
  return <span key={k} className={`${className} ${k ? "trk-pop" : ""}`}>{valor}</span>;
}

/** Tablero de vacantes, en vivo. Si `onSel` existe, cada reto es un botón para elegirlo. */
function Tablero({ cupo, ocupados, elecciones, sel, mia, onSel, bloqueado }: {
  cupo: number; ocupados: Record<string, number>; elecciones: Eleccion[];
  sel?: string | null; mia?: Eleccion; onSel?: (id: string) => void; bloqueado?: boolean;
}) {
  return (
    <ol className="trk-board">
      {retos.map((r) => {
        const oc = Math.min(cupo, ocupados[r.id] ?? 0);
        const libres = Math.max(0, cupo - oc);
        const full = libres === 0;
        const elegido = mia?.track === r.id;
        const pct = cupo ? (oc / cupo) * 100 : 0;
        const nivel = full ? "is-full" : libres <= 5 ? "is-low" : "";
        const equipos = elecciones.filter((e) => e.track === r.id);
        const inner = (
          <>
            <span className="trk-head">
              <span className="display trk-num" aria-hidden="true">{r.id}</span>
              <span className="trk-vac" aria-live="polite">
                {elegido ? <b className="text-accent">Tu reto</b>
                  : full ? <b>Lleno</b>
                  : <><Vivo valor={libres} className="display trk-libres" /><span className="trk-de">/ {cupo} vacantes</span></>}
              </span>
            </span>
            <span className="block text-left">
              <span className="sr-only">Reto {r.id}: </span>
              <span className="block text-xl font-bold leading-tight text-ink">{r.nombre}</span>
              <span className="mt-2 block text-[0.95rem] text-soft">{r.descripcion}</span>
              <span className="mt-2 block text-[0.8rem] font-bold uppercase tracking-wide text-muted">{r.metrica}</span>
            </span>
            <span className="trk-bar" role="progressbar" aria-label={`Vacantes ocupadas del reto ${r.id}`} aria-valuemin={0} aria-valuemax={cupo} aria-valuenow={oc}>
              <span style={{ width: `${pct}%` }} />
            </span>
            {!full && libres <= 5 && !elegido && <span className="trk-warn">¡Quedan {libres}!</span>}
            {equipos.length > 0 && (
              <span className="trk-teams">{equipos.map((e) => <span key={e.uid} className={e.uid === mia?.uid ? "is-me" : ""}>{e.nombreEquipo}</span>)}</span>
            )}
          </>
        );
        const cls = `trk-card ${nivel} ${sel === r.id || elegido ? "is-sel" : ""}`;
        return (
          <li key={r.id} className={cls}>
            {onSel
              ? <button type="button" className="trk-pick" disabled={bloqueado || full} aria-pressed={sel === r.id} onClick={() => onSel(r.id)}>{inner}</button>
              : <div className="trk-pick">{inner}</div>}
            <span className="trk-links">
              <a href={r.kaggle} target="_blank" rel="noreferrer">Ver reto en Kaggle ↗</a>
              <a href={r.plantilla} target="_blank" rel="noreferrer">Plantilla de envío ↗</a>
            </span>
          </li>
        );
      })}
    </ol>
  );
}


/** Material para decidir antes de elegir. */
function Material() {
  return (
    <p className="trk-info">
      <span>Antes de elegir, revisa:</span>
      <a href={BASES_RETOS} target="_blank" rel="noreferrer">Bases oficiales (PDF) ↗</a>
      <a href={REPO_RETOS} target="_blank" rel="noreferrer">Repositorio: guías, diccionario de datos y plantillas ↗</a>
    </p>
  );
}

/** Últimas elecciones, la más reciente arriba. */
function Feed({ elecciones }: { elecciones: Eleccion[] }) {
  const ult = [...elecciones].reverse().slice(0, 8);
  if (!ult.length) return null;
  return (
    <section className="mt-10" aria-label="Últimas elecciones">
      <p className="acc-kicker">En vivo</p>
      <ul className="trk-feed" aria-live="polite">
        {ult.map((e) => (
          <li key={e.uid}>
            <span className="trk-dot" aria-hidden="true" />
            <b className="text-ink">{e.nombreEquipo}</b> eligió el reto {e.track}
            <span className="text-muted"> · {e.creadoEn?.toDate().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) ?? "ahora"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ElegirTrack() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const lider = useLider(user);
  const cfg = useConfigTrack();
  const ahora = useAhora();
  const ocupados = useOcupados();
  const elecciones = useElecciones(undefined, Boolean(user));
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const abierta = ahora >= cfg.desde.getTime() && !cfg.cerrada;
  const mia = user ? elecciones.find((e) => e.uid === user.uid) : undefined;

  // Si el reto seleccionado se llena mientras se decide, se suelta la selección y se avisa.
  useEffect(() => {
    if (sel && !mia && (ocupados[sel] ?? 0) >= cfg.cupo) { setSel(null); setMsg(`¡Se acabaron las vacantes del reto ${sel}! Elige otro.`); }
  }, [ocupados, sel, cfg.cupo, mia]);

  async function confirmar() {
    if (!user || !sel || !lider?.ok) return;
    if (!window.confirm(`¿Elegir el reto ${sel}: «${nombreReto(sel)}»? Es definitivo: no se puede cambiar.`)) return;
    setBusy(true); setMsg("");
    try {
      await elegirTrack(user, sel, lider.nombreEquipo ?? "", cfg.cupo);
      setSel(null);
    } catch (e) {
      if (e instanceof TrackLleno) setMsg("¡Te ganaron! Ese reto se llenó justo ahora. Elige otro.");
      else if (e instanceof YaEligio) setMsg("Tu equipo ya eligió su reto.");
      else { console.error("elegirTrack:", e); setMsg("No se pudo guardar tu elección (puede que el reto se haya llenado). Inténtalo de nuevo."); }
      setSel(null);
    }
    setBusy(false);
  }

  let body;
  if (!firebaseConfigured) body = <p className="text-xl text-ink">Falta configurar Firebase.</p>;
  else if (loading || (user && lider === undefined)) body = <p role="status" className="text-xl text-ink">Cargando…</p>;
  else if (!user) body = (
    <>
      <p className="text-xl text-ink">Inicia sesión con la cuenta de Google del líder de tu equipo.</p>
      <AuthModal open onClose={() => navigate("/")} onSignedIn={() => undefined} title="Inicia sesión" text="Solo el líder de un equipo aprobado puede elegir el reto." />
    </>
  );
  else if (!lider?.ok) body = (
    <>
      <h1 className="title h-lg">Elección de reto</h1>
      <p className="measure mt-4 text-xl text-ink">Solo el líder de un equipo aprobado puede elegir el reto. Si eres parte de un equipo, pídele a tu líder que entre con su cuenta.</p>
      <Link to="/cuenta" className="btn btn-ghost mt-8 no-underline">Volver a mi cuenta</Link>
    </>
  );
  else if (!abierta && !mia) body = (
    <>
      <p className="acc-kicker">{lider.nombreEquipo}</p>
      <h1 className="title h-lg">Elige tu track</h1>
      {cfg.cerrada
        ? <p className="measure mt-4 text-xl text-ink">La elección de retos está cerrada.</p>
        : <>
            <p className="measure mt-4 text-xl text-ink">Abre el {cfg.desde.toLocaleString("es-PE", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. Hay {cfg.cupo} vacantes por reto: el primero que confirma, se la lleva.</p>
            <p className="display mt-8 text-6xl text-accent" role="timer" aria-live="off">{faltan(cfg.desde.getTime() - ahora)}</p>
          </>}
      <Material />
      <div className="mt-8"><Tablero cupo={cfg.cupo} ocupados={ocupados} elecciones={elecciones} /></div>
    </>
  );
  else body = (
    <>
      <p className="acc-kicker">{lider.nombreEquipo}</p>
      <h1 className="title h-lg">{mia ? "Tu reto" : "Elige tu track"}</h1>
      {mia
        ? <p className="measure mt-4 text-xl text-ink">Tu equipo compite en el <b className="text-accent">reto {mia.track}: «{nombreReto(mia.track)}»</b>. ¡Mucha suerte!</p>
        : <p className="measure mt-4 text-xl text-ink">Selecciona el reto que desees y confírmalo. Hay {cfg.cupo} vacantes por reto y bajan en vivo: el primero que confirma, se la lleva. La elección es definitiva.</p>}
      <Material />
      {msg && <p className="err mt-4" role="alert">{msg}</p>}
      <div className="mt-8">
        <Tablero cupo={cfg.cupo} ocupados={ocupados} elecciones={elecciones} sel={sel} mia={mia}
          onSel={mia ? undefined : (id) => { setSel(id); setMsg(""); }} bloqueado={busy} />
      </div>
      {!mia && (
        <div className="trk-confirm">
          <button type="button" className="btn" disabled={!sel || busy} onClick={() => void confirmar()}>
            {busy ? "Guardando…" : sel ? `Confirmar reto ${sel}` : "Selecciona un reto"}
          </button>
        </div>
      )}
      {mia && <a href={retos.find((r) => r.id === mia.track)?.kaggle} target="_blank" rel="noreferrer" className="btn btn-ghost mt-8 no-underline">Ir al reto en Kaggle</a>}
      <Feed elecciones={elecciones} />
    </>
  );

  return <Shell><div className="wrap py-10 md:py-16">{body}</div></Shell>;
}
