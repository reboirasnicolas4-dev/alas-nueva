import { h, hoja, toast, confirmar, avatar, nombreCorto, buscador } from "../ui.js";
import * as store from "../data/store.js";
import { hacerPDF, encabezado, cortar } from "../pdf.js";
import { hoy0, fullM, parse, fd, iso } from "../logic/fechas.js";
import { CUARTOS_DEF, lugarDe, rotar } from "../logic/cuartos.js";
import { activos, calc } from "./internos.js";

const cfg = () => Object.assign({}, CUARTOS_DEF, store.ajustes().cuartos || {});
const asignaciones = () => Object.fromEntries(store.lista("cuartos").map(c => [c.id, c]));
const nombreLugar = k => k === "tropilla" ? "Tropilla" : k === "fuera" ? "No entra en cuartos" : k === "" ? "Sin cama" : "Cuarto " + k;

let pantalla = "cuartos";
/* Deshacer el último cambio grande (borrar sectores, vaciar cuartos, rotar) */
let deshacer = null;
const sacarFoto = que => { deshacer = { que, docs: JSON.parse(JSON.stringify(store.lista("cuartos"))) }; };
function hacerDeshacer(cont) {
  if (!deshacer) return; const ant = new Map(deshacer.docs.map(d => [d.id, d]));
  store.lista("cuartos").slice().forEach(d => { if (!ant.has(d.id)) store.borrar("cuartos", d.id); });
  deshacer.docs.forEach(d => store.guardar("cuartos", d));
  store.guardar("registro", { fecha: new Date().toISOString(), usuario: store.usuario().nombre, accion: "Cuartos: deshizo", internoId: "", detalle: deshacer.que });
  toast("Se deshizo: " + deshacer.que); deshacer = null; cont.replaceChildren(); vistaCuartos(cont);
}
async function borrarSectores(cont) {
  const ps = activos().filter(i => (store.buscar("cuartos", i.id) || {}).sector);
  if (!ps.length) { toast("Nadie tiene sector"); return; }
  if (!await confirmar("Borrar todos los sectores", ps.length + (ps.length === 1 ? " persona queda" : " personas quedan") + " sin sector y sin cama, para armar los sectores de la semana nueva. Si te arrepentís, tocá «Deshacer».", { si: "Sí, borrar sectores" })) return;
  sacarFoto("borrar los sectores");
  ps.forEach(i => store.guardar("cuartos", Object.assign({}, store.buscar("cuartos", i.id), { sector: "", cuarto: "", cuartoAntes: "", antes: "tropilla" })));
  store.guardar("registro", { fecha: new Date().toISOString(), usuario: store.usuario().nombre, accion: "Cuartos: borró todos los sectores", internoId: "", detalle: ps.length + " personas" });
  toast("Sectores borrados: " + ps.length + " sin sector"); cont.replaceChildren(); vistaCuartos(cont);
}
async function vaciarCuartos(cont) {
  const C = cfg(), ps = activos().filter(i => { const l = lugarDe(store.buscar("cuartos", i.id)); return l && l !== "tropilla" && l !== "fuera"; });
  if (!ps.length) { toast("Los cuartos ya están vacíos"); return; }
  if (!await confirmar("Vaciar los cuartos", ps.length + (ps.length === 1 ? " persona queda" : " personas quedan") + " sin cama (también el cuarto 3). Tropilla no se toca. Si te arrepentís, tocá «Deshacer».", { si: "Sí, vaciar" })) return;
  sacarFoto("vaciar los cuartos");
  ps.forEach(i => { const c = store.buscar("cuartos", i.id); store.guardar("cuartos", Object.assign({}, c, { cuarto: "", antes: lugarDe(c) })); });
  store.guardar("registro", { fecha: new Date().toISOString(), usuario: store.usuario().nombre, accion: "Cuartos: vació los cuartos", internoId: "", detalle: ps.length + " personas sin cama" });
  toast("Cuartos vacíos: " + ps.length + " sin cama"); cont.replaceChildren(); vistaCuartos(cont);
}
const busca = { q: "" };   // lo que se escribió en el buscador (queda al volver)
export function vistaCuartos(cont) {
  const cambiar = k => { pantalla = k; cont.replaceChildren(); vistaCuartos(cont); };
  cont.append(h("div", { class: "chips" }, [["cuartos", "🛏 Cuartos"], ["sectores", "🧑‍🍳 Sectores"]].map(([k, n]) =>
    h("button", { class: "chip" + (pantalla === k ? " on" : ""), onclick: () => cambiar(k) }, n))));
  if (pantalla === "sectores") { vistaSectores(cont); return; }
  const admin = store.puede("editar"), C = cfg(), A = asignaciones(), hoy = hoy0();
  const lis = activos();
  const de = k => lis.filter(i => lugarDe(A[i.id]) === k);
  const meses = i => fullM(parse(i.ingreso), hoy);
  const persona = (i, extra) => h("button", { class: "int", "data-nom": i.nombre, style: { padding: "6px 10px" }, onclick: () => admin ? menu(i) : null }, avatar(i),
    h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, meses(i) + (meses(i) === 1 ? " mes" : " meses") + (calc(i).afuera ? " · de salida" : "") + (extra ? " · " + extra : ""))));
  const tropilla = de("tropilla"), sin = de(""), fuera = de("fuera");
  cont.append(
    h("div", { class: "row wrap" }, h("h1", null, "Cuartos"), h("span", { class: "spacer" }),
      admin ? h("button", { class: "btn pri", onclick: () => planRotacion(cont) }, "🔀 Rotar cuartos") : null,
      admin ? h("button", { class: "btn", onclick: () => vaciarCuartos(cont) }, "🧹 Vaciar cuartos") : null,
      admin && deshacer ? h("button", { class: "btn", onclick: () => hacerDeshacer(cont) }, "↶ Deshacer (" + deshacer.que + ")") : null,
      h("button", { class: "btn", onclick: historial }, "Historial"),
      h("button", { class: "btn", onclick: () => compartir(lis, A) }, "📄 Cuartos en PDF")),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden cambiar los cuartos.") : null,
    buscador(cont, busca),
    sin.length ? h("div", { class: "card", "data-grupo": "1", style: { borderColor: "var(--warn)" } }, h("h3", null, "⚠ Sin cama (" + sin.length + ")"), h("div", { class: "lista", style: { marginTop: "8px" } }, sin.map(i => persona(i)))) : null,
    h("div", { class: "grid" },
      h("div", { class: "card", "data-grupo": "1" }, h("div", { class: "row" }, h("h3", null, "Tropilla"), h("span", { class: "spacer" }), h("span", { class: "tag" + (tropilla.length > C.camasTropilla ? " mides" : "") }, tropilla.length + " / " + C.camasTropilla + " camas")),
        h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, "Los que tienen sector duermen acá."),
        h("div", { class: "lista" }, [...C.sectores, ""].flatMap(s => tropilla.filter(i => (A[i.id].sector || "") === s).map(i => persona(i, s || "sin sector"))))),
      Object.keys(C.camas).map(k => { const q = de(k), lleno = q.length >= C.camas[k];
        return h("div", { class: "card", "data-grupo": "1" }, h("div", { class: "row" }, h("h3", null, "Cuarto " + k), h("span", { class: "spacer" }), h("span", { class: "tag" + (q.length > C.camas[k] ? " mides" : "") }, q.length + " / " + C.camas[k] + " camas")),
          C.manuales.includes(k) ? h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, "Sin tranca: no rota solo. Se eligen a mano (recomendado más de " + C.mesesCuarto3 + " meses).") : h("p", { class: "small mut", style: { margin: "4px 0 8px" } }, lleno ? "Lleno" : (C.camas[k] - q.length) + " cama(s) libre(s)"),
          h("div", { class: "lista" }, q.map(i => persona(i)))); })),
    fuera.length ? h("div", { class: "card", "data-grupo": "1" }, h("h3", null, "No entran en cuartos (" + fuera.length + ")"), h("p", { class: "small mut" }, "Siguen en la lista de internos pero duermen en la otra chacra."), h("div", { class: "lista" }, fuera.map(i => persona(i)))) : null);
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
    ahora && ahora !== "fuera" ? h("button", { class: "btn chico", style: { marginTop: "8px" }, onclick: () => { p.cerrar(); intercambiar(i); } }, "🔁 Intercambiar el lugar con otro") : null,
    h("h3", { style: { marginTop: "12px" } }, "Sector (va a Tropilla)"),
    h("div", { class: "chips" }, ["", ...C.sectores].map(s => h("button", { class: "chip" + ((c.sector || "") === s ? " on" : ""), onclick: () => { if (s) ponerSector(i, s); else if (c.sector) sacarSector(i); p.cerrar(); } }, s || "Sin sector"))),
    h("label", { class: "row", style: { margin: "12px 0" } }, h("input", { type: "checkbox", checked: !!c.fuera, onchange: e => { guardarLugar(i, { fuera: e.target.checked }, e.target.checked ? "no entra en cuartos (otra chacra)" : "vuelve a los cuartos"); p.cerrar(); } }), "No entra en cuartos (duerme en la otra chacra)"),
    h("h3", null, "No juntar en el mismo cuarto con…"),
    nj.length ? h("ul", { class: "lim" }, nj.map(n => { const o = store.buscar("internos", n.a === i.id ? n.b : n.a); return h("li", null, o ? o.nombre : "?", h("span", { class: "spacer" }), h("button", { class: "btn chico", onclick: () => { store.borrar("nojuntar", n.id, { accion: "Cuartos", detalle: "Ya se pueden juntar: " + i.nombre + " y " + (o ? o.nombre : "?") }); p.cerrar(); } }, "Quitar")); })) : null,
    h("select", { onchange: e => { if (!e.target.value) return; const o = otros.find(x => x.id === e.target.value); store.guardar("nojuntar", { a: i.id, b: o.id }, { accion: "Cuartos", detalle: "No juntar: " + i.nombre + " y " + o.nombre }); p.cerrar(); toast("Anotado: no se juntan"); } },
      h("option", { value: "" }, "Elegí a alguien…"), otros.map(o => h("option", { value: o.id }, o.nombre)))));
}

