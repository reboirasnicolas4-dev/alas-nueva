import { h, fechaLarga, nombreCorto, TOMAS, DIAS } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, days, fd, addD } from "../logic/fechas.js";
import { activos, calc, ficha, marcarSalio, marcarVolvio, marcarNoSalio, ponerHora } from "./internos.js";
import { recetasPorVencer, txtVence, horaDe } from "../data/estado.js";
import { resumenHoy as cigHoy } from "./cigarros.js";
import { cuenta } from "./medicacion.js";
import { tomaPorHora } from "../logic/fechas.js";
import { pendientesMensualidad } from "./mensual.js";
import { falta } from "./medicos.js";
import { fichaDe, FICHAS_DESDE } from "./internos.js";
import { lugarDe } from "../logic/cuartos.js";
import { iso, parse } from "../logic/fechas.js";

/* Motivos de «No la tomó» que NO son que se negó o se olvidó */
const AUSENTE = /chacra|no est[aá]|otro lado|otro lugar|durmi|salida|m[eé]dico|comunidad|ni est/i;
const NO_CORRESPONDE = /opcional|bajando|baj[oó]|no toma|o toma m|no la (necesita|preciso)|contenci|hasta que vea|al me[sz]|ansiedad|siesta|complejo/i;
const SIN_STOCK = /termin|no le qued|no le quef|no tien/i;
export const rechazo = m => !AUSENTE.test(m || "") && !NO_CORRESPONDE.test(m || "") && !SIN_STOCK.test(m || "");
export function vistaHoy(cont, { ir }) {
  const hoy = hoy0(), u = store.usuario();
  const lis = activos().map(i => ({ i, c: calc(i) }));
  const t = tomaPorHora(), ct = cuenta(t, hoy), tn = TOMAS.find(x => x[0] === t)[1];
  const afuera = lis.filter(x => x.c.afuera);
  const salen = [], vuelven = [];
  lis.forEach(({ i, c }) => c.evs.forEach(e => {
    const ds = days(hoy, e.d), dv = days(hoy, e.v);
    if (ds > 0 && ds <= 7 && !c.afuera && e !== c.pendSal) salen.push({ i, e, ds });
    if (dv >= 0 && dv <= 7 && hoy >= e.d && c.afuera === e) vuelven.push({ i, e, dv });
  }));
  const paraMarcar = lis.filter(x => x.c.pendSal).sort((a, b) => a.c.pendSal.d - b.c.pendSal.d);
  salen.sort((a, b) => a.ds - b.ds); vuelven.sort((a, b) => a.dv - b.dv);
  const yaTerminaron = lis.filter(x => x.c.terminado && !x.i.sigueMotivo).sort((a, b) => a.c.fin - b.c.fin);
  const terminan = lis.filter(x => x.c.finPronto && !x.c.terminado).sort((a, b) => a.c.fin - b.c.fin);
  const cuando = n => n === 0 ? "hoy" : n === 1 ? "mañana" : DIAS[addD(hoy, n).getDay()] + " " + fd(addD(hoy, n)).slice(0, 5);
  const puedeMarcar = store.puede("editar");
  const conBotones = (i, txt, ...bs) => h("li", { class: "con-botones" }, h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none", flex: 1 }, onclick: () => ficha(i) },
    h("b", null, nombreCorto(i.nombre)), h("span", { class: "spacer" }), h("span", { class: "small mut" }, txt)), puedeMarcar ? bs : null);
  const persona = (i, txt) => h("li", null, h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none" }, onclick: () => ficha(i) },
    h("b", null, nombreCorto(i.nombre)), h("span", { class: "spacer" }), h("span", { class: "small mut" }, txt)));

  const mens = store.puede("editar") ? pendientesMensualidad() : [];
  const txtMens = x => x.mides ? "MIDES: cumple fecha " + (x.d === 0 ? "hoy" : x.d < 0 ? "(hace " + (-x.d) + " d, falta avisar)" : cuando(x.d))
    : "paga " + (x.d === 0 ? "hoy" : x.d < 0 ? "· atrasado " + (-x.d) + " d" : cuando(x.d));
  /* ---- Para atender: alertas que salen de lo anotado en las otras secciones ---- */
  const admin = store.puede("editar"), hIso = iso(hoy), ids = new Set(lis.map(x => x.i.id)), porId = id => lis.find(x => x.i.id === id)?.i;
  const alertas = [];
  const hace48 = new Date(Date.now() - 48 * 3600e3).toISOString();
  store.lista("bitacora").filter(n => n.tipo === "urgente" && !n.anulado && n.fecha >= hace48 && ids.has(n.internoId)).sort((a, b) => b.fecha.localeCompare(a.fecha))
    .forEach(n => alertas.push({ ic: "⚠", i: porId(n.internoId), txt: n.texto.slice(0, 90), ir: () => ir("bitacora") }));
  const ents = store.lista("entregas").filter(e => ids.has(e.internoId) && e.fecha >= iso(addD(hoy, -7)));
  const ultima = {}; ents.slice().sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).forEach(e => { ultima[e.internoId + "|" + e.toma] = e; });
  Object.values(ultima).filter(e => e.estado === "no" && SIN_STOCK.test(e.motivo || "")).forEach(e => alertas.push({ ic: "💊", i: porId(e.internoId), txt: "Se le terminó la medicación (" + e.toma + "): hay que reponerla", ir: () => ir("medicacion") }));
  // Solo cuenta cuando de verdad no la tomó (no cuando no estaba en la chacra, era opcional, la está bajando, etc.)
  const noTomo = {}; ents.filter(e => e.estado === "no" && e.fecha >= iso(addD(hoy, -3)) && rechazo(e.motivo)).forEach(e => { noTomo[e.internoId] = (noTomo[e.internoId] || 0) + 1; });
  Object.entries(noTomo).filter(([, n]) => n >= 2).forEach(([id, n]) => alertas.push({ ic: "💊", i: porId(id), txt: "No tomó la medicación " + n + " veces en 3 días (estando en la casa)", ir: () => ficha(porId(id), "historial") }));
  if (admin) {
    lis.filter(({ i }) => !lugarDe(store.buscar("cuartos", i.id))).forEach(({ i }) => alertas.push({ ic: "🛏", i, txt: "No tiene cama asignada", ir: () => ir("cuartos") }));
    if (store.enModo() === "nube") lis.filter(({ i }) => String(i.ingreso || "") >= FICHAS_DESDE && !fichaDe(i)).forEach(({ i }) => alertas.push({ ic: "📋", i, txt: "No tiene ficha de ingreso guardada", ir: () => ficha(i) }));
  }
  recetasPorVencer().forEach(({ i, r, d }) => alertas.push({ ic: "📄", i, txt: "Receta de " + r.med + ": " + txtVence(d) + " · pedir la repetición", ir: () => ficha(i, "meds") }));
  const turnos = store.lista("turnos").filter(t => t.estado === "pendiente" && ids.has(t.internoId) && t.fecha >= hIso && t.fecha <= iso(addD(hoy, 7))).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const ayerSinAnotar = store.lista("turnos").filter(t => t.estado === "pendiente" && ids.has(t.internoId) && t.fecha < hIso);
  ayerSinAnotar.forEach(t => alertas.push({ ic: "❔", i: porId(t.internoId), txt: "¿Fue al médico el " + fd(parse(t.fecha)) + "? Anotá cómo le fue", ir: () => ir("medicos") }));
  const pct = ct.tot ? ct.hechas / ct.tot : 0;
  cont.append(
    h("p", { class: "mut", style: { margin: "0 0 2px" } }, "Hola, " + u.nombre.split(" ")[0]),
    h("h1", { style: { marginBottom: "10px" } }, fechaLarga(hoy)),
    h("button", { class: "banner pase-btn", onclick: () => ir("mas", "guardia") }, h("b", null, "📋 Pase de guardia"), h("span", { class: "small mut" }, " · lo que pasó desde el viernes y lo que viene ›")),
    store.esDueno() && store.lista("usuarios").some(x => x.rol === "Pendiente") ? h("button", { class: "banner", style: { width: "100%", textAlign: "left", cursor: "pointer" }, onclick: () => ir("mas", "usuarios") },
      "👤 Hay " + store.lista("usuarios").filter(x => x.rol === "Pendiente").length + " pedido(s) de usuario esperando tu aprobación ›") : null,
    yaTerminaron.length ? h("div", { class: "banner", style: { borderColor: "var(--warn)" } }, h("b", null, "🏁 Ya cumplieron el tiempo y siguen como activos: "),
      yaTerminaron.map(({ i, c }) => nombreCorto(i.nombre) + " (" + fd(c.fin) + ")").join(", "), ". Si ya se fueron, dales el egreso; si siguen, anotá por qué en «Cambiar datos».") : null,
    !lis.length && store.enModo() === "nube" ? h("div", { class: "banner" }, "Todavía no hay internos en la base nueva. Los datos reales se pasan solo cuando vos lo autorices.") : null,
    h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("b", null, lis.length - afuera.length), h("span", null, "en la casa")),
      h("div", { class: "kpi" }, h("b", null, afuera.length), h("span", null, "de salida")),
      h("div", { class: "kpi" }, h("b", null, salen.filter(x => x.ds <= 1).length), h("span", null, "salen hoy o mañana")),
      h("div", { class: "kpi" }, h("b", null, terminan.length), h("span", null, "terminan en 10 días"))),
    alertas.length ? h("div", { class: "card", style: { borderColor: "var(--warn)", marginBottom: "12px" } }, h("h3", null, "⚠ Para atender (" + alertas.length + ")"),
      h("ul", { class: "lim" }, alertas.slice(0, 15).map(a => h("li", null, h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none", textAlign: "left" }, onclick: a.ir },
        h("span", { style: { width: "22px" } }, a.ic), h("div", null, h("b", null, a.i ? nombreCorto(a.i.nombre) : ""), h("div", { class: "small mut" }, a.txt)))))),
      alertas.length > 15 ? h("p", { class: "small mut" }, "y " + (alertas.length - 15) + " más…") : null) : null,
    h("div", { class: "grid" },
      h("div", { class: "card", style: { cursor: "pointer" }, onclick: () => ir("medicacion") },
        h("div", { class: "row" },
          h("div", { class: "anillo", html: `<svg viewBox="0 0 36 36" width="64" height="64"><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--acc)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(pct * 97.4).toFixed(1)} 97.4" transform="rotate(-90 18 18)"/></svg>` }),
          h("div", null, h("h3", null, (t === "desayuno" || t === "almuerzo" ? "Ahora toca el " : "Ahora toca la ") + tn.toLowerCase()),
            h("div", { class: "mut" }, ct.hechas + " de " + ct.tot + " marcados"), h("div", { class: "small", style: { color: "var(--acc)", fontWeight: 700, marginTop: "4px" } }, "Ir a Medicación ›")))),
      (() => { const cg = cigHoy(); return cg.total ? h("div", { class: "card", style: { cursor: "pointer" }, onclick: () => ir("mas", "cigarros") },
        h("h3", null, "🚬 Cigarros de hoy"), h("div", { class: cg.dadas < cg.total ? "" : "ok" }, cg.dadas + " de " + cg.total + " cajas dadas"),
        h("div", { class: "small", style: { color: "var(--acc)", fontWeight: 700, marginTop: "4px" } }, "Marcar ›")) : null; })(),
      h("div", { class: "card" }, h("h3", null, "🚪 De salida ahora"),
        afuera.length ? h("ul", { class: "lim" }, afuera.map(({ i, c }) => conBotones(i, (c.afuera.cont ? "🤝 de contención con " + nombreCorto(c.afuera.de) + " · " : i.cont && i.cont.d === iso(c.afuera.d) && !(i.cont.antes && i.cont.antes <= hIso) ? "con " + nombreCorto(i.cont.nombre) + " · " : "") + "vuelve " + cuando(c.vuelveEn),
          h("button", { class: "btn chico pri", onclick: () => marcarVolvio(i) }, "✔ Ya volvió")))) : h("p", { class: "mut" }, "Nadie está de salida.")),
      paraMarcar.length ? h("div", { class: "card", style: { borderColor: "var(--acc)" } }, h("h3", null, "🚪 Salidas para marcar · tocá cuando sale"),
        h("ul", { class: "lim" }, paraMarcar.map(({ i, c }) => { const dd = days(c.pendSal.d, hoy);
          return conBotones(i, (dd === 0 ? "hoy" : "era el " + fd(c.pendSal.d).slice(0, 5)) + (horaDe(i, c.pendSal.d) ? " · 🕒 " + horaDe(i, c.pendSal.d) : "") + (i.cont && i.cont.d === iso(c.pendSal.d) ? " · 🤝 " + nombreCorto(i.cont.nombre) : ""),
            h("button", { class: "btn chico pri", onclick: () => marcarSalio(i, c.pendSal) }, "✔ Ya salió"),
            h("button", { class: "btn chico", onclick: () => marcarNoSalio(i, c.pendSal.d) }, "No salió"),
            h("button", { class: "btn chico", title: "Hora que lo vienen a buscar", onclick: () => ponerHora(i, c.pendSal.d) }, "🕒")); }))) : null,
      h("div", { class: "card" }, h("h3", null, "📅 Salen en los próximos 7 días"),
        salen.length ? h("ul", { class: "lim" }, salen.map(({ i, e, ds }) => conBotones(i, cuando(ds) + (horaDe(i, e.d) ? " · 🕒 " + horaDe(i, e.d) : "") + (i.cont && i.cont.d === iso(e.d) ? " · 🤝 " + nombreCorto(i.cont.nombre) : i.contSal && i.contSal.d === iso(e.d) ? " · de contención con " + nombreCorto(i.contSal.nombre) : ""),
          h("button", { class: "btn chico", title: "Hora que lo vienen a buscar", onclick: () => ponerHora(i, e.d) }, "🕒")))) : h("p", { class: "mut" }, "Nadie sale esta semana.")),
      h("div", { class: "card" }, h("h3", null, "🏁 Terminan pronto"),
        terminan.length ? h("ul", { class: "lim" }, terminan.map(({ i, c }) => persona(i, fd(c.fin)))) : h("p", { class: "mut" }, "Nadie termina en los próximos 10 días.")),
      h("div", { class: "card" }, h("h3", { style: { cursor: "pointer" }, onclick: () => ir("medicos") }, "🩺 Médicos esta semana ›"),
        turnos.length ? h("ul", { class: "lim" }, turnos.map(t => { const fl = falta(t, hoy), i = porId(t.internoId);
          return persona(i, cuando(days(hoy, parse(t.fecha))) + (t.hora ? " " + t.hora : "") + (t.contencion ? " · 🤝 " + nombreCorto(t.contencion) : "") + (fl.length ? " · ⚠ falta " + fl.length : " · ✅")); })) : h("p", { class: "mut" }, "No hay médicos en los próximos 7 días.")),
      store.puede("editar") ? h("div", { class: "card" }, h("h3", { style: { cursor: "pointer" }, onclick: () => ir("mas", "mensualidad") }, "💵 Mensualidad y MIDES ›"),
        mens.length ? h("ul", { class: "lim" }, mens.map(x => persona(x.i, txtMens(x)))) : h("p", { class: "mut" }, "Nadie debe ni le toca en los próximos 3 días.")) : null));
}
