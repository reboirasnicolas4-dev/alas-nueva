import { h, toast, hoja, avatar, campo, nombreCorto, TOMAS, fechaLarga, buscador } from "../ui.js";
import * as store from "../data/store.js";
import { calcular, hoy0, iso, parse, tomaPorHora, porIngreso, addD, fd } from "../logic/fechas.js";

let toma = tomaPorHora(), tomaAMano = false, verHechos = true;

// Quiénes toman en esa toma ese día (sin los que están de salida ni los que todavía no ingresaron)
export function quienesToman(t, fecha = hoy0()) {
  const r = store.ajustes();
  return store.lista("internos").filter(i => i.estado === "activo" && String(i.meds?.[t] || "").trim() && parse(i.ingreso) <= fecha && !calcular(i, fecha, r).afuera).sort(porIngreso);
}
export const marcaDe = (fecha, t, id) => store.lista("entregas").find(e => e.fecha === fecha && e.toma === t && e.internoId === id);
export function cuenta(t, fecha = hoy0()) { const q = quienesToman(t, fecha), f = iso(fecha); return { tot: q.length, hechas: q.filter(i => marcaDe(f, t, i.id)).length }; }

const busca = { q: "" };   // buscador por nombre (queda escrito mientras se marca)
export function vistaMedicacion(cont) {
  if (!tomaAMano) toma = tomaPorHora();
  const hoy = hoy0(), f = iso(hoy), admin = store.puede("medicacion");
  const q = quienesToman(toma, hoy), hechas = q.filter(i => marcaDe(f, toma, i.id)).length;
  cont.append(
    h("div", { class: "row wrap" }, h("h1", null, "Medicación"), h("span", { class: "mut" }, fechaLarga(hoy)), h("span", { class: "spacer" }),
      h("button", { class: "btn", onclick: historial30 }, "Entregas (30 días)"),
      h("button", { class: "btn", onclick: () => listaDelDia(hoy) }, "🖨 Lista del día")),
    h("div", { class: "chips" }, TOMAS.map(([k, n]) => {
      const c = cuenta(k, hoy);
      return h("button", { class: "chip" + (toma === k ? " on" : ""), onclick: () => { toma = k; tomaAMano = true; cont.replaceChildren(); vistaMedicacion(cont); } }, n + " " + c.hechas + "/" + c.tot);
    })),
    h("div", { class: "progreso", role: "progressbar", "aria-valuenow": hechas, "aria-valuemax": q.length }, h("i", { style: { width: (q.length ? hechas / q.length * 100 : 0) + "%" } })),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden marcar la medicación. Vos podés mirar.") : null,
    h("label", { class: "row small mut", style: { margin: "0 0 8px" } }, h("input", { type: "checkbox", checked: verHechos, onchange: e => { verHechos = e.target.checked; cont.replaceChildren(); vistaMedicacion(cont); } }), "Mostrar los ya marcados"),
    q.length ? buscador(cont, busca) : null,
    q.length ? h("div", { class: "lista" }, q.filter(i => verHechos || !marcaDe(f, toma, i.id)).map(i => fila(i))) : h("div", { class: "vacio" }, "Nadie toma medicación en el " + toma + "."));

  function fila(i) {
    const m = marcaDe(f, toma, i.id);
    return h("div", { "data-nom": i.nombre, class: "med" + (m ? (m.estado === "dada" ? " dada" : " no") : "") }, avatar(i),
      h("div", { class: "q" }, h("b", null, i.nombre), h("div", { class: "dosis" }, i.meds[toma]),
        m ? h("div", { class: "small mut" }, (m.estado === "dada" ? "Dada" : "No la tomó" + (m.motivo ? ": " + m.motivo : "")) + " · " + m.hora + " · " + m.usuario) : null),
      admin ? (m ? h("button", { class: "btn chico", onclick: () => desmarcar(m) }, "Deshacer")
        : h("div", { class: "row" }, h("button", { class: "btn chico", onclick: () => noTomo(i) }, "No"), h("button", { class: "btn pri", onclick: () => marcar(i, "dada") }, "✓ Dada"))) : null);
  }
  function marcar(i, estado, motivo = "") {
    const e = store.guardar("entregas", { fecha: f, toma, internoId: i.id, nombre: i.nombre, estado, motivo, medicacion: i.meds[toma], usuario: store.usuario().nombre, hora: new Date().toTimeString().slice(0, 5) },
      { accion: estado === "dada" ? "Medicación dada" : "No tomó medicación", detalle: toma + ": " + i.nombre + (motivo ? " (" + motivo + ")" : ""), internoId: i.id });
    toast((estado === "dada" ? "✓ Dada a " : "✗ No la tomó: ") + nombreCorto(i.nombre), () => desmarcar(e));
  }
  function desmarcar(e) { store.borrar("entregas", e.id, { accion: "Deshizo marca de medicación", detalle: e.toma + ": " + e.nombre, internoId: e.internoId }); }
  function noTomo(i) {
    const f2 = h("form", { onsubmit: ev => { ev.preventDefault(); p.cerrar(); marcar(i, "no", f2.elements.motivo.value.trim()); } },
      h("div", { class: "chips" }, ["No quiso", "Estaba durmiendo", "No estaba", "Se terminó la medicación"].map(t => h("button", { type: "button", class: "chip", onclick: () => { f2.elements.motivo.value = t; } }, t))),
      campo("Motivo", h("input", { type: "text", name: "motivo", autocomplete: "off" })),
      h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
    const p = hoja("No la tomó: " + nombreCorto(i.nombre), f2);
  }
}

function historial30() {
  const hoy = hoy0(), desde = iso(addD(hoy, -30));
  const es = store.lista("entregas").filter(e => e.fecha >= desde).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
  const no = es.filter(e => e.estado !== "dada");
  hoja("Entregas de los últimos 30 días", h("div", null,
    h("p", null, h("b", null, es.length), " marcas · ", h("b", { class: no.length ? "bad" : "" }, no.length), " veces no la tomaron."),
    h("ul", { class: "lim" }, es.slice(0, 300).map(e => h("li", null, h("span", { class: "small mut num" }, fd(parse(e.fecha)) + " " + e.hora),
      h("span", null, e.toma + " · " + e.nombre), h("span", { class: "spacer" }), h("span", { class: e.estado === "dada" ? "ok" : "bad" }, e.estado === "dada" ? "Dada" : "No: " + (e.motivo || "sin motivo")))))));
}

function listaDelDia(fecha) {
  const w = window.open("", "_blank"); if (!w) { toast("El navegador bloqueó la ventana"); return; }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const bloques = TOMAS.map(([k, n]) => { const q = quienesToman(k, fecha); return q.length ? `<h2>${n}</h2><table>${q.map(i => `<tr><td style="width:38%">${esc(i.nombre)}</td><td>${esc(i.meds[k]).replace(/\n/g, "<br>")}</td><td style="width:60px"></td></tr>`).join("")}</table>` : ""; }).join("");
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Medicación</title><style>body{font:13px Arial;margin:24px}h1{font:700 20px Georgia}h2{font:700 16px Georgia;margin:18px 0 6px}table{width:100%;border-collapse:collapse}td{border:1px solid #333;padding:5px 8px}</style><h1>Lista de medicación · ${fechaLarga(fecha)}</h1>${bloques}<script>print()<\/script>`);
  w.document.close();
}
