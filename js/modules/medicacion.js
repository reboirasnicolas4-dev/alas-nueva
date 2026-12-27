import { h, toast, hoja, avatar, campo, nombreCorto, TOMAS, fechaLarga, buscador } from "../ui.js";
import * as store from "../data/store.js";
import { tomanMedicacion, recetasPorVencer, txtVence, activos, calc } from "../data/estado.js";
import { ficha } from "./internos.js";
import { hacerPDF, encabezado, ajustar, cortar } from "../pdf.js";
import { calcular, hoy0, iso, parse, tomaPorHora, porIngreso, addD, fd } from "../logic/fechas.js";

let toma = tomaPorHora(), tomaAMano = false, verHechos = true, ultimo = { id: "", t: 0 };

// Quiénes toman en esa toma ese día (sin los que están de salida ni los que todavía no ingresaron)
export const quienesToman = (t, fecha = hoy0()) => tomanMedicacion(t, fecha);   // la regla está en data/estado.js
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
      h("button", { class: "btn", onclick: () => listaDelDia(hoy) }, "📄 Lista del día (PDF)")),
    h("div", { class: "chips" }, TOMAS.map(([k, n]) => {
      const c = cuenta(k, hoy);
      return h("button", { class: "chip" + (toma === k ? " on" : ""), onclick: () => { toma = k; tomaAMano = true; cont.replaceChildren(); vistaMedicacion(cont); } }, n + " " + c.hechas + "/" + c.tot);
    })),
    h("div", { class: "progreso", role: "progressbar", "aria-valuenow": hechas, "aria-valuemax": q.length }, h("i", { style: { width: (q.length ? hechas / q.length * 100 : 0) + "%" } })),
    !admin ? h("div", { class: "banner" }, "Solo los administradores pueden marcar la medicación. Vos podés mirar.") : null,
    (() => { const rv = recetasPorVencer(); return rv.length ? h("details", { class: "banner" }, h("summary", null, h("b", null, "📄 " + rv.length + (rv.length === 1 ? " receta para pedir la repetición" : " recetas para pedir la repetición"))),
      h("ul", { class: "lim" }, rv.map(({ i, r, d }) => h("li", null, h("button", { class: "int", style: { border: 0, padding: "2px 0", background: "none", textAlign: "left" }, onclick: () => ficha(i, "meds") },
        h("div", null, h("b", null, nombreCorto(i.nombre)), h("div", { class: "small" }, r.med + " · " + txtVence(d))))))) ) : null; })(),
    h("label", { class: "row small mut", style: { margin: "0 0 8px" } }, h("input", { type: "checkbox", checked: verHechos, onchange: e => { verHechos = e.target.checked; cont.replaceChildren(); vistaMedicacion(cont); } }), "Mostrar los ya marcados"),
    q.length ? buscador(cont, busca) : null,
    q.length ? h("div", { class: "lista" }, q.filter(i => verHechos || !marcaDe(f, toma, i.id)).map(i => fila(i))) : h("div", { class: "vacio" }, "Nadie toma medicación en el " + toma + "."),
    paraLlevar());

  /* Medicación para llevar a la salida (como en la app actual): se marca cuando se le da la medicación de los días que va a estar afuera */
  function paraLlevar() {
    const lis = salidasConMedicacion(hoy);
    if (!lis.length) return null;
    return h("div", { class: "card", style: { marginTop: "16px" } }, h("h3", null, "🎒 De salida · medicación para llevar"),
      h("p", { class: "small mut", style: { marginTop: 0 } }, "Los que están de salida o salen en los próximos 2 días. Tocá cuando le das la medicación para los días que va a estar afuera."),
      h("ul", { class: "lim" }, lis.map(({ i, e, m, cuando }) => h("li", { class: "con-botones" }, avatar(i),
        h("div", { style: { flex: 1 } }, h("b", null, nombreCorto(i.nombre)), h("div", { class: "small mut" }, cuando),
          m ? h("div", { class: "small ok" }, "✓ Se la llevó · " + fd(parse(m.fecha)).slice(0, 5) + (m.usuario ? " · " + m.usuario : "")) : null),
        admin ? (m ? (m.fecha === f ? h("button", { class: "btn chico", onclick: () => store.borrar("entregas", m.id, { accion: "Deshizo medicación para llevar", detalle: i.nombre, internoId: i.id }) }, "Deshacer") : null)
          : h("button", { class: "btn pri chico", onclick: () => darParaLlevar(i, e) }, "Le di la medicación para llevar")) : null))));
  }
  function darParaLlevar(i, e) {
    const meds = TOMAS.map(([k, n]) => String(i.meds?.[k] || "").trim() ? n + ": " + String(i.meds[k]).trim() : "").filter(Boolean).join(" · ");
    const reg = store.guardar("entregas", { id: "llevar|" + iso(e.d) + "|" + i.id, fecha: f, toma: "salida", salida: iso(e.d), internoId: i.id, nombre: i.nombre, estado: "llevar", motivo: "", medicacion: meds,
      usuario: store.usuario().nombre, hora: new Date().toTimeString().slice(0, 5) }, { accion: "Medicación para llevar", detalle: i.nombre + " · salida del " + fd(e.d).slice(0, 5), internoId: i.id });
    toast("🎒 Medicación para llevar: " + nombreCorto(i.nombre), () => store.borrar("entregas", reg.id));
  }

  function fila(i) {
    const m = marcaDe(f, toma, i.id);
    return h("div", { "data-nom": i.nombre, class: "med" + (m ? (m.estado === "dada" ? " dada" : " no") : "") }, avatar(i),
      h("div", { class: "q" }, h("b", null, i.nombre), h("div", { class: "dosis" }, i.meds[toma]),
        m ? h("div", { class: "small mut" }, (m.estado === "dada" ? "Dada" : "No la tomó" + (m.motivo ? ": " + m.motivo : "")) + " · " + m.hora + " · " + m.usuario) : null),
      admin ? (m ? h("button", { class: "btn chico", onclick: () => desmarcar(m, true) }, "Deshacer")
        : h("div", { class: "row" }, h("button", { class: "btn chico", onclick: () => noTomo(i) }, "No"), h("button", { class: "btn pri", onclick: () => marcar(i, "dada") }, "✓ Dada"))) : null);
  }
  function marcar(i, estado, motivo = "") {
    // si la pantalla quedó abierta de un día para otro, no marca con la fecha vieja
    if (iso(hoy0()) !== f) { toast("Cambió el día: se actualizó la lista. Marcá de nuevo."); cont.replaceChildren(); vistaMedicacion(cont); return; }
    if (marcaDe(f, toma, i.id)) return;            // ya estaba marcada (doble toque o desde otro celular)
    ultimo = { id: i.id, t: Date.now() };
    const e = store.guardar("entregas", { id: f + "|" + toma + "|" + i.id, fecha: f, toma, internoId: i.id, nombre: i.nombre, estado, motivo, medicacion: i.meds[toma], usuario: store.usuario().nombre, hora: new Date().toTimeString().slice(0, 5) },
      { accion: estado === "dada" ? "Medicación dada" : "No tomó medicación", detalle: toma + ": " + i.nombre + (motivo ? " (" + motivo + ")" : ""), internoId: i.id });
    toast((estado === "dada" ? "✓ Dada a " : "✗ No la tomó: ") + nombreCorto(i.nombre), () => desmarcar(e));
  }
  function desmarcar(e, deFila) {
    if (deFila && ultimo.id === e.internoId && Date.now() - ultimo.t < 1200) return;   // doble toque: no deshace lo que se acaba de marcar
    store.borrar("entregas", e.id, { accion: "Deshizo marca de medicación", detalle: e.toma + ": " + e.nombre, internoId: e.internoId }); }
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
  const no = es.filter(e => e.estado === "no");
  hoja("Entregas de los últimos 30 días", h("div", null,
    h("p", null, h("b", null, es.length), " marcas · ", h("b", { class: no.length ? "bad" : "" }, no.length), " veces no la tomaron."),
    h("ul", { class: "lim" }, es.slice(0, 300).map(e => h("li", null, h("span", { class: "small mut num" }, fd(parse(e.fecha)) + " " + e.hora),
      h("span", null, e.toma + " · " + e.nombre), h("span", { class: "spacer" }), h("span", { class: e.estado === "no" ? "bad" : "ok" }, e.estado === "dada" ? "Dada" : e.estado === "llevar" ? "🎒 Para llevar" : "No: " + (e.motivo || "sin motivo")))))));
}

