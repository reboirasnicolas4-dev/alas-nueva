import { h, hoja, toast, confirmar, avatar, campo, nombreCorto, fechaLarga } from "../ui.js";
import * as store from "../data/store.js";
import { fd, parse, porIngreso, iso, hoy0 } from "../logic/fechas.js";
import { ficha } from "./internos.js";
const salir = () => window.__alas.salir(), VERSION = () => window.__alas.VERSION; // sin importar app.js (evita que la app arranque dos veces)
import { mensualidad, planilla } from "./mensual.js";
import { vistaSeguridad } from "../bloqueo.js";
import { vistaAvisos } from "../avisos.js";
import { vistaGuardia } from "./guardia.js";
import { vistaCigarros } from "./cigarros.js";

const SECCIONES = [
  ["guardia", "📋", "Pase de guardia", "Lo que pasó en la semana y lo que viene"],
  ["cigarros", "🚬", "Cigarros", "La caja de cada día, lo que trae la familia y el mes"],
  ["ficha", "📋", "Fichas de ingreso", "Fichas guardadas y sin terminar, para ver, corregir o imprimir", "editar"],
  ["mensualidad", "📅", "Mensualidad", "Privados: quién pagó · MIDES: quién cumple fecha", "editar"],
  ["egresados", "🎓", "Egresados", "Los que ya se fueron, con su historial"],
  ["destallo", "🤝", "Destallo", "Los que están haciendo el destallo"],
  ["registro", "🕘", "Registro", "Quién cambió qué y cuándo", "editar"],
  ["papelera", "🗑", "Papelera", "Lo que se borró: se puede recuperar", "editar"],
  ["ajustes", "⚙", "Ajustes", "Tratamiento, salidas, fechas especiales, motivos", "editar"],
  ["usuarios", "👤", "Usuarios", "Pedidos de usuario, roles y permisos", "dueno"],
  ["avisos", "🔔", "Avisos al celular", "Salidas, médicos, urgentes y resumen"],
  ["seguridad", "🔒", "PIN y huella", "Abrir la app en este aparato sin contraseña"],
  ["apariencia", "🌓", "Apariencia", "Clara, oscura o como el celular"]
];

export function vistaMas(cont, { sub, ir }) {
  const s = SECCIONES.find(x => x[0] === sub);
  if (sub === "ficha") { abrirFicha(); return; }
  if (s) { cont.append(h("button", { class: "btn chico", style: { marginBottom: "12px" }, onclick: () => ir("mas") }, "‹ Más")); ({ guardia: vistaGuardia, cigarros: vistaCigarros, egresados, destallo, registro, papelera, ajustes, usuarios, apariencia, mensualidad, planilla, avisos: vistaAvisos, seguridad: c => vistaSeguridad(c, store.usuario().nombre) })[s[0]](cont); return; }
  cont.append(h("h1", { style: { marginBottom: "12px" } }, "Más"),
    h("div", { class: "atajos solo-movil" }, [["medicos", "🩺", "Médicos", "Turnos y viáticos"], ["despensa", "🥫", "Despensa", "Pedido del sábado"], ["bitacora", "📖", "Bitácora", "Cómo le va a cada uno"]].map(([id, ic, n, d]) =>
      h("button", { onclick: () => ir(id) }, h("i", null, ic), h("b", null, n), h("small", null, d)))),
    h("div", { class: "lista" }, SECCIONES.filter(x => !x[4] || (x[4] === "dueno" ? store.esDueno() : store.puede(x[4]))).map(([id, ic, n, d]) =>
      h("button", { class: "int", onclick: () => id === "ficha" ? abrirFicha() : ir("mas", id) }, h("div", { class: "av", style: { background: "var(--card2)", color: "var(--ink)" } }, ic),
        h("div", null, h("div", { class: "nom" }, n), h("div", { class: "det" }, d)), h("span", { class: "der mut" }, "›")))),
    h("div", { class: "card", style: { marginTop: "16px" } },
      h("button", { class: "btn", style: { marginBottom: "10px" }, onclick: async () => {
        const url = "https://alas-v2-bb7f0.web.app/", txt = "App de Alas de Libertad (nueva). Abrila en Chrome e instalala: " + url;
        try { if (navigator.share) { await navigator.share({ title: "Alas Nueva", text: txt, url }); return; } } catch (e) { if (e.name === "AbortError") return; }
        try { await navigator.clipboard.writeText(txt); toast("Link copiado: pegalo en WhatsApp"); } catch (e) { toast(url); } } }, "📤 Compartir la app con el equipo"),
      h("p", { class: "small mut", style: { marginTop: 0 } }, (store.enModo() === "prueba" ? "Modo prueba · los datos son inventados" : "Conectada a la base nueva (Alas v2)") + " · versión " + VERSION() + " · " + store.usuario().nombre),
      h("div", { class: "row wrap" },
        store.enModo() === "prueba" ? h("button", { class: "btn", onclick: async () => { if (await confirmar("Volver a empezar", "Se borran los cambios de prueba y vuelven los datos inventados del principio.", { si: "Volver a empezar" })) { store.reiniciarPrueba(); toast("Datos de prueba reiniciados"); } } }, "↺ Reiniciar datos de prueba") : null,
        h("button", { class: "btn", onclick: salir }, "Salir"))));
}

