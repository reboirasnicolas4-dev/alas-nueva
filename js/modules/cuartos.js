import { h, hoja, toast, confirmar, avatar, nombreCorto } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, fullM, parse, fd } from "../logic/fechas.js";
import { CUARTOS_DEF, lugarDe, rotar } from "../logic/cuartos.js";
import { activos, calc } from "./internos.js";

const cfg = () => Object.assign({}, CUARTOS_DEF, store.ajustes().cuartos || {});
const asignaciones = () => Object.fromEntries(store.lista("cuartos").map(c => [c.id, c]));
const nombreLugar = k => k === "tropilla" ? "Tropilla" : k === "fuera" ? "No entra en cuartos" : k === "" ? "Sin cama" : "Cuarto " + k;

let pantalla = "cuartos";
export function vistaCuartos(cont) {
  const cambiar = k => { pantalla = k; cont.replaceChildren(); vistaCuartos(cont); };
  cont.append(h("div", { class: "chips" }, [["cuartos", "🛏 Cuartos"], ["sectores", "🧑‍🍳 Sectores"]].map(([k, n]) =>
    h("button", { class: "chip" + (pantalla === k ? " on" : ""), onclick: () => cambiar(k) }, n))));
  if (pantalla === "sectores") { vistaSectores(cont); return; }
  const admin = store.puede("editar"), C = cfg(), A = asignaciones(), hoy = hoy0();
  const lis = activos();
  const de = k => lis.filter(i => lugarDe(A[i.id]) === k);
  const meses = i => fullM(parse(i.ingreso), hoy);
  const persona = (i, extra) => h("button", { class: "int", style: { padding: "6px 10px" }, onclick: () => admin ? menu(i) : null }, avatar(i),
    h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, meses(i) + (meses(i) === 1 ? " mes" : " meses") + (calc(i).afuera ? " · de salida" : "") + (extra ? " · " + extra : ""))));
  const tropilla = de("tropilla"), sin = de(""), fuera = de("fuera");
  cont.append(
    h("div", { class: "row wrap" }, h("h1", null, "Cuartos"), h("span", { class: "spacer" }),
      admin ? h("button", { class: "btn pri", onclick: () => planRotacion(cont) }, "🔀 Rotar cuartos") : null,
      h("button", { class: "btn", onclick: historial }, "Historial"),
      h("button", { class: "btn", onclick: () => compartir(lis, A) }, "📋 Compartir reparto")),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden cambiar los cuartos.") : null,
    sin.length ? h("div", { class: "card", style: { borderColor: "var(--warn)" } }, h("h3", null, "⚠ Sin cama (" + sin.length + ")"), h("div", { class: "lista", style: { marginTop: "8px" } }, sin.map(i => persona(i)))) : null,
    h("div", { class: "grid" },
      h("div", { class: "card" }, h("div", { class: "row" }, h("h3", null, "Tropilla"), h("span", { class: "spacer" }), h("span", { class: "tag" + (tropilla.length > C.camasTropilla ? " mides" : "") }, tropilla.length + " / " + C.camasTropilla + " camas")),
        h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, "Los que tienen sector duermen acá."),
        h("div", { class: "lista" }, [...C.sectores, ""].flatMap(s => tropilla.filter(i => (A[i.id].sector || "") === s).map(i => persona(i, s || "sin sector"))))),
      Object.keys(C.camas).map(k => { const q = de(k), lleno = q.length >= C.camas[k];
        return h("div", { class: "card" }, h("div", { class: "row" }, h("h3", null, "Cuarto " + k), h("span", { class: "spacer" }), h("span", { class: "tag" + (q.length > C.camas[k] ? " mides" : "") }, q.length + " / " + C.camas[k] + " camas")),
          C.manuales.includes(k) ? h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, "Sin tranca: no rota solo. Se eligen a mano (recomendado más de " + C.mesesCuarto3 + " meses).") : h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, lleno ? "Lleno" : (C.camas[k] - q.length) + " cama(s) libre(s)"),
          h("div", { class: "lista" }, q.map(i => persona(i)))); })),
    fuera.length ? h("div", { class: "card" }, h("h3", null, "No entran en cuartos (" + fuera.length + ")"), h("p", { class: "small mut" }, "Siguen en la lista de internos pero duermen en la otra chacra."), h("div", { class: "lista" }, fuera.map(i => persona(i)))) : null);
}

