import { h, hoja, toast, confirmar, campo, DIAS, MESES } from "../ui.js";
import * as store from "../data/store.js";
import { hacerPDF, encabezado, ajustar, cortar } from "../pdf.js";
import { hoy0, iso, parse, addD, fd } from "../logic/fechas.js";

// Igual que la Despensa actual: comidas, envíos a otras casas, segunda medida (tazas), bolsas, aviso al 20 %
export const CATS = ["Almacén", "Condimentos", "Frío", "Limpieza"];
export const COMIDAS = [["Desayuno", "☕"], ["Almuerzo", "🍝"], ["Merienda", "🧉"], ["Cena", "🍲"], ["Panadería", "🥖"]];
export const DESTINOS = [["Camino Seguro", "🚐"], ["Casa de Medio Camino", "🏠"]];
const AVISO = 0.2;
const HORA_DE = { Desayuno: 8, Almuerzo: 12, Merienda: 16, Cena: 20, Panadería: 21 };
let vista = "stock", diaReg = null;

const r3 = n => Math.round(n * 1000) / 1000;
const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return isFinite(n) ? r3(n) : 0; };
const fn = n => String(r3(n)).replace(".", ",");
const prods = () => store.lista("productos").filter(p => p.activo !== false).sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.nombre.localeCompare(b.nombre, "es"));
export const quedaPoco = p => (p.referencia || p.habitual) > 0 ? p.stock <= (p.referencia || p.habitual) * AVISO : p.minimo > 0 && p.stock <= p.minimo;
const esPaq = p => p.categoria === "Condimentos";
const plural = (m, n) => n === 1 || /s$/i.test(m) ? m : m + (/[aeiouáéíóú]$/i.test(m) ? "s" : "es");

