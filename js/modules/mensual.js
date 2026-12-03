import { h, toast, MESES, TOMAS } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, iso, parse, porIngreso, calcular, addM, mesesDe } from "../logic/fechas.js";

let mesSel = null;
const mesDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const nombreMes = m => { const [y, mm] = m.split("-").map(Number); return MESES[mm - 1] + " de " + y; };
const internosDelMes = m => { const [y, mm] = m.split("-").map(Number), ini = new Date(y, mm - 1, 1), fin = new Date(y, mm, 0);
  return store.lista("internos").filter(i => parse(i.ingreso) <= fin && (i.estado === "activo" || (i.egreso && parse(i.egreso.fecha) >= ini))).sort(porIngreso); };

/* ---------- Mensualidad: Privados y MIDES, se cobra el mismo día del ingreso cada mes ---------- */
let grupo = "Privado";
/* Quiénes pagan en el mes: solo los que están haciendo el tratamiento el día que les toca.
   - Ya había ingresado ese día y el tratamiento todavía no terminó (los 9 meses).
   - No están los egresados ni los del Destallo.
   - En meses que ya pasaron se ve también a quien pagó y después se fue (queda la constancia). */
function quienesPagan(m) {
  const [y, mm] = m.split("-").map(Number), r = store.ajustes();
  return internosDelMes(m).filter(i => {
    const c = diaCobro(i, y, mm), fin = addM(parse(i.ingreso), mesesDe(i, r));
    if (parse(i.ingreso) > c || c >= fin) return false;
    if (i.estado === "activo") return true;
    return !!store.buscar("mensualidad", m + "|" + i.id); // ya se fue: solo si quedó anotado que pagó
  });
}
const diaCobro = (i, y, mm) => new Date(y, mm - 1, Math.min(parse(i.ingreso).getDate(), new Date(y, mm, 0).getDate()));
function estado(i, y, mm, t) {
  const mides = i.tipo === "MIDES";
  if (t) return { txt: (mides ? "✓ Avisado · " : "✓ Pagó · ") + new Date(t.tildado).toLocaleDateString("es-UY") + " · " + t.por, cls: "ok" };
  const d = Math.round((diaCobro(i, y, mm) - hoy0()) / 864e5);
  if (mides) {
    if (d === 0) return { txt: "Cumple fecha HOY", cls: "hoy" };
    if (d < 0) return { txt: "Cumplió hace " + (-d) + (d === -1 ? " día" : " días") + " · falta avisar", cls: "atras" };
    return { txt: "Cumple fecha en " + d + (d === 1 ? " día" : " días"), cls: d <= 3 ? "pronto" : "" };
  }
  if (d === 0) return { txt: "Le toca HOY", cls: "hoy" };
  if (d < 0) return { txt: "Atrasado " + (-d) + (d === -1 ? " día" : " días"), cls: "atras" };
  return { txt: "Le toca en " + d + (d === 1 ? " día" : " días"), cls: d <= 3 ? "pronto" : "" };
}
export function mensualidad(cont) {
  const m = mesSel || mesDe(hoy0()), admin = store.puede("editar");
  const [y, mm] = m.split("-").map(Number);
  const redibujar = () => { cont.replaceChildren(); mensualidad(cont); };
  const ir = n => { mesSel = mesDe(new Date(y, mm - 1 + n, 1)); redibujar(); };
  const tild = id => store.buscar("mensualidad", m + "|" + id);
  const esGrupo = i => grupo === "MIDES" ? i.tipo === "MIDES" : i.tipo !== "MIDES";
  // Ordenados por día de cobro (el más cercano primero); los que ya pagaron/avisados van al final
  const lis = quienesPagan(m).filter(esGrupo).sort((a, b) => (!!tild(a.id) - !!tild(b.id)) || (diaCobro(a, y, mm) - diaCobro(b, y, mm)) || String(a.nombre).localeCompare(String(b.nombre)));
  const hechos = lis.filter(i => tild(i.id)).length, atras = lis.filter(i => !tild(i.id) && diaCobro(i, y, mm) < hoy0()).length;
  const cuenta = g => quienesPagan(m).filter(i => g === "MIDES" ? i.tipo === "MIDES" : i.tipo !== "MIDES").length;
  cont.append(h("h1", null, "📅 Mensualidad"),
    h("style", null, `.mens .det.ok{color:var(--ok,#2ea043);font-weight:600}.mens .det.hoy{background:var(--acc);color:#281a08;border-radius:6px;padding:0 6px;font-weight:700;display:inline-block}
      .mens .det.pronto{background:var(--warn);color:var(--warnx);border-radius:6px;padding:0 6px;font-weight:700;display:inline-block}.mens .det.atras{background:#d73a49;color:#fff;border-radius:6px;padding:0 6px;font-weight:700;display:inline-block}
      .mens .dia{min-width:44px;text-align:center;font-weight:800;font-size:20px;line-height:1}.mens .dia small{display:block;font-size:10px;font-weight:600;opacity:.7}`),
    h("div", { class: "chips" }, ["Privado", "MIDES"].map(g => h("button", { class: "chip" + (grupo === g ? " on" : ""), onclick: () => { grupo = g; redibujar(); } },
      (g === "Privado" ? "💵 Privados" : "🏛 MIDES") + " (" + cuenta(g) + ")"))),
    h("div", { class: "row", style: { margin: "8px 0" } }, h("button", { class: "btn chico", onclick: () => ir(-1) }, "‹"), h("h2", { style: { flex: 1, textAlign: "center" } }, nombreMes(m)), h("button", { class: "btn chico", onclick: () => ir(1) }, "›")),
    h("div", { class: "progreso" }, h("i", { style: { width: (lis.length ? hechos / lis.length * 100 : 0) + "%" } })),
    grupo === "MIDES"
      ? h("p", { class: "small mut" }, hechos + " de " + lis.length + " avisados" + (atras ? " · " : ""), atras ? h("b", { style: { color: "#d73a49" } }, atras + " sin avisar") : null)
      : h("p", { class: "small mut" }, hechos + " de " + lis.length + " pagaron" + (atras ? " · " : ""), atras ? h("b", { style: { color: "#d73a49" } }, atras + " atrasado" + (atras > 1 ? "s" : "")) : null),
    h("p", { class: "small mut" }, grupo === "MIDES" ? "Recordatorio: los del MIDES cumplen fecha el mismo día de su ingreso, todos los meses. Tildá cuando ya avisaste." : "Se cobra el mismo día de su ingreso, todos los meses (si entró el 20, paga el 20). El primer mes se cobra el día que entra. Si se va antes, no se devuelve nada."),
    lis.length ? null : h("p", { class: "mut" }, "Nadie en este grupo ese mes."),
    h("div", { class: "lista mens" }, lis.map(i => { const t = tild(i.id), c = diaCobro(i, y, mm), e = estado(i, y, mm, t);
      return h("label", { class: "int", style: { cursor: admin ? "pointer" : "default" } },
        h("input", { type: "checkbox", checked: !!t, disabled: !admin, style: { width: "22px", height: "22px" }, onchange: ev => {
          if (ev.target.checked) store.guardar("mensualidad", { id: m + "|" + i.id, mes: m, internoId: i.id, nombre: i.nombre, tipo: i.tipo, tildado: new Date().toISOString(), por: store.usuario().nombre }, { accion: i.tipo === "MIDES" ? "MIDES: avisado" : "Mensualidad pagada", detalle: i.nombre + " (" + nombreMes(m) + ")", internoId: i.id });
          else store.borrar("mensualidad", m + "|" + i.id, { accion: "Mensualidad destildada", detalle: i.nombre + " (" + nombreMes(m) + ")", internoId: i.id });
          toast("Guardado"); redibujar(); } }),
        h("div", { class: "dia" }, c.getDate(), h("small", null, MESES[c.getMonth()].slice(0, 3))),
        h("div", null, h("div", { class: "nom" }, i.nombre),
          h("div", { class: "det " + e.cls }, e.txt)));
    })));
}

