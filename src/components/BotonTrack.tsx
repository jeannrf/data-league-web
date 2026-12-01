import { Link } from "react-router";
import { useAuth } from "../lib/auth";
import { useAhora, useConfigTrack, useLider } from "../lib/track";

/** «Elige tu track»: aparece solo a líderes de equipos aprobados, con sesión iniciada, desde la hora de apertura. */
export default function BotonTrack({ className = "btn no-underline", onNavigate, conContador }: { className?: string; onNavigate?: () => void; conContador?: boolean }) {
  const { user } = useAuth();
  const lider = useLider(user);
  const cfg = useConfigTrack();
  const ahora = useAhora();
  if (!user || !lider?.ok || cfg.cerrada) return null;
  if (ahora < cfg.desde.getTime()) {
    if (!conContador) return null;
    const s = Math.floor((cfg.desde.getTime() - ahora) / 1000);
    const p = (n: number) => String(n).padStart(2, "0");
    return <p className="w-full font-bold text-ink" role="timer">La elección de reto abre en <span className="tnum text-accent">{Math.floor(s / 3600) > 0 ? `${Math.floor(s / 3600)}:` : ""}{p(Math.floor((s % 3600) / 60))}:{p(s % 60)}</span></p>;
  }
  return <Link to="/elegir-track" onClick={onNavigate} className={className}>Elige tu track</Link>;
}
