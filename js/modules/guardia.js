/* ============================================================================
   PASE DE GUARDIA — lo que pasó en la semana y lo que viene, en una sola pantalla.
   No se carga nada nuevo: junta lo que ya está anotado en Internos, Salidas,
   Medicación, Recetas, Médicos, Bitácora, Mensualidad, Tareas y Cuartos.
   ========================================================================== */
import { h, toast, nombreCorto } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, addD, days, fd, iso, parse, porIngreso } from "../logic/fechas.js";
import { activos, calc, recetasPorVencer, txtVence, horaDe } from "../data/estado.js";
import { ficha } from "./internos.js";
import { rechazo } from "./hoy.js";
import { pendientesMensualidad } from "./mensual.js";

let rango = "viernes";
const RANGOS = [["viernes", "Desde el viernes"], ["3", "Últimos 3 días"], ["hoy", "Hoy"]];
/** Desde qué día: el viernes pasado (el día que cambia la guardia), 3 días o solo hoy */
export function desdeDe(r, hoy = hoy0()) {
  if (r === "hoy") return hoy;
  if (r === "3") return addD(hoy, -2);
  const atras = (hoy.getDay() - 5 + 7) % 7 || 7;   // si hoy es viernes, el viernes anterior
  return addD(hoy, -atras);
}

