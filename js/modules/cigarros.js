/* ============================================================================
   CIGARROS — una caja por día, en el desayuno.
   - Privados: los trae la familia. Saldo = lo que trajo − lo que se le dio (se arrastra
     de un mes al otro; si es negativo, «Debe»).
   - MIDES: los paga Alas. Se cuenta lo que se dio y, si se anota, cuántas cajas compró Alas.
   Datos:
     internos.fuma = true                         → recibe cigarros
     cigarros   { id:"c|fecha|internoId", fecha, internoId, nombre, tipo, por }   → una caja dada
     cigarrosMov{ id, fecha, tipo:"trajo"|"compra"|"ajuste", internoId?, nombre?, cajas, nota, por }
   ========================================================================== */
import { h, toast, hoja, campo, nombreCorto, avatar, buscador } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, iso, fd, parse, porIngreso } from "../logic/fechas.js";
import { activos, calc } from "../data/estado.js";
import { hacer } from "../acciones.js";
import { hacerPDF, encabezado, ajustar, cortar } from "../pdf.js";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
const esMides = i => i.tipo === "MIDES";
const idDe = (f, i) => "c|" + f + "|" + i.id;

/* ---------- Cuentas (las usa también Hoy) ---------- */
export const fumadores = () => activos().filter(i => i.fuma).sort(porIngreso);
export const dadaHoy = (i, f = iso(hoy0())) => !!store.buscar("cigarros", idDe(f, i));
/** Saldo de cajas de un privado: todo lo que trajo (y ajustes) menos todo lo que se le dio. Negativo = debe. */
export function saldoDe(i) {
  const mas = store.lista("cigarrosMov").filter(m => m.internoId === i.id && (m.tipo === "trajo" || m.tipo === "ajuste")).reduce((a, m) => a + Number(m.cajas || 0), 0);
  const menos = store.lista("cigarros").filter(c => c.internoId === i.id && c.tipo !== "MIDES").length;
  return mas - menos;
}
/** Cajas de Alas que quedan (para los MIDES): compras y ajustes de Alas menos las dadas a MIDES. null si nunca se anotó una compra. */
export function stockAlas() {
  const movs = store.lista("cigarrosMov").filter(m => !m.internoId && (m.tipo === "compra" || m.tipo === "ajuste"));
  if (!movs.length) return null;
  return movs.reduce((a, m) => a + Number(m.cajas || 0), 0) - store.lista("cigarros").filter(c => c.tipo === "MIDES").length;
}
export function resumenHoy() { const fs = fumadores().filter(i => !calc(i).afuera); return { dadas: fs.filter(i => dadaHoy(i)).length, total: fs.length }; }

const chipSaldo = s => h("span", { class: s < 0 ? "rojo" : s <= 5 ? "amarillo" : "small", style: s > 5 ? { color: "var(--ok)", fontWeight: 700 } : null }, s < 0 ? "Debe " + (-s) : "Quedan " + s);