/* Sector: al ponerlo en un sector pasa solo a dormir en Tropilla (regla de siempre).
   Al sacarlo del sector vuelve al cuarto donde estaba antes, si hay lugar; si no, queda «sin cama» para acomodarlo. */
export function ponerSector(i, s) {
  const c = store.buscar("cuartos", i.id) || {}, antesCuarto = c.sector ? (c.cuartoAntes || "") : (lugarDe(c) === "tropilla" ? "tropilla" : (c.cuarto || ""));
  guardarLugar(i, { sector: s, cuarto: "tropilla", fuera: false, cuartoAntes: antesCuarto }, "sector " + s);
}
export function sacarSector(i) {
  const C = cfg(), c = store.buscar("cuartos", i.id) || {}, vuelve = c.cuartoAntes || "";
  const lleno = k => k && k !== "tropilla" && C.camas[k] != null && activos().filter(x => x.id !== i.id && lugarDe(store.buscar("cuartos", x.id)) === k).length >= C.camas[k];
  const destino = lleno(vuelve) ? "" : vuelve;
  guardarLugar(i, { sector: "", cuarto: destino, cuartoAntes: "" }, "sin sector" + (destino === "tropilla" ? " (sigue en Tropilla)" : destino ? " (vuelve al cuarto " + destino + ")" : " (queda sin cama)"));
  return destino;
}

function guardarLugar(i, cambios, detalle) {
  const c = Object.assign({ id: i.id, sector: "", cuarto: "", fuera: false }, store.buscar("cuartos", i.id) || {}, cambios);
  c.antes = lugarDe(store.buscar("cuartos", i.id));
  store.guardar("cuartos", c, { accion: "Cuartos", detalle: i.nombre + ": " + detalle, internoId: i.id });
}

function menu(i) {
  const C = cfg(), c = store.buscar("cuartos", i.id) || {}, ahora = lugarDe(c), meses = fullM(parse(i.ingreso), hoy0());
  const otros = activos().filter(x => x.id !== i.id), nj = store.lista("nojuntar").filter(n => n.a === i.id || n.b === i.id);
  const p = hoja(nombreCorto(i.nombre), h("div", null,
    h("p", { class: "mut" }, "Ahora: ", h("b", null, nombreLugar(ahora)), c.sector ? " · sector " + c.sector : ""),
    h("h3", null, "¿A dónde va?"),
    h("div", { class: "chips" },
      h("button", { class: "chip" + (ahora === "tropilla" ? " on" : ""), onclick: () => { guardarLugar(i, { cuarto: "tropilla", fuera: false }, "a Tropilla"); p.cerrar(); } }, "Tropilla"),
      Object.keys(C.camas).map(k => h("button", { class: "chip" + (ahora === k ? " on" : ""), onclick: async () => {
        if (C.manuales.includes(k) && meses < C.mesesCuarto3 && !await confirmar("Cuarto " + k, i.nombre + " lleva " + meses + " meses. Se recomienda más de " + C.mesesCuarto3 + ". ¿Lo ponés igual?", { si: "Sí, ponerlo" })) return;
        const ocupadas = activos().filter(x => x.id !== i.id && lugarDe(store.buscar("cuartos", x.id)) === k).length;
        if (ahora !== k && ocupadas >= C.camas[k] && !await confirmar("Cuarto " + k + " lleno", "El cuarto " + k + " ya tiene " + ocupadas + " de " + C.camas[k] + " camas ocupadas. ¿Lo ponés igual?", { si: "Sí, ponerlo" })) return;
        guardarLugar(i, { cuarto: k, sector: "", fuera: false }, "al cuarto " + k); p.cerrar(); } }, "Cuarto " + k)),
      h("button", { class: "chip" + (ahora === "" ? " on" : ""), onclick: () => { guardarLugar(i, { cuarto: "", sector: "", fuera: false }, "sin cama"); p.cerrar(); } }, "Sin cama")),
    h("h3", { style: { marginTop: "12px" } }, "Sector (va a Tropilla)"),
    h("div", { class: "chips" }, ["", ...C.sectores].map(s => h("button", { class: "chip" + ((c.sector || "") === s ? " on" : ""), onclick: () => { if (s) ponerSector(i, s); else if (c.sector) sacarSector(i); p.cerrar(); } }, s || "Sin sector"))),
    h("label", { class: "row", style: { margin: "12px 0" } }, h("input", { type: "checkbox", checked: !!c.fuera, onchange: e => { guardarLugar(i, { fuera: e.target.checked }, e.target.checked ? "no entra en cuartos (otra chacra)" : "vuelve a los cuartos"); p.cerrar(); } }), "No entra en cuartos (duerme en la otra chacra)"),
    h("h3", null, "No juntar en el mismo cuarto con…"),
    nj.length ? h("ul", { class: "lim" }, nj.map(n => { const o = store.buscar("internos", n.a === i.id ? n.b : n.a); return h("li", null, o ? o.nombre : "?", h("span", { class: "spacer" }), h("button", { class: "btn chico", onclick: () => { store.borrar("nojuntar", n.id, { accion: "Cuartos", detalle: "Ya se pueden juntar: " + i.nombre + " y " + (o ? o.nombre : "?") }); p.cerrar(); } }, "Quitar")); })) : null,
    h("select", { onchange: e => { if (!e.target.value) return; const o = otros.find(x => x.id === e.target.value); store.guardar("nojuntar", { a: i.id, b: o.id }, { accion: "Cuartos", detalle: "No juntar: " + i.nombre + " y " + o.nombre }); p.cerrar(); toast("Anotado: no se juntan"); } },
      h("option", { value: "" }, "Elegí a alguien…"), otros.map(o => h("option", { value: o.id }, o.nombre)))));
}