/* Intercambiar: los dos se pasan el lugar (cuarto y sector), como en la app de Cuartos */
function intercambiar(i) {
  const A = asignaciones(), mio = A[i.id] || {}, otros = activos().filter(x => x.id !== i.id && lugarDe(A[x.id]) && lugarDe(A[x.id]) !== "fuera" && lugarDe(A[x.id]) !== lugarDe(mio));
  const caja = h("div"), b = { q: "" };
  caja.append(buscador(caja, b), h("div", { class: "lista" }, otros.map(o => h("button", { class: "int", "data-nom": o.nombre, onclick: () => {
    const suyo = A[o.id] || {};
    guardarLugar(i, { cuarto: suyo.cuarto || "", sector: suyo.sector || "", fuera: false }, "intercambio con " + o.nombre);
    guardarLugar(o, { cuarto: mio.cuarto || "", sector: mio.sector || "", fuera: false }, "intercambio con " + i.nombre);
    p.cerrar(); toast("Intercambiados: " + nombreCorto(i.nombre) + " ↔ " + nombreCorto(o.nombre)); } },
    avatar(o), h("div", null, h("div", { class: "nom" }, o.nombre), h("div", { class: "det" }, nombreLugar(lugarDe(A[o.id])) + ((A[o.id] || {}).sector ? " · " + A[o.id].sector : "")))))));
  const p = hoja("¿Con quién intercambia " + nombreCorto(i.nombre) + "?", otros.length ? caja : h("p", { class: "mut" }, "No hay nadie en otro cuarto."));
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
        sacarFoto("la rotación");
        const cambios = [];
        lis.forEach(i => { if (!(i.id in r.reparto)) return; const antes = lugarDe(A[i.id]), k = r.reparto[i.id]; if (antes === k) return;
          cambios.push(nombreCorto(i.nombre) + ": " + (antes || "sin cama") + " → " + (k || "sin cama"));
          store.guardar("cuartos", Object.assign({ id: i.id, sector: "", fuera: false }, A[i.id] || {}, { cuarto: k, antes })); });
        const foto = {}; lis.forEach(i => foto[i.id] = lugarDe(store.buscar("cuartos", i.id)));
        store.guardar("rotaciones", { fecha: new Date().toISOString(), por: store.usuario().nombre, cambios, reparto: foto }, { accion: "Rotó los cuartos", detalle: cambios.length + " cambios" });
        p.cerrar(); toast("Rotación guardada"); cont.replaceChildren(); vistaCuartos(cont); } }, "✔ Confirmar")));
  const p = hoja("Rotar cuartos", cuerpo);
}

