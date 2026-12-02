// Datos de la app. Dos modos con las mismas funciones:
//  - "prueba": datos inventados guardados solo en este aparato.
//  - "nube": base de datos del proyecto nuevo de Firebase (alas-v2), en tiempo real y sin señal.
import { DEFAULT_REGLAS } from "../logic/fechas.js";
import { datosDePrueba } from "./demo.js";

const CLAVE = "alas-v2-prueba";
export const COLECCIONES = ["internos", "entregas", "registro", "usuarios", "cuartos", "turnos", "productos", "movimientos", "bitacora", "tareas", "fichas", "mensualidad", "rotaciones", "nojuntar", "papelera", "ajustes"];

let db = null, memoria = null, modo = "prueba", nube = null, cortes = [];
const oyentes = new Set();
let alError = e => console.error(e);
export const setAlError = f => { alError = f; };
export const enModo = () => modo;

function leer() { try { const t = localStorage.getItem(CLAVE); if (t) return JSON.parse(t); } catch (e) {} return memoria; }
function grabar() { if (modo !== "prueba") return; memoria = db; try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) {} }
const vacio = () => { const o = {}; COLECCIONES.forEach(c => o[c] = []); o.ajustes = Object.assign({}, DEFAULT_REGLAS); return o; };

export function iniciarPrueba() {
  modo = "prueba"; db = leer();
  if (!db || db.version !== 3) { db = datosDePrueba(); db.version = 3; grabar(); }
  for (const c of COLECCIONES) if (c !== "ajustes") db[c] = db[c] || [];
  db.ajustes = Object.assign({}, DEFAULT_REGLAS, Array.isArray(db.ajustes) ? {} : db.ajustes || {});
  try { window.addEventListener("storage", e => { if (e.key === CLAVE && modo === "prueba") { db = leer(); avisar(); } }); } catch (e) {}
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

export function reiniciarPrueba() { if (modo !== "prueba") return; db = datosDePrueba(); db.version = 3; grabar(); avisar(); }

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

function anotar(accion, internoId, detalle) {
  const r = { id: nuevoId("r"), fecha: new Date().toISOString(), usuario: usuarioActual?.nombre || "?", email: usuarioActual?.email || "", accion, internoId: internoId || "", detalle: detalle || "" };
  db.registro.unshift(r);
  if (db.registro.length > 3000) db.registro.length = 3000;
  enviar(() => nube.escribir("registro", r));
}

/** Guarda (crea o cambia) un registro y deja constancia en Registro */
export function guardar(col, obj, { accion, detalle, internoId } = {}) {
  db[col] = db[col] || [];
  if (!obj.id) obj.id = nuevoId(col.slice(0, 1));
  sinPisar(col, obj);
  const i = db[col].findIndex(x => x.id === obj.id);
  if (i >= 0) db[col][i] = obj; else db[col].push(obj);
  enviar(() => nube.escribir(col, obj));
  if (accion) anotar(accion, internoId ?? (col === "internos" ? obj.id : ""), detalle);
  if (modo === "nube") base.set(obj, JSON.stringify(obj));
  grabar(); avisar();
  return obj;
}
/* Lo importante que se borra queda en la Papelera (se puede recuperar desde Más → Papelera) */
const A_PAPELERA = ["internos", "turnos", "bitacora", "fichas", "tareas", "productos"];
export function borrar(col, id, { accion, detalle, internoId } = {}) {
  db[col] = db[col] || [];
  const viejo = db[col].find(x => x.id === id);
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
