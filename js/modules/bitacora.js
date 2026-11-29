import { h, hoja, toast, confirmar, avatar, campo, nombreCorto, DIAS, MESES } from "../ui.js";
import * as store from "../data/store.js";
import { hoy0, fd, parse, iso, inicioSemana } from "../logic/fechas.js";
import { activos } from "./internos.js";
import { formTurno } from "./medicos.js";
import { detectarTurno } from "../logic/detectar.js";

// Igual que la Bitácora actual: solo internos, tipos Urgente/Familiar/Interno, semana de viernes a viernes
// (cambia el viernes al mediodía), lo urgente primero, Tareas aparte, egresados como archivo.
const TIPOS = { urgente: ["⚠", "Urgente", "var(--bad)"], familiar: ["📞", "Familiar", "#8db4ff"], interno: ["🙂", "Interno", "var(--ok)"] };
let vista = "muro", semanaAtras = 0, filtro = "";

const notas = () => store.lista("bitacora").filter(n => !n.anulado);
const ordenMuro = (a, b) => (a.tipo === "urgente" ? 0 : 1) - (b.tipo === "urgente" ? 0 : 1) || b.fecha.localeCompare(a.fecha);
const hora = f => { const d = new Date(f); return DIAS[d.getDay()].slice(0, 3) + " " + fd(d).slice(0, 5) + " " + d.toTimeString().slice(0, 5); };

