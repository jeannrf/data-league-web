import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from "firebase/firestore";

let env: RulesTestEnvironment;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-data-league",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const ADM = { email: "admin@dataleague.test", firebase: { sign_in_provider: "password" } };
const member = (n: number) => ({ nombre: `Persona ${n}`, correo: `m${n}@correo.pe`, whatsapp: `+5198765432${n}` });
const base = (over: Record<string, unknown> = {}) => ({
  edicion: "2026-uni", uid: "u1", modo: "equipo", estado: "registrada",
  nombre: "Lider Prueba", whatsapp: "+51987654321", correo: "lider@correo.pe", nombreEquipo: "Los Datos", integrantes: [member(1)],
  consentimiento: true, versionTextosLegales: "2026-11-08",
  creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp(), ...over,
});
const individual = (over: Record<string, unknown> = {}) => {
  const d: Record<string, unknown> = base({ modo: "individual", ...over });
  delete d.integrantes;
  delete d.nombreEquipo;
  return d;
};

/** Crea la postulación y su índice de correos en un solo lote, como hace la app. */
async function submit(uid: string, email: string, data: Record<string, unknown>, extra: { id: string; rol: string }[]) {
  const db = env.authenticatedContext(uid, { email }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "postulaciones", uid), data);
  for (const e of extra) batch.set(doc(db, "correosEdicion", `2026-uni_${e.id}`), { uid, rol: e.rol });
  return batch.commit();
}
const leaderIdx = [{ id: "lider@correo.pe", rol: "lider" }];

