import { h, hoja, toast, confirmar, avatar, campo, nombreCorto, TOMAS, coincide } from "../ui.js";
import * as store from "../data/store.js";
import { calcular, porIngreso, hoy0, fd, iso, parse, addD, days, span, mesesDe } from "../logic/fechas.js";
import { abrirFicha } from "./mas.js";
import { lugarDe } from "../logic/cuartos.js";
import { hacerPDF, encabezado, ajustar, cortar } from "../pdf.js";
import { hacer } from "../acciones.js";

let filtro = "todos", texto = "";
/* Quién está activo y dónde está cada uno: lo decide una sola regla (data/estado.js) */
import { activos, calc, estadoDe, diaCobro, pagaEl, horaDe, txtVence, DIAS_RECETA } from "../data/estado.js";
export { activos, calc, estadoDe };

/* Los que entraron antes de usar la app nueva tienen la ficha en papel */
export const FICHAS_DESDE = "2026-12-02";
/* ---------- Ficha de ingreso enlazada al interno ---------- */
const ced = x => String(x || "").replace(/\D/g, "");
export function fichaDe(it) {
  const fs = store.lista("fichas");
  return fs.find(f => f.id === it.fichaId) || fs.find(f => f.internoId === it.id)
    || (ced(it.cedula) && fs.filter(f => ced(f.cedula) === ced(it.cedula) && (!f.internoId || f.internoId === it.id)).sort((a, b) => String(b.act).localeCompare(String(a.act)))[0]) || null;
}
/* Estadías anteriores de la misma persona (reingresos: cada vez tiene su ficha y su registro) */
export const anteriores = it => ced(it.cedula) ? store.lista("internos").filter(x => x.id !== it.id && x.estado !== "activo" && x.egreso && ced(x.cedula) === ced(it.cedula) && x.ingreso < it.ingreso).sort((a, b) => a.ingreso.localeCompare(b.ingreso)) : [];
const verFicha = it => { const f = fichaDe(it); abrirFicha(it.cedula, it.nombre, false, f && f.id); };
export function datosFicha(it) { const f = fichaDe(it); if (!f) return null; try { return JSON.parse(f.datos || "{}"); } catch (e) { return {}; } }
/* Si se corrigen nombre, cédula, ingreso o tipo en Internos, se corrigen igual en su ficha (para que no queden distintos) */
function corregirFicha(it) {
  const f = fichaDe(it); if (!f) return;
  let d = {}; try { d = JSON.parse(f.datos || "{}"); } catch (e) {}
  Object.assign(d, { nombre: it.nombre, cedula: it.cedula, fechaIngreso: it.ingreso, tipoIng: it.tipo, _interno: it.id });
  store.guardar("fichas", Object.assign({}, f, { nombre: it.nombre, cedula: it.cedula, ingreso: it.ingreso, internoId: it.id, datos: JSON.stringify(d) }));
  if (it.fichaId !== f.id) { it.fichaId = f.id; }
}

let filtroH = "";
const fechaHist = f => { const d = f.length > 10 ? new Date(f.length === 16 ? f + ":00" : f) : parse(f); return isNaN(d) ? f : d.toLocaleDateString("es-UY") + (f.length > 10 ? " " + d.toTimeString().slice(0, 5) : ""); };

const FILTROS = [["todos", "Todos"], ["Privado", "Privado"], ["MIDES", "MIDES"], ["afuera", "De salida"], ["salen", "Salen esta semana"], ["terminan", "Terminan pronto"]];

export function vistaInternos(cont, { sub }) {
  const admin = store.puede("editar");
  const lis = activos().map(i => ({ i, c: calc(i) }));
  const n = { Privado: 0, MIDES: 0 }; lis.forEach(x => n[x.i.tipo] = (n[x.i.tipo] || 0) + 1);
  cont.append(
    h("div", { class: "row wrap", style: { marginBottom: "6px" } },
      h("h1", null, "Internos"), h("span", { class: "mut" }, lis.length + " en la casa · " + n.Privado + " privados · " + n.MIDES + " MIDES"),
      h("span", { class: "spacer" }),
      admin ? h("button", { class: "btn pri", onclick: () => abrirFicha("", "", true) }, "＋ Interno nuevo") : null,
      h("button", { class: "btn no-print", onclick: elegirLista }, "📄 Lista en PDF")),
    h("div", { class: "buscar" }, h("input", { type: "text", placeholder: "Buscar por nombre, apellido o cédula", value: texto, oninput: e => { texto = e.target.value; pintarLista(); } })),
    h("div", { class: "chips" }, FILTROS.map(([k, t]) => h("button", { class: "chip" + (filtro === k ? " on" : ""), onclick: () => { filtro = k; cont.replaceChildren(); vistaInternos(cont, { sub: "" }); } }, t))),
    h("div", { id: "lista-int" }));
  pintarLista();
  if (sub) { const it = store.buscar("internos", sub); if (it) ficha(it); }

  function pintarLista() {
    const q = texto.trim();
    const hoy = hoy0();
    const vis = lis.filter(({ i, c }) => coincide(i.nombre, q, i.cedula) &&
      (filtro === "todos" || i.tipo === filtro || (filtro === "afuera" && c.afuera) || (filtro === "salen" && c.sal && days(hoy, c.sal) <= 7) || (filtro === "terminan" && c.finPronto)));
    const caja = cont.querySelector("#lista-int"); caja.replaceChildren();
    if (!vis.length) { caja.append(h("div", { class: "vacio" }, "No hay internos con ese filtro.")); return; }
    const ancho = window.matchMedia("(min-width:900px)").matches;
    if (ancho) {
      caja.append(h("div", { class: "card", style: { padding: "4px 8px", overflowX: "auto" } }, h("table", { class: "tabla" },
        h("thead", null, h("tr", null, ["", "Nombre", "Ingreso ▲", "Lleva", "Le falta", "Finalización", "Próxima salida", "Falta para salir", "Vuelve en", "Tipo"].map(t => h("th", null, t)))),
        h("tbody", null, vis.map(({ i, c }) => h("tr", { onclick: () => ficha(i) },
          h("td", null, avatar(i)), h("td", null, h("b", null, i.nombre)), h("td", { class: "num" }, fd(c.ing)), h("td", null, c.lleva), h("td", null, c.falta),
          h("td", { class: "num" }, h("span", { class: c.finPronto || c.terminado ? "amarillo" : "" }, fd(c.fin) + (c.terminado ? " · falta el alta" : ""))),
          h("td", { class: "num" }, c.sal ? h("span", { class: c.salPronto ? "amarillo" : "" }, fd(c.sal)) : "—"),
          h("td", null, h("span", { class: c.salPronto ? "amarillo" : "" }, c.salTxt)),
          h("td", null, c.vuelveEn == null ? "" : c.vuelveEn === 0 ? "Hoy" : c.vuelveEn + (c.vuelveEn === 1 ? " día" : " días")),
          h("td", null, h("span", { class: "tag " + (i.tipo === "MIDES" ? "mides" : "priv") }, i.tipo))))))));
    } else {
      caja.append(h("div", { class: "lista" }, vis.map(({ i, c }) => h("button", { class: "int", onclick: () => ficha(i) }, avatar(i),
        h("div", null, h("div", { class: "nom" }, i.nombre, " ", h("span", { class: "tag " + (i.tipo === "MIDES" ? "mides" : "priv") }, i.tipo)),
          h("div", { class: "det" }, c.terminado && i.sigueMotivo ? "Sigue: " + i.sigueMotivo : "Lleva " + c.lleva + " · le falta " + c.falta)),
        h("div", { class: "der" },
          c.afuera ? h("div", null, "🚪 vuelve " + (c.vuelveEn === 0 ? "hoy" : "en " + c.vuelveEn + " d")) :
            c.sal ? h("div", null, h("span", { class: c.salPronto ? "amarillo" : "" }, "Sale " + fd(c.sal).slice(0, 5))) : null,
          h("div", { class: "mut" }, h("span", { class: c.finPronto || c.terminado ? "amarillo" : "" }, (c.terminado ? "Falta el alta" : "Fin " + fd(c.fin)))))))));
    }
  }
}

