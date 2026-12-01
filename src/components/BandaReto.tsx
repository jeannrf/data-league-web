import Countdown from "./Countdown";
import BotonTrack from "./BotonTrack";
import { useAhora, useConfigTrack } from "../lib/track";

/** Franja de la portada: cuenta regresiva para la elección de retos y, al abrir, el botón para líderes. */
export default function BandaReto() {
  const cfg = useConfigTrack();
  const ahora = useAhora();
  const abierta = !cfg.cerrada && ahora >= cfg.desde.getTime();
  const cuando = cfg.desde.toLocaleString("es-PE", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
  return (
    <>
      <div>
        <p className="text-[0.8rem] font-black uppercase tracking-[0.16em] text-muted">Elección de retos · solo líderes</p>
        <p className="display mt-1 text-[clamp(1.4rem,3.4vw,2rem)] leading-none">
          {cfg.cerrada ? "Elección cerrada" : abierta ? "¡Ya está abierta!" : cuando}
        </p>
      </div>
      {cfg.cerrada ? null : abierta
        ? <div className="flex flex-wrap items-center gap-4"><BotonTrack /><span className="text-soft">{cfg.cupo} vacantes por reto. Primero que confirma, se la lleva.</span></div>
        : <Countdown hasta={cfg.desde} que="la elección de retos" fin={null} />}
    </>
  );
}