/* Lista de medicación del día en PDF de una hoja (para imprimir o mandar por WhatsApp) */
async function listaDelDia(fecha) {
  const filas = []; TOMAS.forEach(([k, n]) => { const q = quienesToman(k, fecha); if (q.length) { filas.push({ t: n }); q.forEach(i => filas.push({ n: i.nombre, m: i.meds[k] })); } });
  await hacerPDF("Medicación " + iso(fecha) + ".pdf", async doc => {
    const W = 210, H = 297, M = 12, y0 = await encabezado(doc, "MEDICACIÓN DEL DÍA", fechaLarga(fecha));
    const { fila, letra } = ajustar(filas.length, H - M - y0 - 4, { max: 7 });
    let y = y0 + 2;
    filas.forEach(r => {
      if (r.t) { doc.setFillColor(242, 140, 30); doc.rect(M, y, W - 2 * M, fila, "F"); doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(letra); doc.text(r.t.toUpperCase(), M + 2, y + fila * 0.7); doc.setTextColor(20); }
      else { doc.setFont("helvetica", "bold"); doc.setFontSize(letra); doc.text(cortar(doc, r.n, 62), M + 2, y + fila * 0.7);
        doc.setFont("helvetica", "normal"); doc.text(cortar(doc, String(r.m || "").replace(/\n/g, " · "), W - 2 * M - 70), M + 68, y + fila * 0.7);
        doc.setDrawColor(200); doc.setLineWidth(0.1); doc.line(M, y + fila, W - M, y + fila); doc.rect(W - M - 6, y + fila * 0.2, 4, fila * 0.6); }
      y += fila;
    });
  });
}

/** De salida (o salen en 0 a 2 días) y toman alguna medicación: con su salida y si ya se llevó la medicación */
export function salidasConMedicacion(hoy = hoy0()) {
  const out = [];
  activos().filter(i => TOMAS.some(([k]) => String(i.meds?.[k] || "").trim())).forEach(i => {
    const c = calc(i), e = c.afuera || c.pendSal || c.evs.find(z => z.d >= hoy && (z.d - hoy) / 864e5 <= 2);
    if (!e) return;
    const desde = iso(addD(e.d, -2)), hasta = iso(e.v);
    const m = store.lista("entregas").filter(x => x.internoId === i.id && (x.toma === "salida" || x.toma === "Salida") && (x.salida ? x.salida === iso(e.d) : x.fecha >= desde && x.fecha <= hasta)).pop();
    const dd = Math.round((e.d - hoy) / 864e5);
    out.push({ i, e, m, cuando: c.afuera === e ? "De salida · vuelve el " + fd(e.v).slice(0, 5) : dd <= 0 ? "Sale hoy" : dd === 1 ? "Sale mañana" : "Sale el " + fd(e.d).slice(0, 5) });
  });
  return out.sort((a, b) => a.e.d - b.e.d);
}