test("equipo válido (líder + 1 integrante) se acepta", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), [...leaderIdx, { id: "m1@correo.pe", rol: "integrante" }]));
});
test("equipo de 4 personas (líder + 3) se acepta", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base({ integrantes: [member(1), member(2), member(3)] }),
    [...leaderIdx, ...[1, 2, 3].map((n) => ({ id: `m${n}@correo.pe`, rol: "integrante" }))]));
});
test("equipo sin nombre, o individual con nombre de equipo, se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ nombreEquipo: "  " }), [...leaderIdx, { id: "m1@correo.pe", rol: "integrante" }]));
  await assertFails(submit("u1", "lider@correo.pe", { ...individual(), nombreEquipo: "Los Datos" }, [{ id: "lider@correo.pe", rol: "individual" }]));
});
/** Retira la postulación y libera los correos en un solo lote, como hace la app. */
async function retirar(uid: string, email: string, correos: string[]) {
  const db = env.authenticatedContext(uid, { email }).firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, "postulaciones", uid), { estado: "retirada", actualizadoEn: serverTimestamp() });
  for (const c of correos) batch.delete(doc(db, "correosEdicion", `2026-uni_${c}`));
  return batch.commit();
}
const equipoIdx = [...leaderIdx, { id: "m1@correo.pe", rol: "integrante" }];
test("quien retiró su postulación puede volver a postular; sin retirar, no", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await assertFails(submit("u1", "lider@correo.pe", base({ nombreEquipo: "Otro" }), equipoIdx));   // sigue vigente
  await assertSucceeds(retirar("u1", "lider@correo.pe", ["lider@correo.pe", "m1@correo.pe"]));
  await assertSucceeds(submit("u1", "lider@correo.pe", base({ nombreEquipo: "Segunda vez" }), equipoIdx));
  const d = await getDoc(doc(env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore(), "postulaciones", "u1"));
  assert.equal(d.data()?.estado, "registrada");
  assert.equal(d.data()?.nombreEquipo, "Segunda vez");
});
test("retirar libera los correos para otra persona; ajena no puede borrarlos", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  const otra = env.authenticatedContext("u2", { email: "otra@correo.pe" }).firestore();
  await assertFails(deleteDoc(doc(otra, "correosEdicion", "2026-uni_m1@correo.pe")));
  const propia = env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore();
  await assertFails(deleteDoc(doc(propia, "correosEdicion", "2026-uni_m1@correo.pe")));   // sin retirar, no se libera
  await assertSucceeds(retirar("u1", "lider@correo.pe", ["lider@correo.pe", "m1@correo.pe"]));
  await assertSucceeds(submit("u2", "otra@correo.pe", base({ uid: "u2", correo: "otra@correo.pe" }), [{ id: "otra@correo.pe", rol: "lider" }, { id: "m1@correo.pe", rol: "integrante" }]));
});
test("una postulación rechazada por el equipo organizador no se puede reemplazar", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await env.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), "postulaciones", "u1"), { estado: "rechazada" }); });
  await assertFails(submit("u1", "lider@correo.pe", base(), equipoIdx));
});
test("una postulación rechazada no se puede retirar (ni volver a postular así)", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await env.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), "postulaciones", "u1"), { estado: "rechazada" }); });
  await assertFails(retirar("u1", "lider@correo.pe", ["lider@correo.pe", "m1@correo.pe"]));
});
test("retirar funciona aunque falte el índice de algún correo (se borran solo los que existen)", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), leaderIdx.concat({ id: "m1@correo.pe", rol: "integrante" })));
  await env.withSecurityRulesDisabled(async (c) => { await deleteDoc(doc(c.firestore(), "correosEdicion", "2026-uni_m1@correo.pe")); });
  await assertSucceeds(retirar("u1", "lider@correo.pe", ["lider@correo.pe"]));
});
test("equipo de 1 persona (sin integrantes) se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ integrantes: [] }), leaderIdx));
});
test("equipo de 5 personas (líder + 4) se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ integrantes: [member(1), member(2), member(3), member(4)] }),
    [...leaderIdx, ...[1, 2, 3, 4].map((n) => ({ id: `m${n}@correo.pe`, rol: "integrante" }))]));
});
test("sin aceptar datos y bases se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ consentimiento: false }), leaderIdx));
});
test("celular inválido o nombre vacío se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ whatsapp: "987654321" }), leaderIdx));
  await assertFails(submit("u1", "lider@correo.pe", base({ nombre: "  " }), leaderIdx));
});
test("campos que ya no existen (documento, track, edad) se rechazan como extra", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ track: "01" }), leaderIdx));
});
test("el correo de la postulación debe ser el de la cuenta", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ correo: "otro@correo.pe" }), [{ id: "otro@correo.pe", rol: "lider" }]));
});
test("no se puede postular en nombre de otro uid", async () => {
  const db = env.authenticatedContext("u2", { email: "lider@correo.pe" }).firestore();
  await assertFails(setDoc(doc(db, "postulaciones", "u1"), base()));
});
test("integrante con el mismo correo que el líder se rechaza", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base({ integrantes: [{ ...member(1), correo: "lider@correo.pe" }] }), leaderIdx));
});
test("correo ya registrado en otro equipo se rechaza (RN-06)", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), [...leaderIdx, { id: "m1@correo.pe", rol: "integrante" }]));
  await assertFails(submit("u2", "otro@correo.pe", base({ uid: "u2", correo: "otro@correo.pe", integrantes: [member(1)] }),
    [{ id: "otro@correo.pe", rol: "lider" }, { id: "m1@correo.pe", rol: "integrante" }]));
});
test("el índice de correos solo acepta correos de la propia postulación", async () => {
  await assertFails(submit("u1", "lider@correo.pe", base(), [...leaderIdx, { id: "ajeno@correo.pe", rol: "integrante" }]));
});
test("individual válido se acepta; con integrantes se rechaza", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", individual(), [{ id: "lider@correo.pe", rol: "individual" }]));
  await env.clearFirestore();
  await assertFails(submit("u1", "lider@correo.pe", { ...individual(), integrantes: [member(1)] }, [{ id: "lider@correo.pe", rol: "individual" }]));
});
test("un postulante no lee postulaciones ajenas; un admin sí", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), leaderIdx.concat([{ id: "m1@correo.pe", rol: "integrante" }])));
  await assertFails(getDoc(doc(env.authenticatedContext("u2", { email: "x@correo.pe" }).firestore(), "postulaciones", "u1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore(), "postulaciones", "u1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("adm", ADM).firestore(), "postulaciones", "u1")));
});
test("el postulante no puede cambiarse el estado a 'finalista', pero sí retirarse", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), leaderIdx.concat([{ id: "m1@correo.pe", rol: "integrante" }])));
  const db = env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore();
  await assertFails(updateDoc(doc(db, "postulaciones", "u1"), { estado: "finalista", actualizadoEn: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, "postulaciones", "u1"), { estado: "retirada", actualizadoEn: serverTimestamp() }));
});
// ---------- Edición por quien postuló ----------
/** Edita la postulación y ajusta el índice en un solo lote, como hace la app. */
async function editar(uid: string, email: string, cambios: Record<string, unknown>, poner: { id: string; rol: string }[], quitar: string[] = []) {
  const db = env.authenticatedContext(uid, { email }).firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, "postulaciones", uid), { ...cambios, actualizadoEn: serverTimestamp(), editadoEn: serverTimestamp() });
  for (const e of poner) batch.set(doc(db, "correosEdicion", `2026-uni_${e.id}`), { uid, rol: e.rol });
  for (const c of quitar) batch.delete(doc(db, "correosEdicion", `2026-uni_${c}`));
  return batch.commit();
}
const setEstado = (estado: string) => env.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), "postulaciones", "u1"), { estado }); });
test("pendiente: puede cambiar datos, cambiar un integrante y liberar su correo", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await assertSucceeds(editar("u1", "lider@correo.pe", { nombre: "Nuevo Nombre", nombreEquipo: "Renombrado", integrantes: [member(2)] },
    [...leaderIdx, { id: "m2@correo.pe", rol: "integrante" }], ["m1@correo.pe"]));
  const d = await getDoc(doc(env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore(), "postulaciones", "u1"));
  assert.equal(d.data()?.nombreEquipo, "Renombrado");
  assert.ok(d.data()?.editadoEn);
  // el correo liberado queda disponible para otra persona
  await assertSucceeds(submit("u2", "otra@correo.pe", base({ uid: "u2", correo: "otra@correo.pe" }), [{ id: "otra@correo.pe", rol: "lider" }, { id: "m1@correo.pe", rol: "integrante" }]));
});
test("en observación también se edita; aprobada, rechazada o retirada no", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await setEstado("observada");
  await assertSucceeds(editar("u1", "lider@correo.pe", { nombre: "Corregido" }, []));
  for (const e of ["aprobada", "rechazada", "retirada"]) {
    await setEstado(e);
    await assertFails(editar("u1", "lider@correo.pe", { nombre: "Otro" }, []));
  }
});
test("al editar no puede cambiar el estado, el correo ni la fecha de alta, ni omitir editadoEn", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await assertFails(editar("u1", "lider@correo.pe", { estado: "aprobada" }, []));
  await assertFails(editar("u1", "lider@correo.pe", { correo: "otro@correo.pe" }, []));
  await assertFails(editar("u1", "lider@correo.pe", { creadoEn: serverTimestamp() }, []));
  const db = env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore();
  await assertFails(updateDoc(doc(db, "postulaciones", "u1"), { nombre: "Sin marca", actualizadoEn: serverTimestamp() }));
});
test("al editar no puede borrar del índice un correo que sigue en su equipo, ni agregar uno ya tomado", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  await assertFails(editar("u1", "lider@correo.pe", { nombre: "X Y" }, [], ["m1@correo.pe"]));
  await assertSucceeds(submit("u2", "otra@correo.pe", base({ uid: "u2", correo: "otra@correo.pe", integrantes: [member(5)] }), [{ id: "otra@correo.pe", rol: "lider" }, { id: "m5@correo.pe", rol: "integrante" }]));
  await assertFails(editar("u1", "lider@correo.pe", { integrantes: [member(1), member(5)] }, [{ id: "m5@correo.pe", rol: "integrante" }]));
});
test("puede pasar de equipo a individual", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), equipoIdx));
  const { deleteField } = await import("firebase/firestore");
  await assertSucceeds(editar("u1", "lider@correo.pe", { modo: "individual", integrantes: deleteField(), nombreEquipo: deleteField() },
    [{ id: "lider@correo.pe", rol: "individual" }], ["m1@correo.pe"]));
});
test("sin sesión no se puede crear nada", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db, "postulaciones", "u1"), base()));
});
test("con la postulación cerrada en config se rechaza", async () => {
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "config", "2026-uni"), { postulacionAbierta: false }); });
  await assertFails(submit("u1", "lider@correo.pe", base(), leaderIdx.concat([{ id: "m1@correo.pe", rol: "integrante" }])));
});

