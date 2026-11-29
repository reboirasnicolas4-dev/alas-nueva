import { h, fechaLarga, nombreCorto, TOMAS, DIAS } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, days, fd, addD } from "../logic/fechas.js";
import { activos, calc, ficha } from "./internos.js";
import { cuenta } from "./medicacion.js";
import { tomaPorHora } from "../logic/fechas.js";
import { pendientesMensualidad } from "./mensual.js";

export function vistaHoy(cont, { ir }) {
  const hoy = hoy0(), u = store.usuario();
  const lis = activos().map(i => ({ i, c: calc(i) }));
  const t = tomaPorHora(), ct = cuenta(t, hoy), tn = TOMAS.find(x => x[0] === t)[1];
  const afuera = lis.filter(x => x.c.afuera);
  const salen = [], vuelven = [];
  lis.forEach(({ i, c }) => c.evs.forEach(e => {
    const ds = days(hoy, e.d), dv = days(hoy, e.v);
    if (ds >= 0 && ds <= 7 && !c.afuera) salen.push({ i, e, ds });
    if (dv >= 0 && dv <= 7 && hoy >= e.d && c.afuera === e) vuelven.push({ i, e, dv });
  }));
  salen.sort((a, b) => a.ds - b.ds); vuelven.sort((a, b) => a.dv - b.dv);
  const yaTerminaron = lis.filter(x => x.c.terminado).sort((a, b) => a.c.fin - b.c.fin);
  const terminan = lis.filter(x => x.c.finPronto && !x.c.terminado).sort((a, b) => a.c.fin - b.c.fin);
  const cuando = n => n === 0 ? "hoy" : n === 1 ? "mañana" : DIAS[addD(hoy, n).getDay()] + " " + fd(addD(hoy, n)).slice(0, 5);
  const persona = (i, txt) => h("li", null, h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none" }, onclick: () => ficha(i) },
    h("b", null, nombreCorto(i.nombre)), h("span", { class: "spacer" }), h("span", { class: "small mut" }, txt)));

  const mens = store.puede("editar") ? pendientesMensualidad() : [];
  const txtMens = x => x.mides ? "MIDES: cumple fecha " + (x.d === 0 ? "hoy" : x.d < 0 ? "(hace " + (-x.d) + " d, falta avisar)" : cuando(x.d))
    : "paga " + (x.d === 0 ? "hoy" : x.d < 0 ? "· atrasado " + (-x.d) + " d" : cuando(x.d));
  const pct = ct.tot ? ct.hechas / ct.tot : 0;
  cont.append(
    h("p", { class: "mut", style: { margin: "0 0 2px" } }, "Hola, " + u.nombre.split(" ")[0]),
    h("h1", { style: { marginBottom: "14px" } }, fechaLarga(hoy)),
    store.esDueno() && store.lista("usuarios").some(x => x.rol === "Pendiente") ? h("button", { class: "banner", style: { width: "100%", textAlign: "left", cursor: "pointer" }, onclick: () => ir("mas", "usuarios") },
      "👤 Hay " + store.lista("usuarios").filter(x => x.rol === "Pendiente").length + " pedido(s) de usuario esperando tu aprobación ›") : null,
    yaTerminaron.length ? h("div", { class: "banner", style: { borderColor: "var(--warn)" } }, h("b", null, "🏁 Ya terminaron los 9 meses y siguen como activos: "),
      yaTerminaron.map(({ i, c }) => nombreCorto(i.nombre) + " (" + fd(c.fin) + ")").join(", "), ". Si ya se fueron, dales el egreso en su ficha.") : null,
    !lis.length && store.enModo() === "nube" ? h("div", { class: "banner" }, "Todavía no hay internos en la base nueva. Los datos reales se pasan solo cuando vos lo autorices.") : null,
    h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("b", null, lis.length), h("span", null, "en la casa")),
      h("div", { class: "kpi" }, h("b", null, afuera.length), h("span", null, "de salida")),
      h("div", { class: "kpi" }, h("b", null, salen.filter(x => x.ds <= 1).length), h("span", null, "salen hoy o mañana")),
      h("div", { class: "kpi" }, h("b", null, terminan.length), h("span", null, "terminan en 10 días"))),
    h("div", { class: "grid" },
      h("div", { class: "card", style: { cursor: "pointer" }, onclick: () => ir("medicacion") },
        h("div", { class: "row" },
          h("div", { class: "anillo", html: `<svg viewBox="0 0 36 36" width="64" height="64"><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--acc)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(pct * 97.4).toFixed(1)} 97.4" transform="rotate(-90 18 18)"/></svg>` }),
          h("div", null, h("h3", null, (t === "desayuno" || t === "almuerzo" ? "Ahora toca el " : "Ahora toca la ") + tn.toLowerCase()),
            h("div", { class: "mut" }, ct.hechas + " de " + ct.tot + " marcados"), h("div", { class: "small", style: { color: "var(--acc)", fontWeight: 700, marginTop: "4px" } }, "Ir a Medicación ›")))),
      h("div", { class: "card" }, h("h3", null, "🚪 De salida ahora"),
        afuera.length ? h("ul", { class: "lim" }, afuera.map(({ i, c }) => persona(i, "vuelve " + cuando(c.vuelveEn)))) : h("p", { class: "mut" }, "Nadie está de salida.")),
      h("div", { class: "card" }, h("h3", null, "📅 Salen en los próximos 7 días"),
        salen.length ? h("ul", { class: "lim" }, salen.map(({ i, e, ds }) => persona(i, cuando(ds) + (i.horaSal && ds === days(hoy, e.d) ? " · " + i.horaSal : "")))) : h("p", { class: "mut" }, "Nadie sale esta semana.")),
      h("div", { class: "card" }, h("h3", null, "🏁 Terminan pronto"),
        terminan.length ? h("ul", { class: "lim" }, terminan.map(({ i, c }) => persona(i, fd(c.fin)))) : h("p", { class: "mut" }, "Nadie termina en los próximos 10 días.")),
      store.puede("editar") ? h("div", { class: "card" }, h("h3", { style: { cursor: "pointer" }, onclick: () => ir("mas", "mensualidad") }, "💵 Mensualidad y MIDES ›"),
        mens.length ? h("ul", { class: "lim" }, mens.map(x => persona(x.i, txtMens(x)))) : h("p", { class: "mut" }, "Nadie debe ni le toca en los próximos 3 días.")) : null));
}
