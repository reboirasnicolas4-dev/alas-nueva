// Datos de la app. Dos modos con las mismas funciones:
//  - "prueba": datos inventados guardados solo en este aparato.
//  - "nube": base de datos del proyecto nuevo de Firebase (alas-v2), en tiempo real y sin señal.
import { DEFAULT_REGLAS } from "../logic/fechas.js";
import { datosDePrueba } from "./demo.js";

const CLAVE = "alas-v2-prueba";
export const COLECCIONES = ["internos", "entregas", "registro", "usuarios", "cuartos", "turnos", "productos", "movimientos", "bitacora", "tareas", "fichas", "mensualidad", "rotaciones", "nojuntar", "papelera", "cigarros", "cigarrosMov", "ajustes"];

let db = null, memoria = null, modo = "prueba", nube = null, cortes = [];
const oyentes = new Set();
let alError = e => console.error(e);
export const setAlError = f => { alError = f; };
export const enModo = () => modo;

function leer() { try { const t = localStorage.getItem(CLAVE); if (t) return JSON.parse(t); } catch (e) {} return memoria; }
function grabar() { if (modo !== "prueba") return; memoria = db; try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) {} }
const vacio = () => { const o = {}; COLECCIONES.forEach(c => o[c] = []); o.ajustes = Object.assign({}, DEFAULT_REGLAS); return o; };

function normalizar() {
  for (const c of COLECCIONES) if (c !== "ajustes") db[c] = db[c] || [];
  db.ajustes = Object.assign({}, DEFAULT_REGLAS, Array.isArray(db.ajustes) ? {} : db.ajustes || {});
  fotoBase();
}
export function iniciarPrueba() {
  modo = "prueba"; db = leer();
  if (!db || db.version !== 3) { db = datosDePrueba(); db.version = 3; grabar(); }
  normalizar();
  try { window.addEventListener("storage", e => { if (e.key === CLAVE && modo === "prueba") { db = leer(); normalizar(); avisar(); } }); } catch (e) {}
}

/** Modo nube: se llama después de entrar con un usuario aprobado */
export const SOLO_ADMIN = ["fichas", "registro", "mensualidad", "borradores", "papelera"];
export function iniciarNube(modNube) {
  modo = "nube"; nube = modNube; db = vacio(); cortes.forEach(f => f()); cortes = [];
  const cargadas = new Set();
  return new Promise(res => {
    // Lo sensible (fichas de ingreso, registro de cambios, mensualidad) solo lo bajan Admin y Dueño
    const esAdm = usuarioActual && (usuarioActual.rol === "Admin" || usuarioActual.rol === "Dueño");
    const cols = COLECCIONES.filter(c => esAdm || !SOLO_ADMIN.includes(c));
    for (const c of cols) {
      cortes.push(nube.escuchar(c, docs => {
        if (c === "ajustes") db.ajustes = Object.assign({}, DEFAULT_REGLAS, docs.find(d => d.id === "reglas") || {});
        else { docs.forEach(d => base.set(d, JSON.stringify(d))); db[c] = docs; }
        cargadas.add(c); if (cargadas.size === cols.length) res();
        avisar();
      }, e => { cargadas.add(c); if (cargadas.size === cols.length) res(); alError(e); }));
    }
    setTimeout(res, 8000); // sin señal: arranca con lo que tenga guardado
  });
}
export function cortarNube() { cortes.forEach(f => f()); cortes = []; }

export function reiniciarPrueba() { if (modo !== "prueba") return; db = datosDePrueba(); db.version = 3; normalizar(); grabar(); avisar(); }

const avisar = () => oyentes.forEach(f => { try { f(); } catch (e) { console.error(e); } });
export const alCambiar = f => (oyentes.add(f), () => oyentes.delete(f));

export const lista = col => db[col] || [];
export const buscar = (col, id) => (db[col] || []).find(x => x.id === id);
export const ajustes = () => db.ajustes;
export const nuevoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let usuarioActual = null;
export const usuario = () => usuarioActual;
export const setUsuario = u => { usuarioActual = u; };

/* Cambios que todavía no llegaron a la base (sin señal quedan esperando y se mandan solos) */
let pendientes = 0; const oyPend = new Set();
export const alPendientes = f => { oyPend.add(f); f(pendientes); return () => oyPend.delete(f); };
const avisarPend = () => oyPend.forEach(f => { try { f(pendientes); } catch (e) {} });
const enviar = (p) => { if (modo !== "nube") return; pendientes++; avisarPend();
  p().catch(alError).finally(() => { pendientes--; avisarPend(); }); };