/** Junta todo el pase de guardia (se usa para la pantalla y para compartir por WhatsApp) */
export function armarPase(desde, hoy = hoy0()) {
  const dI = iso(desde), hI = iso(hoy), enRango = f => f && String(f).slice(0, 10) >= dI && String(f).slice(0, 10) <= hI;
  const admin = store.puede("editar"), todos = store.lista("internos"), act = activos(), ids = new Set(act.map(i => i.id));
  const lis = act.map(i => ({ i, c: calc(i) }));
  const S = [], sec = (ic, titulo, items, vacio) => S.push({ ic, titulo, items, vacio });
  const it = (i, txt) => ({ i, txt });

  // Movimiento de gente
  sec("🆕", "Ingresaron", todos.filter(i => enRango(i.ingreso)).sort(porIngreso).map(i => it(i, fd(parse(i.ingreso)).slice(0, 5) + " · " + i.tipo)), "Nadie ingresó.");
  sec("👋", "Egresaron", todos.filter(i => i.egreso && enRango(i.egreso.fecha)).map(i => it(i, fd(parse(i.egreso.fecha)).slice(0, 5) + " · " + i.egreso.motivo + (i.egreso.nota ? " · " + i.egreso.nota : ""))), "Nadie egresó.");
  const dest = todos.filter(i => i.destallo && enRango(i.destallo.desde));
  if (dest.length) sec("🤝", "Empezaron el Destallo", dest.map(i => it(i, fd(parse(i.destallo.desde)).slice(0, 5))));
  const sinAlta = lis.filter(x => x.c.terminado);
  if (sinAlta.length) sec("🏁", "Cumplieron el tiempo y siguen", sinAlta.map(({ i, c }) => it(i, "desde el " + fd(c.fin).slice(0, 5) + (i.sigueMotivo ? " · " + i.sigueMotivo : " · falta el alta o el egreso"))));

  // Salidas
  const afuera = lis.filter(x => x.c.afuera), pend = lis.filter(x => x.c.pendSal), salen = [];
  lis.forEach(({ i, c }) => c.evs.forEach(e => { const ds = days(hoy, e.d); if (ds > 0 && ds <= 7 && !c.afuera && e !== c.pendSal) salen.push({ i, e, ds }); }));
  salen.sort((a, b) => a.ds - b.ds);
  sec("🚪", "De salida ahora", afuera.map(({ i, c }) => it(i, (c.afuera.cont ? "de contención · " : "") + "vuelve el " + fd(c.afuera.v).slice(0, 5))), "Nadie está de salida.");
  if (pend.length) sec("⏳", "Salidas sin marcar", pend.map(({ i, c }) => it(i, "le tocaba el " + fd(c.pendSal.d).slice(0, 5) + " · marcá «Ya salió» o «No salió»")));
  sec("📅", "Salen en los próximos 7 días", salen.map(({ i, e }) => it(i, fd(e.d).slice(0, 5) + (horaDe(i, e.d) ? " · 🕒 " + horaDe(i, e.d) : "") + (i.cont && i.cont.d === iso(e.d) ? " · con " + nombreCorto(i.cont.nombre) : ""))), "Nadie sale esta semana.");

  // Bitácora
  const notas = store.lista("bitacora").filter(n => !n.anulado && enRango(n.fecha));
  const urg = notas.filter(n => n.tipo === "urgente").sort((a, b) => b.fecha.localeCompare(a.fecha));
  sec("⚠", "Urgentes de bitácora", urg.map(n => ({ i: store.buscar("internos", n.internoId), nombre: n.nombre, txt: fd(parse(n.fecha.slice(0, 10))).slice(0, 5) + " · " + n.texto.slice(0, 120) })), "Ninguna nota urgente.");

  // Medicación y recetas
  const no = {}; store.lista("entregas").filter(e => e.estado === "no" && ids.has(e.internoId) && enRango(e.fecha) && rechazo(e.motivo)).forEach(e => { no[e.internoId] = (no[e.internoId] || 0) + 1; });
  const noTomo = Object.entries(no).sort((a, b) => b[1] - a[1]).map(([id, n]) => it(store.buscar("internos", id), "no la tomó " + n + (n === 1 ? " vez" : " veces") + " estando en la casa"));
  sec("💊", "Medicación", noTomo, "Todos la tomaron.");
  if (admin) { const cambios = store.lista("registro").filter(r => r.accion === "Cambió medicación" && enRango(r.fecha));
    if (cambios.length) sec("✏️", "Cambios de medicación", cambios.map(r => ({ i: store.buscar("internos", r.internoId), txt: fd(parse(r.fecha.slice(0, 10))).slice(0, 5) + " · " + String(r.detalle || "").split(" · ").slice(1).join(" · ") + " (" + r.usuario + ")" }))); }
  sec("📄", "Recetas que vencen en 14 días", recetasPorVencer(14).map(({ i, r, d }) => it(i, r.med + " · " + txtVence(d))), "Ninguna receta por vencer.");

  // Médicos
  const tur = store.lista("turnos").filter(t => ids.has(t.internoId) || enRango(t.fecha));
  const fueron = tur.filter(t => enRango(t.fecha) && t.fecha <= hI && t.estado !== "pendiente");
  const vienen = tur.filter(t => t.estado === "pendiente" && t.fecha >= hI && t.fecha <= iso(addD(hoy, 7))).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const sinAnotar = tur.filter(t => t.estado === "pendiente" && t.fecha < hI && ids.has(t.internoId));
  sec("🩺", "Médicos que pasaron", fueron.concat(sinAnotar).map(t => ({ i: store.buscar("internos", t.internoId), nombre: t.nombre, txt: fd(parse(t.fecha)).slice(0, 5) + " · " + (t.especialidad || "médico") + " · " + (t.estado === "fue" ? "fue" + (t.resultado ? ": " + t.resultado : "") : t.estado === "nofue" ? "no fue" : "❔ falta anotar si fue") })), "No hubo médicos.");
  sec("🗓", "Médicos en los próximos 7 días", vienen.map(t => ({ i: store.buscar("internos", t.internoId), nombre: t.nombre, txt: fd(parse(t.fecha)).slice(0, 5) + (t.hora ? " " + t.hora : "") + " · " + (t.especialidad || "") + (t.lugar ? " · " + t.lugar : "") })), "No hay médicos esta semana.");

  // Mensualidad, tareas y cuartos
  if (admin) { const m = pendientesMensualidad().filter(x => !x.mides);
    sec("💵", "Mensualidad", m.map(x => it(x.i, x.d < 0 ? "atrasado " + (-x.d) + " d" : x.d === 0 ? "le toca hoy" : "le toca en " + x.d + " d")), "Nadie debe ni le toca en los próximos 3 días."); }
  const tareas = store.lista("tareas").filter(t => t.estado !== "hecho" && !t.anulado);
  sec("✅", "Tareas pendientes", tareas.map(t => ({ txt: t.titulo })), "No hay tareas pendientes.");
  const rot = store.lista("rotaciones").filter(r => enRango(r.fecha));
  if (rot.length) sec("🛏", "Cuartos", [{ txt: "Se armaron los cuartos " + rot.length + (rot.length === 1 ? " vez" : " veces") + " (última por " + (rot.sort((a, b) => b.fecha.localeCompare(a.fecha))[0].por || "?") + ")" }]);

  const kpis = { casa: lis.filter(x => !x.c.afuera).length, afuera: afuera.length, ingresaron: S[0].items.length, egresaron: S[1].items.length };
  return { secciones: S, kpis };
}

