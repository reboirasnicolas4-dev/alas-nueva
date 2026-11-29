// Datos de la app. Hoy funciona en "modo prueba" (datos inventados guardados en este aparato).
// Cuando se conecte el proyecto de Firebase nuevo, se cambia este archivo por la versión con
// Firestore, con las mismas funciones: el resto de la app no cambia.
import { DEFAULT_REGLAS } from "../logic/fechas.js";
import { datosDePrueba } from "./demo.js";

const CLAVE = "alas-v2-prueba";
const COLECCIONES = ["internos", "entregas", "registro", "usuarios", "cuartos", "turnos", "productos", "movimientos", "bitacora", "tareas", "fichas", "mensualidad"];

let db = null, memoria = null;
const oyentes = new Set();

function leer() {
  try { const t = localStorage.getItem(CLAVE); if (t) return JSON.parse(t); } catch (e) { /* sin almacenamiento: queda en memoria */ }
  return memoria;
}
function grabar() {
  memoria = db;
  try { localStorage.setItem(CLAVE, JSON.stringify(db)); } catch (e) { /* idem */ }
}

export function iniciar() {
  db = leer();
  if (!db || db.version !== 1) { db = datosDePrueba(); db.version = 1; grabar(); }
  for (const c of COLECCIONES) db[c] = db[c] || [];
  db.ajustes = Object.assign({}, DEFAULT_REGLAS, db.ajustes || {});
  try { window.addEventListener("storage", e => { if (e.key === CLAVE) { db = leer(); avisar(); } }); } catch (e) {}
}

export function reiniciarPrueba() { db = datosDePrueba(); db.version = 1; grabar(); avisar(); }

const avisar = () => oyentes.forEach(f => { try { f(); } catch (e) { console.error(e); } });
export const alCambiar = f => (oyentes.add(f), () => oyentes.delete(f));

export const lista = col => db[col];
export const buscar = (col, id) => db[col].find(x => x.id === id);
export const ajustes = () => db.ajustes;
export const nuevoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let usuarioActual = null;
export const usuario = () => usuarioActual;
export const setUsuario = u => { usuarioActual = u; };

function anotar(accion, internoId, detalle) {
  db.registro.unshift({ id: nuevoId("r"), fecha: new Date().toISOString(), usuario: usuarioActual?.nombre || "?", accion, internoId: internoId || "", detalle: detalle || "" });
  if (db.registro.length > 3000) db.registro.length = 3000;
}

/** Guarda (crea o cambia) un registro y deja constancia en Registro */
export function guardar(col, obj, { accion, detalle, internoId } = {}) {
  if (!obj.id) obj.id = nuevoId(col.slice(0, 1));
  const i = db[col].findIndex(x => x.id === obj.id);
  if (i >= 0) db[col][i] = obj; else db[col].push(obj);
  if (accion) anotar(accion, internoId ?? (col === "internos" ? obj.id : ""), detalle);
  grabar(); avisar();
  return obj;
}
export function borrar(col, id, { accion, detalle, internoId } = {}) {
  db[col] = db[col].filter(x => x.id !== id);
  if (accion) anotar(accion, internoId || "", detalle);
  grabar(); avisar();
}
export function guardarAjustes(a, detalle) { db.ajustes = a; anotar("Ajustes", "", detalle || "Cambió los ajustes"); grabar(); avisar(); }

// Permisos: Dueño > Admin > Usuario. Los permisos especiales (ej. "solo sacar" en Despensa) van en u.permisos
export const puede = (que) => {
  const u = usuarioActual; if (!u) return false;
  if (u.rol === "Dueño" || u.rol === "Admin") return true;
  return (u.permisos || []).includes(que);
};
export const esDueno = () => usuarioActual?.rol === "Dueño";
