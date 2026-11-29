import { h, toast, MESES, TOMAS } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, iso, parse, porIngreso, calcular } from "../logic/fechas.js";

let mesSel = null;
const mesDe = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const nombreMes = m => { const [y, mm] = m.split("-").map(Number); return MESES[mm - 1] + " de " + y; };
const internosDelMes = m => { const [y, mm] = m.split("-").map(Number), ini = new Date(y, mm - 1, 1), fin = new Date(y, mm, 0);
  return store.lista("internos").filter(i => parse(i.ingreso) <= fin && (i.estado === "activo" || (i.egreso && parse(i.egreso.fecha) >= ini))).sort(porIngreso); };

/* ---------- Mensualidad: tildar por mes quién pagó ---------- */
export function mensualidad(cont) {
  const m = mesSel || mesDe(hoy0()), admin = store.puede("editar");
  const [y, mm] = m.split("-").map(Number);
  const ir = n => { mesSel = mesDe(new Date(y, mm - 1 + n, 1)); cont.replaceChildren(); mensualidad(cont); };
  const lis = internosDelMes(m), tild = id => store.buscar("mensualidad", m + "|" + id);
  const hechos = lis.filter(i => tild(i.id)).length;
  cont.append(h("h1", null, "📅 Mensualidad"),
    h("div", { class: "row", style: { margin: "8px 0" } }, h("button", { class: "btn chico", onclick: () => ir(-1) }, "‹"), h("h2", { style: { flex: 1, textAlign: "center" } }, nombreMes(m)), h("button", { class: "btn chico", onclick: () => ir(1) }, "›")),
    h("div", { class: "progreso" }, h("i", { style: { width: (lis.length ? hechos / lis.length * 100 : 0) + "%" } })),
    h("p", { class: "small mut" }, hechos + " de " + lis.length + " tildados"),
    h("div", { class: "lista" }, lis.map(i => { const t = tild(i.id);
      return h("label", { class: "int", style: { cursor: admin ? "pointer" : "default" } },
        h("input", { type: "checkbox", checked: !!t, disabled: !admin, style: { width: "22px", height: "22px" }, onchange: e => {
          if (e.target.checked) store.guardar("mensualidad", { id: m + "|" + i.id, mes: m, internoId: i.id, nombre: i.nombre, tildado: new Date().toISOString(), por: store.usuario().nombre }, { accion: "Mensualidad tildada", detalle: i.nombre + " (" + nombreMes(m) + ")", internoId: i.id });
          else store.borrar("mensualidad", m + "|" + i.id, { accion: "Mensualidad destildada", detalle: i.nombre + " (" + nombreMes(m) + ")", internoId: i.id });
          toast("Guardado"); } }),
        h("div", null, h("div", { class: "nom" }, i.nombre, " ", h("span", { class: "tag " + (i.tipo === "MIDES" ? "mides" : "priv") }, i.tipo)),
          h("div", { class: "det" }, t ? "✓ " + new Date(t.tildado).toLocaleDateString("es-UY") + " · " + t.por : "Sin tildar")));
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
    h("div", { class: "print-cab" }, h("h1", null, "Planilla de suministros · " + nombreMes(m)), h("p", { class: "small mut" }, "✓ dada · ✗ no la tomó · S de salida · — no estaba en la casa")),
    h("div", { style: { overflowX: "auto" } }, filas.length ? tabla : h("p", { class: "mut" }, "Nadie tiene medicación cargada ese mes.")));
}