function planRotacion(cont) {
  const C = cfg(), A = asignaciones(), lis = activos();
  const r = rotar(lis, A, C, store.lista("nojuntar"));
  const auto = Object.keys(C.camas).filter(k => !C.manuales.includes(k));
  const cuerpo = h("div", null,
    h("p", null, "Así quedaría. Tropilla, el cuarto 3 y los que no entran en cuartos no se tocan."),
    r.choques ? h("div", { class: "banner" }, "⚠ No se pudo respetar " + r.choques + " «no juntar». Mezclá de nuevo o acomodá a mano.") : null,
    r.quedan ? h("p", { class: "small mut" }, r.quedan + " quedan en el mismo cuarto porque no había otro lugar.") : null,
    h("div", { class: "grid" }, auto.map(k => h("div", { class: "card" }, h("h3", null, "Cuarto " + k),
      h("ul", { class: "lim" }, lis.filter(i => r.reparto[i.id] === k).map(i => h("li", null, nombreCorto(i.nombre), h("span", { class: "spacer" }), h("span", { class: "small mut" }, lugarDe(A[i.id]) === k ? "se queda" : "venía del " + (lugarDe(A[i.id]) || "sin cama")))))))),
    Object.values(r.reparto).some(v => v === "") ? h("p", { class: "bad" }, "⚠ Algunos quedan sin cama: no alcanzan las camas.") : null,
    h("div", { class: "row wrap" }, h("span", { class: "spacer" }),
      h("button", { class: "btn", onclick: () => { p.cerrar(); planRotacion(cont); } }, "🔀 Mezclar de nuevo"),
      h("button", { class: "btn pri", onclick: () => {
        const cambios = [];
        lis.forEach(i => { if (!(i.id in r.reparto)) return; const antes = lugarDe(A[i.id]), k = r.reparto[i.id]; if (antes === k) return;
          cambios.push(nombreCorto(i.nombre) + ": " + (antes || "sin cama") + " → " + (k || "sin cama"));
          store.guardar("cuartos", Object.assign({ id: i.id, sector: "", fuera: false }, A[i.id] || {}, { cuarto: k, antes })); });
        const foto = {}; lis.forEach(i => foto[i.id] = lugarDe(store.buscar("cuartos", i.id)));
        store.guardar("rotaciones", { fecha: new Date().toISOString(), por: store.usuario().nombre, cambios, reparto: foto }, { accion: "Rotó los cuartos", detalle: cambios.length + " cambios" });
        p.cerrar(); toast("Rotación guardada"); } }, "✔ Confirmar")));
  const p = hoja("Rotar cuartos", cuerpo);
}

function historial() {
  const rs = [...store.lista("rotaciones")].sort((a, b) => b.fecha.localeCompare(a.fecha));
  hoja("Historial de rotaciones", rs.length ? h("div", null, rs.map(r => h("details", { class: "card" }, h("summary", null, h("b", null, fd(new Date(r.fecha))), " · " + r.por + " · " + r.cambios.length + " cambios"),
    h("ul", { class: "lim" }, r.cambios.map(c => h("li", null, c)))))) : h("p", { class: "mut" }, "Todavía no hay rotaciones guardadas."));
}