export function vistaBitacora(cont) {
  cont.append(h("div", { class: "row wrap" }, h("h1", null, "Bitácora"), h("span", { class: "spacer" }), h("button", { class: "btn pri", onclick: () => anotar() }, "＋ Anotar")),
    h("div", { class: "chips" }, [["muro", "📝 Bitácora"], ["internos", "👥 Internos"], ["viernes", "🗓️ Viernes"], ["tareas", "✅ Tareas"], ["archivo", "🎓 Egresados"]].map(([k, n]) =>
      h("button", { class: "chip" + (vista === k ? " on" : ""), onclick: () => { vista = k; cont.replaceChildren(); vistaBitacora(cont); } }, n))));
  const c = h("div"); cont.append(c);
  const re = () => { cont.replaceChildren(); vistaBitacora(cont); };
  ({ muro, internos, viernes, tareas, archivo })[vista](c);

  function cabSemana() {
    const ini = inicioSemana(new Date(), semanaAtras), fin = new Date(ini); fin.setDate(fin.getDate() + 7);
    return { ini, fin, el: h("div", { class: "row", style: { margin: "4px 0 10px" } },
      h("button", { class: "btn chico", onclick: () => { semanaAtras++; re(); } }, "‹"),
      h("div", { style: { flex: 1, textAlign: "center" } }, h("b", null, semanaAtras ? "Semana del " + fd(ini).slice(0, 5) + " al " + fd(fin).slice(0, 5) : "Esta semana"), h("div", { class: "small mut" }, "de viernes 12:00 a viernes 12:00")),
      h("button", { class: "btn chico", disabled: !semanaAtras, onclick: () => { semanaAtras--; re(); } }, "›")) };
  }
  function muro(c) {
    const s = cabSemana(), ns = notas().filter(n => new Date(n.fecha) >= s.ini && new Date(n.fecha) < s.fin && (!filtro || n.tipo === filtro)).sort(ordenMuro);
    c.append(s.el, h("div", { class: "chips" }, h("button", { class: "chip" + (!filtro ? " on" : ""), onclick: () => { filtro = ""; re(); } }, "Todo"),
      Object.entries(TIPOS).map(([k, [ic, n]]) => h("button", { class: "chip" + (filtro === k ? " on" : ""), onclick: () => { filtro = k; re(); } }, ic + " " + n))),
      ns.length ? h("div", { class: "lista" }, ns.map(tarjeta)) : h("div", { class: "vacio" }, semanaAtras ? "Esa semana no hay notas." : "Semana nueva: todavía no hay nada anotado. Tocá «＋ Anotar»."));
  }
  function internos(c) {
    c.append(h("p", { class: "small mut" }, "Tocá un nombre para anotar cómo le va."), h("div", { class: "lista" }, activos().map(i => {
      const ult = notas().filter(n => n.internoId === i.id).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
      return h("button", { class: "int", onclick: () => panel(i) }, avatar(i), h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, ult ? "Última: " + hora(ult.fecha) + " · " + ult.texto.slice(0, 60) : "Sin notas todavía")));
    })));
  }
  function viernes(c) {
    const s = cabSemana(), ns = notas().filter(n => new Date(n.fecha) >= s.ini && new Date(n.fecha) < s.fin).sort(ordenMuro);
    const ints = store.lista("internos");
    const ingresos = ints.filter(i => { const d = parse(i.ingreso); d.setHours(12); return d >= s.ini && d < s.fin; });
    const egresos = ints.filter(i => i.egreso && (() => { const d = parse(i.egreso.fecha); d.setHours(12); return d >= s.ini && d < s.fin; })());
    const porInt = {}; ns.forEach(n => (porInt[n.nombre] ||= []).push(n));
    const txt = "🗓️ REUNIÓN DE VIERNES · " + fd(s.ini) + " al " + fd(s.fin) + "\n" +
      (ingresos.length ? "\n➕ Ingresaron: " + ingresos.map(i => nombreCorto(i.nombre)).join(", ") : "") +
      (egresos.length ? "\n➖ Egresaron: " + egresos.map(i => nombreCorto(i.nombre) + " (" + i.egreso.motivo + ")").join(", ") : "") +
      "\n\n" + (Object.keys(porInt).length ? Object.entries(porInt).map(([n, l]) => "• " + n + "\n" + l.map(x => "  " + TIPOS[x.tipo][0] + " " + x.texto).join("\n")).join("\n\n") : "Sin notas esta semana.");
    const ta = h("textarea", { rows: 14, readonly: true }, txt);
    const reunion = store.lista("tareas").find(t => t.id === "reunion-" + iso(s.ini));
    c.append(s.el,
      h("div", { class: "kpis" }, h("div", { class: "kpi" }, h("b", null, ns.length), h("span", null, "notas")), h("div", { class: "kpi" }, h("b", null, ns.filter(n => n.tipo === "urgente").length), h("span", null, "urgentes")),
        h("div", { class: "kpi" }, h("b", null, ingresos.length), h("span", null, "ingresos")), h("div", { class: "kpi" }, h("b", null, egresos.length), h("span", null, "egresos"))),
      ta, h("div", { class: "row wrap", style: { marginTop: "8px" } },
        h("button", { class: "btn pri", onclick: async () => { try { await navigator.clipboard.writeText(txt); toast("✓ Copiado: pegalo en WhatsApp"); } catch (e) { ta.select(); toast("Mantené apretado el texto para copiarlo"); } } }, "📋 Copiar resumen para WhatsApp"),
        reunion ? h("span", { class: "ok small" }, "✓ Vista en la reunión (" + reunion.creadapor + ")") :
          h("button", { class: "btn", onclick: () => { store.guardar("tareas", { id: "reunion-" + iso(s.ini), titulo: "Reunión de viernes", estado: "reunion", creada: new Date().toISOString(), creadapor: store.usuario().nombre }); toast("Marcada"); } }, "✓ Semana vista en la reunión")));
  }
  function tareas(c) {
    const ts = store.lista("tareas").filter(t => !t.anulado && t.estado !== "reunion").sort((a, b) => (a.estado === "hecho" ? 1 : 0) - (b.estado === "hecho" ? 1 : 0) || b.creada.localeCompare(a.creada));
    const f = h("form", { class: "row", onsubmit: e => { e.preventDefault(); const t = f.elements.t.value.trim(); if (!t) return;
      store.guardar("tareas", { titulo: t, estado: "pendiente", creada: new Date().toISOString(), creadapor: store.usuario().nombre, hecha: "" }); f.reset(); } },
      h("input", { type: "text", name: "t", placeholder: "Algo para hacer en la comunidad…", autocomplete: "off" }), h("button", { class: "btn pri" }, "Agregar"));
    c.append(f, h("div", { class: "lista", style: { marginTop: "10px" } }, ts.map(t => h("div", { class: "med" + (t.estado === "hecho" ? " dada" : "") },
      h("div", { class: "q" }, h("b", null, t.titulo), h("div", { class: "small mut" }, "Anotó " + t.creadapor + " · " + hora(t.creada) + (t.hecha ? " · hecha " + t.hecha : ""))),
      t.estado !== "hecho" ? h("button", { class: "btn chico", onclick: async () => { if (await confirmar("¿Esta tarea ya está hecha?", t.titulo, { si: "✓ Sí, está hecha" })) { t.estado = "hecho"; t.hecha = fd(new Date()) + " por " + store.usuario().nombre; store.guardar("tareas", t); } } }, "Marcar hecha") : null,
      store.puede("editar") ? h("button", { class: "btn chico peligro", onclick: async () => { if (await confirmar("¿Anular esta tarea?", t.titulo, { si: "Sí, anular", peligro: true })) { t.anulado = new Date().toISOString(); store.guardar("tareas", t); } } }, "Anular") : null))),
      !ts.length ? h("div", { class: "vacio" }, "No hay tareas.") : null);
  }
  function archivo(c) {
    const eg = store.lista("internos").filter(i => i.estado === "egresado").sort((a, b) => b.egreso.fecha.localeCompare(a.egreso.fecha));
    c.append(h("p", { class: "small mut" }, "Archivo de egresados · solo consulta."), eg.length ? h("div", { class: "lista" }, eg.map(i => h("button", { class: "int", onclick: () => panel(i, true) }, avatar(i),
      h("div", null, h("div", { class: "nom" }, i.nombre), h("div", { class: "det" }, "Egresó " + fd(parse(i.egreso.fecha)) + " · " + i.egreso.motivo + " · " + notas().filter(n => n.internoId === i.id).length + " notas"))))) : h("div", { class: "vacio" }, "Sin egresados."));
  }
}