function historial() {
  const rs = [...store.lista("rotaciones")].sort((a, b) => b.fecha.localeCompare(a.fecha));
  hoja("Historial de rotaciones", rs.length ? h("div", null, rs.map(r => h("details", { class: "card" }, h("summary", null, h("b", null, fd(new Date(r.fecha))), " · " + r.por + " · " + r.cambios.length + " cambios"),
    h("ul", { class: "lim" }, r.cambios.map(c => h("li", null, c)))))) : h("p", { class: "mut" }, "Todavía no hay rotaciones guardadas."));
}

/* Reparto en PDF (una hoja A4) para compartir o imprimir */
async function compartir(lis, A) {
  const C = cfg(), de = k => lis.filter(i => lugarDe(A[i.id]) === k);
  const grupos = [["TROPILLA", de("tropilla"), C.camasTropilla], ...Object.keys(C.camas).map(k => ["CUARTO " + k, de(k), C.camas[k]])];
  if (de("").length) grupos.push(["SIN CAMA", de(""), null]);
  if (de("fuera").length) grupos.push(["OTRA CHACRA", de("fuera"), null]);
  await hacerPDF("Cuartos " + iso(hoy0()) + ".pdf", async doc => {
    const W = 210, H = 297, M = 12, gap = 5, y0 = await encabezado(doc, "CUARTOS", fd(hoy0()) + " · " + lis.length + " en la casa");
    const ancho = (W - 2 * M - gap) / 2, disp = H - M - y0 - 2;
    // reparte los grupos en 2 columnas y achica la letra hasta que entre todo
    let lh = 7, cols;
    for (; lh >= 3.4; lh -= 0.2) {
      const alto = g => 8 + Math.max(1, g[1].length) * lh + 2;
      cols = [[], []]; const tot = [0, 0];
      grupos.forEach(g => { const c = tot[0] <= tot[1] ? 0 : 1; cols[c].push(g); tot[c] += alto(g) + gap; });
      if (Math.max(...tot) - gap <= disp) break;
    }
    const letra = Math.max(6, Math.min(11, lh * 1.5));
    cols.forEach((col, c) => {
      let y = y0 + 2; const x = M + c * (ancho + gap);
      col.forEach(([t, ps, camas]) => {
        const alto = 8 + Math.max(1, ps.length) * lh + 2;
        doc.setDrawColor(92, 58, 22); doc.setLineWidth(0.3); doc.roundedRect(x, y, ancho, alto, 1.5, 1.5);
        doc.setFillColor(t === "SIN CAMA" ? 215 : 242, t === "SIN CAMA" ? 58 : 140, t === "SIN CAMA" ? 73 : 30); doc.rect(x, y, ancho, 7, "F");
        doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(t, x + 2, y + 5);
        if (camas != null) doc.text(ps.length + " / " + camas, x + ancho - 2, y + 5, { align: "right" });
        doc.setTextColor(20); doc.setFont("helvetica", "normal"); doc.setFontSize(letra);
        if (!ps.length) { doc.setTextColor(140); doc.text("—", x + 3, y + 8 + lh * 0.75); doc.setTextColor(20); }
        ps.forEach((i, n) => { const sec = A[i.id]?.sector;
          doc.text(cortar(doc, (n + 1) + ". " + i.nombre + (sec ? "  (" + sec + ")" : ""), ancho - 5), x + 3, y + 8 + n * lh + lh * 0.75); });
        y += alto + gap;
      });
    });
  });
}