export const hayPendientes = () => pendientes > 0;
/* Si otra persona cambió el mismo registro mientras yo lo tenía abierto, no piso lo suyo:
   guardo solo lo que yo cambié, encima de la versión más nueva. */
const base = new WeakMap();
function sinPisar(col, obj) {
  if (modo !== "nube" || !obj.id || !base.has(obj)) return obj;
  const cur = (db[col] || []).find(x => x.id === obj.id);
  if (!cur || cur === obj) return obj;
  const viejo = JSON.parse(base.get(obj)), nuevo = Object.assign({}, cur);
  new Set([...Object.keys(obj), ...Object.keys(viejo)]).forEach(k => {
    if (JSON.stringify(obj[k]) !== JSON.stringify(viejo[k])) { if (k in obj) nuevo[k] = obj[k]; else delete nuevo[k]; } });
  Object.keys(obj).forEach(k => delete obj[k]); Object.assign(obj, nuevo);
  return obj;
}

/* ---------- Acciones: cada cosa que se hace queda en el Registro igual y se puede deshacer ----------
   accion("Salió", { detalle, internoId }, () => { ...guardar/borrar... }) junta todos los cambios en uno:
   un solo renglón en el Registro y una función para deshacerlos todos juntos. */
let tx = null;
function fotoBase() { for (const c of COLECCIONES) if (Array.isArray(db[c])) db[c].forEach(d => { if (d && typeof d === "object") base.set(d, JSON.stringify(d)); }); }
function anotarCambio(col, id) {
  if (!tx || col === "registro") return; const k = col + "|" + id; if (tx.cambios.has(k)) return;
  const cur = (db[col] || []).find(x => x.id === id);
  tx.cambios.set(k, { col, id, antes: cur ? (base.get(cur) || JSON.stringify(cur)) : null });
}
function cerrarTx(t, titulo, detalle, internoId) {
  const det = detalle || [...new Set(t.notas.map(n => n.detalle).filter(Boolean))].join(" · ");
  const quien = internoId || (t.notas.find(n => n.internoId) || {}).internoId || "";
  titulo = titulo || (t.notas[0] || {}).accion || "";
  if (titulo && (t.cambios.size || det)) anotar(titulo, quien, det);
  t.deshacer = () => {
    for (const { col, id, antes } of [...t.cambios.values()].reverse()) {
      db[col] = db[col] || [];
      if (antes === null) { db[col] = db[col].filter(x => x.id !== id); enviar(() => nube.eliminar(col, id)); }
      else { const o = JSON.parse(antes), i = db[col].findIndex(x => x.id === id); if (i >= 0) db[col][i] = o; else db[col].push(o); base.set(o, antes); enviar(() => nube.escribir(col, o)); }
    }
    anotar("Deshizo: " + (titulo || "un cambio"), quien, det); grabar(); avisar();
  };
  t.hubo = t.cambios.size > 0; t.cerrada = true; t.cuando = Date.now();
  return t;
}
/** Junta varios cambios en una sola acción (un renglón en el Registro y un solo Deshacer) */
export function accion(titulo, { detalle = "", internoId = "" } = {}, fn) {
  const afuera = tx && !tx.auto ? tx : null; if (tx && tx.auto) cerrarAuto();
  tx = { cambios: new Map(), notas: [] };
  let res, t;
  try { res = fn(); } finally { t = tx; tx = afuera; }
  if (afuera) { t.cambios.forEach((v, k) => { if (!afuera.cambios.has(k)) afuera.cambios.set(k, v); }); afuera.notas.push(...t.notas); return { res, deshacer: () => {}, hubo: false }; }
  cerrarTx(t, titulo, detalle, internoId);
  ultima = t; return { res, deshacer: t.deshacer, hubo: t.hubo };
}
/* Lo que se toca con un mismo toque (en el mismo momento) queda como UNA acción sola, aunque nadie la haya agrupado:
   un renglón en el Registro y el aviso trae «Deshacer» solo. */