/* ---------- Acciones ---------- */
function darCaja(i) {
  const f = iso(hoy0()), id = idDe(f, i);
  if (store.buscar("cigarros", id)) { hacer("Caja de cigarros deshecha", () => store.borrar("cigarros", id), { internoId: i.id, detalle: i.nombre, aviso: "Deshecho" }); return; }
  hacer("Le di cigarros", () => store.guardar("cigarros", { id, fecha: f, internoId: i.id, nombre: i.nombre, tipo: i.tipo || "Privado", por: store.usuario().nombre }),
    { internoId: i.id, detalle: i.nombre + (esMides(i) ? " · la paga Alas" : ""), aviso: "Caja dada a " + nombreCorto(i.nombre) });
}
function anotarCajas(i, tipo, listo) {
  let n = i ? 30 : 20;
  const v = h("b", { style: { fontFamily: "var(--serif)", fontSize: "34px", minWidth: "70px", textAlign: "center" } }, String(n));
  const pon = x => { n = Math.max(tipo === "ajuste" ? -999 : 1, x); v.textContent = n; };
  const fecha = h("input", { type: "date", value: iso(hoy0()) }), nota = h("input", { type: "text", placeholder: "Opcional", autocomplete: "off" });
  const titulo = tipo === "trajo" ? "＋ Trajo la familia de " + nombreCorto(i.nombre) : tipo === "compra" ? "＋ Alas compró cajas" : "Corregir saldo" + (i ? " de " + nombreCorto(i.nombre) : " de Alas");
  const p = hoja(titulo, h("div", null,
    tipo === "ajuste" ? h("p", { class: "small mut" }, "Sumá (＋) o restá (−) cajas para que el saldo quede como el real. Sirve para cargar lo que ya tenían al empezar.") : null,
    h("div", { class: "row", style: { justifyContent: "center", alignItems: "center", gap: "12px", margin: "12px 0" } },
      h("button", { class: "btn", style: { width: "52px", height: "52px", borderRadius: "50%", fontSize: "22px" }, onclick: () => pon(n - 1) }, "−"), v,
      h("button", { class: "btn", style: { width: "52px", height: "52px", borderRadius: "50%", fontSize: "22px" }, onclick: () => pon(n + 1) }, "＋")),
    h("p", { class: "small mut", style: { textAlign: "center", marginTop: 0 } }, "cajas"),
    campo("Fecha", fecha), campo("Nota", nota),
    h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" }, onclick: () => {
      if (!n) return;
      const o = { id: store.nuevoId("cm"), fecha: fecha.value || iso(hoy0()), tipo, internoId: i ? i.id : "", nombre: i ? i.nombre : "", cajas: n, nota: nota.value.trim(), por: store.usuario().nombre };
      hacer(tipo === "trajo" ? "Familia trajo cigarros" : tipo === "compra" ? "Alas compró cigarros" : "Saldo de cigarros corregido", () => store.guardar("cigarrosMov", o),
        { internoId: i ? i.id : undefined, detalle: (i ? i.nombre + " · " : "Alas · ") + (n > 0 ? "+" : "") + n + " cajas", aviso: "Guardado: " + n + " cajas" });
      p.cerrar(); listo && listo(); } }, "Guardar")));
}

/* ---------- Pantalla ---------- */
let pest = "hoy";
const busq = { q: "" };   // lo que se escribió en el buscador del desayuno
export function vistaCigarros(cont) {
  const admin = store.puede("editar"), redibujar = () => { cont.replaceChildren(); vistaCigarros(cont); };
  const chips = h("div", { class: "chips" }, [["hoy", "☀️ Hoy"], ["fam", "👪 Familias"], ["mes", "📊 Mes"], ["quien", "🚬 Quién fuma"]].map(([k, n]) =>
    h("button", { class: "chip" + (pest === k ? " on" : ""), onclick: () => { pest = k; redibujar(); } }, n)));
  cont.append(h("h1", null, "🚬 Cigarros"), h("p", { class: "mut", style: { margin: "2px 0 10px" } }, "Una caja por día, en el desayuno"), chips);
  ({ hoy, fam, mes, quien })[pest](cont, admin, redibujar);
}