let fMot = "", fTipo = "";
function egresados(cont) {
  const eg = store.lista("internos").filter(x => x.estado === "egresado").sort((a, b) => b.egreso.fecha.localeCompare(a.egreso.fecha));
  const motivos = [...new Set(eg.map(x => x.egreso.motivo))];
  const pintar = () => {
    lista.replaceChildren(...eg.filter(x => (!fMot || x.egreso.motivo === fMot) && (!fTipo || x.tipo === fTipo)).map(x =>
      h("button", { class: "int", onclick: () => ficha(x) }, avatar(x), h("div", null, h("div", { class: "nom" }, x.nombre), h("div", { class: "det" }, x.egreso.motivo + (x.egreso.nota ? " · " + x.egreso.nota : ""))),
        h("div", { class: "der" }, fd(parse(x.egreso.fecha)), h("div", { class: "mut" }, x.tipo)))));
    if (!lista.children.length) lista.append(h("div", { class: "vacio" }, "No hay egresados con ese filtro."));
  };
  const lista = h("div", { class: "lista" });
  cont.append(h("h1", null, "Egresados"),
    h("div", { class: "row wrap", style: { margin: "10px 0" } },
      h("select", { style: { width: "auto" }, onchange: e => { fMot = e.target.value; pintar(); } }, h("option", { value: "" }, "Todos los motivos"), motivos.map(m => h("option", { selected: fMot === m }, m))),
      h("select", { style: { width: "auto" }, onchange: e => { fTipo = e.target.value; pintar(); } }, h("option", { value: "" }, "Todos los tipos"), ["Privado", "MIDES"].map(m => h("option", { selected: fTipo === m }, m)))),
    lista);
  pintar();
}