export function vistaDespensa(cont) {
  const puedeSacar = store.puede("sacar"), admin = store.puede("editar");
  const poco = prods().filter(quedaPoco);
  cont.append(
    h("div", { class: "row wrap" }, h("h1", null, "Despensa"), h("span", { class: "spacer" }),
      poco.length ? h("button", { class: "btn", onclick: listaPedido }, "⚠ Queda poco: " + poco.length + " · lista para pedir") : h("button", { class: "btn", onclick: listaPedido }, "📝 Lista para pedir")),
    h("div", { class: "chips" }, [["stock", "📦 Stock"], ["sacar", "🍽️ Sacar"], ["llego", "🚚 Llegó"], ["registro", "🕘 Registro"], ["productos", "📝 Productos"]]
      .filter(([k]) => k === "stock" || k === "registro" || (k === "sacar" ? puedeSacar : admin))
      .map(([k, n]) => h("button", { class: "chip" + (vista === k ? " on" : ""), onclick: () => ir(k) }, n))));
  const caja = h("div"); cont.append(caja);
  const ir = k => { vista = k; cont.replaceChildren(); vistaDespensa(cont); };
  if ((vista === "sacar" && !puedeSacar) || ((vista === "llego" || vista === "productos") && !admin)) vista = "stock";
  ({ stock, sacar, llego, registro, productos })[vista](caja);

  function stock(c) {
    if (!prods().length) { c.append(h("div", { class: "vacio" }, "Todavía no hay productos cargados.")); return; }
    for (const cat of CATS) {
      const ps = prods().filter(p => p.categoria === cat); if (!ps.length) continue;
      c.append(h("h3", { style: { margin: "14px 0 6px" } }, cat), h("div", { class: "lista" }, ps.map(p => {
        const ref = p.referencia || p.habitual || 0, pct = ref ? Math.min(1, p.stock / ref) : 1;
        return h("button", { class: "int", style: { padding: "8px 12px" }, onclick: () => admin && contar(p) },
          h("div", { style: { flex: 1 } }, h("div", { class: "row" }, h("b", null, p.nombre), h("span", { class: "spacer" }),
            h("span", { class: quedaPoco(p) ? "amarillo num" : "num" }, fn(p.stock) + " " + p.unidad + (p.medida2 && p.equiv ? " · " + fn(p.stock * p.equiv) + " " + plural(p.medida2, 2) : ""))),
            ref ? h("div", { class: "progreso", style: { margin: "6px 0 0" } }, h("i", { style: { width: pct * 100 + "%", background: quedaPoco(p) ? "var(--warn)" : "var(--acc)" } })) : null));
      })));
    }
  }

  function sacar(c) {
    let para = "Almuerzo", destino = "", fecha = iso(hoy0());
    const cant = {}, medida = {};
    const pinta = () => {
      c.replaceChildren(
        h("p", { class: "small mut" }, "¿Para qué es?"),
        h("div", { class: "chips" }, COMIDAS.map(([n, ic]) => h("button", { class: "chip" + (!destino && para === n ? " on" : ""), onclick: () => { para = n; destino = ""; pinta(); } }, ic + " " + n)),
          DESTINOS.map(([n, ic]) => h("button", { class: "chip" + (destino === n ? " on" : ""), onclick: () => { destino = n; pinta(); } }, ic + " " + n))),
        h("div", { class: "row wrap", style: { marginBottom: "8px" } }, h("span", { class: "small mut" }, "Día:"),
          h("input", { type: "date", value: fecha, max: iso(hoy0()), min: iso(addD(hoy0(), -31)), style: { width: "auto" }, onchange: e => { fecha = e.target.value; } }),
          h("span", { class: "small mut" }, "(si te olvidaste de anotar otro día)")),
        destino ? h("div", { class: "row" }, campo("¿Quién lo pidió?", h("input", { type: "text", id: "d-pidio" })), campo("¿Quién lo manda?", h("input", { type: "text", id: "d-manda", value: store.usuario().nombre }))) : null,
        h("div", { class: "lista" }, prods().filter(p => p.stock > 0).map(p => {
          const m = medida[p.id] || (p.medida2 && p.equiv ? "medida2" : "u");
          const paso = esPaq(p) ? 1 : (m === "medida2" ? 1 : (p.unidad === "kg" || p.unidad === "L" ? 0.5 : 1));
          const v = cant[p.id] || 0;
          return h("div", { class: "med" + (v ? " " : "") },
            h("div", { class: "q" }, h("b", null, p.nombre), h("div", { class: "small mut" }, "Hay " + fn(p.stock) + " " + p.unidad)),
            p.medida2 && p.equiv ? h("select", { style: { width: "auto" }, onchange: e => { medida[p.id] = e.target.value; cant[p.id] = 0; pinta(); } },
              h("option", { value: "medida2", selected: m === "medida2" }, plural(p.medida2, 2)), h("option", { value: "u", selected: m === "u" }, p.unidad)) : h("span", { class: "small mut" }, p.unidad),
            h("button", { class: "btn chico", onclick: () => { cant[p.id] = Math.max(0, r3(v - paso)); pinta(); } }, "−"),
            h("input", { type: "text", inputmode: "decimal", value: v ? fn(v) : "", placeholder: "0", style: { width: "64px", textAlign: "center" }, onchange: e => { cant[p.id] = Math.max(0, num(e.target.value)); } }),
            h("button", { class: "btn chico", onclick: () => { cant[p.id] = r3(v + paso); pinta(); } }, "+"));
        })),
        h("button", { class: "btn pri", style: { width: "100%", marginTop: "12px", position: "sticky", bottom: "70px" }, onclick: guardarSalida }, "Descontar"));
    };
    function guardarSalida() {
      const items = Object.entries(cant).filter(([, v]) => v > 0);
      if (!items.length) { toast("Marcá al menos una cosa"); return; }
      const pidio = destino ? c.querySelector("#d-pidio").value.trim() : "", manda = destino ? c.querySelector("#d-manda").value.trim() : "";
      if (destino && (!pidio || !manda)) { toast("Escribí quién lo pidió y quién lo manda"); return; }
      const lineas = [];
      for (const [id, v] of items) {
        const p = store.buscar("productos", id), m = medida[id] || (p.medida2 && p.equiv ? "medida2" : "u");
        const c2 = m === "medida2" ? r3(v / p.equiv) : v;
        if (c2 > p.stock + 1e-9) { toast("Solo hay " + fn(p.stock) + " " + p.unidad + " de " + p.nombre); return; }
        lineas.push({ p, c2, det: m === "medida2" ? fn(v) + " " + plural(p.medida2, v) : "" });
      }
      const hoy = iso(hoy0()), cuando = fecha === hoy ? new Date() : (() => { const d = parse(fecha); d.setHours(HORA_DE[para] || 11); return d; })();
      const lote = store.nuevoId(destino ? "E" : "M"), txtPara = destino ? "Envío a " + destino : para;
      lineas.forEach(({ p, c2, det }, n) => {
        p.stock = r3(p.stock - c2); store.guardar("productos", p);
        store.guardar("movimientos", { id: lote + "-" + n, fecha: cuando.toISOString(), tipo: "Salida", productoId: p.id, producto: p.nombre, cantidad: c2, unidad: p.unidad, stockDespues: p.stock, para: txtPara, quien: destino ? manda : store.usuario().nombre, nota: "", lote, anulado: "", detalle: det, pidio });
      });
      store.guardar("registro", { fecha: new Date().toISOString(), usuario: store.usuario().nombre, accion: "Despensa: salida", internoId: "", detalle: txtPara + ": " + lineas.map(l => l.p.nombre + " " + (l.det || fn(l.c2) + " " + l.p.unidad)).join(", ") });
      toast("Descontado: " + txtPara); vista = "stock"; cont.replaceChildren(); vistaDespensa(cont);
    }
    pinta();
  }

  function llego(c) {
    const cant = {};
    const pinta = () => c.replaceChildren(h("p", { class: "mut" }, "Pedido del sábado: tocá las bolsas que llegaron o escribí la cantidad."),
      h("div", { class: "lista" }, prods().map(p => h("div", { class: "med" },
        h("div", { class: "q" }, h("b", null, p.nombre), h("div", { class: "small mut" }, "Hay " + fn(p.stock) + " " + p.unidad + (p.habitual ? " · suele llegar " + fn(p.habitual) : ""))),
        (p.bolsas || []).map(b => h("button", { class: "btn chico", onclick: () => { cant[p.id] = r3((cant[p.id] || 0) + b); pinta(); } }, "+" + fn(b))),
        h("input", { type: "text", inputmode: "decimal", value: cant[p.id] ? fn(cant[p.id]) : "", placeholder: "0", style: { width: "70px", textAlign: "center" }, onchange: e => { cant[p.id] = Math.max(0, num(e.target.value)); } }),
        h("span", { class: "small mut" }, p.unidad)))),
      h("button", { class: "btn pri", style: { width: "100%", marginTop: "12px", position: "sticky", bottom: "70px" }, onclick: async () => {
        const items = Object.entries(cant).filter(([, v]) => v > 0); if (!items.length) { toast("Todo está en 0"); return; }
        if (!await confirmar("¿Guardar el pedido?", items.map(([id, v]) => store.buscar("productos", id).nombre + ": " + fn(v)).join(" · "), { si: "Sí, guardar" })) return;
        const lote = store.nuevoId("L");
        items.forEach(([id, v], n) => { const p = store.buscar("productos", id); p.stock = r3(p.stock + v); p.referencia = p.stock; store.guardar("productos", p);
          store.guardar("movimientos", { id: lote + "-" + n, fecha: new Date().toISOString(), tipo: "Entrada", productoId: p.id, producto: p.nombre, cantidad: v, unidad: p.unidad, stockDespues: p.stock, para: "Pedido del sábado", quien: store.usuario().nombre, nota: "", lote, anulado: "", detalle: "", pidio: "" }); });
        store.guardar("registro", { fecha: new Date().toISOString(), usuario: store.usuario().nombre, accion: "Despensa: llegó el pedido", internoId: "", detalle: items.length + " productos" });
        toast("Pedido guardado"); vista = "stock"; cont.replaceChildren(); vistaDespensa(cont); } }, "Guardar lo que llegó"));
    pinta();
  }

  function registro(c) {
    const movs = store.lista("movimientos"), hoy = hoy0(), d = diaReg || hoy, f = iso(d);
    const delDia = movs.filter(m => iso(new Date(m.fecha)) === f).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const conMov = new Set(movs.map(m => iso(new Date(m.fecha))));
    const y = d.getFullYear(), mm = d.getMonth(), ini = (new Date(y, mm, 1).getDay() + 6) % 7, nd = new Date(y, mm + 1, 0).getDate();
    const moverMes = n => { diaReg = new Date(y, mm + n, 1); cont.replaceChildren(); vistaDespensa(cont); };
    c.append(h("div", { class: "row" }, h("button", { class: "btn chico", onclick: () => moverMes(-1) }, "‹"), h("h3", { style: { flex: 1, textAlign: "center" } }, MESES[mm] + " " + y), h("button", { class: "btn chico", onclick: () => moverMes(1) }, "›")),
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: "4px", margin: "8px 0 14px" } },
        ["L", "M", "M", "J", "V", "S", "D"].map(x => h("div", { class: "small mut", style: { textAlign: "center" } }, x)), Array.from({ length: ini }, () => h("div")),
        Array.from({ length: nd }, (_, i) => { const fi = iso(new Date(y, mm, i + 1));
          return h("button", { class: "chip" + (fi === f ? " on" : ""), style: { padding: "6px 0", fontWeight: conMov.has(fi) ? 700 : 400, opacity: conMov.has(fi) ? 1 : .5 }, onclick: () => { diaReg = new Date(y, mm, i + 1); cont.replaceChildren(); vistaDespensa(cont); } }, i + 1); })),
      h("h3", null, DIAS[d.getDay()] + " " + fd(d)));
    if (!delDia.length) { c.append(h("p", { class: "mut" }, "Ese día no hay movimientos.")); return; }
    const grupos = {}; delDia.forEach(m => (grupos[m.tipo === "Salida" ? m.para : m.tipo === "Entrada" ? "🚚 Llegó" : "🔢 Conteo"] ||= []).push(m));
    for (const [g, ms] of Object.entries(grupos)) c.append(h("div", { class: "card" }, h("h3", null, g),
      h("ul", { class: "lim" }, ms.map(m => h("li", { style: { opacity: m.anulado ? .5 : 1 } },
        h("span", null, m.producto + ": " + (m.detalle || fn(m.cantidad) + " " + m.unidad) + (m.pidio ? " · pidió " + m.pidio : "")), h("span", { class: "spacer" }),
        h("span", { class: "small mut" }, m.anulado ? "anulado" : m.quien),
        admin && !m.anulado && m.tipo !== "Conteo" ? h("button", { class: "btn chico", onclick: () => anular(m) }, "Anular") : null)))));
  }

  function productos(c) {
    c.append(h("button", { class: "btn pri", onclick: () => editar() }, "＋ Agregar un producto"),
      h("div", { class: "lista", style: { marginTop: "10px" } }, store.lista("productos").sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(p =>
        h("button", { class: "int", onclick: () => editar(p) }, h("div", null, h("div", { class: "nom" }, p.nombre + (p.activo === false ? " (no se usa)" : "")), h("div", { class: "det" }, p.categoria + " · " + p.unidad + (p.bolsas?.length ? " · bolsas de " + p.bolsas.join(", ") : ""))), h("span", { class: "der" }, "✏️")))));
  }
}

