import { h, hoja, toast, confirmar, avatar, campo, nombreCorto, DIAS, MESES } from "../ui.js";
import * as store from "../data/store.js";
import { sigueEnTratamiento } from "../data/estado.js";
import { hoy0, iso, parse, days, fd, addD, addM, porIngreso } from "../logic/fechas.js";
import { activos, calc } from "./internos.js";

// Igual que la app de Médicos actual: viáticos, estados y lo que hay que llevar
export const VIA = { sin: "💸 Falta pedir", pedido: "⏳ Pedido a la familia", recibido: "✅ Plata recibida", no: "No precisa" };
const LLEVA = ["Cédula", "Carné de salud", "Estudios", "Receta"];
const MEDIOS = { camioneta: "🚐 Camioneta", "ómnibus": "🚌 Ómnibus", otro: "🚗 Otro" };
let vista = "prox", mesVer = null, internoVer = "";

const turnos = () => store.lista("turnos");
const sigueEnLaCasa = t => sigueEnTratamiento(t.internoId);   // la regla está en data/estado.js
const pendientes = () => turnos().filter(t => t.estado === "pendiente" && sigueEnLaCasa(t)).sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || "")));

/** Lo que falta hacer para un turno (igual criterio que los avisos actuales) */
export function falta(t, hoy = hoy0()) {
  const n = days(hoy, parse(t.fecha)), f = [];
  if (t.viatico === "sin") f.push("💸 Pedir la plata a la familia" + (t.monto ? " ($" + t.monto + ")" : ""));
  else if (t.viatico === "pedido" && n <= 2) f.push("⏳ Confirmar que llegue la plata");
  if (n <= 3 && (!t.acompana || !t.medio)) f.push("🚐 Organizar el viaje: falta " + [!t.acompana ? "quién lo lleva" : "", !t.medio ? "cómo va" : ""].filter(Boolean).join(" y "));
  if (n <= 1) { const fp = LLEVA.filter(x => !(t.lleva || []).includes(x)); if (fp.length) f.push("📄 Preparar: " + fp.join(", ")); }
  return f;
}