function hoy(cont, admin, redibujar) {
  const fs = fumadores(), { dadas, total } = resumenHoy(), st = stockAlas();
  if (!fs.length) { cont.append(h("div", { class: "vacio" }, "Todavía no hay nadie marcado como fumador. Marcalos en «🚬 Quién fuma»."), admin ? h("button", { class: "btn pri", onclick: () => { pest = "quien"; redibujar(); } }, "Marcar quién fuma") : null); return; }
  const fila = i => { const c = calc(i), dado = dadaHoy(i), s = esMides(i) ? null : saldoDe(i);
    return h("li", { class: "con-botones" }, avatar(i),
      h("div", { style: { flex: 1 } }, h("b", null, nombreCorto(i.nombre)), " ", h("span", { class: "tag" + (esMides(i) ? " mides" : " priv") }, esMides(i) ? "MIDES" : "Privado"),
        h("div", { class: "small" }, c.afuera ? h("span", { class: "mut" }, "De salida · no se le da") : esMides(i) ? h("span", { class: "mut" }, "La paga Alas") : chipSaldo(s))),
      admin && !c.afuera ? h("button", { class: "btn" + (dado ? "" : " pri"), style: dado ? { color: "var(--ok)", borderColor: "var(--ok)", background: "transparent" } : null, onclick: () => { if (!dadaHoy(i)) busq.q = ""; darCaja(i); } }, dado ? "✔ Dada" : "Le di") : null); };
  // No vienen en fila: arriba los que faltan, abajo los que ya recibieron; buscador para encontrarlos rápido
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es");
  const faltan = fs.filter(i => !calc(i).afuera && !dadaHoy(i)).sort(porNombre), ya = fs.filter(i => dadaHoy(i)).sort(porNombre), fuera = fs.filter(i => calc(i).afuera && !dadaHoy(i)).sort(porNombre);
  const filaB = i => { const li = fila(i); li.dataset.nom = i.nombre; return li; };
  const grupo = (titulo, l) => l.length ? h("div", { "data-grupo": "1" }, h("div", { class: "small mut", style: { fontWeight: 700, margin: "12px 0 4px" } }, titulo + " (" + l.length + ")"), h("ul", { class: "lim" }, l.map(filaB))) : null;
  const caja = h("div", { class: "card" }, h("h3", null, "☀️ Desayuno de hoy"),
    h("p", { class: "small mut", style: { marginTop: 0 } }, "Buscá al que viene y tocá «Le di». Si no tocás, queda como que no se le dio."));
  caja.append(buscador(caja, busq, "¿Quién viene? Escribí el nombre…"),
    grupo("FALTAN", faltan), grupo("YA RECIBIERON", ya), grupo("DE SALIDA", fuera),
    !faltan.length && fs.length ? h("p", { class: "ok", style: { fontWeight: 700 } }, "✔ Ya recibieron todos.") : null);
  cont.append(
    h("div", { class: "kpis" }, h("div", { class: "kpi" }, h("b", null, dadas + " / " + total), h("span", null, "cajas dadas hoy")),
      h("div", { class: "kpi" }, h("b", null, st == null ? "—" : st), h("span", null, st == null ? "cajas de Alas (sin anotar)" : "cajas de Alas para MIDES"))),
    st != null && st <= 5 ? h("div", { class: "banner" }, "⚠ Quedan " + st + " cajas de Alas para los MIDES: hay que comprar.") : null,
    caja);
}

function fam(cont, admin, redibujar) {
  const priv = fumadores().filter(i => !esMides(i)).map(i => ({ i, s: saldoDe(i) })).sort((a, b) => a.s - b.s), st = stockAlas();
  const mesI = iso(hoy0()).slice(0, 7);
  const trajoMes = i => store.lista("cigarrosMov").filter(m => m.internoId === i.id && m.tipo === "trajo" && String(m.fecha).startsWith(mesI)).reduce((a, m) => a + Number(m.cajas || 0), 0);
  cont.append(
    h("div", { class: "banner" }, "Cuando una familia trae cigarros, tocá ", h("b", null, "＋ Trajo"), ". El saldo no se reinicia cada mes: lo que sobra pasa al mes siguiente. Si se le dio más de lo que trajo, queda ", h("b", null, "Debe"), "."),
    h("div", { class: "card" }, h("h3", null, "👪 Privados"),
      priv.length ? h("ul", { class: "lim" }, priv.map(({ i, s }) => h("li", { class: "con-botones" }, avatar(i),
        h("div", { style: { flex: 1 } }, h("b", null, nombreCorto(i.nombre)), h("div", { class: "small" }, chipSaldo(s), h("span", { class: "mut" }, " · este mes trajo " + trajoMes(i)))),
        admin ? h("button", { class: "btn chico pri", onclick: () => anotarCajas(i, "trajo", redibujar) }, "＋ Trajo") : null,
        admin ? h("button", { class: "btn chico", title: "Corregir saldo", onclick: () => anotarCajas(i, "ajuste", redibujar) }, "✏️") : null)))
        : h("p", { class: "small mut" }, "No hay privados marcados como fumadores.")),
    h("div", { class: "card" }, h("h3", null, "🏠 Cajas de Alas (para MIDES)"),
      h("p", { class: "small mut", style: { marginTop: 0 } }, "Si anotan cuando Alas compra, la app descuenta las que se dan a los MIDES y avisa cuando quedan 5 o menos."),
      h("div", { class: "row", style: { alignItems: "center", gap: "8px" } }, h("b", { style: { flex: 1 } }, st == null ? "Todavía no se anotó ninguna compra" : "Quedan " + st + " cajas"),
        admin ? h("button", { class: "btn chico pri", onclick: () => anotarCajas(null, "compra", redibujar) }, "＋ Compramos") : null,
        admin && st != null ? h("button", { class: "btn chico", title: "Corregir", onclick: () => anotarCajas(null, "ajuste", redibujar) }, "✏️") : null)));
}