/** El pase en texto, para mandar por WhatsApp */
export function textoPase(desde, hoy = hoy0()) {
  const { secciones, kpis } = armarPase(desde, hoy);
  const L = ["*Pase de guardia · Alas de Libertad*", "Del " + fd(desde).slice(0, 5) + " al " + fd(hoy).slice(0, 5),
    "En la casa: " + kpis.casa + " · de salida: " + kpis.afuera, ""];
  secciones.filter(s => s.items.length).forEach(s => { L.push(s.ic + " *" + s.titulo + "*");
    s.items.forEach(x => L.push("• " + (x.i ? nombreCorto(x.i.nombre) + ": " : x.nombre ? nombreCorto(x.nombre) + ": " : "") + x.txt)); L.push(""); });
  return L.join("\n").trim();
}

export function vistaGuardia(cont) {
  const hoy = hoy0(), desde = desdeDe(rango, hoy), { secciones, kpis } = armarPase(desde, hoy);
  const redibujar = () => { cont.replaceChildren(); vistaGuardia(cont); };
  const compartir = async () => {
    const txt = textoPase(desde, hoy);
    try { if (navigator.share) { await navigator.share({ title: "Pase de guardia", text: txt }); return; } } catch (e) { if (e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(txt); toast("Copiado: pegalo en WhatsApp"); } catch (e) { toast("No se pudo copiar"); }
  };
  const llenas = secciones.filter(s => s.items.length), vacias = secciones.filter(s => !s.items.length && s.vacio);
  cont.append(
    h("div", { class: "row wrap", style: { alignItems: "center" } }, h("h1", { style: { flex: 1, margin: 0 } }, "📋 Pase de guardia"),
      h("button", { class: "btn pri", onclick: compartir }, "📤 Compartir")),
    h("p", { class: "mut", style: { margin: "4px 0 8px" } }, "Del " + fd(desde) + " a hoy · lo que pasó y lo que viene"),
    h("div", { class: "chips" }, RANGOS.map(([k, n]) => h("button", { class: "chip" + (rango === k ? " on" : ""), onclick: () => { rango = k; redibujar(); } }, n))),
    h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("b", null, kpis.casa), h("span", null, "en la casa")),
      h("div", { class: "kpi" }, h("b", null, kpis.afuera), h("span", null, "de salida")),
      h("div", { class: "kpi" }, h("b", null, kpis.ingresaron), h("span", null, "ingresaron")),
      h("div", { class: "kpi" }, h("b", null, kpis.egresaron), h("span", null, "egresaron"))),
    h("div", { class: "pase" }, llenas.map(s => h("div", { class: "card" }, h("h3", null, s.ic + " " + s.titulo + " (" + s.items.length + ")"),
      h("ul", { class: "lim" }, s.items.map(x => h("li", null, x.i
        ? h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none", textAlign: "left" }, onclick: () => ficha(x.i) },
            h("div", null, h("b", null, nombreCorto(x.i.nombre)), h("div", { class: "small mut" }, x.txt)))
        : h("div", null, x.nombre ? h("b", null, nombreCorto(x.nombre)) : null, h("div", { class: "small" + (x.nombre ? " mut" : "") }, x.txt)))))))),
    vacias.length ? h("div", { class: "card" }, h("h3", null, "✔ Sin novedades"), h("ul", { class: "lim small mut" }, vacias.map(s => h("li", null, s.ic + " " + s.vacio)))) : null);
}