/* ---------- Planilla de suministros del mes (para imprimir) ---------- */
export function planilla(cont) {
  const m = mesSel || mesDe(hoy0()), [y, mm] = m.split("-").map(Number), dias = new Date(y, mm, 0).getDate();
  const ir = n => { mesSel = mesDe(new Date(y, mm - 1 + n, 1)); cont.replaceChildren(); planilla(cont); };
  const ents = {}; store.lista("entregas").filter(e => e.fecha.startsWith(m)).forEach(e => ents[e.fecha + "|" + e.toma + "|" + e.internoId] = e);
  const r = store.ajustes();
  const filas = [];
  internosDelMes(m).forEach(i => TOMAS.forEach(([k, n]) => { if (String(i.meds?.[k] || "").trim()) filas.push({ i, k, n }); }));
  const celda = (i, k, d) => { const f = iso(new Date(y, mm - 1, d)), e = ents[f + "|" + k + "|" + i.id];
    if (e) return e.estado === "dada" ? "✓" : "✗";
    const fd0 = new Date(y, mm - 1, d); if (fd0 < parse(i.ingreso) || (i.egreso && fd0 > parse(i.egreso.fecha))) return "—";
    return calcular(i, fd0, r).afuera ? "S" : ""; };
  const tabla = h("table", { class: "planilla" },
    h("thead", null, h("tr", null, h("th", null, "Residente"), h("th", null, "Toma"), h("th", null, "Medicación"), Array.from({ length: dias }, (_, d) => h("th", null, d + 1)))),
    h("tbody", null, filas.map(({ i, k, n }) => h("tr", null, h("td", null, i.nombre), h("td", null, n), h("td", { class: "medc" }, i.meds[k]), Array.from({ length: dias }, (_, d) => h("td", { class: "c" }, celda(i, k, d + 1)))))));
  cont.append(
    h("div", { class: "row wrap no-print" }, h("button", { class: "btn chico", onclick: () => ir(-1) }, "‹"), h("h2", { style: { flex: 1, textAlign: "center" } }, nombreMes(m)), h("button", { class: "btn chico", onclick: () => ir(1) }, "›"),
      h("button", { class: "btn pri", onclick: () => window.print() }, "🖨️ Imprimir")),
    h("style", null, `.planilla{border-collapse:collapse;font-size:11px;width:100%}.planilla th,.planilla td{border:1px solid var(--line);padding:2px 3px;text-align:center}.planilla td:first-child,.planilla .medc{text-align:left}.planilla .medc{max-width:160px;white-space:pre-wrap}
      @media print{@page{size:A4 landscape;margin:8mm}.planilla{font-size:8px}.planilla th,.planilla td{border-color:#555}main{padding:0}}`),
    h("div", { class: "cab-alas" }, h("img", { src: "img/logo-original.jpg", alt: "Alas de Libertad" }),
      h("div", null, h("b", null, "Comunidad Terapéutica en Adicciones"), h("b", null, "“Alas de Libertad”"), h("span", null, "SAN JOSÉ, URUGUAY"))),
    h("div", { class: "print-cab" }, h("h1", null, "Planilla de suministros · " + nombreMes(m)), h("p", { class: "small mut" }, "✓ dada · ✗ no la tomó · S de salida · — no estaba en la casa")),
    h("div", { style: { overflowX: "auto" } }, filas.length ? tabla : h("p", { class: "mut" }, "Nadie tiene medicación cargada ese mes.")));
}

/* Para la pantalla Hoy: a quién le toca la mensualidad este mes y no pagó (hoy, atrasados, próximos 3 días) */
export function pendientesMensualidad() {
  const hoy = hoy0(), m = mesDe(hoy), [y, mm] = m.split("-").map(Number);
  return quienesPagan(m).filter(i => i.estado === "activo").map(i => {
    const d = Math.round((diaCobro(i, y, mm) - hoy) / 864e5);
    return { i, d, mides: i.tipo === "MIDES", pago: !!store.buscar("mensualidad", m + "|" + i.id) };
  }).filter(x => !x.pago && x.d <= 3).sort((a, b) => a.d - b.d);
}