/** Números del mes «aaaa-mm» */
export function datosMes(m) {
  const fin = m + "-31", ini = m + "-01", enMes = f => f >= ini && f <= fin;
  const cig = store.lista("cigarros"), movs = store.lista("cigarrosMov");
  const ids = new Set(cig.filter(c => enMes(c.fecha)).map(c => c.internoId).concat(fumadores().map(i => i.id)));
  const filas = [...ids].map(id => store.buscar("internos", id)).filter(Boolean).sort(porIngreso).map(i => {
    const dadas = cig.filter(c => c.internoId === i.id && enMes(c.fecha)).length;
    if (esMides(i)) return { i, mides: true, dadas };
    const antes = movs.filter(x => x.internoId === i.id && x.fecha < ini).reduce((a, x) => a + Number(x.cajas || 0), 0) - cig.filter(c => c.internoId === i.id && c.tipo !== "MIDES" && c.fecha < ini).length;
    const trajo = movs.filter(x => x.internoId === i.id && enMes(x.fecha)).reduce((a, x) => a + Number(x.cajas || 0), 0);
    return { i, mides: false, antes, trajo, dadas, saldo: antes + trajo - dadas };
  });
  const compradas = movs.filter(x => !x.internoId && x.tipo === "compra" && enMes(x.fecha)).reduce((a, x) => a + Number(x.cajas || 0), 0);
  return { priv: filas.filter(f => !f.mides), mides: filas.filter(f => f.mides), compradas };
}
let mesSel = null;
function mes(cont, admin, redibujar) {
  const hoyM = iso(hoy0()).slice(0, 7); if (!mesSel) mesSel = hoyM;
  const [y, mm] = mesSel.split("-").map(Number), nombreMes = MESES[mm - 1] + " " + y;
  const mover = k => { const d = new Date(y, mm - 1 + k, 1); mesSel = iso(d).slice(0, 7); redibujar(); };
  const { priv, mides, compradas } = datosMes(mesSel), totM = mides.reduce((a, f) => a + f.dadas, 0);
  const txt = () => ["*Cigarros · " + nombreMes + "*", "", "*Privados* (tenía · trajo · dadas · saldo)",
    ...priv.map(f => "• " + nombreCorto(f.i.nombre) + ": " + f.antes + " · " + f.trajo + " · " + f.dadas + " · " + (f.saldo < 0 ? "DEBE " + (-f.saldo) : f.saldo)),
    "", "*MIDES* (las paga Alas)", ...mides.map(f => "• " + nombreCorto(f.i.nombre) + ": " + f.dadas), "Total que pagó Alas: " + totM + " cajas" + (compradas ? " · compró " + compradas : "")].join("\n");
  const compartir = async () => { const t = txt(); try { if (navigator.share) { await navigator.share({ title: "Cigarros " + nombreMes, text: t }); return; } } catch (e) { if (e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(t); toast("Copiado: pegalo en WhatsApp"); } catch (e) { toast("No se pudo copiar"); } };
  const tabla = (cab, filas, pie) => h("table", { class: "tabla", style: { width: "100%" } }, h("thead", null, h("tr", null, cab.map((c, k) => h("th", { style: { textAlign: k ? "right" : "left" } }, c)))),
    h("tbody", null, filas), pie ? h("tfoot", null, pie) : null);
  cont.append(h("div", { class: "card" },
    h("div", { class: "row", style: { alignItems: "center" } }, h("button", { class: "btn chico", onclick: () => mover(-1) }, "‹"),
      h("h3", { style: { flex: 1, textAlign: "center", margin: 0 } }, "📊 " + nombreMes[0].toUpperCase() + nombreMes.slice(1)),
      h("button", { class: "btn chico", disabled: mesSel >= hoyM, onclick: () => mover(1) }, "›")),
    h("h4", { style: { margin: "14px 0 4px" } }, "Privados"),
    priv.length ? tabla(["Interno", "Tenía", "Trajo", "Dadas", "Saldo"], priv.map(f => h("tr", null, h("td", null, nombreCorto(f.i.nombre)),
      ...[f.antes, f.trajo, f.dadas].map(n => h("td", { style: { textAlign: "right" } }, n)),
      h("td", { style: { textAlign: "right" } }, f.saldo < 0 ? h("span", { class: "rojo" }, "Debe " + (-f.saldo)) : f.saldo)))) : h("p", { class: "small mut" }, "Sin privados este mes."),
    h("h4", { style: { margin: "14px 0 4px" } }, "MIDES · las paga Alas"),
    mides.length ? tabla(["Interno", "Dadas"], mides.map(f => h("tr", null, h("td", null, nombreCorto(f.i.nombre)), h("td", { style: { textAlign: "right" } }, f.dadas))),
      h("tr", null, h("td", null, h("b", null, "Total que pagó Alas")), h("td", { style: { textAlign: "right" } }, h("b", null, totM + " cajas")))) : h("p", { class: "small mut" }, "Sin MIDES este mes."),
    compradas ? h("p", { class: "small mut" }, "Alas compró " + compradas + " cajas este mes.") : null,
    h("div", { class: "row", style: { gap: "8px", marginTop: "14px" } },
      h("button", { class: "btn pri", style: { flex: 1 }, onclick: () => pdfMes(mesSel, nombreMes) }, "📄 PDF"),
      h("button", { class: "btn", style: { flex: 1 }, onclick: compartir }, "📤 Compartir"))));
}

async function pdfMes(m, nombreMes) {
  const { priv, mides, compradas } = datosMes(m), totM = mides.reduce((a, f) => a + f.dadas, 0);
  await hacerPDF("Cigarros " + m + ".pdf", async doc => {
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    let y = await encabezado(doc, "CIGARROS · " + nombreMes.toUpperCase(), "Una caja por día · privados: la trae la familia · MIDES: la paga Alas");
    const n = priv.length + mides.length + 6, { fila, letra } = ajustar(n, H - y - 16);
    const col = (cols, xs, bold, color) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(letra); doc.setTextColor(...(color || [20, 20, 20]));
      cols.forEach((c, k) => doc.text(String(c), xs[k], y, k ? { align: "right" } : undefined)); y += fila; };
    const xsP = [14, 120, 145, 170, W - 14];
    doc.setFont("helvetica", "bold"); doc.setFontSize(letra + 1); doc.text("Privados", 14, y); y += fila;
    col(["Interno", "Tenía", "Trajo", "Dadas", "Saldo"], xsP, true, [110, 110, 110]);
    priv.forEach(f => { col([cortar(doc, f.i.nombre, 100), f.antes, f.trajo, f.dadas, f.saldo < 0 ? "DEBE " + (-f.saldo) : f.saldo], xsP, false, f.saldo < 0 ? [170, 40, 40] : null); });
    y += fila / 2; doc.setFont("helvetica", "bold"); doc.setFontSize(letra + 1); doc.setTextColor(20); doc.text("MIDES · las paga Alas", 14, y); y += fila;
    const xsM = [14, W - 14];
    col(["Interno", "Dadas"], xsM, true, [110, 110, 110]);
    mides.forEach(f => col([cortar(doc, f.i.nombre, 150), f.dadas], xsM));
    col(["Total que pagó Alas" + (compradas ? " (compró " + compradas + ")" : ""), totM + " cajas"], xsM, true);
    doc.setFontSize(7); doc.setTextColor(130); doc.text("Hecho con la app de Alas de Libertad · " + fd(new Date()), 14, H - 8);
  });
}