function destallo(cont) {
  const ds = store.lista("internos").filter(x => x.destallo).sort((a, b) => (a.destallo.hasta ? 1 : 0) - (b.destallo.hasta ? 1 : 0) || a.destallo.desde.localeCompare(b.destallo.desde));
  const admin = store.puede("editar");
  cont.append(h("h1", null, "Destallo"), h("p", { class: "mut" }, "Etapa 4 opcional: 3 meses más como parte del equipo."),
    ds.length ? h("div", { class: "lista" }, ds.map(x => h("div", { class: "int", style: { cursor: admin ? "pointer" : "default" }, onclick: admin ? () => editar(x) : null }, avatar(x),
      h("div", null, h("div", { class: "nom" }, x.nombre), h("div", { class: "det" }, "Desde el " + fd(parse(x.destallo.desde)) + (x.destallo.hasta ? " · terminó el " + fd(parse(x.destallo.hasta)) + " (" + x.destallo.motivo + ")" : "") + (x.destallo.nota ? " · " + x.destallo.nota : "")),
        String(x.cedula || "").replace(/\D/g, "") ? null : h("div", { class: "det", style: { color: "#b45309" } }, "Sin cédula")),
      admin ? h("span", { class: "der mut", style: { fontSize: "20px" } }, "›") : null))) : h("div", { class: "vacio" }, "Nadie está haciendo el destallo."),
    admin && ds.length ? h("p", { class: "mut", style: { marginTop: "10px" } }, "Tocá a una persona para corregir sus datos, darla de baja o quitarla.") : null);
  function editar(x) {
    const d = x.destallo, f = h("form", { onsubmit: e => { e.preventDefault();
        const nom = f.elements.nombre.value.trim(); if (!nom) return toast("Falta el nombre");
        x.nombre = nom; x.cedula = f.elements.cedula.value.trim();
        x.destallo = Object.assign({}, d, { desde: f.elements.desde.value || d.desde, nota: f.elements.nota.value.trim() });
        store.guardar("internos", x, { accion: "Corrigió datos del destallo", detalle: x.nombre }); p.cerrar(); toast("Guardado"); } },
      campo("Nombre", h("input", { type: "text", name: "nombre", value: x.nombre || "" })),
      campo("Cédula", h("input", { type: "text", name: "cedula", inputmode: "numeric", placeholder: "Ej: 4.567.890-1", value: x.cedula || "" })),
      campo("En el destallo desde", h("input", { type: "date", name: "desde", value: d.desde || "" })),
      campo("Qué hace / nota", h("input", { type: "text", name: "nota", value: d.nota || "" })),
      h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar cambios"),
      h("div", { class: "row", style: { marginTop: "14px", gap: "8px" } },
        d.hasta
          ? h("button", { type: "button", class: "btn", style: { flex: 1 }, onclick: () => { x.destallo = Object.assign({}, d, { hasta: "", motivo: "", notaSalida: "" }); store.guardar("internos", x, { accion: "Volvió al destallo", detalle: x.nombre }); p.cerrar(); toast("Volvió al Destallo"); } }, "Volver al Destallo")
          : h("button", { type: "button", class: "btn", style: { flex: 1 }, onclick: () => { p.cerrar(); baja(x); } }, "Dar de baja"),
        h("button", { type: "button", class: "btn peligro", style: { flex: 1 }, onclick: async () => {
          if (!(await confirmar("¿Quitar a " + nombreCorto(x.nombre) + " del Destallo?", "Usalo solo si se cargó por error. Sigue en Egresados, pero ya no aparece en el Destallo.", { si: "Sí, quitar", peligro: true }))) return;
          delete x.destallo; store.guardar("internos", x, { accion: "Quitado del destallo", detalle: x.nombre + " (cargado por error)" }); p.cerrar(); toast("Quitado del Destallo"); } }, "Quitar")));
    const p = hoja(nombreCorto(x.nombre), f);
  }
  function baja(x) {
    const f = h("form", { onsubmit: e => { e.preventDefault(); x.destallo = Object.assign({}, x.destallo, { hasta: f.elements.fecha.value, motivo: f.elements.motivo.value, notaSalida: f.elements.nota.value.trim() });
      store.guardar("internos", x, { accion: "Baja del destallo", detalle: x.nombre + ": " + x.destallo.motivo }); p.cerrar(); toast("Anotado"); } },
      campo("Fecha", h("input", { type: "date", name: "fecha", value: iso(hoy0()) })),
      campo("Motivo", h("select", { name: "motivo" }, ["Terminó el destallo", "Se fue antes", "Otro"].map(m => h("option", null, m)))),
      campo("Nota", h("input", { type: "text", name: "nota" })), h("button", { class: "btn pri", style: { width: "100%" } }, "Dar de baja"));
    const p = hoja("Baja del destallo: " + nombreCorto(x.nombre), f);
  }
}

/* Registro: lo que pasó, agrupado por día, fácil de leer en el celular */
const GRUPOS_REG = [
  ["todo", "Todo", null],
  ["salidas", "🚪 Salidas", /sali|volvi|contenci/i],
  ["meds", "💊 Medicación", /medicaci|dada|tom[oó]|marca/i],
  ["ingresos", "👥 Ingresos y egresos", /ingres|egres|ficha|interno|destallo|borrad|papelera/i],
  ["cuartos", "🛏 Cuartos", /cuarto|sector|rot[oó]|tropilla|cama/i],
  ["medicos", "🩺 Médicos", /turno|m[eé]dic|vi[aá]tico/i],
  ["otros", "Otros", null]];
const iconoReg = a => /deshizo/i.test(a) ? "↶" : /sali|volvi|contenci/i.test(a) ? "🚪" : /medicaci|dada|tom[oó]|marca/i.test(a) ? "💊" : /egres|baja/i.test(a) ? "➖" : /ingres|interno|ficha/i.test(a) ? "➕"
  : /cuarto|sector|rot[oó]|tropilla|cama/i.test(a) ? "🛏" : /turno|m[eé]dic|vi[aá]tico/i.test(a) ? "🩺" : /mensualidad|pag/i.test(a) ? "💵" : /bit[aá]cora|nota|tarea/i.test(a) ? "📝" : /despensa/i.test(a) ? "🥫" : /usuario|rol|permiso/i.test(a) ? "👤" : "•";
