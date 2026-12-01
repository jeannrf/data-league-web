import { useEffect, useState } from "react";
import { collection, doc, getDoc, onSnapshot, runTransaction, serverTimestamp, type Firestore, type Timestamp } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "./firebase";
import { CUPO_RETO, EDICION, ELECCION_TRACK_DESDE } from "../config";

export type Eleccion = { uid: string; track: string; nombreEquipo: string; creadoEn?: Timestamp };
export type ConfigTrack = { desde: Date; cupo: number; cerrada: boolean };

/** Configuración de la elección (config/2026-uni), en vivo. El admin puede mover la hora, el cupo o cerrarla. */
export function useConfigTrack(firestore: Firestore | null = db) {
  const [cfg, setCfg] = useState<ConfigTrack>({ desde: ELECCION_TRACK_DESDE, cupo: CUPO_RETO, cerrada: false });
  useEffect(() => {
    if (!firestore) return;
    return onSnapshot(doc(firestore, "config", EDICION), (s) => {
      // serverTimestamps: "estimate" evita que «Abrir ahora» se vea como null mientras se guarda.
      const d = s.data({ serverTimestamps: "estimate" }) ?? {};
      setCfg({
        desde: (d.eleccionTrackDesde as Timestamp | undefined)?.toDate() ?? ELECCION_TRACK_DESDE,
        cupo: typeof d.cupoTrack === "number" ? d.cupoTrack : CUPO_RETO,
        cerrada: d.eleccionTrackCerrada === true,
      });
    }, () => undefined);
  }, [firestore]);
  return cfg;
}

/** Hora actual que se refresca cada segundo (para la cuenta regresiva y para que el botón aparezca solo). */
export function useAhora() {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(id); }, []);
  return t;
}

/** Cupos ocupados por track, en vivo. */
export function useOcupados(firestore: Firestore | null = db) {
  const [oc, setOc] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!firestore) return;
    return onSnapshot(collection(firestore, "eleccionCupos"), (s) => {
      const o: Record<string, number> = {};
      s.docs.forEach((d) => { o[d.id] = (d.data().ocupados as number) ?? 0; });
      setOc(o);
    }, () => undefined);
  }, [firestore]);
  return oc;
}

/** Todas las elecciones hechas, en vivo (para ver qué equipo tomó cada track). */
export function useElecciones(firestore: Firestore | null = db, activo = true) {
  const [items, setItems] = useState<Eleccion[]>([]);
  useEffect(() => {
    if (!firestore || !activo) return;
    return onSnapshot(collection(firestore, "eleccionesTrack"), (s) => {
      setItems(s.docs.map((d) => d.data() as Eleccion).sort((a, b) => (a.creadoEn?.toMillis() ?? Infinity) - (b.creadoEn?.toMillis() ?? Infinity)));
    }, () => undefined);
  }, [firestore, activo]);
  return items;
}

/** Postulación propia: ¿es líder de un equipo aprobado? undefined mientras carga. */
export function useLider(user: User | null) {
  const [lider, setLider] = useState<{ ok: boolean; nombreEquipo?: string } | undefined>(undefined);
  useEffect(() => {
    if (!user || !db) { setLider(user ? { ok: false } : undefined); return; }
    getDoc(doc(db, "postulaciones", user.uid))
      .then((s) => {
        const d = s.data();
        setLider(d && d.modo === "equipo" && d.estado === "aprobada" ? { ok: true, nombreEquipo: d.nombreEquipo as string } : { ok: false });
      })
      .catch(() => setLider({ ok: false }));
  }, [user]);
  return lider;
}

export class TrackLleno extends Error {}
export class YaEligio extends Error {}

/**
 * Toma un cupo del track en una transacción: sube el contador y guarda la elección juntos.
 * Si dos líderes van por el último cupo a la vez, Firestore repite la transacción y el segundo ve el track lleno.
 */
export async function elegirTrack(user: User, track: string, nombreEquipo: string, cupo: number) {
  if (!db) throw new Error("Firebase no configurado");
  const firestore = db;
  await runTransaction(firestore, async (tx) => {
    const cupoRef = doc(firestore, "eleccionCupos", track);
    const elRef = doc(firestore, "eleccionesTrack", user.uid);
    const [c, e] = await Promise.all([tx.get(cupoRef), tx.get(elRef)]);
    if (e.exists()) throw new YaEligio();
    const ocupados = c.exists() ? (c.data().ocupados as number) : 0;
    if (ocupados >= cupo) throw new TrackLleno();
    tx.set(cupoRef, { ocupados: ocupados + 1 });
    tx.set(elRef, { uid: user.uid, track, nombreEquipo, creadoEn: serverTimestamp() });
  });
}