function quien(cont, admin, redibujar) {
  const todos = activos().sort(porIngreso);
  cont.append(h("div", { class: "banner" }, "Quién fuma se marca una sola vez. Los que no fuman no aparecen en el desayuno. También se puede cambiar en «Cambiar datos» de cada interno."),
    h("div", { class: "card" }, h("h3", null, "🚬 ¿Quién fuma? (" + todos.filter(i => i.fuma).length + ")"),
      h("ul", { class: "lim" }, todos.map(i => h("li", { class: "con-botones" }, avatar(i),
        h("div", { style: { flex: 1 } }, h("b", null, nombreCorto(i.nombre)), " ", h("span", { class: "tag" + (esMides(i) ? " mides" : " priv") }, esMides(i) ? "MIDES" : "Privado")),
        h("label", { class: "row", style: { alignItems: "center", gap: "6px", fontWeight: 600 } },
          h("input", { type: "checkbox", checked: !!i.fuma, disabled: !admin, style: { width: "22px", height: "22px" }, onchange: e => {
            const v = e.target.checked; hacer(v ? "Marcado como fumador" : "Ya no fuma", () => { i.fuma = v; store.guardar("internos", i); }, { internoId: i.id, detalle: i.nombre, aviso: v ? nombreCorto(i.nombre) + " fuma" : nombreCorto(i.nombre) + " no fuma" }); } }),
          "Fuma"))))));
}
