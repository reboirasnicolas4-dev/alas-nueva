/* ============================================================================
   DÓNDE ESTÁ CADA INTERNO — la única regla de la app.
   Todas las pantallas (Hoy, Internos, Medicación, Cuartos, Mensualidad, Médicos,
   Bitácora) le preguntan acá. Si cambia una regla de la comunidad, se cambia
   solo en este archivo y vale para toda la app.

   Reglas de Alas de Libertad:
   - En tratamiento: estado "activo". Egresados y los del Destallo no son activos.
   - Del Destallo: no ocupan cama ni reciben medicación. Los privados del Destallo
     SÍ pagan la mensualidad (el mismo día de su ingreso), mientras están en el Destallo.
   - De salida: solo si tocaron «Ya salió»; vuelve al tocar «Ya volvió»
     (o cuando pasa el día de vuelta). De contención: igual que una salida.
   - «Otra chacra»: siguen en tratamiento pero no ocupan cama en los cuartos.
   - Mensualidad (Privados) y aviso MIDES: el mismo día de su ingreso cada mes,
     mientras está en la casa (aunque ya cumplió el tiempo, hasta que le den el alta).
   - Viene de otra comunidad: «Limpio desde» adelanta el fin del tratamiento;
     las salidas y la mensualidad se cuentan desde que entró acá.
   ========================================================================== */
import * as store from "./store.js";
import { calcular, hoy0, parse, finTrat, porIngreso } from "../logic/fechas.js";
import { lugarDe } from "../logic/cuartos.js";

/** Los que están haciendo el tratamiento (ordenados: el que más tiempo lleva primero) */
export const activos = () => store.lista("internos").filter(x => x.estado === "activo").sort(porIngreso);

/** Cálculos de fechas de un interno (salidas, fin, etc.) */
export const calc = (it, dia = hoy0()) => calcular(it, dia, store.ajustes());

/** Estado completo de un interno un día:
 *  donde: "casa" | "salida" | "contencion" | "sin ingresar" | "destallo" | "egresado" */
export function estadoDe(it, dia = hoy0()) {
  if (!it) return null;
  if (it.estado !== "activo") {
    const enDestallo = !!(it.destallo && !it.destallo.hasta);
    return { it, activo: false, donde: enDestallo ? "destallo" : "egresado", enCasa: false, afuera: false, enDestallo, c: null };
  }
  const c = calc(it, dia), yaIngreso = parse(it.ingreso) <= dia;
  const donde = !yaIngreso ? "sin ingresar" : c.afuera ? (c.afuera.cont ? "contencion" : "salida") : "casa";
  const lugar = lugarDe(store.buscar("cuartos", it.id));
  return { it, c, activo: true, donde, enCasa: donde === "casa", afuera: !!c.afuera, enDestallo: false,
    otraChacra: lugar === "fuera", lugar, terminoTratamiento: c.terminado };
}

/** Está durmiendo/estando en la casa ese día (no salió, ya ingresó, está en tratamiento) */
export const enLaCasa = (it, dia = hoy0()) => { const e = estadoDe(it, dia); return !!(e && e.enCasa); };

/** A quién le toca la medicación de esa toma ese día */
export const tomanMedicacion = (toma, dia = hoy0()) =>
  activos().filter(i => String(i.meds?.[toma] || "").trim() && enLaCasa(i, dia));

/** Sigue en la casa (para turnos médicos, bitácora, etc.) */
export const sigueEnTratamiento = id => { const i = store.buscar("internos", id); return !i || i.estado === "activo"; };

/* ---------- Mensualidad / MIDES ---------- */
/** Día del mes en que le toca (si entró el 31 y el mes tiene 30, le toca el 30) */
export const diaCobro = (i, y, mm) => new Date(y, mm - 1, Math.min(parse(i.ingreso).getDate(), new Date(y, mm, 0).getDate()));
/** Estaba haciendo el tratamiento ese día: ya había entrado y no cumplió el tiempo.
 *  Si sigue activo después de cumplir el tiempo (todavía no le dieron el alta), sigue en la casa y sigue pagando. */
export const enTratamientoEl = (i, dia) => {
  if (!(parse(i.ingreso) <= dia)) return false;
  if (i.estado !== "activo" && i.egreso && i.egreso.fecha) return dia < parse(i.egreso.fecha);   // ya egresó: hasta el día del egreso (los del Destallo pagan como Destallo)
  return i.estado === "activo" || dia < finTrat(i, store.ajustes());
};
/** Quiénes pagan (o cumplen fecha MIDES) en el mes "aaaa-mm".
 *  Los que ya se fueron solo aparecen si quedó anotado que pagaron ese mes (como constancia). */
/** Está en el Destallo en algún momento del mes y le toca pagar (privados): empezó antes de que termine el mes
 *  y no terminó antes de su día de cobro */
export const pagaDestalloEl = (i, dia) => { const d = i.destallo;
  if (!d || !d.desde || i.tipo === "MIDES") return false;
  const finMes = new Date(dia.getFullYear(), dia.getMonth() + 1, 0);
  return parse(d.desde) <= finMes && (!d.hasta || parse(d.hasta) > dia); };
/** Le toca pagar (o cumplir fecha MIDES) en su día de cobro: en tratamiento, o privado en el Destallo */
export const pagaEl = (i, dia) => enTratamientoEl(i, dia) || pagaDestalloEl(i, dia);
export function paganEnMes(m) {
  const [y, mm] = m.split("-").map(Number), fin = new Date(y, mm, 0);
  return store.lista("internos").filter(i => parse(i.ingreso) <= fin).filter(i => {
    const dc = diaCobro(i, y, mm), pagado = () => !!store.buscar("mensualidad", m + "|" + i.id);
    if (enTratamientoEl(i, dc)) return i.estado === "activo" || pagado();
    if (pagaDestalloEl(i, dc)) return !i.destallo.hasta || pagado();
    return false;
  }).sort(porIngreso);
}
/** Es del Destallo ese mes (para mostrarlo en la lista) */
export const esDestalloEnMes = (i, y, mm) => !enTratamientoEl(i, diaCobro(i, y, mm)) && pagaDestalloEl(i, diaCobro(i, y, mm));

/* ---------- Recetas ----------
   Cada interno puede tener recetas: it.recetas = [{ id, med, vence: "aaaa-mm-dd", nota }].
   Avisa desde DIAS_RECETA días antes de que venza, para pedir la repetición a tiempo. */
export const DIAS_RECETA = 7;
/** Recetas de los que están en la casa que vencen en los próximos `dias` días (o ya vencieron), la más urgente primero */
export function recetasPorVencer(dias = DIAS_RECETA, dia = hoy0()) {
  const hasta = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + dias), out = [];
  activos().forEach(i => (i.recetas || []).forEach(r => { if (r.vence && parse(r.vence) <= hasta) out.push({ i, r, d: Math.round((parse(r.vence) - dia) / 864e5) }); }));
  return out.sort((a, b) => a.d - b.d || porIngreso(a.i, b.i));
}
export const txtVence = d => d < 0 ? "venció hace " + (-d) + (d === -1 ? " día" : " días") : d === 0 ? "vence hoy" : d === 1 ? "vence mañana" : "vence en " + d + " días";

/* ---------- Hora de salida ----------
   it.horaSal = "10:30" y it.horaDe = día de la salida a la que corresponde.
   Así la hora no queda pegada para la salida siguiente. */
export const horaDe = (it, d) => { if (!it || !it.horaSal) return ""; const f = d instanceof Date ? iso10(d) : String(d || "");
  return !it.horaDe || it.horaDe === f ? it.horaSal : ""; };
const iso10 = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