// ---------- Sponsors y panel de administración ----------
const sponsor = (over: Record<string, unknown> = {}) => ({
  edicion: "2026-uni", estado: "nuevo", organizacion: "Acme SAC", contacto: "Ana Pérez", cargo: "Gerenta", correo: "ana@acme.pe",
  telefono: "", tipoApoyo: ["premios"], mensaje: "Hola", consentimientoDatos: true, creadoEn: serverTimestamp(), ...over,
});
test("cualquiera, sin sesión, puede enviar una solicitud de sponsor válida", async () => {
  await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), "sponsors", "s1"), sponsor()));
});
test("sponsor sin consentimiento, con tipo de apoyo inválido o con campos extra se rechaza", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db, "sponsors", "s1"), sponsor({ consentimientoDatos: false })));
  await assertFails(setDoc(doc(db, "sponsors", "s2"), sponsor({ tipoApoyo: ["hackear"] })));
  await assertFails(setDoc(doc(db, "sponsors", "s3"), sponsor({ extra: 1 })));
  await assertFails(setDoc(doc(db, "sponsors", "s4"), sponsor({ estado: "confirmado" })));
  await assertFails(setDoc(doc(db, "sponsors", "s5"), sponsor({ correo: "no-es-correo" })));
});
test("las solicitudes de sponsor solo las lee un admin", async () => {
  await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), "sponsors", "s1"), sponsor()));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "sponsors", "s1")));
  await assertFails(getDoc(doc(env.authenticatedContext("u9", { email: "x@x.pe" }).firestore(), "sponsors", "s1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("adm", ADM).firestore(), "sponsors", "s1")));
});
const mentor = (over: Record<string, unknown> = {}) => ({
  edicion: "2026-uni", estado: "nuevo", nombre: "Luis Gómez", correo: "luis@correo.pe", telefono: "", ocupacion: "Data scientist en Acme",
  perfil: "", anios: "5-10", rolesPrevios: ["mentor", "ponente"], trayectoria: "Lidero un equipo de analítica y fui mentor en dos hackatones.",
  referencias: "", areas: ["ml"], mensaje: "", consentimientoDatos: true, creadoEn: serverTimestamp(), ...over,
});
test("cualquiera, sin sesión, puede postular como mentor", async () => {
  await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), "mentores", "m1"), mentor()));
});
test("mentor sin consentimiento, con área inválida, estado distinto o campos extra se rechaza", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db, "mentores", "m1"), mentor({ consentimientoDatos: false })));
  await assertFails(setDoc(doc(db, "mentores", "m2"), mentor({ areas: ["hackear"] })));
  await assertFails(setDoc(doc(db, "mentores", "m3"), mentor({ extra: 1 })));
  await assertFails(setDoc(doc(db, "mentores", "m4"), mentor({ estado: "confirmado" })));
  await assertFails(setDoc(doc(db, "mentores", "m5"), mentor({ correo: "no-es-correo" })));
  await assertFails(setDoc(doc(db, "mentores", "m6"), mentor({ trayectoria: "corta" })));
  await assertFails(setDoc(doc(db, "mentores", "m7"), mentor({ anios: "20" })));
  await assertFails(setDoc(doc(db, "mentores", "m8"), mentor({ rolesPrevios: [] })));
  await assertFails(setDoc(doc(db, "mentores", "m9"), mentor({ disponibilidad: "presencial" })));
});
test("cualquiera puede postular como jurado indicando su disponibilidad; solo un admin lo lee", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(db, "jurados", "j1"), mentor({ disponibilidad: "presencial", referencias: "Ana Pérez, ana@empresa.pe" })));
  await assertFails(setDoc(doc(db, "jurados", "j2"), mentor()));
  await assertFails(setDoc(doc(db, "jurados", "j3"), mentor({ disponibilidad: "quizas" })));
  await assertFails(getDoc(doc(db, "jurados", "j1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("adm", ADM).firestore(), "jurados", "j1")));
});
test("las postulaciones de mentores solo las lee un admin", async () => {
  await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), "mentores", "m1"), mentor()));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "mentores", "m1")));
  await assertFails(getDoc(doc(env.authenticatedContext("u9", { email: "x@x.pe" }).firestore(), "mentores", "m1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("adm", ADM).firestore(), "mentores", "m1")));
});
test("un admin cambia estados y notas; un postulante no", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), leaderIdx.concat([{ id: "m1@correo.pe", rol: "integrante" }])));
  const adm = env.authenticatedContext("adm", ADM).firestore();
  await assertSucceeds(updateDoc(doc(adm, "postulaciones", "u1"), { estado: "finalista", actualizadoEn: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(adm, "notasAdmin", "u1"), { edicion: "2026-uni", notas: "Revisar", actualizadoPor: "adm", actualizadoEn: serverTimestamp() }));
  const user = env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore();
  await assertFails(getDoc(doc(user, "notasAdmin", "u1")));
  await assertFails(setDoc(doc(user, "notasAdmin", "u1"), { notas: "x" }));
});
test("un admin lista todas las postulaciones; un postulante no", async () => {
  await assertSucceeds(submit("u1", "lider@correo.pe", base(), leaderIdx.concat([{ id: "m1@correo.pe", rol: "integrante" }])));
  const { getDocs, collection } = await import("firebase/firestore");
  await assertSucceeds(getDocs(collection(env.authenticatedContext("adm", ADM).firestore(), "postulaciones")));
  await assertFails(getDocs(collection(env.authenticatedContext("u1", { email: "lider@correo.pe" }).firestore(), "postulaciones")));
});
test("una cuenta de Google con el correo del admin NO es admin; tampoco una de contraseña con otro correo", async () => {
  await assertSucceeds(setDoc(doc(env.unauthenticatedContext().firestore(), "sponsors", "s1"), sponsor()));
  const google = env.authenticatedContext("g1", { email: "admin@dataleague.test", firebase: { sign_in_provider: "google.com" } }).firestore();
  const otro = env.authenticatedContext("p1", { email: "otro@dataleague.test", firebase: { sign_in_provider: "password" } }).firestore();
  await assertFails(getDoc(doc(google, "sponsors", "s1")));
  await assertFails(getDoc(doc(otro, "sponsors", "s1")));
  await assertSucceeds(getDoc(doc(env.authenticatedContext("adm", ADM).firestore(), "sponsors", "s1")));
});