/* ---------- Sectores: quién está en cada uno (Cocina, Panadería…). Es el mismo dato que usa Cuartos. ---------- */
function vistaSectores(cont) {
  const admin = store.puede("editar"), C = cfg(), A = asignaciones(), lis = activos();
  const enSector = s => lis.filter(i => (A[i.id] || {}).sector === s);
  const sinSector = lis.filter(i => !(A[i.id] || {}).sector && lugarDe(A[i.id]) !== "fuera");
  const elegir = s => {
    const libres = sinSector.filter(i => true);
    const caja = h("div"), b2 = { q: "" };
    const p = hoja("¿Quién va a " + s + "?", libres.length ? (caja.append(buscador(caja, b2), h("div", { class: "lista" }, libres.map(i => h("button", { class: "int", "data-nom": i.nombre, onclick: () => {
      ponerSector(i, s); p.cerrar(); toast(nombreCorto(i.nombre) + " → " + s + " (duerme en Tropilla)"); } }, avatar(i),
      h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, "Ahora: " + nombreLugar(lugarDe(A[i.id])))))))), caja) : h("p", { class: "mut" }, "Todos tienen sector."));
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
  cont.append(h("div", { class: "row wrap" }, h("h1", null, "Sectores"), h("span", { class: "spacer" }), h("span", { class: "mut" }, lis.length - sinSector.length + " con sector"),
      admin ? h("button", { class: "btn", onclick: () => borrarSectores(cont) }, "🗑 Borrar todos los sectores") : null,
      admin && deshacer ? h("button", { class: "btn", onclick: () => hacerDeshacer(cont) }, "↶ Deshacer (" + deshacer.que + ")") : null),
    admin ? h("details", { class: "card", style: { marginBottom: "10px" } }, h("summary", null, "📋 Cómo armar la semana nueva"),
      h("ol", { class: "small" }, h("li", null, "🗑 «Borrar todos los sectores» (quedan sin sector y sin cama)."), h("li", null, "Acá en Sectores, con «＋ Agregar», poné a cada uno en su sector: pasan solos a Tropilla."),
        h("li", null, "Andá a 🛏 Cuartos y tocá «🔀 Rotar cuartos»: reparte a los demás en los cuartos (podés «Mezclar de nuevo»)."), h("li", null, "Si algo salió mal, «↶ Deshacer»."))) : null,
    h("p", { class: "small mut" }, "Al ponerlo en un sector pasa solo a dormir en Tropilla. Si lo sacás, vuelve al cuarto donde estaba (si hay lugar)."),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden cambiar los sectores.") : null,
    buscador(cont, busca),
    h("div", { class: "grid" }, C.sectores.map(s => { const q = enSector(s);
      return h("div", { class: "card", "data-grupo": "1" }, h("div", { class: "row" }, h("h3", null, s), h("span", { class: "spacer" }), h("span", { class: "tag" }, q.length)),
        q.length ? h("div", { class: "lista", style: { marginTop: "8px" } }, q.map(i => h("button", { class: "int", "data-nom": i.nombre, style: { padding: "6px 10px" }, onclick: () => admin ? menuPersona(i) : null }, avatar(i),
          h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, (m => m + (m === 1 ? " mes" : " meses") + " en la casa")(fullM(parse(i.ingreso), hoy0()))))))) : h("p", { class: "mut small", style: { margin: "8px 0" } }, "Nadie todavía."),
        admin ? h("button", { class: "btn chico", style: { marginTop: "6px" }, onclick: () => elegir(s) }, "＋ Agregar") : null); })),
    h("div", { class: "card" }, h("h3", null, "Sin sector (" + sinSector.length + ")"),
      h("p", { class: "small mut" }, sinSector.map(i => nombreCorto(i.nombre)).join(", ") || "Todos tienen sector.")));
}