function registro(cont) {
  const rs = store.lista("registro"); let q = "", grupo = "todo", cuantos = 80;
  const enGrupo = r => { if (grupo === "todo") return true; const g = GRUPOS_REG.find(x => x[0] === grupo);
    if (g[2]) return g[2].test(r.accion); return !GRUPOS_REG.some(x => x[2] && x[2].test(r.accion)); };
  const caja = h("div");
  const chips = h("div", { class: "chips" }, GRUPOS_REG.map(([k, n]) => h("button", { class: "chip" + (k === grupo ? " on" : ""), onclick: e => { grupo = k; cuantos = 80; chips.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === e.currentTarget)); pintar(); } }, n)));
  const diaDe = f => { const d = new Date(f), x = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = Math.round((hoy0() - x) / 864e5);
    return n === 0 ? "Hoy" : n === 1 ? "Ayer" : fechaLarga(x); };
  const pintar = () => {
    const lis = rs.filter(r => enGrupo(r) && (!q || (r.accion + " " + r.detalle + " " + r.usuario).toLowerCase().includes(q)));
    if (!lis.length) { caja.replaceChildren(h("p", { class: "mut", style: { textAlign: "center", marginTop: "24px" } }, rs.length ? "No hay nada con eso." : "Todavía no hay cambios.")); return; }
    const out = []; let dia = "";
    lis.slice(0, cuantos).forEach(r => {
      const d = diaDe(r.fecha); if (d !== dia) { dia = d; out.push(h("div", { class: "reg-dia" }, d)); }
      const it = r.internoId && store.buscar("internos", r.internoId);
      out.push(h(it ? "button" : "div", { class: "reg", onclick: it ? () => ficha(it) : null },
        h("span", { class: "reg-ic" }, iconoReg(r.accion)),
        h("span", { class: "reg-tx" }, h("b", null, r.accion), r.detalle ? h("span", { class: "reg-det" }, r.detalle) : null,
          h("span", { class: "reg-meta" }, new Date(r.fecha).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" }) + " · " + (r.usuario || "")))));
    });
    if (lis.length > cuantos) out.push(h("button", { class: "btn", style: { width: "100%", marginTop: "10px" }, onclick: () => { cuantos += 120; pintar(); } }, "Ver más (" + (lis.length - cuantos) + ")"));
    caja.replaceChildren(...out);
  };
  cont.append(h("h1", null, "Registro"), h("p", { class: "small mut", style: { margin: "2px 0 0" } }, "Todo lo que se hizo en la app: qué, quién y cuándo. Tocá uno para ver a esa persona."),
    h("div", { class: "buscar" }, h("input", { type: "search", placeholder: "Buscar (nombre, qué pasó, quién)", oninput: e => { q = e.target.value.toLowerCase().trim(); cuantos = 80; pintar(); } })),
    chips, caja);
  pintar();
}

function ajustes(cont) {
  const a = JSON.parse(JSON.stringify(store.ajustes()));
  a.motivosEgreso = a.motivosEgreso || ["Terminó tratamiento", "Se fue antes", "Estalló", "Derivado", "Otro"];
  const num = (k, t, min, max) => campo(t, h("input", { type: "number", min, max, value: a[k], oninput: e => { a[k] = Number(e.target.value); } }));
  const exc = h("div");
  const pintarExc = () => exc.replaceChildren(...a.excepciones.map((x, n) => h("div", { class: "card row wrap", style: { padding: "10px" } },
    h("span", null, h("b", null, `${x.desde}–${x.hasta}/${String(x.mes).padStart(2, "0")}/${x.anio}`), " → ", x.dia ? "salen el " + x.dia : "no salen", x.nota ? h("span", { class: "mut" }, " · " + x.nota) : ""),
    h("span", { class: "spacer" }), h("button", { class: "btn chico peligro", onclick: () => { a.excepciones.splice(n, 1); pintarExc(); } }, "Quitar"))),
    h("button", { class: "btn chico", onclick: nuevaExc }, "＋ Agregar fecha especial"));
  function nuevaExc() {
    const f = h("form", { onsubmit: e => { e.preventDefault(); const v = k => Number(f.elements[k].value);
      a.excepciones.push({ anio: v("anio"), mes: v("mes"), desde: v("desde"), hasta: v("hasta"), dia: v("dia"), nota: f.elements.nota.value.trim() }); p.cerrar(); pintarExc(); } },
      h("p", { class: "small mut" }, "Las salidas que caen entre esos días se pasan al día que pongas. Con 0, ese período no salen."),
      h("div", { class: "row" }, campo("Año", h("input", { type: "number", name: "anio", value: new Date().getFullYear() })), campo("Mes (1 a 12)", h("input", { type: "number", name: "mes", min: 1, max: 12, value: new Date().getMonth() + 1 }))),
      h("div", { class: "row" }, campo("Desde el día", h("input", { type: "number", name: "desde", min: 1, max: 31 })), campo("Hasta el día", h("input", { type: "number", name: "hasta", min: 1, max: 31 })), campo("Salen el día", h("input", { type: "number", name: "dia", min: 0, max: 31, value: 0 }))),
      campo("Nota", h("input", { type: "text", name: "nota", placeholder: "Ej.: Fiestas" })), h("button", { class: "btn pri", style: { width: "100%" } }, "Agregar"));
    const p = hoja("Fecha especial de salidas", f);
  }
  pintarExc();
  cont.append(h("h1", null, "Ajustes"), h("p", { class: "mut" }, "Cambiar esto recalcula todas las fechas al instante. Queda anotado en Registro."),
    h("div", { class: "card" }, h("h3", null, "Tratamiento y salidas"),
      h("div", { class: "grid", style: { gap: "0 12px" } }, num("mesesTratamiento", "Duración del tratamiento (meses)", 1, 24), num("mesesPrimeraSalida", "Primera salida a los (meses)", 1, 12),
        num("salidasCortas", "Cuántas salidas cortas", 0, 10), num("diasSalidaCorta", "Salida corta: vuelve a los (días)", 1, 14), num("diasSalidaLarga", "Salida larga: vuelve a los (días)", 1, 21),
        num("avisoFinDias", "Amarillo en finalización (días antes)", 0, 60), num("avisoSalidaDias", "Amarillo en próxima salida (días antes)", 0, 30))),
    h("div", { class: "card" }, h("h3", null, "Fechas especiales de salidas"), exc),
    h("div", { class: "card" }, h("h3", null, "Cuartos"), (() => { const cu = a.cuartos = Object.assign({ camasTropilla: 14, camas: { "0": 4, "1": 6, "2": 6, "3": 4, "4": 6 }, mesesCuarto3: 6, sectores: ["Cocina", "Huerta", "Almox", "Panadería", "Animales"], manuales: ["3"] }, a.cuartos || {});
      return h("div", { class: "grid", style: { gap: "0 12px" } },
        campo("Camas en Tropilla", h("input", { type: "number", min: 0, value: cu.camasTropilla, oninput: e => { cu.camasTropilla = Number(e.target.value); } })),
        Object.keys(cu.camas).map(k => campo("Camas en cuarto " + k, h("input", { type: "number", min: 0, value: cu.camas[k], oninput: e => { cu.camas[k] = Number(e.target.value); } }))),
        campo("Cuarto 3: meses recomendados", h("input", { type: "number", min: 0, value: cu.mesesCuarto3, oninput: e => { cu.mesesCuarto3 = Number(e.target.value); } })),
        campo("Sectores (separados por coma)", h("input", { type: "text", value: cu.sectores.join(", "), oninput: e => { cu.sectores = e.target.value.split(",").map(x => x.trim()).filter(Boolean); } }))); })()),
    h("div", { class: "card" }, h("h3", null, "Motivos de egreso"), campo("Uno por línea", h("textarea", { oninput: e => { a.motivosEgreso = e.target.value.split("\n").map(x => x.trim()).filter(Boolean); } }, a.motivosEgreso.join("\n")))),
    h("button", { class: "btn pri", onclick: () => { store.guardarAjustes(a); toast("Ajustes guardados"); } }, "Guardar ajustes"));
}

function usuarios(cont) {
  const us = store.lista("usuarios"), prueba = store.enModo() === "prueba";
  const pend = us.filter(u => u.rol === "Pendiente"), resto = us.filter(u => u.rol !== "Pendiente").sort((a, b) => (a.rol === "Dueño" ? -1 : 0) - (b.rol === "Dueño" ? -1 : 0) || String(a.nombre).localeCompare(b.nombre, "es"));
  const fila = (u, extra) => h("div", { class: "int", style: { cursor: "default", flexWrap: "wrap" } }, avatar(u), h("div", null, h("div", { class: "nom" }, u.nombre), h("div", { class: "det" }, u.email)), h("span", { class: "spacer" }), extra);
  const aprobar = (u, rol) => { u.rol = rol; store.guardar("usuarios", u, { accion: "Aprobó usuario", detalle: u.nombre + " como " + rol }); toast(u.nombre + " ya puede entrar como " + rol); };
  const rechazar = async u => { if (await confirmar("Rechazar a " + u.nombre, "No va a poder entrar. Si se equivocó, puede pedir usuario de nuevo.", { si: "Rechazar", peligro: true })) store.borrar("usuarios", u.id, { accion: "Rechazó usuario", detalle: u.nombre }); };
  cont.append(h("h1", null, "Usuarios"),
    h("p", { class: "mut" }, prueba ? "En modo prueba los usuarios son inventados." : "Cada persona crea su usuario desde la pantalla de entrar, y vos lo aprobás acá."),
    pend.length ? h("div", { class: "card" }, h("h3", null, "👤 Piden usuario (" + pend.length + ")"),
      h("div", { class: "lista", style: { marginTop: "8px" } }, pend.map(u => fila(u, h("div", { class: "row wrap" },
        h("button", { class: "btn chico", onclick: () => rechazar(u) }, "Rechazar"),
        h("button", { class: "btn chico", onclick: () => aprobar(u, "Usuario") }, "Aprobar: solo mira"),
        h("button", { class: "btn chico pri", onclick: () => aprobar(u, "Admin") }, "Aprobar: Admin")))))) : null,
    h("div", { class: "lista" }, resto.map(u => fila(u, h("div", { class: "row wrap" },
      u.rol !== "Dueño" && u.rol !== "Admin" ? h("label", { class: "row small", title: "Puede sacar cosas de la Despensa aunque no sea Admin" },
        h("input", { type: "checkbox", checked: (u.permisos || []).includes("sacar"), onchange: e => { u.permisos = e.target.checked ? ["sacar"] : []; store.guardar("usuarios", u, { accion: "Cambió permisos", detalle: u.nombre + (e.target.checked ? ": puede sacar de la Despensa" : ": sin permisos especiales") }); } }), "Saca de Despensa") : null,
      h("select", { style: { width: "auto" }, disabled: u.rol === "Dueño", onchange: e => { u.rol = e.target.value; store.guardar("usuarios", u, { accion: "Cambió rol", detalle: u.nombre + " → " + u.rol }); toast("Rol cambiado"); } },
        (u.rol === "Dueño" ? ["Dueño"] : ["Admin", "Usuario"]).map(r => h("option", { selected: u.rol === r }, r))),
      u.rol !== "Dueño" ? h("button", { class: "btn chico peligro", title: "Quitar el acceso", onclick: () => rechazar(u) }, "Quitar") : null)))));
}

function apariencia(cont) {
  let t = ""; try { t = localStorage.getItem("alas-v2-tema") || ""; } catch (e) {}
  cont.append(h("h1", null, "Apariencia"), h("div", { class: "chips" }, [["", "Como el celular"], ["claro", "Clara"], ["oscuro", "Oscura"]].map(([k, n]) =>
    h("button", { class: "chip" + (t === k ? " on" : ""), onclick: () => { try { k ? localStorage.setItem("alas-v2-tema", k) : localStorage.removeItem("alas-v2-tema"); } catch (e) {} if (k) document.documentElement.dataset.tema = k; else delete document.documentElement.dataset.tema; cont.replaceChildren(); apariencia(cont); } }, n))));
}

/** Abre la ficha de ingreso oficial (la misma de siempre, guardando en la base nueva).
 *  abrirFicha()               → inicio de la ficha (fichas guardadas y sin terminar)
 *  abrirFicha(ced, nom)       → la ficha de ese interno (o una nueva con nombre y cédula puestos)
 *  abrirFicha("", "", true)   → ficha nueva en blanco: al guardarla se crea el interno */
export function abrirFicha(ced, nom, nueva, fid) {
  try {
    sessionStorage.setItem("alas2-ficha-modo", store.enModo());
    sessionStorage.setItem("alas2-ficha-desde", location.hash || "");
    if (nueva) sessionStorage.setItem("alas2-ficha-abrir", JSON.stringify({ nueva: true }));
    else if (ced || nom || fid) sessionStorage.setItem("alas2-ficha-abrir", JSON.stringify({ ced: ced || "", nom: nom || "", fid: fid || "" }));
    if (store.enModo() === "prueba") sessionStorage.setItem("alas-v2-modo", "prueba");
  } catch (e) {}
  abrirCapaFicha();
}
/* La ficha se abre ADENTRO de la app (una capa encima), sin recargar: comparte los datos y el usuario,
   anda sin señal y al guardar el interno aparece al instante. La ficha oficial es la misma de siempre. */
function abrirCapaFicha() {
  if (document.getElementById("capa-ficha")) return;
  window.__alas = Object.assign(window.__alas || {}, { store, cerrarFicha });
  const capa = h("div", { id: "capa-ficha" }, h("iframe", { src: "ficha/?v=" + ((window.__alas && window.__alas.VERSION) || ""), title: "Ficha de ingreso" }));
  document.body.append(capa); document.body.classList.add("con-ficha");
  try { history.pushState({ ficha: 1 }, ""); } catch (e) {}
}
function cerrarFicha(destino) {
  const capa = document.getElementById("capa-ficha"); if (!capa) return;
  capa.remove(); document.body.classList.remove("con-ficha");
  if (history.state && history.state.ficha) { try { history.replaceState(null, ""); } catch (e) {} }
  if (destino && destino !== location.hash) location.hash = destino; else document.dispatchEvent(new Event("hoja-cerrada"));
}
window.addEventListener("popstate", () => { if (document.getElementById("capa-ficha")) cerrarFicha(""); });

/* ---------- Papelera: lo que se borró por error se puede recuperar ---------- */
const NOMBRE_COL = { internos: "Interno", turnos: "Turno médico", bitacora: "Nota de bitácora", fichas: "Ficha de ingreso", tareas: "Tarea", productos: "Producto de despensa" };
function papelera(cont) {
  const ps = store.lista("papelera").slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
  cont.append(h("h1", null, "🗑 Papelera"), h("p", { class: "small mut" }, "Cuando se borra un interno, un turno, una nota, una ficha, una tarea o un producto, queda acá. Si fue un error, tocá «Recuperar»."),
    ps.length ? h("div", { class: "lista" }, ps.map(x => h("div", { class: "int" },
      h("div", { style: { flex: 1 } }, h("div", { class: "nom" }, (NOMBRE_COL[x.col] || x.col) + ": " + x.que), h("div", { class: "det" }, "Borrado el " + new Date(x.fecha).toLocaleString("es-UY", { dateStyle: "short", timeStyle: "short" }) + (x.quien ? " por " + x.quien : ""))),
      h("button", { class: "btn chico", onclick: async () => {
        let doc; try { doc = JSON.parse(x.doc); } catch (e) { toast("No se pudo leer"); return; }
        if (store.buscar(x.col, doc.id)) { toast("Ya existe: no hace falta recuperarlo"); return; }
        if (!await confirmar("Recuperar", "¿Vuelve " + (NOMBRE_COL[x.col] || "esto").toLowerCase() + " «" + x.que + "» a la app, como estaba?", { si: "Recuperar" })) return;
        store.guardar(x.col, doc, { accion: "Recuperado de la papelera", detalle: (NOMBRE_COL[x.col] || x.col) + ": " + x.que, internoId: x.col === "internos" ? doc.id : doc.internoId || "" });
        if (x.col === "internos") store.lista("turnos").filter(t => t.internoId === doc.id && t.estado === "cancelado" && t.resultado === "Interno borrado (cargado por error)")
          .forEach(t => store.guardar("turnos", Object.assign(t, { estado: "pendiente", resultado: "" })));   // sus turnos vuelven; la cama hay que darla de nuevo
        store.borrar("papelera", x.id); toast(x.col === "internos" ? "Recuperado. Acordate de darle cama en Cuartos." : "Recuperado"); } }, "↩ Recuperar")))) : h("div", { class: "vacio" }, "La papelera está vacía."));
}