export function vistaMedicos(cont) {
  const admin = store.puede("editar"), hoy = hoy0();
  cont.append(
    h("div", { class: "row wrap" }, h("h1", null, "Médicos"), h("span", { class: "spacer" }),
      admin ? h("button", { class: "btn pri", onclick: () => formTurno() }, "＋ Anotar turno") : null,
      h("button", { class: "btn", onclick: pase }, "📋 Pase de guardia")),
    h("div", { class: "chips" }, [["prox", "Próximos"], ["cal", "Calendario"], ["int", "Por interno"], ["plata", "Viáticos"], ["fueron", "Ya fueron"]].map(([k, n]) =>
      h("button", { class: "chip" + (vista === k ? " on" : ""), onclick: () => { vista = k; cont.replaceChildren(); vistaMedicos(cont); } }, n))));
  const caja = h("div"); cont.append(caja);
  ({ prox, cal, int: porInterno, plata, fueron })[vista](caja);

  function prox(c) {
    const ps = pendientes();
    if (!ps.length) { c.append(h("div", { class: "vacio" }, "No hay turnos pendientes.")); return; }
    const tareas = ps.filter(t => days(hoy, parse(t.fecha)) <= 5).flatMap(t => falta(t).map(x => ({ t, x })));
    if (tareas.length) c.append(h("div", { class: "card", style: { borderColor: "var(--warn)" } }, h("h3", null, "📋 Para hacer"),
      h("ul", { class: "lim" }, tareas.map(({ t, x }) => h("li", { style: { cursor: "pointer" }, onclick: () => detalle(t) }, h("span", null, x), h("span", { class: "spacer" }), h("span", { class: "small mut" }, nombreCorto(t.nombre) + " · " + cuando(t)))))));
    let ult = "";
    for (const t of ps) {
      if (t.fecha !== ult) { ult = t.fecha; const d = parse(t.fecha), n = days(hoy, d);
        c.append(h("h3", { style: { margin: "16px 0 6px" } }, (n < 0 ? "⚠ Pasó: " : n === 0 ? "Hoy · " : n === 1 ? "Mañana · " : "") + DIAS[d.getDay()] + " " + d.getDate() + " de " + MESES[d.getMonth()])); }
      c.append(tarjeta(t));
    }
  }
  function cal(c) {
    const base = mesVer || new Date(hoy.getFullYear(), hoy.getMonth(), 1), y = base.getFullYear(), m = base.getMonth();
    const primero = new Date(y, m, 1), ini = (primero.getDay() + 6) % 7, dias = new Date(y, m + 1, 0).getDate();
    const porDia = {}; turnos().forEach(t => (porDia[t.fecha] = porDia[t.fecha] || []).push(t));
    const grid = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: "4px" } },
      ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map(d => h("div", { class: "small mut", style: { textAlign: "center" } }, d)),
      Array.from({ length: ini }, () => h("div")),
      Array.from({ length: dias }, (_, i) => { const f = iso(new Date(y, m, i + 1)), ts = porDia[f] || [];
        return h("button", { class: "card", style: { margin: 0, padding: "6px 4px", minHeight: "58px", textAlign: "left", cursor: ts.length ? "pointer" : "default", borderColor: f === iso(hoy) ? "var(--acc)" : "" }, onclick: () => ts.length && hoja("Turnos del " + fd(parse(f)), h("div", { class: "lista" }, ts.map(tarjeta))) },
          h("div", { class: "small", style: { fontWeight: 700 } }, i + 1), ts.slice(0, 2).map(t => h("div", { class: "small", style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: t.estado === "pendiente" ? "var(--acc)" : "var(--mut)" } }, nombreCorto(t.nombre).split(" ")[0])), ts.length > 2 ? h("div", { class: "small mut" }, "+" + (ts.length - 2)) : null); }));
    c.append(h("div", { class: "row", style: { marginBottom: "8px" } },
      h("button", { class: "btn chico", onclick: () => { mesVer = new Date(y, m - 1, 1); cont.replaceChildren(); vistaMedicos(cont); } }, "‹"),
      h("h2", { style: { flex: 1, textAlign: "center" } }, MESES[m][0].toUpperCase() + MESES[m].slice(1) + " " + y),
      h("button", { class: "btn chico", onclick: () => { mesVer = new Date(y, m + 1, 1); cont.replaceChildren(); vistaMedicos(cont); } }, "›")), grid);
  }
  function porInterno(c) {
    const ints = activos();
    c.append(h("select", { style: { marginBottom: "10px" }, onchange: e => { internoVer = e.target.value; cont.replaceChildren(); vistaMedicos(cont); } },
      h("option", { value: "" }, "Elegí un interno"), ints.map(i => h("option", { value: i.id, selected: internoVer === i.id }, i.nombre))));
    if (!internoVer) return;
    const ts = turnos().filter(t => t.internoId === internoVer).sort((a, b) => b.fecha.localeCompare(a.fecha));
    c.append(ts.length ? h("div", { class: "lista" }, ts.map(tarjeta)) : h("div", { class: "vacio" }, "No tiene turnos anotados."));
  }
  function plata(c) {
    const ps = turnos().filter(t => t.viatico !== "no" && t.estado !== "nofue" && t.estado !== "cancelado" && (t.estado !== "pendiente" || sigueEnLaCasa(t)));
    const suma = k => ps.filter(t => t.viatico === k).reduce((s, t) => s + (Number(t.monto) || 0), 0);
    c.append(h("div", { class: "kpis" },
      h("div", { class: "kpi" }, h("b", null, "$" + suma("sin")), h("span", null, "falta pedir")),
      h("div", { class: "kpi" }, h("b", null, "$" + suma("pedido")), h("span", null, "pedido, sin llegar")),
      h("div", { class: "kpi" }, h("b", null, "$" + suma("recibido")), h("span", null, "plata recibida"))),
      h("div", { class: "lista" }, ps.filter(t => t.viatico !== "recibido" || t.estado === "pendiente").sort((a, b) => a.fecha.localeCompare(b.fecha)).map(tarjeta)));
  }
  function fueron(c) {
    const ts = turnos().filter(t => t.estado !== "pendiente").sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 100);
    c.append(ts.length ? h("div", { class: "lista" }, ts.map(tarjeta)) : h("div", { class: "vacio" }, "Todavía no hay turnos terminados."));
  }
  function cuando(t) { const n = days(hoy, parse(t.fecha)); return n === 0 ? "hoy" : n === 1 ? "mañana" : n < 0 ? "pasó" : "en " + n + " días"; }
}