/* ---------- Ficha del interno ---------- */
export function ficha(it, pest = "datos") {
  const admin = store.puede("editar");
  const c = calc(it);
  const cuerpo = h("div");
  const p = hoja(it.nombre, cuerpo);
  const tabs = [["datos", "Datos"], ["meds", "Medicación"], ["salidas", "Salidas"], ["historial", "Historial"]];
  const pintar = k => {
    pest = k; cuerpo.replaceChildren(
      h("div", { class: "row", style: { marginBottom: "10px" } }, admin ? h("button", { title: "Cambiar foto", style: { border: 0, background: "none", padding: 0, position: "relative" }, onclick: () => cambiarFoto(it, p) }, avatar(it), h("span", { style: { position: "absolute", right: "-4px", bottom: "-4px", fontSize: "14px" } }, "📷")) : avatar(it), h("div", null,
        h("div", null, h("span", { class: "tag " + (it.tipo === "MIDES" ? "mides" : "priv") }, it.tipo), " ", it.estado === "egresado" ? h("span", { class: "tag" }, "Egresado") : null),
        h("div", { class: "small mut" }, "C.I. " + (it.cedula || "—")))),
      h("div", { class: "pestanas" }, tabs.map(([t, n]) => h("button", { class: pest === t ? "on" : "", onclick: () => pintar(t) }, n))),
      ({ datos, meds, salidas, historial })[k]());
  };
  const datos = () => h("div", null,
    h("dl", { class: "datos" },
      h("dt", null, "Ingreso"), h("dd", null, fd(c.ing)),
      h("dt", null, "Tratamiento"), h("dd", null, mesesDe(it, store.ajustes()) + " meses" + (Number(it.mesesTrat) > 0 ? " (lo decidió el equipo)" : "")),
      ...(it.estado === "activo" ? [
        h("dt", null, c.limpio ? "En Alas" : "Lleva"), h("dd", null, c.lleva),
        ...(c.limpio ? [h("dt", null, "Limpio"), h("dd", null, c.limpio + " (desde " + fd(parse(it.limpioDesde)) + ", otra comunidad)")] : []),
        h("dt", null, "Le falta"), h("dd", null, c.falta),
        h("dt", null, "Finaliza"), h("dd", null, h("span", { class: c.finPronto || c.terminado ? "amarillo" : "" }, fd(c.fin) + (c.terminado ? " · cumplió el tiempo, falta el alta" : ""))),
        ...(c.terminado && it.sigueMotivo ? [h("dt", null, "Sigue porque"), h("dd", null, it.sigueMotivo)] : []),
        h("dt", null, "Próxima salida"), h("dd", null, c.sal ? fd(c.sal) + " (" + c.salTxt + ")" : c.salTxt),
        ...(() => { const cu = store.buscar("cuartos", it.id), l = lugarDe(cu);
          return [h("dt", null, "Duerme en"), h("dd", null, l === "tropilla" ? "Tropilla" : l === "fuera" ? "Otra chacra" : l ? "Cuarto " + l : "Sin cama"),
            ...(cu && cu.sector ? [h("dt", null, "Sector"), h("dd", null, cu.sector)] : [])]; })()]
      : [h("dt", null, "Estuvo"), h("dd", null, it.egreso ? span(c.ing, parse(it.egreso.fecha)) : "—")]),
      it.estado === "egresado" ? [h("dt", null, "Egreso"), h("dd", null, fd(parse(it.egreso.fecha)) + " · " + it.egreso.motivo + (it.egreso.nota ? " · " + it.egreso.nota : ""))] : null,
      ...deLaFicha()),
    !fichaDe(it) && admin ? h("div", { class: "banner", style: { marginTop: "10px" } }, String(it.ingreso || "") >= FICHAS_DESDE ? "Todavía no tiene ficha de ingreso guardada." : "Su ficha de ingreso está en papel (entró antes de la app).") : null,
    admin && it.estado !== "activo" ? h("div", { class: "row wrap", style: { marginTop: "16px" } },
      h("button", { class: "btn", onclick: () => verFicha(it) }, "📋 Ficha de ingreso"),
      h("span", { class: "spacer" }),
      h("button", { class: "btn chico", onclick: () => deshacerEgreso(it, p) }, "↩ Deshacer egreso (fue un error)")) : null,
    admin && it.estado === "activo" ? h("div", { class: "row wrap", style: { marginTop: "16px" } },
      h("button", { class: "btn", onclick: () => { p.cerrar(); formInterno(it); } }, "✏️ Cambiar datos"),
      h("button", { class: "btn", onclick: () => { p.cerrar(); egreso(it); } }, "Dar de egreso"),
      h("button", { class: "btn", onclick: () => verFicha(it) }, "📋 Ficha de ingreso"),
      h("span", { class: "spacer" }),
      h("button", { class: "btn peligro chico", onclick: () => borrarPorError(it, p) }, "Borrar (solo si se cargó por error)")) : null);
  const deLaFicha = () => { if (!admin) return []; const d = datosFicha(it); if (!d) return [];
    const fila = (t, v) => v ? [h("dt", null, t), h("dd", null, v)] : [];
    return [...fila("Contacto", [d.refNombre, d.refVinculo ? "(" + d.refVinculo + ")" : "", d.refTelefono].filter(Boolean).join(" ")),
      ...fila("Teléfono", d.telefono), ...fila("Prestador de salud", [d.prestador === "Otro" ? d.prestadorOtro : d.prestador, d.medico ? "· " + d.medico : ""].filter(Boolean).join(" "))];
  };
  const meds = () => {
    const dFicha = admin ? datosFicha(it) : null, deIngreso = dFicha && String(dFicha.medicacion || "").trim()
      ? h("div", { class: "banner", style: { marginBottom: "10px" } }, h("b", null, "En la ficha de ingreso dice: "), dFicha.medicacion) : null;
    if (!admin || it.estado !== "activo") return h("div", null, deIngreso, h("dl", { class: "datos" }, TOMAS.map(([k, n]) => [h("dt", null, n), h("dd", { class: "dosis" }, it.meds?.[k] || "—")])));
    const f = h("form", { onsubmit: e => { e.preventDefault();
      const viejo = Object.assign({}, it.meds || {}), antes = JSON.stringify(viejo); it.meds = {}; TOMAS.forEach(([k]) => it.meds[k] = f.elements[k].value.trim());
      const cambios = TOMAS.filter(([k]) => (viejo[k] || "") !== (it.meds[k] || "")).map(([k, n]) => n + ": " + (viejo[k] || "—") + " → " + (it.meds[k] || "—"));
      if (antes !== JSON.stringify(it.meds)) store.guardar("internos", it, { accion: "Cambió medicación", detalle: it.nombre + " · " + cambios.join(" · "), internoId: it.id });
      toast("Medicación guardada"); } },
      TOMAS.map(([k, n]) => campo(n, h("textarea", { name: k, rows: 2, style: { minHeight: "56px" } }, it.meds?.[k] || ""))),
      h("button", { class: "btn pri" }, "Guardar medicación"));
    return h("div", null, deIngreso, f, recetas(), entregas());
  };
  /* Recetas: cuándo vence cada una, para pedir la repetición a tiempo */
  const recetas = () => {
    const hoy = hoy0(), lis = (it.recetas || []).slice().sort((a, b) => String(a.vence).localeCompare(String(b.vence)));
    const repintar = () => { p.cerrar(); ficha(store.buscar("internos", it.id), "meds"); };
    return h("div", { style: { marginTop: "16px" } }, h("h3", null, "📄 Recetas"),
      lis.length ? h("ul", { class: "lim" }, lis.map(r => { const d = Math.round((parse(r.vence) - hoy) / 864e5);
        return h("li", { class: "con-botones" }, h("div", { style: { flex: 1 } }, h("b", null, r.med),
            h("div", { class: "small" }, h("span", { class: d <= DIAS_RECETA ? (d < 0 ? "rojo" : "amarillo") : "mut" }, "Vence el " + fd(parse(r.vence)) + " · " + txtVence(d))),
            r.nota ? h("div", { class: "small mut" }, r.nota) : null),
          admin ? h("button", { class: "btn chico pri", onclick: () => renovarReceta(it, r, repintar) }, "🔁 Renovada") : null,
          admin ? h("button", { class: "btn chico", onclick: () => formReceta(it, r, repintar) }, "✏️") : null); }))
        : h("p", { class: "small mut" }, "No tiene recetas anotadas."),
      admin && it.estado === "activo" ? h("button", { class: "btn", style: { marginTop: "6px" }, onclick: () => formReceta(it, null, repintar) }, "＋ Agregar receta") : null);
  };
  /* Entregas de los últimos 14 días (lo que se marcó en Medicación) */
  const entregas = () => {
    const hoy = hoy0(), dias = Array.from({ length: 14 }, (_, k) => iso(addD(hoy, -k)));
    const es = store.lista("entregas").filter(e => e.internoId === it.id && dias.includes(e.fecha));
    const toma = TOMAS.filter(([k]) => it.meds?.[k]);
    if (!toma.length) return null;
    const celda = (d, k) => { const e = es.find(x => x.fecha === d && String(x.toma).toLowerCase() === k); return e ? (e.estado === "no" ? "✖" : "✔") : "·"; };
    return h("div", { style: { marginTop: "14px" } }, h("h3", null, "Entregas de los últimos 14 días"),
      h("div", { style: { overflowX: "auto" } }, h("table", { class: "tabla small" },
        h("tr", null, h("th", null, ""), dias.slice().reverse().map(d => h("th", null, d.slice(8, 10)))),
        toma.map(([k, n]) => h("tr", null, h("td", null, n), dias.slice().reverse().map(d => h("td", { style: { textAlign: "center" } }, celda(d, k))))))),
      h("p", { class: "small mut" }, "✔ dada · ✖ no la tomó · · sin marcar"));
  };
  const salidas = () => {
    const hoy = hoy0(), r = store.ajustes();
    // si ya egresó, solo las salidas que hizo mientras estaba en la casa
    const lis = [...c.evs].filter(e => it.estado === "activo" || (it.egreso && e.d <= parse(it.egreso.fecha))).sort((a, b) => a.d - b.d);
    return h("div", null,
      c.afuera && it.estado === "activo" ? h("div", { class: "banner" }, (c.afuera.cont ? "🤝 Está de contención con " + nombreCorto(c.afuera.de) : "🚪 Está de salida") + ": vuelve el " + fd(c.afuera.v) + (c.vuelveEn === 0 ? " (hoy)" : "")) : null,
      bloqueCont(it, lis, hoy, admin, () => p.cerrar()),
      h("ul", { class: "lim" }, lis.map(e => h("li", null,
        h("b", { class: "num" }, (e.n || "") + "ª"), h("span", null, fd(e.d) + " → " + fd(e.v)),
        e.man ? h("span", { class: "tag" }, "a mano") : null,
        horaDe(it, e.d) && e.v >= hoy ? h("span", { class: "small" }, "🕒 " + horaDe(it, e.d)) : null,
        h("span", { class: "spacer" }),
        admin && it.estado === "activo" && e.v >= hoy && !(c.afuera === e) ? h("button", { class: "btn chico", title: "Hora que lo vienen a buscar", onclick: () => ponerHora(it, e.d) }, "🕒") : null,
        h("span", { class: "small mut" }, e.v < hoy ? "pasó" : e.d <= hoy ? "ahora" : "en " + days(hoy, e.d) + " d")))),
      !lis.length ? h("p", { class: "mut" }, "No tiene salidas pendientes.") : null,
      admin && it.estado === "activo" ? h("div", { class: "row wrap", style: { marginTop: "14px" } },
        c.pendSal ? h("button", { class: "btn pri", onclick: () => { marcarSalio(it, c.pendSal); p.cerrar(); } }, "✔ Ya salió") : null,
        c.afuera ? h("button", { class: "btn pri", onclick: () => { marcarVolvio(it); p.cerrar(); } }, "✔ Ya volvió") : null,
        (c.pendSal || c.sal) && !c.afuera ? h("button", { class: "btn", onclick: () => { marcarNoSalio(it, (c.pendSal || { d: c.sal }).d); p.cerrar(); } }, "No salió") : null,
        h("button", { class: "btn", onclick: () => { p.cerrar(); salidaAMano(it); } }, "📅 Poner salida a mano")) : null);
  };
  /* Historial: todo lo que pasó con esta persona, venga de donde venga (Bitácora, Médicos, Medicación, Salidas, Mensualidad, cambios) */
  const historial = () => {
    const ev = [], add = (fecha, ic, tipo, txt, sub) => { if (fecha) ev.push({ fecha: String(fecha), ic, tipo, txt, sub: sub || "" }); };
    add(it.ingreso, "➕", "estado", "Ingresó (" + (it.tipo || "") + ")");
    if (it.egreso) add(it.egreso.fecha, "➖", "estado", "Egreso: " + it.egreso.motivo, it.egreso.nota);
    if (it.destallo) { add(it.destallo.desde, "🤝", "estado", "Empezó el Destallo"); if (it.destallo.hasta) add(it.destallo.hasta, "🤝", "estado", "Terminó el Destallo", it.destallo.motivo); }
    store.lista("bitacora").filter(n => n.internoId === it.id && !n.anulado).forEach(n => add(n.fecha, n.tipo === "urgente" ? "⚠" : n.tipo === "familiar" ? "📞" : "📝", "bitacora", n.texto, n.quien));
    store.lista("turnos").filter(t => t.internoId === it.id).forEach(t => add(t.fecha + (t.hora ? "T" + t.hora : ""), "🩺", "medicos",
      "Médico" + (t.especialidad ? " · " + t.especialidad : "") + (t.lugar ? " · " + t.lugar : "") + " — " + ({ pendiente: "pendiente", fue: "fue", nofue: "no fue", cancelado: "cancelado" })[t.estado],
      t.resultado || ""));
    store.lista("entregas").filter(e => e.internoId === it.id && e.estado === "no").forEach(e => add(e.fecha + "T" + (e.hora || "12:00"), "💊", "meds", "No tomó la medicación (" + e.toma + ")", e.motivo || ""));
    const hoyIso = iso(hoy0());
    c.evs.filter(e => iso(e.d) <= hoyIso && (it.estado === "activo" || (it.egreso && e.d <= parse(it.egreso.fecha))))
      .forEach(e => add(iso(e.d), "🚪", "salidas", "Salida " + e.n + (e.man ? " (puesta a mano)" : ""), "vuelve " + fd(e.v)));
    if (it.noSalio) add(it.noSalio, "🚫", "salidas", "No salió");
    store.lista("mensualidad").filter(m => m.internoId === it.id).forEach(m => add(m.tildado, m.tipo === "MIDES" ? "🏛" : "💵", "plata", m.tipo === "MIDES" ? "MIDES: avisado (" + m.mes + ")" : "Pagó la mensualidad (" + m.mes + ")", m.por));
    store.lista("registro").filter(x => x.internoId === it.id && !/^Bitácora$|Mensualidad pagada|MIDES: avisado/.test(x.accion))
      .forEach(x => add(x.fecha, "✎", "cambios", x.accion + (x.detalle ? ": " + x.detalle : ""), x.usuario));
    ev.sort((a, b) => b.fecha.localeCompare(a.fecha));
    const FIL = [["", "Todo"], ["bitacora", "📝 Bitácora"], ["medicos", "🩺 Médicos"], ["meds", "💊 Medicación"], ["salidas", "🚪 Salidas"], ["plata", "💵 Pagos"], ["cambios", "✎ Cambios"]];
    const caja = h("div"), lista = h("div");
    const dibujar = () => { const vs = ev.filter(e => !filtroH || e.tipo === filtroH || (filtroH === "cambios" && e.tipo === "estado"));
      lista.replaceChildren(vs.length ? h("ul", { class: "lim" }, vs.slice(0, 300).map(e => h("li", { style: { alignItems: "flex-start" } },
        h("span", { style: { width: "22px" } }, e.ic),
        h("div", { style: { flex: 1 } }, h("div", null, e.txt), h("div", { class: "small mut" }, fechaHist(e.fecha) + (e.sub ? " · " + e.sub : "")))))) : h("p", { class: "mut" }, "Nada para mostrar."));
      chips.replaceChildren(...FIL.map(([k, n]) => h("button", { class: "chip" + (filtroH === k ? " on" : ""), onclick: () => { filtroH = k; dibujar(); } }, n))); };
    const chips = h("div", { class: "chips" });
    caja.append(chips, lista); dibujar(); return caja;
  };
  pintar(pest);
}