function tarjeta(n) {
  const [ic, nom, col] = TIPOS[n.tipo] || TIPOS.interno, admin = store.puede("editar");
  return h("div", { class: "card", style: { borderLeft: "4px solid " + col, marginBottom: 0 } },
    h("div", { class: "row small mut" }, h("span", null, ic + " " + nom), h("b", { style: { color: "var(--ink)" } }, n.nombre), h("span", { class: "spacer" }), h("span", null, hora(n.fecha))),
    h("p", { style: { margin: "6px 0", whiteSpace: "pre-wrap" } }, n.texto),
    h("div", { class: "row small mut" }, h("span", null, "— " + n.quien + (n.editado ? " · corregido" : "")), h("span", { class: "spacer" }),
      n.antes ? h("details", null, h("summary", null, "Ver lo que decía antes"), h("p", { style: { whiteSpace: "pre-wrap" } }, n.antes)) : null,
      admin ? h("button", { class: "btn chico", onclick: () => corregir(n) }, "Corregir") : null,
      admin ? h("button", { class: "btn chico peligro", onclick: async () => { if (await confirmar("¿Anular esta nota?", "Queda guardada, pero no se ve más en la bitácora.", { si: "Sí, anular", peligro: true })) { n.anulado = new Date().toISOString() + " · " + store.usuario().nombre; store.guardar("bitacora", n); } } }, "Anular") : null));
}