function tarjeta(t) {
  const i = store.buscar("internos", t.internoId) || { nombre: t.nombre, id: t.internoId };
  const n = days(hoy0(), parse(t.fecha)), f = t.estado === "pendiente" ? falta(t) : [];
  return h("button", { class: "int", onclick: () => detalle(t) }, avatar(i),
    h("div", null, h("div", { class: "nom" }, t.nombre), h("div", { class: "det" }, [fd(parse(t.fecha)) + (t.hora ? " " + t.hora : ""), t.especialidad, t.lugar].filter(Boolean).join(" · ")),
      h("div", { class: "small" }, t.estado === "fue" ? "✔ Fue" : t.estado === "nofue" ? "✖ No fue" : t.estado === "cancelado" ? "Cancelado · " + (t.resultado || "") : VIA[t.viatico] + (t.monto ? " $" + t.monto : ""))),
    h("div", { class: "der" }, t.estado === "pendiente" ? (f.length ? h("span", { class: "amarillo" }, f.length + " pend.") : h("span", { class: "ok" }, "✔ listo")) : null,
      t.estado === "pendiente" && n >= 0 && n <= 1 ? h("div", { class: "small", style: { color: "var(--acc)", fontWeight: 700 } }, n ? "mañana" : "HOY") : null));
}

function detalle(t) {
  const admin = store.puede("editar"), f = t.estado === "pendiente" ? falta(t) : [];
  const p = hoja(nombreCorto(t.nombre) + " · " + fd(parse(t.fecha)), h("div", null,
    f.length ? h("div", { class: "banner" }, h("b", null, "Falta: "), f.join(" · ")) : null,
    h("dl", { class: "datos" },
      h("dt", null, "Cuándo"), h("dd", null, DIAS[parse(t.fecha).getDay()] + " " + fd(parse(t.fecha)) + (t.hora ? " a las " + t.hora : "")),
      h("dt", null, "Dónde"), h("dd", null, t.lugar || "—"), h("dt", null, "Médico"), h("dd", null, t.especialidad || "—"),
      h("dt", null, "Viaje"), h("dd", null, [t.medio ? MEDIOS[t.medio] : "", t.sale ? "sale " + t.sale : "", t.acompana ? "lo lleva " + t.acompana : "", t.contencion ? "🤝 va " + t.contencion + " de contención" : ""].filter(Boolean).join(" · ") || "sin organizar"),
      h("dt", null, "Lleva"), h("dd", null, (t.lleva || []).join(", ") || "—"),
      h("dt", null, "Viáticos"), h("dd", null, VIA[t.viatico] + (t.monto ? " · $" + t.monto : "")),
      h("dt", null, "Familia"), h("dd", null, [t.familia, t.telefono].filter(Boolean).join(" · ") || "—"),
      t.notas ? [h("dt", null, "Notas"), h("dd", { style: { whiteSpace: "pre-wrap" } }, t.notas)] : null,
      t.resultado ? [h("dt", null, "Qué dijo"), h("dd", { style: { whiteSpace: "pre-wrap" } }, t.resultado)] : null,
      h("dt", null, "Anotó"), h("dd", { class: "mut small" }, t.anotadoPor || "—")),
    admin ? h("div", { class: "row wrap", style: { marginTop: "14px" } },
      t.estado === "pendiente" ? [
        h("button", { class: "btn", onclick: () => { p.cerrar(); viaje(t); } }, "🚐 Organizar el viaje"),
        h("select", { style: { width: "auto" }, onchange: e => { t.viatico = e.target.value; store.guardar("turnos", t, { accion: "Viáticos", detalle: t.nombre + ": " + VIA[t.viatico], internoId: t.internoId }); p.cerrar(); toast("Guardado"); } },
          Object.entries(VIA).map(([k, v]) => h("option", { value: k, selected: t.viatico === k }, v))),
        h("button", { class: "btn pri", onclick: () => { p.cerrar(); despues(t, "fue"); } }, "✔ Fue al médico"),
        h("button", { class: "btn", onclick: () => { p.cerrar(); despues(t, "nofue"); } }, "✖ No fue")] : null,
      h("button", { class: "btn", onclick: () => { p.cerrar(); formTurno(t); } }, "✏️ Cambiar datos"),
      h("button", { class: "btn peligro chico", onclick: async () => { if (await confirmar("Borrar turno", "¿Borrar el turno de " + t.nombre + " del " + fd(parse(t.fecha)) + "?", { si: "Borrar", peligro: true })) { store.borrar("turnos", t.id, { accion: "Borró turno médico", detalle: t.nombre + " " + fd(parse(t.fecha)), internoId: t.internoId }); p.cerrar(); } } }, "🗑 Borrar")) : null));
}