function contar(p) {
  const f = h("form", { onsubmit: e => { e.preventDefault(); const hay = num(f.elements.hay.value); if (hay < 0) return;
    const dif = r3(hay - p.stock); p.stock = hay; store.guardar("productos", p);
    store.guardar("movimientos", { fecha: new Date().toISOString(), tipo: "Conteo", productoId: p.id, producto: p.nombre, cantidad: dif, unidad: p.unidad, stockDespues: hay, para: "", quien: store.usuario().nombre, nota: f.elements.nota.value.trim(), lote: "", anulado: "", detalle: "", pidio: "" },
      { accion: "Despensa: contó", detalle: p.nombre + ": " + fn(hay) + " " + p.unidad });
    toast("Guardado"); q.cerrar(); } },
    campo("Hay ahora (" + p.unidad + ")", h("input", { type: "text", inputmode: "decimal", name: "hay", value: fn(p.stock) })),
    campo("Nota (opcional)", h("input", { type: "text", name: "nota" })), h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const q = hoja("🔢 Contar: " + p.nombre, f);
}

function editar(p) {
  const nuevo = !p; p = p || { nombre: "", categoria: "Almacén", unidad: "kg", minimo: 0, stock: 0, habitual: 0, activo: true, orden: store.lista("productos").length + 1, medida2: "", equiv: 0, referencia: 0, bolsas: [] };
  const f = h("form", { onsubmit: e => { e.preventDefault(); const el = f.elements, nombre = el.nombre.value.trim(); if (!nombre) return;
    if (store.lista("productos").some(x => x.id !== p.id && x.nombre.toLowerCase() === nombre.toLowerCase())) { toast("Ya hay un producto con ese nombre"); return; }
    Object.assign(p, { nombre, categoria: el.cat.value, unidad: el.unidad.value, habitual: num(el.habitual.value), medida2: el.medida2.value.trim(), equiv: el.medida2.value.trim() ? num(el.equiv.value) : 0,
      bolsas: el.bolsas.value.split(/[;,\s]+/).map(num).filter(x => x > 0), activo: el.activo.checked });
    if (nuevo) { p.stock = num(el.stock.value); p.referencia = p.stock; }
    store.guardar("productos", p, { accion: nuevo ? "Despensa: producto nuevo" : "Despensa: cambió producto", detalle: nombre }); toast("Guardado"); q.cerrar(); } },
    campo("Nombre", h("input", { type: "text", name: "nombre", value: p.nombre, required: true })),
    h("div", { class: "row" }, campo("Grupo", h("select", { name: "cat" }, CATS.map(x => h("option", { selected: p.categoria === x }, x)))),
      campo("Se cuenta en", h("select", { name: "unidad" }, ["kg", "L", "u", "paq", "lata", "caja", "sobre", "rollo"].map(x => h("option", { selected: p.unidad === x }, x))))),
    nuevo ? campo("Hay ahora (opcional)", h("input", { type: "text", inputmode: "decimal", name: "stock" })) : null,
    campo("Lo que suele llegar (para la lista de pedido)", h("input", { type: "text", inputmode: "decimal", name: "habitual", value: p.habitual ? fn(p.habitual) : "" })),
    h("div", { class: "row" }, campo("También se saca en (opcional)", h("select", { name: "medida2" }, ["", "taza", "vaso", "cucharada"].map(x => h("option", { value: x, selected: p.medida2 === x }, x || "—")))),
      campo("¿Cuántas en 1 " + p.unidad + "?", h("input", { type: "text", inputmode: "decimal", name: "equiv", value: p.equiv ? fn(p.equiv) : "" }))),
    campo("Viene en bolsas de… (opcional, ej.: 3, 5)", h("input", { type: "text", name: "bolsas", value: (p.bolsas || []).join(", ") })),
    h("label", { class: "row", style: { margin: "8px 0" } }, h("input", { type: "checkbox", name: "activo", checked: p.activo !== false }), "Se usa (si no, queda oculto)"),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const q = hoja(nuevo ? "Producto nuevo" : "Cambiar: " + p.nombre, f);
}

async function anular(m) {
  const p = store.buscar("productos", m.productoId); if (!p) { toast("Ese producto ya no existe"); return; }
  const efecto = m.tipo === "Salida" ? -m.cantidad : m.cantidad, nuevo = r3(p.stock - efecto);
  if (nuevo < 0) { toast("No se puede anular: el stock quedaría negativo"); return; }
  if (!await confirmar("¿Anular este movimiento?", m.producto + ": " + (m.detalle || fn(m.cantidad) + " " + m.unidad) + ". El stock vuelve a como estaba.", { si: "Sí, anular", peligro: true })) return;
  p.stock = nuevo; store.guardar("productos", p);
  m.anulado = fd(new Date()) + " · " + store.usuario().nombre; store.guardar("movimientos", m, { accion: "Despensa: anuló", detalle: m.producto });
  toast("Anulado");
}

function listaPedido() {
  const ps = prods().filter(p => quedaPoco(p) || p.habitual);
  const txt = "📝 DESPENSA · lista para el pedido " + fd(hoy0()) + "\n\n" + CATS.map(c => { const l = ps.filter(p => p.categoria === c); return l.length ? c.toUpperCase() + "\n" + l.map(p => "• " + p.nombre + ": hay " + fn(p.stock) + " " + p.unidad + (p.habitual ? " (suele llegar " + fn(p.habitual) + ")" : "") + (quedaPoco(p) ? " ⚠ queda poco" : "")).join("\n") : ""; }).filter(Boolean).join("\n\n");
  const ta = h("textarea", { rows: 14, readonly: true }, txt);
  const pdf = () => hacerPDF("Pedido despensa " + iso(hoy0()) + ".pdf", async doc => {
    const W = 210, H = 297, M = 12, y0 = await encabezado(doc, "DESPENSA · LISTA PARA EL PEDIDO", fd(hoy0()));
    const filas = []; CATS.forEach(c => { const l = ps.filter(p => p.categoria === c); if (l.length) { filas.push({ c }); l.forEach(p => filas.push({ p })); } });
    const { fila, letra } = ajustar(filas.length, H - M - y0 - 4, { max: 7 }); let y = y0 + 2;
    filas.forEach(r => { doc.setFontSize(letra);
      if (r.c) { doc.setFillColor(242, 140, 30); doc.rect(M, y, W - 2 * M, fila, "F"); doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.text(r.c.toUpperCase(), M + 2, y + fila * 0.7); doc.setTextColor(20); }
      else { const p = r.p; doc.setFont("helvetica", "bold"); doc.text(cortar(doc, p.nombre, 80), M + 8, y + fila * 0.7); doc.setFont("helvetica", "normal");
        doc.text("hay " + fn(p.stock) + " " + p.unidad + (p.habitual ? " · suele llevar " + fn(p.habitual) : ""), M + 92, y + fila * 0.7);
        doc.setDrawColor(150); doc.rect(M + 2, y + fila * 0.2, 4, fila * 0.6); doc.setDrawColor(210); doc.line(M, y + fila, W - M, y + fila); }
      y += fila; });
  });
  hoja("Lista para pedir", h("div", null, ta, h("button", { class: "btn", style: { width: "100%", marginTop: "8px" }, onclick: pdf }, "📄 PDF con el logo (imprimir o mandar)"), h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" }, onclick: async () => { try { await navigator.clipboard.writeText(txt); toast("Copiado"); } catch (e) { ta.select(); toast("Mantené apretado el texto para copiarlo"); } } }, "📋 Copiar lista")));
}