// ---------- Inscripciones a jornadas ----------
const insc = (evento: string, uid: string, over: Record<string, unknown> = {}) => ({ evento, uid, nombre: "Ana", correo: "ana@correo.pe", creadoEn: serverTimestamp(), ...over });
test("una persona se inscribe y se desinscribe de una jornada; no puede hacerlo por otra", async () => {
  const ana = env.authenticatedContext("u1", { email: "ana@correo.pe" }).firestore();
  await assertSucceeds(setDoc(doc(ana, "inscripciones", "kickoff_u1"), insc("kickoff", "u1")));
  await assertFails(setDoc(doc(ana, "inscripciones", "ml_u2"), insc("ml", "u2")));                 // a nombre de otra persona
  await assertFails(setDoc(doc(ana, "inscripciones", "otro_u1"), insc("otro", "u1")));             // evento que no existe
  await assertFails(setDoc(doc(ana, "inscripciones", "ia_u1"), insc("ia", "u1", { correo: "otro@correo.pe" })));
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "inscripciones", "ia_u1"), insc("ia", "u1")));
  await assertSucceeds(deleteDoc(doc(ana, "inscripciones", "kickoff_u1")));
});
test("cada quien ve solo sus inscripciones; el admin ve todas", async () => {
  const ana = env.authenticatedContext("u1", { email: "ana@correo.pe" }).firestore();
  await assertSucceeds(setDoc(doc(ana, "inscripciones", "kickoff_u1"), insc("kickoff", "u1")));
  const { getDocs, collection, query, where } = await import("firebase/firestore");
  await assertSucceeds(getDocs(query(collection(ana, "inscripciones"), where("uid", "==", "u1"))));
  await assertFails(getDocs(collection(ana, "inscripciones")));                                    // lista completa: no
  const otra = env.authenticatedContext("u2", { email: "bea@correo.pe" }).firestore();
  await assertFails(getDoc(doc(otra, "inscripciones", "kickoff_u1")));
  await assertFails(deleteDoc(doc(otra, "inscripciones", "kickoff_u1")));
  await assertSucceeds(getDocs(collection(env.authenticatedContext("adm", ADM).firestore(), "inscripciones")));
});
assert.ok(true);