export function formTurno(t, base) {
  const nuevo = !t; t = t || Object.assign({ internoId: "", nombre: "", fecha: iso(addD(hoy0(), 7)), hora: "", lugar: "", especialidad: "", acompana: "", medio: "", sale: "", lleva: ["Cédula", "Carné de salud"], monto: "", familia: "", telefono: "", viatico: "sin", estado: "pendiente", notas: "" }, base || {});
  const ints = activos();
  const f = h("form", { onsubmit: async e => { e.preventDefault(); const el = f.elements;
    const i = ints.find(x => x.id === el.interno.value); if (!i) { toast("Elegí el interno"); return; }
    // conectado con Salidas: avisa si ese día va a estar de salida
    const dia = parse(el.fecha.value), sal = calc(i).evs.find(x => dia >= x.d && dia <= x.v);
    if (sal && !f.dataset.ok && !await confirmar("Ese día está de salida", nombreCorto(i.nombre) + " sale el " + fd(sal.d) + " y vuelve el " + fd(sal.v) + ". ¿Guardás el turno igual?", { si: "Guardar igual" })) return;
    // sin duplicar: mismo interno, mismo día, otro turno pendiente
    const dup = nuevo && store.lista("turnos").find(x => x.internoId === i.id && x.fecha === el.fecha.value && x.estado === "pendiente");
    if (dup && !await confirmar("Ya hay un turno ese día", nombreCorto(i.nombre) + " ya tiene un turno el " + fd(dia) + (dup.especialidad ? " (" + dup.especialidad + ")" : "") + ". ¿Es otro turno distinto?", { si: "Sí, es otro" })) return;
    Object.assign(t, { internoId: i.id, nombre: i.nombre, fecha: el.fecha.value, hora: el.hora.value, lugar: el.lugar.value.trim(), especialidad: el.esp.value.trim(),
      monto: el.monto.value.replace(/\D/g, ""), familia: el.familia.value.trim(), telefono: el.tel.value.trim(), notas: el.notas.value.trim(),
      viatico: el.noprecisa.checked ? "no" : (t.viatico === "no" ? "sin" : t.viatico) });
    if (nuevo) t.anotadoPor = store.usuario().nombre;
    const rep = nuevo && el.rep ? el.rep.value : "";
    if (rep) t.repite = rep;
    store.guardar("turnos", t, { accion: nuevo ? "Anotó turno médico" : "Cambió turno médico", detalle: t.nombre + " " + fd(parse(t.fecha)) + (t.especialidad ? " · " + t.especialidad : "") + (rep ? " · se repite " + rep : ""), internoId: t.internoId });
    // Controles que se repiten (como en la app de Médicos): anota los próximos, sin duplicar y sin pasarse del fin del tratamiento
    let extra = 0;
    if (rep) {
      const fin = calc(i).fin, paso = { "cada semana": [7, 8], "cada 15 días": [14, 6], "cada mes": [0, 3] }[rep];
      for (let k = 1; k <= paso[1]; k++) {
        const d = paso[0] ? addD(parse(t.fecha), paso[0] * k) : addM(parse(t.fecha), k), di = iso(d);
        if (d >= fin || store.lista("turnos").some(x => x.internoId === i.id && x.fecha === di && x.estado === "pendiente")) continue;
        const c = Object.assign({}, t, { fecha: di, viatico: t.viatico === "no" ? "no" : "sin", lleva: [], estado: "pendiente", resultado: "" }); delete c.id;
        store.guardar("turnos", c); extra++;
      }
    }
    toast(extra ? "Turno guardado · se repite " + rep + " (" + (extra + 1) + " turnos)" : "Turno guardado"); p.cerrar(); } },
    campo("Interno", h("select", { name: "interno", required: true }, h("option", { value: "" }, "Elegí…"), ints.map(i => h("option", { value: i.id, selected: t.internoId === i.id }, i.nombre)))),
    h("div", { class: "row" }, campo("Fecha", h("input", { type: "date", name: "fecha", value: t.fecha, required: true })), campo("Hora", h("input", { type: "time", name: "hora", value: t.hora }))),
    campo("Dónde (ciudad / policlínica)", h("input", { type: "text", name: "lugar", value: t.lugar })),
    campo("Médico o especialidad (opcional)", h("input", { type: "text", name: "esp", value: t.especialidad })),
    h("div", { class: "row" }, campo("Plata a pedir a la familia", h("input", { type: "text", inputmode: "numeric", name: "monto", value: t.monto, placeholder: "$" })),
      h("label", { class: "f row small", style: { whiteSpace: "nowrap" } }, h("input", { type: "checkbox", name: "noprecisa", checked: t.viatico === "no" }), "No precisa")),
    campo("Familiar con quien se habló", h("input", { type: "text", name: "familia", value: t.familia })),
    campo("Teléfono de la familia (solo para registro)", h("input", { type: "tel", name: "tel", value: t.telefono })),
    campo("Notas (opcional)", h("textarea", { name: "notas", rows: 2 }, t.notas)),
    nuevo ? campo("¿Se repite?", h("select", { name: "rep" }, ["", "cada semana", "cada 15 días", "cada mes"].map(r => h("option", { value: r }, r || "No, es una sola vez")))) : null,
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const p = hoja(nuevo ? "Anotar turno" : "Cambiar turno", f);
}

function viaje(t) {
  const f = h("form", { onsubmit: e => { e.preventDefault(); const el = f.elements;
    Object.assign(t, { medio: el.medio.value, sale: el.sale.value, acompana: el.acompana.value.trim(), contencionId: el.cont.value, contencion: el.cont.value ? (store.buscar("internos", el.cont.value) || {}).nombre || "" : "", lleva: LLEVA.filter(x => el["ll-" + x].checked) });
    store.guardar("turnos", t, { accion: "Organizó viaje al médico", detalle: t.nombre, internoId: t.internoId }); toast("Viaje guardado"); p.cerrar(); } },
    campo("Cómo va", h("select", { name: "medio" }, h("option", { value: "" }, "—"), Object.entries(MEDIOS).map(([k, v]) => h("option", { value: k, selected: t.medio === k }, v)))),
    campo("Sale a las (opcional)", h("input", { type: "time", name: "sale", value: t.sale || "" })),
    campo("Quién lo lleva", h("input", { type: "text", name: "acompana", value: t.acompana || "" })),
    campo("🤝 Va de contención (otro interno, opcional)", h("select", { name: "cont" }, h("option", { value: "" }, "— Nadie —"),
      activos().filter(x => x.id !== t.internoId).map(x => h("option", { value: x.id, selected: t.contencionId === x.id }, x.nombre)))),
    h("p", { class: "small mut" }, "Qué tiene que llevar:"),
    h("div", { class: "chips" }, LLEVA.map(x => h("label", { class: "chip row" }, h("input", { type: "checkbox", name: "ll-" + x, checked: (t.lleva || []).includes(x) }), x))),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const p = hoja("🚐 Viaje de " + nombreCorto(t.nombre), f);
}

function despues(t, estado) {
  const f = h("form", { onsubmit: e => { e.preventDefault(); const el = f.elements;
    t.estado = estado; t.resultado = el.res.value.trim();
    store.guardar("turnos", t, { accion: estado === "fue" ? "Fue al médico" : "No fue al médico", detalle: t.nombre + (t.resultado ? ": " + t.resultado : ""), internoId: t.internoId });
    p.cerrar(); toast("Anotado");
    if (el.prox.value) formTurno(null, { internoId: t.internoId, nombre: t.nombre, fecha: el.prox.value, lugar: t.lugar, especialidad: t.especialidad, familia: t.familia, telefono: t.telefono, monto: t.monto, notas: "Control" }); } },
    campo(estado === "fue" ? "¿Qué dijo el médico? (opcional)" : "¿Por qué no fue?", h("textarea", { name: "res", rows: 3 })),
    estado === "fue" ? campo("¿Le dieron otra fecha? Agendar el próximo control (opcional)", h("input", { type: "date", name: "prox" })) : h("input", { type: "hidden", name: "prox", value: "" }),
    h("button", { class: "btn pri", style: { width: "100%" } }, "Guardar"));
  const p = hoja((estado === "fue" ? "✔ Fue: " : "✖ No fue: ") + nombreCorto(t.nombre), f);
}

function pase() {
  const hoy = hoy0(), ps = pendientes().filter(t => days(hoy, parse(t.fecha)) <= 7);
  const txt = "🩺 MÉDICOS · pase de guardia " + fd(hoy) + "\n\n" + (ps.length ? ps.map(t => "• " + DIAS[parse(t.fecha).getDay()] + " " + fd(parse(t.fecha)).slice(0, 5) + (t.hora ? " " + t.hora : "") + " — " + t.nombre + (t.especialidad ? " (" + t.especialidad + ")" : "") + (t.lugar ? " en " + t.lugar : "") + "\n   " + VIA[t.viatico].replace(/^\S+ /, "") + (t.monto ? " $" + t.monto : "") + (falta(t).length ? "\n   Falta: " + falta(t).map(x => x.replace(/^\S+ /, "")).join("; ") : "")).join("\n") : "Sin turnos en los próximos 7 días.");
  const ta = h("textarea", { rows: 12, readonly: true }, txt);
  hoja("📋 Pase de guardia", h("div", null, ta, h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" }, onclick: async () => { try { await navigator.clipboard.writeText(txt); toast("Copiado: pegalo en WhatsApp"); } catch (e) { ta.select(); toast("Mantené apretado el texto para copiarlo"); } } }, "📋 Copiar")));
}