function compartir(lis, A) {
  const C = cfg(), de = k => lis.filter(i => lugarDe(A[i.id]) === k).map(i => "• " + nombreCorto(i.nombre) + (A[i.id]?.sector ? " (" + A[i.id].sector + ")" : ""));
  const txt = "🛏 CUARTOS · " + fd(hoy0()) + "\n\nTROPILLA\n" + de("tropilla").join("\n") + Object.keys(C.camas).map(k => "\n\nCUARTO " + k + "\n" + (de(k).join("\n") || "—")).join("") + (de("").length ? "\n\nSIN CAMA\n" + de("").join("\n") : "");
  const ta = h("textarea", { rows: 14, readonly: true }, txt);
  hoja("Compartir reparto", h("div", null, ta, h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" }, onclick: async () => { try { await navigator.clipboard.writeText(txt); toast("Copiado"); } catch (e) { ta.select(); toast("Mantené apretado el texto para copiarlo"); } } }, "📋 Copiar")));
}

/* ---------- Sectores: quién está en cada uno (Cocina, Panadería…). Es el mismo dato que usa Cuartos. ---------- */
function vistaSectores(cont) {
  const admin = store.puede("editar"), C = cfg(), A = asignaciones(), lis = activos();
  const enSector = s => lis.filter(i => (A[i.id] || {}).sector === s);
  const sinSector = lis.filter(i => !(A[i.id] || {}).sector && lugarDe(A[i.id]) !== "fuera");
  const elegir = s => {
    const libres = sinSector.filter(i => true);
    const p = hoja("¿Quién va a " + s + "?", libres.length ? h("div", { class: "lista" }, libres.map(i => h("button", { class: "int", onclick: () => {
      ponerSector(i, s); p.cerrar(); toast(nombreCorto(i.nombre) + " → " + s + " (duerme en Tropilla)"); } }, avatar(i),
      h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, "Ahora: " + nombreLugar(lugarDe(A[i.id]))))))) : h("p", { class: "mut" }, "Todos tienen sector."));
  };
  const menuPersona = i => {
    const c = A[i.id] || {};
    const p = hoja(nombreCorto(i.nombre), h("div", null,
      h("p", { class: "mut" }, "Está en ", h("b", null, c.sector), " · duerme en Tropilla"),
      h("h3", null, "Cambiar de sector"),
      h("div", { class: "chips" }, C.sectores.filter(s => s !== c.sector).map(s => h("button", { class: "chip", onclick: () => { ponerSector(i, s); p.cerrar(); toast("→ " + s); } }, s))),
      h("button", { class: "btn", style: { width: "100%", marginTop: "10px" }, onclick: () => { const d = sacarSector(i); p.cerrar();
        toast(d === "tropilla" ? "Sin sector · sigue en Tropilla" : d ? "Sin sector · vuelve al cuarto " + d : "Sin sector · quedó sin cama: acomodalo en Cuartos"); } }, "Sacar del sector")));
  };
  cont.append(h("div", { class: "row wrap" }, h("h1", null, "Sectores"), h("span", { class: "spacer" }), h("span", { class: "mut" }, lis.length - sinSector.length + " con sector")),
    h("p", { class: "small mut" }, "Al ponerlo en un sector pasa solo a dormir en Tropilla. Si lo sacás, vuelve al cuarto donde estaba (si hay lugar)."),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden cambiar los sectores.") : null,
    h("div", { class: "grid" }, C.sectores.map(s => { const q = enSector(s);
      return h("div", { class: "card" }, h("div", { class: "row" }, h("h3", null, s), h("span", { class: "spacer" }), h("span", { class: "tag" }, q.length)),
        q.length ? h("div", { class: "lista", style: { marginTop: "8px" } }, q.map(i => h("button", { class: "int", style: { padding: "6px 10px" }, onclick: () => admin ? menuPersona(i) : null }, avatar(i),
          h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, (m => m + (m === 1 ? " mes" : " meses") + " en la casa")(fullM(parse(i.ingreso), hoy0()))))))) : h("p", { class: "mut small", style: { margin: "8px 0" } }, "Nadie todavía."),
        admin ? h("button", { class: "btn chico", style: { marginTop: "6px" }, onclick: () => elegir(s) }, "＋ Agregar") : null); })),
    h("div", { class: "card" }, h("h3", null, "Sin sector (" + sinSector.length + ")"),
      h("p", { class: "small mut" }, sinSector.map(i => nombreCorto(i.nombre)).join(", ") || "Todos tienen sector.")));
}