// ---------- Elección de track («Juegos del hambre») ----------
import { runTransaction, Timestamp } from "firebase/firestore";
async function prepTrack(cfg: Record<string, unknown>, posts: [string, Record<string, unknown>][]) {
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore();
    await setDoc(doc(f, "config", "2026-uni"), cfg);
    for (const [uid, d] of posts) await setDoc(doc(f, "postulaciones", uid), d);
  });
}
const abierto = { eleccionTrackDesde: Timestamp.fromMillis(Date.now() - 60_000), cupoTrack: 1 };
/** Lo mismo que hace la app: sube el contador y guarda la elección en una transacción. */
function elegir(uid: string, track: string, nombreEquipo = "Los Datos") {
  const f = env.authenticatedContext(uid, { email: `${uid}@correo.pe` }).firestore();
  return runTransaction(f, async (tx) => {
    const c = await tx.get(doc(f, "eleccionCupos", track));
    tx.set(doc(f, "eleccionCupos", track), { ocupados: (c.exists() ? c.data().ocupados : 0) + 1 });
    tx.set(doc(f, "eleccionesTrack", uid), { uid, track, nombreEquipo, creadoEn: serverTimestamp() });
  });
}

test("track: un líder aprobado elige cuando abre; no puede elegir dos veces", async () => {
  await prepTrack({ ...abierto, cupoTrack: 3 }, [["u1", base({ estado: "aprobada" })]]);
  await assertSucceeds(elegir("u1", "1"));
  await assertFails(elegir("u1", "2"));
});
test("track: antes de la hora, con cupo 0 o cerrada, nadie elige", async () => {
  await prepTrack({ eleccionTrackDesde: Timestamp.fromMillis(Date.now() + 3_600_000), cupoTrack: 3 }, [["u1", base({ estado: "aprobada" })]]);
  await assertFails(elegir("u1", "1"));
  await prepTrack({ eleccionTrackDesde: abierto.eleccionTrackDesde, cupoTrack: 0 }, []);
  await assertFails(elegir("u1", "1"));
  await prepTrack({ ...abierto, eleccionTrackCerrada: true }, []);
  await assertFails(elegir("u1", "1"));
});
test("track: pendiente, individual o sin postulación no pueden elegir", async () => {
  await prepTrack(abierto, [["u1", base()], ["u2", individual({ uid: "u2", estado: "aprobada" })]]);
  await assertFails(elegir("u1", "1"));
  await assertFails(elegir("u2", "1", undefined as unknown as string));
  await assertFails(elegir("u3", "1"));
});
test("track: cuando se llena el cupo, el siguiente no entra; otro track sí", async () => {
  await prepTrack(abierto, [["u1", base({ estado: "aprobada" })], ["u2", base({ uid: "u2", estado: "aprobada", nombreEquipo: "Otro" })]]);
  await assertSucceeds(elegir("u1", "3"));
  await assertFails(elegir("u2", "3", "Otro"));
  await assertSucceeds(elegir("u2", "1", "Otro"));
});
test("track: no se puede inflar el contador, mentir el nombre del equipo ni elegir sin contar", async () => {
  await prepTrack({ ...abierto, cupoTrack: 5 }, [["u1", base({ estado: "aprobada" })]]);
  const f = env.authenticatedContext("u1", { email: "u1@correo.pe" }).firestore();
  await assertFails(setDoc(doc(f, "eleccionCupos", "1"), { ocupados: 5 }));
  await assertFails(setDoc(doc(f, "eleccionesTrack", "u1"), { uid: "u1", track: "1", nombreEquipo: "Los Datos", creadoEn: serverTimestamp() }));
  await assertFails(elegir("u1", "1", "Equipo Falso"));
  await assertFails(elegir("u1", "9"));
});
test("track: el admin libera una elección", async () => {
  await prepTrack(abierto, [["u1", base({ estado: "aprobada" })]]);
  await assertSucceeds(elegir("u1", "1"));
  const a = env.authenticatedContext("adm", ADM).firestore();
  const b = writeBatch(a);
  b.delete(doc(a, "eleccionesTrack", "u1"));
  b.set(doc(a, "eleccionCupos", "1"), { ocupados: 0 });
  await assertSucceeds(b.commit());
  await assertSucceeds(elegir("u1", "1"));
});
test("track: sin cupo en config se usa 23 por reto", async () => {
  await prepTrack({ eleccionTrackDesde: abierto.eleccionTrackDesde }, [["u1", base({ estado: "aprobada" })]]);
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "eleccionCupos", "2"), { ocupados: 22 }); });
  await assertSucceeds(elegir("u1", "2"));
  await prepTrack({ eleccionTrackDesde: abierto.eleccionTrackDesde }, [["u2", base({ uid: "u2", estado: "aprobada", nombreEquipo: "Otro" })]]);
  await assertFails(elegir("u2", "2", "Otro"));
});