/* ---------- Formularios ---------- */
export function formInterno(it) {
  // Los internos nuevos entran SOLO por la ficha de ingreso. Esto es para corregir datos de uno que ya está.
  if (!it) { abrirFicha("", "", true); return; }
  const f = h("form", { onsubmit: e => { e.preventDefault();
    const nombre = f.elements.nombre.value.trim(); if (!nombre) return;
    const limpio = f.elements.limpio.value;
    if (limpio && limpio >= f.elements.ingreso.value) { toast("«Limpio desde» tiene que ser antes de la fecha de ingreso"); return; }
    const antes = [it.nombre, it.cedula, it.ingreso, it.tipo].join("|"), otrosAntes = [it.mesesTrat || "", it.limpioDesde || "", it.sigueMotivo || "", !!it.fuma].join("|");
    Object.assign(it, { nombre, cedula: f.elements.cedula.value.trim(), ingreso: f.elements.ingreso.value, tipo: f.elements.tipo.value, mesesTrat: f.elements.meses.value,
      limpioDesde: limpio, sigueMotivo: f.elements.sigue.value.trim(), fuma: f.elements.fuma.checked });
    const cambioFicha = antes !== [it.nombre, it.cedula, it.ingreso, it.tipo].join("|");
    if (!cambioFicha && otrosAntes === [it.mesesTrat || "", it.limpioDesde || "", it.sigueMotivo || "", !!it.fuma].join("|")) { p.cerrar(); return; }
    if (cambioFicha) corregirFicha(it);
    store.guardar("internos", it, { accion: "Cambió datos", detalle: nombre, internoId: it.id });
    toast(cambioFicha ? "Datos guardados (también en su ficha de ingreso)" : "Guardado"); p.cerrar(); } },
    h("p", { class: "small mut" }, "Lo que cambies acá se corrige también en su ficha de ingreso."),
    campo("Nombre y apellido", h("input", { type: "text", name: "nombre", value: it.nombre, required: true, autocomplete: "off" })),
    campo("Cédula", h("input", { type: "text", name: "cedula", value: it.cedula, placeholder: "1.234.567-8", autocomplete: "off" })),
    campo("Fecha de ingreso", h("input", { type: "date", name: "ingreso", value: it.ingreso, required: true })),
    campo("Tipo", h("select", { name: "tipo" }, ["Privado", "MIDES"].map(t => h("option", { selected: it.tipo === t }, t)))),
    campo("Duración del tratamiento", h("select", { name: "meses" },
      h("option", { value: "" }, "La de siempre (" + store.ajustes().mesesTratamiento + " meses)"),
      Array.from({ length: 12 }, (_, k) => h("option", { value: String(k + 1), selected: String(it.mesesTrat || "") === String(k + 1) }, (k + 1) + (k ? " meses" : " mes") + " (la decide el equipo)")))),
    h("label", { class: "row", style: { alignItems: "center", gap: "8px", margin: "10px 0", fontWeight: 600 } },
      h("input", { type: "checkbox", name: "fuma", checked: !!it.fuma, style: { width: "22px", height: "22px" } }), "🚬 Fuma (recibe una caja de cigarros por día)"),
    h("details", { open: !!(it.limpioDesde || it.sigueMotivo) }, h("summary", { class: "small" }, "Viene de otra comunidad / sigue sin el alta"),
      campo("Limpio desde (si viene de otra comunidad)", h("input", { type: "date", name: "limpio", value: it.limpioDesde || "" })),
      h("p", { class: "small mut" }, "Su tiempo de tratamiento se cuenta desde esa fecha. Las salidas y la mensualidad se siguen contando desde que entró acá."),
      campo("Por qué sigue (si ya cumplió el tiempo)", h("input", { type: "text", name: "sigue", value: it.sigueMotivo || "", placeholder: "Ej.: no terminó los 12 pasos", autocomplete: "off" }))),
    h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" } }, "Guardar"));
  const p = hoja("Cambiar datos", f);
}

/* ---------- Foto (sacar con la cámara o elegir de la galería); se achica para que no pese ---------- */
function cambiarFoto(it, ficha) {
  const leer = archivo => new Promise((ok, mal) => { const img = new Image(); img.onload = () => {
      const lado = 240, c = document.createElement("canvas"), r = Math.max(lado / img.width, lado / img.height);
      c.width = c.height = lado; const x = c.getContext("2d"); x.drawImage(img, (lado - img.width * r) / 2, (lado - img.height * r) / 2, img.width * r, img.height * r);
      ok(c.toDataURL("image/jpeg", 0.8)); }; img.onerror = mal; img.src = URL.createObjectURL(archivo); });
  const elegir = captura => { const inp = h("input", { type: "file", accept: "image/*" }); if (captura) inp.setAttribute("capture", "user");
    inp.onchange = async () => { const a = inp.files[0]; if (!a) return;
      try { it.foto = await leer(a); store.guardar("internos", it, { accion: "Cambió la foto", detalle: it.nombre, internoId: it.id }); toast("Foto guardada"); p.cerrar(); ficha.cerrar(); }
      catch (e) { toast("No se pudo leer la foto"); } };
    inp.click(); };
  const p = hoja("Foto de " + nombreCorto(it.nombre), h("div", null,
    h("button", { class: "btn pri", style: { width: "100%" }, onclick: () => elegir(true) }, "📷 Sacar foto"),
    h("button", { class: "btn", style: { width: "100%", marginTop: "8px" }, onclick: () => elegir(false) }, "🖼️ Elegir de la galería"),
    it.foto ? h("button", { class: "btn chico", style: { width: "100%", marginTop: "8px" }, onclick: () => { it.foto = ""; store.guardar("internos", it, { accion: "Quitó la foto", detalle: it.nombre, internoId: it.id }); p.cerrar(); ficha.cerrar(); } }, "Quitar foto") : null));
}

function salidaAMano(it) {
  const c = calc(it), base = c.sal || hoy0();
  const f = h("form", { onsubmit: e => { e.preventDefault();
    const s = f.elements.salio.value, v = f.elements.vuelve.value; if (!s || !v || v < s) { toast("Revisá las fechas"); return; }
    const antes = it.salio || (c.sal ? iso(c.sal) : "");
    Object.assign(it, { salio: s, vuelve: v, horaSal: f.elements.hora.value, horaDe: f.elements.hora.value ? s : "", salioConf: "" });
    if (it.cont && it.cont.d === antes) moverCont(it, s, v);
    store.guardar("internos", it, { accion: "Salida a mano", detalle: it.nombre + " " + fd(parse(s)) + " → " + fd(parse(v)) });
    toast("Salida guardada"); p.cerrar(); } },
    campo("Sale el", h("input", { type: "date", name: "salio", value: it.salio || iso(base) })),
    campo("Vuelve el", h("input", { type: "date", name: "vuelve", value: it.vuelve || iso(addD(base, 3)) })),
    campo("Hora que lo vienen a buscar (opcional)", h("input", { type: "time", name: "hora", value: horaDe(it, it.salio || iso(base)) })),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar salida"),
    it.salio ? h("button", { type: "button", class: "btn", style: { width: "100%", marginTop: "8px" }, onclick: () => {
      delete it.salio; delete it.vuelve; delete it.salioConf;
      store.guardar("internos", it, { accion: "Salida a mano quitada", detalle: it.nombre + " (vuelve a calcularse sola)", internoId: it.id });
      toast("Las salidas se calculan solas de nuevo"); p.cerrar(); } }, "↺ Volver a automático (quitar la salida a mano)") : null);
  const p = hoja("Salida de " + nombreCorto(it.nombre), f);
}

/* ---------- Contención: otro interno (con más tiempo) que acompaña a uno en su salida ----------
   it.cont = { id, nombre, d, v, cuenta, antes } en el que sale · comp.contSal = { de, nombre, d, v, conf, antes } en el que acompaña.
   Si «le cuenta como su salida», al que acompaña además se le pone esa salida a mano (corre su número de salida). */
export const contDe = it => it && it.cont && it.cont.id ? store.buscar("internos", it.cont.id) : null;
function limpiarCont(it) {
  const comp = contDe(it);
  if (comp && comp.contSal && comp.contSal.de === it.id) {
    if (it.cont.cuenta && comp.salio === comp.contSal.d) { delete comp.salio; delete comp.vuelve; delete comp.salioConf; }
    delete comp.contSal; store.guardar("internos", comp, { accion: "Ya no va de contención", detalle: comp.nombre + " (con " + it.nombre + ")" });
  }
  delete it.cont;
}
/* Salidas: se marcan a mano. Hasta tocar «Ya salió» sigue en la casa; al tocar «Ya volvió» vuelve a la casa en el momento. */
export function marcarSalio(it, e) {
  const d = iso(e.d);
  hacer("Salió", () => {
    Object.assign(it, { salio: d, vuelve: iso(e.v), salioConf: d }); delete it.volvio; delete it.volvioDe;
    if (it.noSalio === d) delete it.noSalio;
    store.guardar("internos", it);
    contSalio(it, d);
  }, { internoId: it.id, detalle: it.nombre + " vuelve el " + fd(e.v) + (horaDe(it, d) ? " (lo buscaron " + horaDe(it, d) + ")" : "") + (it.cont && it.cont.d === d ? " · con " + it.cont.nombre + " de contención" : ""),
    aviso: it.cont && it.cont.d === d ? "Anotado: salieron los dos" : "Anotado: " + nombreCorto(it.nombre) + " salió" });
}
export function marcarVolvio(it) {
  const c = calc(it), hoyI = iso(hoy0());
  if (c.afuera && c.afuera.cont) { hacer("La contención volvió", () => contAntes(store.buscar("internos", it.contSal.de), it, true), { internoId: it.id, detalle: it.nombre + " volvió el " + fd(hoy0()), aviso: "Anotado: " + nombreCorto(it.nombre) + " ya volvió" }); return; }
  hacer("Volvió", () => {
    it.volvio = hoyI; it.volvioDe = it.salio; delete it.horaSal; delete it.horaDe; store.guardar("internos", it);
    if (it.cont && it.cont.d === it.salio && !it.cont.antes) { const comp = contDe(it); if (comp) contAntes(it, comp, true); }   // la contención vuelve con él
  }, { internoId: it.id, detalle: it.nombre + " volvió el " + fd(hoy0()), aviso: "Anotado: " + nombreCorto(it.nombre) + " ya volvió" });
}
export function marcarNoSalio(it, d) {
  hacer("No salió", () => { it.noSalio = iso(d); if (horaDe(it, d) && it.horaDe) { delete it.horaSal; delete it.horaDe; } if (it.cont && it.cont.d === iso(d)) limpiarCont(it); store.guardar("internos", it); },
    { internoId: it.id, detalle: it.nombre + " " + fd(d), aviso: "Marcado: no salió" });
}
function moverCont(it, d, v) {
  const comp = contDe(it), viejo = it.cont.d; Object.assign(it.cont, { d, v });
  if (comp && comp.contSal && comp.contSal.de === it.id) {
    Object.assign(comp.contSal, { d, v, conf: false });
    if (it.cont.cuenta && comp.salio === viejo) Object.assign(comp, { salio: d, vuelve: v, salioConf: "" });
    store.guardar("internos", comp);
  }
}
function contSalio(it, d) {
  if (!it.cont || it.cont.d !== d) return; const comp = contDe(it);
  if (comp && comp.contSal && comp.contSal.de === it.id) { comp.contSal.conf = true; if (it.cont.cuenta && comp.salio === d) comp.salioConf = d; store.guardar("internos", comp, { accion: "Salió de contención", detalle: comp.nombre + " con " + it.nombre }); }
}
function contAntes(sale, comp, callado) {
  const hoyI = iso(hoy0());
  if (sale && sale.cont) { sale.cont.antes = hoyI; store.guardar("internos", sale); }
  if (comp && comp.contSal) { comp.contSal.antes = hoyI; if (sale && sale.cont && sale.cont.cuenta && comp.salio === comp.contSal.d) comp.vuelve = hoyI;
    store.guardar("internos", comp, { accion: "La contención volvió antes", detalle: comp.nombre + " volvió el " + fd(hoy0()) + (sale ? " (fue con " + sale.nombre + ")" : "") }); }
  if (!callado) toast("Anotado: la contención ya volvió");
}
/* En la ficha (pestaña Salidas): quién va de contención en su próxima salida, o con quién va él de contención */
function bloqueCont(it, lis, hoy, admin, cerrar) {
  if (it.estado !== "activo") return null;
  const prox = lis.find(e => e.v >= hoy), hoyI = iso(hoy), out = [];
  const cs = it.contSal, de = cs ? store.buscar("internos", cs.de) : null;
  if (cs && parse(cs.v) >= hoy) {
    const volvio = cs.antes && cs.antes <= hoyI;
    out.push(h("div", { class: "card", style: { borderColor: "#2b4a7a", marginBottom: "10px" } },
      h("b", null, "🤝 Va de contención con " + (de ? nombreCorto(de.nombre) : cs.nombre)), h("div", { class: "small mut" }, "Del " + fd(parse(cs.d)) + " al " + fd(parse(cs.v)) + (volvio ? " · volvió antes, el " + fd(parse(cs.antes)) : "") + (de && de.cont && de.cont.cuenta ? " · le cuenta como su salida" : " · no le cambia sus salidas")),
      admin && !volvio && cs.conf && hoy >= parse(cs.d) ? h("button", { class: "btn chico", style: { marginTop: "8px" }, onclick: () => { contAntes(de, it); cerrar(); } }, "↩ Volvió antes") : null));
  }
  if (prox) {
    const tiene = it.cont && it.cont.d === iso(prox.d), comp = tiene ? contDe(it) : null, volvio = tiene && it.cont.antes && it.cont.antes <= hoyI;
    out.push(h("div", { class: "card", style: { borderColor: tiene ? "#2b4a7a" : "var(--line)", marginBottom: "10px" } },
      h("div", { class: "row wrap" }, h("div", { style: { flex: 1 } },
        h("b", null, tiene ? "🤝 Contención: " + nombreCorto(comp ? comp.nombre : it.cont.nombre) : "🤝 Contención"),
        h("div", { class: "small mut" }, tiene ? "Va con él del " + fd(prox.d) + " al " + fd(prox.v) + (volvio ? " · volvió antes, el " + fd(parse(it.cont.antes)) : "") + (it.cont.cuenta ? " · le cuenta como su salida" : "")
          : "Nadie va de contención en la salida del " + fd(prox.d))),
        admin ? h("button", { class: "btn chico", onclick: () => { cerrar(); contencion(it, prox); } }, tiene ? "Cambiar" : "＋ Poner contención") : null,
        admin && tiene && !volvio && comp && comp.contSal && comp.contSal.conf && hoy >= prox.d ? h("button", { class: "btn chico", onclick: () => { contAntes(it, comp); cerrar(); } }, "↩ La contención volvió antes") : null)));
  }
  return out.length ? out : null;
}
export function contencion(it, e) {
  const otros = activos().filter(x => x.id !== it.id && x.id !== (it.contSal && it.contSal.de));
  const f = h("form", { onsubmit: e2 => { e2.preventDefault();
    const id = f.elements.comp.value, cuenta = f.elements.cuenta.checked, d = iso(e.d), v = iso(e.v), sale = it.salioConf === d;
    if (it.cont) limpiarCont(it);
    if (id) {
      const comp = store.buscar("internos", id);
      it.cont = { id, nombre: comp.nombre, d, v, cuenta, antes: "" };
      comp.contSal = { de: it.id, nombre: it.nombre, d, v, conf: sale, antes: "" };
      if (cuenta) Object.assign(comp, { salio: d, vuelve: v, salioConf: sale ? d : "" });
      store.guardar("internos", comp, { accion: "Va de contención", detalle: comp.nombre + " con " + it.nombre + " (" + fd(e.d) + " → " + fd(e.v) + ")" + (cuenta ? " · le cuenta como su salida" : "") });
    }
    store.guardar("internos", it, { accion: id ? "Contención en la salida" : "Quitó la contención", detalle: it.nombre + " " + fd(e.d) + (id ? ": va " + store.buscar("internos", id).nombre : "") });
    toast(id ? "Contención anotada" : "Sin contención"); p.cerrar(); } },
    h("p", { class: "small mut", style: { marginTop: 0 } }, "Salida del " + fd(e.d) + " al " + fd(e.v) + ". La contención va esos mismos días; si vuelve antes, se marca en la ficha."),
    campo("Interno que va de contención", h("select", { name: "comp" }, h("option", { value: "" }, "— Nadie —"),
      otros.map(x => h("option", { value: x.id, selected: it.cont && it.cont.id === x.id }, x.nombre + " · " + calc(x).lleva)))),
    h("label", { class: "f row small", style: { gap: "8px" } }, h("input", { type: "checkbox", name: "cuenta", checked: !!(it.cont && it.cont.cuenta) }), "Le cuenta como su propia salida (le corre la próxima)"),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const p = hoja("🤝 Contención de " + nombreCorto(it.nombre), f);
}

export function egreso(it) {
  const motivos = store.ajustes().motivosEgreso || ["Terminó tratamiento", "Se fue antes", "Estalló", "Derivado", "Otro"];
  const f = h("form", { onsubmit: async e => { e.preventDefault();
    const motivo = f.elements.motivo.value, fecha = f.elements.fecha.value, nota = f.elements.nota.value.trim();
    if (!fecha || fecha < it.ingreso) { toast("La fecha de egreso no puede ser antes del ingreso"); return; }
    if (fecha > iso(hoy0())) { toast("La fecha de egreso no puede ser en el futuro"); return; }
    it.estado = "egresado"; it.egreso = { fecha, motivo, nota };
    if (motivo === "Terminó tratamiento" && f.elements.destallo?.checked) it.destallo = { desde: fecha, nota: "", hasta: "", motivo: "" };
    store.borrar("cuartos", it.id); // libera la cama, como la app actual
    // los turnos médicos que tenía pendientes se cancelan (ya no está en la casa)
    store.lista("turnos").filter(t => t.internoId === it.id && t.estado === "pendiente").forEach(t =>
      store.guardar("turnos", Object.assign(t, { estado: "cancelado", resultado: "Egresó el " + fd(parse(fecha)) }), { accion: "Turno cancelado (egresó)", detalle: t.nombre + " · " + fd(parse(t.fecha)), internoId: it.id }));
    store.guardar("internos", it, { accion: "Egreso", detalle: it.nombre + ": " + motivo + (nota ? " · " + nota : "") });
    toast("Egreso anotado. Queda en Egresados con todo su historial."); p.cerrar(); } },
    campo("Fecha de egreso", h("input", { type: "date", name: "fecha", value: iso(hoy0()) })),
    // Si ya cumplió el tratamiento, el motivo viene puesto en «Terminó tratamiento»; si no, hay que elegirlo
    campo("Motivo", h("select", { name: "motivo", required: true, onchange: e => dest.classList.toggle("hidden", e.target.value !== "Terminó tratamiento") },
      calc(it).terminado ? null : h("option", { value: "", selected: true }, "Elegí por qué se va…"),
      motivos.map(m => h("option", { selected: calc(it).terminado && m === "Terminó tratamiento" }, m)))),
    campo("Nota (opcional)", h("textarea", { name: "nota", rows: 2 })),
    (dest = h("label", { class: "f row" + (calc(it).terminado ? "" : " hidden") }, h("input", { type: "checkbox", name: "destallo" }), "Sigue haciendo el destallo")),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Dar de egreso"));
  var dest;
  const p = hoja("Egreso de " + nombreCorto(it.nombre), f);
}

async function deshacerEgreso(it, p) {
  if (!await confirmar("Deshacer egreso", "¿" + it.nombre + " vuelve a estar en la casa como si no hubiera egresado? Los turnos médicos que se cancelaron por el egreso vuelven a quedar pendientes. La cama hay que asignársela de nuevo en Cuartos.", { si: "Sí, deshacer" })) return;
  const fecha = it.egreso && it.egreso.fecha;
  store.lista("turnos").filter(t => t.internoId === it.id && t.estado === "cancelado" && fecha && t.resultado === "Egresó el " + fd(parse(fecha))).forEach(t =>
    store.guardar("turnos", Object.assign(t, { estado: "pendiente", resultado: "" })));
  const eg = it.egreso; it.estado = "activo"; delete it.egreso; delete it.destallo;
  store.guardar("internos", it, { accion: "Egreso deshecho", detalle: it.nombre + (eg ? " (era " + eg.motivo + " del " + fd(parse(eg.fecha)) + ")" : "") });
  p.cerrar(); toast("Listo: " + nombreCorto(it.nombre) + " vuelve a estar en la casa");
}

function borrarPorError(it, p) {
  p.cerrar();
  const f = h("form", { onsubmit: e => { e.preventDefault();
    if (f.elements.nombre.value.trim().toLowerCase() !== it.nombre.trim().toLowerCase()) { toast("El nombre no coincide. No se borró."); return; }
    // que no queden cosas sueltas de alguien que no existe: libera la cama, cancela sus turnos y la ficha queda sin enlazar
    store.borrar("cuartos", it.id);
    store.lista("turnos").filter(t => t.internoId === it.id && t.estado === "pendiente").forEach(t =>
      store.guardar("turnos", Object.assign(t, { estado: "cancelado", resultado: "Interno borrado (cargado por error)" })));
    store.lista("fichas").filter(f => f.internoId === it.id).forEach(f => store.guardar("fichas", Object.assign(f, { internoId: "" })));
    store.borrar("internos", it.id, { accion: "Borrado (cargado por error)", detalle: it.nombre, internoId: it.id });
    q.cerrar(); toast("Borrado"); } },
    h("p", null, "Solo si se cargó por error. Si se fue, usá «Dar de egreso» así queda en Egresados."),
    campo("Para confirmar, escribí su nombre completo", h("input", { type: "text", name: "nombre", autocomplete: "off" })),
    h("button", { class: "btn peligro", style: { width: "100%" } }, "Borrar definitivamente"));
  const q = hoja("Borrar a " + nombreCorto(it.nombre), f);
}

/* ---------- Lista en PDF (una hoja A4), como la planilla en papel, con los del Destallo al costado ---------- */
/* Antes de armar la lista, se elige si lleva las «Próximas fechas» al costado (las de la mensualidad, sin decir nada de pagos) */
function elegirLista() {
  let con = false; try { con = localStorage.getItem("alas-v2-lista-fechas") === "1"; } catch (e) {}
  const chk = h("input", { type: "checkbox", checked: con, style: { width: "22px", height: "22px" } });
  const p = hoja("Lista de residentes en PDF", h("div", null,
    h("label", { class: "card row", style: { gap: "12px", alignItems: "center", cursor: "pointer" } }, chk,
      h("span", null, h("b", null, "Agregar «Próximas fechas»"), h("span", { class: "small mut", style: { display: "block" } }, "Al costado, debajo del Destallo: los privados que les toca de 2 días antes a 2 días después de hoy, con la fecha de cada uno. No dice nada de pagos."))),
    h("button", { class: "btn pri", style: { width: "100%", marginTop: "12px" }, onclick: () => {
      try { localStorage.setItem("alas-v2-lista-fechas", chk.checked ? "1" : "0"); } catch (e) {}
      p.cerrar(); imprimirLista(chk.checked); } }, "📄 Hacer el PDF")));
}
/** Próxima fecha del mes de cada privado (desde hoy, dentro de los próximos 31 días) */
const MARGEN_FECHAS = 2; // días antes y después de hoy
function proximasFechas() {
  const hoy = hoy0(), desde = addD(hoy, -MARGEN_FECHAS), hasta = addD(hoy, MARGEN_FECHAS), out = [];
  store.lista("internos").filter(i => i.tipo !== "MIDES" && (i.estado === "activo" || (i.destallo && !i.destallo.hasta))).forEach(i => {
    for (let k = -1; k <= 1; k++) { const m = new Date(hoy.getFullYear(), hoy.getMonth() + k, 1), d = diaCobro(i, m.getFullYear(), m.getMonth() + 1);
      if (d >= desde && d <= hasta && pagaEl(i, d)) out.push({ i, d }); }
  });
  return out.sort((a, b) => a.d - b.d || porIngreso(a.i, b.i));
}
async function imprimirLista(conFechas) {
  const lis = activos(), dest = store.lista("internos").filter(x => x.destallo && !x.destallo.hasta).sort((a, b) => a.destallo.desde.localeCompare(b.destallo.desde));
  const fechas = conFechas ? proximasFechas() : [];
  await hacerPDF("Residentes " + iso(hoy0()) + ".pdf", async doc => {
    const W = 210, H = 297, M = 12, y0 = await encabezado(doc, "RESIDENTES COMUNIDAD 1", fd(hoy0()) + " · " + lis.length + " en la casa (" + lis.filter(i => i.tipo !== "MIDES").length + " privados, " + lis.filter(i => i.tipo === "MIDES").length + " MIDES)");
    const anchoT = dest.length || conFechas ? 140 : W - 2 * M, xD = M + anchoT + 4, anchoD = W - M - xD;
    const cols = [["N°", 9], ["Nombre", anchoT - 9 - 30 - 25], ["Cédula", 30], ["Ingreso", 25]];
    const top = y0 + 2, cab = 7, { fila, letra } = ajustar(lis.length, H - M - 8 - top - cab);
    // cabecera
    doc.setFillColor(242, 140, 30); doc.rect(M, top, anchoT, cab, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(255);
    let x = M; cols.forEach(([t, w]) => { doc.text(t, x + 1.5, top + 4.8); x += w; });
    doc.setTextColor(20); doc.setFont("helvetica", "normal"); doc.setFontSize(letra);
    lis.forEach((i, n) => {
      const y = top + cab + n * fila;
      if (i.tipo === "MIDES") { doc.setFillColor(255, 242, 168); doc.rect(M, y, anchoT, fila, "F"); }
      doc.setDrawColor(170); doc.setLineWidth(0.15); doc.rect(M, y, anchoT, fila);
      const vals = [String(n + 1), i.nombre, i.cedula || "", fd(parse(i.ingreso))];
      let xx = M; cols.forEach(([, w], k) => { doc.text(cortar(doc, vals[k], w - 3), xx + 1.5, y + fila * 0.68); xx += w; });
    });
    // líneas de columnas
    let xx = M; cols.slice(0, -1).forEach(([, w]) => { xx += w; doc.line(xx, top, xx, top + cab + lis.length * fila); });
    const pie = top + cab + lis.length * fila + 5;
    doc.setFontSize(7.5); doc.setTextColor(90);
    doc.setFillColor(255, 242, 168); doc.rect(M, pie - 2.8, 4, 3.2, "F"); doc.text("MIDES", M + 5.5, pie);
    // Destallo al costado
    if (dest.length) {
      doc.setTextColor(20); doc.setFillColor(92, 58, 22); doc.rect(xD, top, anchoD, cab, "F");
      doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("DESTALLO (" + dest.length + ")", xD + 2, top + 4.8);
      doc.setTextColor(20); doc.setFont("helvetica", "normal");
      const f2 = Math.min(fila * 1.6, 11, (H - M - top - cab) / dest.length), l2 = Math.min(letra, 9, f2 * 1.2);
      dest.forEach((d, n) => {
        const y = top + cab + n * f2; doc.setDrawColor(170); doc.rect(xD, y, anchoD, f2);
        doc.setFontSize(l2); doc.text(cortar(doc, d.nombre, anchoD - 3), xD + 1.5, y + f2 * 0.45);
        doc.setFontSize(Math.max(6, l2 - 1.5)); doc.setTextColor(100); doc.text("desde " + fd(parse(d.destallo.desde)), xD + 1.5, y + f2 * 0.85); doc.setTextColor(20);
      });
    }
    // Próximas fechas (si se eligió), debajo del Destallo
    if (conFechas) {
      const f2d = dest.length ? Math.min(fila * 1.6, 11, (H - M - top - cab) / dest.length) : 0;
      const t2 = top + (dest.length ? cab + dest.length * f2d + 6 : 0), sub = 5, libre = H - M - t2 - cab - sub;
      doc.setFillColor(242, 140, 30); doc.rect(xD, t2, anchoD, cab, "F");
      doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("PRÓXIMAS FECHAS", xD + 2, t2 + 4.8);
      doc.setTextColor(60); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
      doc.text("Del " + fd(addD(hoy0(), -MARGEN_FECHAS)).slice(0, 5) + " al " + fd(addD(hoy0(), MARGEN_FECHAS)).slice(0, 5), xD + 1.5, t2 + cab + 3.6);
      doc.setTextColor(20);
      if (!fechas.length) { doc.setFontSize(8); doc.setTextColor(100); doc.text("Nadie en estos días.", xD + 1.5, t2 + cab + sub + 5); doc.setTextColor(20); }
      const f3 = Math.min(7, libre / Math.max(fechas.length, 1)), l3 = Math.max(6, Math.min(8.5, f3 * 1.3));
      fechas.forEach(({ i, d }, n) => {
        const y = t2 + cab + sub + n * f3; doc.setDrawColor(170); doc.setLineWidth(0.15); doc.rect(xD, y, anchoD, f3);
        doc.setFontSize(l3); doc.setFont("helvetica", "bold"); doc.text(fd(d).slice(0, 5), xD + 1.5, y + f3 * 0.68);
        doc.setFont("helvetica", "normal"); doc.text(cortar(doc, i.nombre, anchoD - 14), xD + 12, y + f3 * 0.68);
      });
    }
  });
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------- Hora de salida: a qué hora lo vienen a buscar (vale solo para esa salida) ---------- */
export function ponerHora(it, d) {
  const f = iso(d instanceof Date ? d : parse(d));
  const inp = h("input", { type: "time", name: "hora", value: horaDe(it, f) });
  const guardarHora = valor => { hacer(valor ? "Hora de salida" : "Hora de salida quitada", () => {
      if (valor) Object.assign(it, { horaSal: valor, horaDe: f }); else { delete it.horaSal; delete it.horaDe; }
      store.guardar("internos", it); }, { internoId: it.id, detalle: it.nombre + " · " + fd(parse(f)) + (valor ? " a las " + valor : ""), aviso: valor ? "Hora guardada" : "Hora quitada" });
    p.cerrar(); };
  const p = hoja("🕒 " + nombreCorto(it.nombre) + " · sale el " + fd(parse(f)).slice(0, 5), h("div", null,
    campo("Hora que lo vienen a buscar", inp),
    h("button", { class: "btn pri", style: { width: "100%" }, onclick: () => guardarHora(inp.value) }, "Guardar hora"),
    horaDe(it, f) ? h("button", { class: "btn", style: { width: "100%", marginTop: "8px" }, onclick: () => guardarHora("") }, "Quitar la hora") : null));
}

/* ---------- Recetas ---------- */
function formReceta(it, r, listo) {
  const nueva = !r, hoy = hoy0(), mes = iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()));
  const meds = [...new Set(TOMAS.map(([k]) => String(it.meds?.[k] || "").trim()).filter(Boolean).join("\n").split(/\n|,|\+/).map(x => x.trim()).filter(x => x.length > 2))];
  const f = h("form", { onsubmit: e => { e.preventDefault();
    const med = f.elements.med.value.trim(), vence = f.elements.vence.value; if (!med || !vence) { toast("Poné el remedio y cuándo vence"); return; }
    const o = { id: r ? r.id : store.nuevoId("rc"), med, vence, nota: f.elements.nota.value.trim() };
    hacer(nueva ? "Receta agregada" : "Receta corregida", () => {
      it.recetas = (it.recetas || []).filter(x => x.id !== o.id).concat(o); store.guardar("internos", it); },
      { internoId: it.id, detalle: it.nombre + " · " + med + " · vence " + fd(parse(vence)), aviso: "Receta guardada" });
    p.cerrar(); listo && listo(); } },
    campo("Remedio", h("input", { type: "text", name: "med", value: r ? r.med : "", list: "meds-" + it.id, placeholder: "Ej.: Quetiapina 25 mg", autocomplete: "off", required: true })),
    h("datalist", { id: "meds-" + it.id }, meds.map(m => h("option", { value: m }))),
    campo("Vence el", h("input", { type: "date", name: "vence", value: r ? r.vence : mes, required: true })),
    campo("Nota (opcional)", h("input", { type: "text", name: "nota", value: r ? r.nota || "" : "", placeholder: "Ej.: la hace el psiquiatra de ASSE", autocomplete: "off" })),
    h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" } }, "Guardar receta"),
    r ? h("button", { type: "button", class: "btn peligro chico", style: { width: "100%", marginTop: "8px" }, onclick: () => {
      hacer("Receta quitada", () => { it.recetas = (it.recetas || []).filter(x => x.id !== r.id); store.guardar("internos", it); }, { internoId: it.id, detalle: it.nombre + " · " + r.med, aviso: "Receta quitada" });
      p.cerrar(); listo && listo(); } }, "Quitar esta receta") : null);
  const p = hoja(nueva ? "Nueva receta · " + nombreCorto(it.nombre) : "Receta · " + nombreCorto(it.nombre), f);
}
function renovarReceta(it, r, listo) {
  const base = parse(r.vence) > hoy0() ? parse(r.vence) : hoy0(), sig = iso(new Date(base.getFullYear(), base.getMonth() + 1, base.getDate()));
  const inp = h("input", { type: "date", value: sig });
  const p = hoja("🔁 Receta renovada", h("div", null,
    h("p", null, h("b", null, r.med), " · " + nombreCorto(it.nombre)),
    campo("La nueva vence el", inp),
    h("button", { class: "btn pri", style: { width: "100%" }, onclick: () => { if (!inp.value) return;
      hacer("Receta renovada", () => { r.vence = inp.value; store.guardar("internos", it); }, { internoId: it.id, detalle: it.nombre + " · " + r.med + " · ahora vence " + fd(parse(inp.value)), aviso: "Receta renovada" });
      p.cerrar(); listo && listo(); } }, "Guardar")));
}