let ultima = null;
function abrirAuto() { if (tx) return; tx = { cambios: new Map(), notas: [], auto: true }; queueMicrotask(cerrarAuto); }
function cerrarAuto() { if (!tx || !tx.auto) return; const t = tx; tx = null; cerrarTx(t); if (t.hubo) ultima = t; }
/** La acción que se acaba de hacer (para que el aviso ofrezca «Deshacer») */
export function accionRecien() { const t = tx && tx.auto ? tx : ultima; if (!t || (t.cerrada && (t.usada || !t.hubo || Date.now() - t.cuando > 2000))) return null;
  t.usada = true;
  return () => { if (!t.cerrada) cerrarAuto(); if (t.deshacer) t.deshacer(); }; }
export const olvidarAccion = () => { ultima = null; };
/* Control de datos al crear: que no entre un interno sin nombre o con una fecha que no existe */
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaOk = v => FECHA.test(String(v || "")) && !isNaN(new Date(v + "T12:00:00"));
function revisarNuevo(col, o) {
  if (col === "internos") {
    if (!String(o.nombre || "").trim()) throw new Error("Falta el nombre del interno.");
    if (!fechaOk(o.ingreso)) throw new Error("La fecha de ingreso no es válida.");
    if (String(o.nombre).length > 120) throw new Error("El nombre es demasiado largo.");
  }
  if (col === "turnos" && !fechaOk(o.fecha)) throw new Error("La fecha del turno no es válida.");
}
function anotar(accion, internoId, detalle) {
  if (tx) { tx.notas.push({ accion, internoId, detalle }); return; }
  const r = { id: nuevoId("r"), fecha: new Date().toISOString(), usuario: usuarioActual?.nombre || "?", email: usuarioActual?.email || "", accion, internoId: internoId || "", detalle: detalle || "" };
  db.registro.unshift(r);
  if (db.registro.length > 3000) db.registro.length = 3000;
  enviar(() => nube.escribir("registro", r));
}

/** Guarda (crea o cambia) un registro y deja constancia en Registro */
export function guardar(col, obj, { accion, detalle, internoId } = {}) {
  db[col] = db[col] || [];
  const nuevo = !obj.id || !(db[col] || []).some(x => x.id === obj.id);
  if (nuevo) revisarNuevo(col, obj);
  if (!obj.id) obj.id = nuevoId(col.slice(0, 1));
  if (col !== "registro") abrirAuto();
  anotarCambio(col, obj.id);
  sinPisar(col, obj);
  const i = db[col].findIndex(x => x.id === obj.id);
  if (i >= 0) db[col][i] = obj; else db[col].push(obj);
  enviar(() => nube.escribir(col, obj));
  if (accion) anotar(accion, internoId ?? (col === "internos" ? obj.id : ""), detalle);
  base.set(obj, JSON.stringify(obj));
  grabar(); avisar();
  return obj;
}
/* Lo importante que se borra queda en la Papelera (se puede recuperar desde Más → Papelera) */
const A_PAPELERA = ["internos", "turnos", "bitacora", "fichas", "tareas", "productos"];
export function borrar(col, id, { accion, detalle, internoId } = {}) {
  db[col] = db[col] || [];
  const viejo = db[col].find(x => x.id === id);
  abrirAuto(); anotarCambio(col, id);
  if (viejo && A_PAPELERA.includes(col)) guardar("papelera", { id: col + "_" + id + "_" + Date.now().toString(36), col, doc: JSON.stringify(viejo), fecha: new Date().toISOString(), quien: usuarioActual ? usuarioActual.nombre : "", que: detalle || viejo.nombre || viejo.titulo || id });
  db[col] = db[col].filter(x => x.id !== id);
  enviar(() => nube.eliminar(col, id));
  if (accion) anotar(accion, internoId || "", detalle);
  grabar(); avisar();
}
export function guardarAjustes(a, detalle) {
  db.ajustes = a; enviar(() => nube.escribir("ajustes", Object.assign({}, a, { id: "reglas" })));
  anotar("Ajustes", "", detalle || "Cambió los ajustes"); grabar(); avisar();
}

// Permisos: Dueño > Admin > Usuario. Permisos especiales (ej. "sacar" en Despensa) van en u.permisos
export const puede = (que) => {
  const u = usuarioActual; if (!u) return false;
  if (u.rol === "Dueño" || u.rol === "Admin") return true;
  return (u.permisos || []).includes(que);
};
export const esDueno = () => usuarioActual?.rol === "Dueño";