export function anotar(interno) {
  let tipo = "interno";
  const sel = h("select", { name: "int" }, h("option", { value: "" }, "¿De quién?"), activos().map(i => h("option", { value: i.id, selected: interno && interno.id === i.id }, i.nombre)));
  const ta = h("textarea", { name: "t", rows: 5, placeholder: "Qué pasó, qué dijo, cómo le fue…" });
  const chips = h("div", { class: "chips" });
  const pintaChips = () => chips.replaceChildren(...Object.entries(TIPOS).map(([k, [ic, n]]) => h("button", { type: "button", class: "chip" + (tipo === k ? " on" : ""), onclick: () => { tipo = k; pintaChips(); } }, ic + " " + n)));
  pintaChips();
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  const f = h("form", { onsubmit: e => { e.preventDefault(); const i = store.buscar("internos", sel.value), t = ta.value.trim();
    if (!i) { toast("Elegí de quién es la nota"); return; } if (!t) { toast("Escribí algo"); return; }
    const nota = store.guardar("bitacora", { fecha: new Date().toISOString(), tipo, internoId: i.id, nombre: i.nombre, texto: t, quien: store.usuario().nombre, email: store.usuario().email || "", anulado: "", editado: "", antes: "" },
      { accion: "Bitácora", detalle: (tipo === "urgente" ? "URGENTE · " : "") + i.nombre, internoId: i.id });
    toast(tipo === "urgente" ? "⚠ Urgente anotado" : "✓ Anotado"); p.cerrar();
    proponerTurno(i, nota); } },
    interno ? h("input", { type: "hidden" }) : sel, chips, ta,
    Reco ? h("button", { type: "button", class: "btn chico", style: { marginTop: "6px" }, onclick: () => { const r = new Reco(); r.lang = "es-UY"; r.onresult = ev => { ta.value += (ta.value ? " " : "") + ev.results[0][0].transcript; }; r.start(); toast("🎤 Hablá ahora…"); } }, "🎤 Dictar") : null,
    h("button", { class: "btn pri", style: { width: "100%", marginTop: "10px" } }, "Guardar"));
  if (interno) sel.value = interno.id;
  const p = hoja(interno ? interno.nombre : "Anotar novedad", f);
}

/* Si la nota habla de un médico con fecha, ofrece agendarlo en Médicos (pregunta siempre; no duplica) */
async function proponerTurno(i, nota) {
  const d = detectarTurno(nota.texto); if (!d || !store.puede("editar")) return;
  const ya = store.lista("turnos").find(x => x.internoId === i.id && x.fecha === d.fecha && x.estado === "pendiente");
  const fecha = fd(parse(d.fecha));
  if (ya) { toast("Ese turno de " + nombreCorto(i.nombre) + " del " + fecha + " ya está en Médicos"); return; }
  if (!await confirmar("¿Agendar en Médicos?", "La nota dice que " + nombreCorto(i.nombre) + " tiene " + (d.especialidad || "médico") + " el " + fecha + (d.hora ? " a las " + d.hora : "") + ". ¿Lo anoto en Médicos? Vas a poder revisar y completar los datos antes de guardar.", { si: "Sí, agendar", no: "No" })) return;
  formTurno(null, { internoId: i.id, nombre: i.nombre, fecha: d.fecha, hora: d.hora, especialidad: d.especialidad, notas: "De la bitácora: " + nota.texto.slice(0, 200), origen: "bitacora:" + nota.id });
}

function panel(i, soloVer) {
  const ns = store.lista("bitacora").filter(n => n.internoId === i.id && !n.anulado).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const p = hoja(i.nombre, h("div", null,
    !soloVer ? h("button", { class: "btn pri", style: { width: "100%", marginBottom: "12px" }, onclick: () => { p.cerrar(); anotar(i); } }, "＋ Anotar de " + nombreCorto(i.nombre)) : null,
    ns.length ? h("div", { class: "lista" }, ns.map(tarjeta)) : h("p", { class: "mut" }, "Sin notas.")));
}

function corregir(n) {
  const f = h("form", { onsubmit: e => { e.preventDefault(); const t = f.elements.t.value.trim(); if (!t || t === n.texto) { p.cerrar(); return; }
    n.antes = n.texto + (n.antes ? "\n---\n" + n.antes : ""); n.texto = t; n.editado = new Date().toISOString() + " · " + store.usuario().nombre;
    store.guardar("bitacora", n, { accion: "Bitácora: corrigió nota", detalle: n.nombre, internoId: n.internoId }); p.cerrar(); toast("Corregido"); } },
    h("p", { class: "small mut" }, "Lo que decía antes queda guardado."), h("textarea", { name: "t", rows: 6 }, n.texto), h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" } }, "Guardar cambios"));
  const p = hoja("Corregir", f);
}
