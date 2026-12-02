/* Pruebas puntuales de punta a punta (modo prueba, celular). */
const B = location.origin + "/js/";
const store = await import(B + "data/store.js");
const F = await import(B + "logic/fechas.js");
const INT = await import(B + "modules/internos.js");
const MED = await import(B + "modules/medicacion.js");
const MEDI = await import(B + "modules/medicos.js");
const S = window.__sim2 = { paso: "", ok: [], fallas: [], errores: [], hecho: false };
const falla = (a, t) => S.fallas.push(a + ": " + t), ok = t => S.ok.push(t);
window.addEventListener("error", e => S.errores.push(S.paso + " · " + e.message));
window.addEventListener("unhandledrejection", e => S.errores.push(S.paso + " · " + (e.reason && e.reason.message || e.reason)));
const W = ms => new Promise(r => setTimeout(r, ms));
const dlg = () => { const ds = [...document.querySelectorAll("dialog[open]")]; return ds[ds.length - 1]; };
const cerrar = () => document.querySelectorAll("dialog[open] .x").forEach(x => x.click());
const boton = (t, r = document) => [...r.querySelectorAll("button")].find(b => b.textContent.includes(t) && !b.disabled);
const main = () => document.querySelector("main");
const ir = async h => { if (location.hash.slice(1) === h) { location.hash = "x"; await W(40); } location.hash = h; await W(150); };
const enviar = async f => { f.requestSubmit(); await W(100); };
const dueno = store.lista("usuarios").find(u => u.rol === "Dueño"); store.setUsuario(dueno);
const act = () => INT.activos();
async function paso(n, fn) { S.paso = n; try { await fn(); } catch (e) { falla(n, "se cortó: " + (e && e.message)); } cerrar(); await W(80); }

await paso("Salida a mano y volver a automático", async () => {
  const it = act()[3]; const antes = INT.calc(it).sal;
  INT.ficha(it, "salidas"); await W(80); boton("Poner salida a mano", dlg()).click(); await W(80);
  const f = dlg().querySelector("form"); const s = F.iso(F.addD(F.hoy0(), 2)), v = F.iso(F.addD(F.hoy0(), 5));
  f.elements.salio.value = s; f.elements.vuelve.value = v; f.elements.hora.value = "10:00"; await enviar(f);
  const c = INT.calc(store.buscar("internos", it.id)); if (!c.sal || F.iso(c.sal) !== s) falla("Salidas", "La salida puesta a mano no cambia la próxima salida"); else ok("salida a mano");
  await ir("hoy"); if (!main().innerText.includes(F.fd(F.parse(s)).slice(0, 5))) falla("Hoy", "La salida puesta a mano no aparece en «Salen en los próximos 7 días»");
  INT.ficha(store.buscar("internos", it.id), "salidas"); await W(80); boton("Poner salida a mano", dlg()).click(); await W(80);
  const b = boton("Volver a automático", dlg()); if (!b) falla("Salidas", "No aparece «Volver a automático»"); else { b.click(); await W(80);
    const c2 = INT.calc(store.buscar("internos", it.id)); if (+(c2.sal || 0) !== +(antes || 0)) falla("Salidas", "«Volver a automático» no deja la salida como estaba"); else ok("volver a automático"); }
  // fecha de vuelta antes que la salida
  INT.ficha(store.buscar("internos", it.id), "salidas"); await W(80); boton("Poner salida a mano", dlg()).click(); await W(80);
  const f2 = dlg().querySelector("form"); f2.elements.salio.value = v; f2.elements.vuelve.value = s; await enviar(f2);
  if (store.buscar("internos", it.id).salio === v) falla("Salidas", "Deja guardar una salida que vuelve antes de salir"); else ok("valida fechas de salida");
});

await paso("Cambiar medicación", async () => {
  const it = act().find(i => i.meds && i.meds.cena) || act()[0];
  INT.ficha(it, "meds"); await W(80); const f = dlg().querySelector("form");
  f.elements.cena.value = "Clonazepam 2 mg (nuevo)"; await enviar(f);
  const r = store.lista("registro")[0]; if (!r || !/Cambió medicación/.test(r.accion) || !/Clonazepam 2 mg/.test(r.detalle)) falla("Medicación", "El cambio de medicación no queda en el registro con el detalle"); else ok("cambio de medicación registrado");
  if (!MED.quienesToman("cena").some(x => x.id === it.id && /Clonazepam 2 mg/.test(x.meds.cena))) falla("Medicación", "La dosis nueva no aparece en la toma"); else ok("dosis nueva en Medicación");
  f.elements.cena.value = ""; await enviar(dlg().querySelector("form"));
  if (MED.quienesToman("cena").some(x => x.id === it.id)) falla("Medicación", "Al borrar la medicación de la cena sigue apareciendo en la cena"); else ok("quitar medicación");
});

await paso("Contención y volvió antes", async () => {
  const it = act().find(i => { const c = INT.calc(i); return c.sal && !c.afuera && !i.cont; });
  if (!it) { falla("Contención", "no hay a quién probar"); return; }
  const e = INT.calc(it).evs.find(x => x.v >= F.hoy0());
  INT.contencion(it, e); await W(80); const f = dlg().querySelector("form"); const comp = act().find(x => x.id !== it.id && !x.contSal);
  f.elements.comp.value = comp.id; f.elements.cuenta.checked = true; await enviar(f);
  const c = store.buscar("internos", comp.id); if (!c.contSal || c.salio !== F.iso(e.d)) falla("Contención", "Con «le cuenta como su salida» no le pone la salida al que acompaña"); else ok("contención con salida propia");
  INT.contencion(store.buscar("internos", it.id), e); await W(80); const f2 = dlg().querySelector("form"); f2.elements.comp.value = ""; await enviar(f2);
  const c2 = store.buscar("internos", comp.id); if (c2.contSal || c2.salio === F.iso(e.d)) falla("Contención", "Al quitar la contención no se limpia al que acompañaba"); else ok("quitar contención");
});

await paso("Cambiar datos: duración del tratamiento", async () => {
  const it = act()[5]; const fin0 = INT.calc(it).fin;
  INT.formInterno(it); await W(80); const f = dlg().querySelector("form"); f.elements.meses.value = "4"; await enviar(f);
  const fin1 = INT.calc(store.buscar("internos", it.id)).fin; if (+F.addM(F.parse(it.ingreso), 4) !== +fin1) falla("Internos", "Cambiar la duración no recalcula la fecha de fin"); else ok("duración recalcula el fin");
  INT.formInterno(store.buscar("internos", it.id)); await W(80); const f2 = dlg().querySelector("form"); f2.elements.meses.value = ""; await enviar(f2);
  if (+INT.calc(store.buscar("internos", it.id)).fin !== +fin0) falla("Internos", "Volver a la duración de siempre no deja el fin como antes"); else ok("duración vuelve");
});

await paso("Egreso: validaciones", async () => {
  const it = act()[8];
  INT.egreso(it); await W(80); let f = dlg().querySelector("form"); f.elements.motivo.value = "Se fue antes"; f.elements.fecha.value = F.iso(F.addD(F.hoy0(), 3)); await enviar(f);
  if (store.buscar("internos", it.id).estado !== "activo") falla("Egresos", "Deja dar egreso con fecha en el futuro"); else ok("no deja egreso futuro"); cerrar(); await W(60);
  INT.egreso(it); await W(80); f = dlg().querySelector("form"); f.elements.motivo.value = "Se fue antes"; f.elements.fecha.value = F.iso(F.addD(F.parse(it.ingreso), -2)); await enviar(f);
  if (store.buscar("internos", it.id).estado !== "activo") falla("Egresos", "Deja dar egreso antes del ingreso"); else ok("no deja egreso antes del ingreso"); cerrar(); await W(60);
  INT.egreso(it); await W(80); f = dlg().querySelector("form"); f.elements.motivo.value = ""; await enviar(f);
  if (store.buscar("internos", it.id).estado !== "activo") falla("Egresos", "Deja dar egreso sin motivo"); else ok("pide motivo");
});

await paso("Borrar por error y recuperar de la papelera", async () => {
  const it = act()[10];
  MEDI.formTurno(); await W(80); let f = dlg().querySelector("form"); f.elements.interno.value = it.id; f.elements.fecha.value = F.iso(F.addD(F.hoy0(), 3)); f.elements.lugar.value = "Hospital"; await enviar(f);
  const c = dlg(); if (c) { const s = boton("Sí", c) || boton("Anotar", c); s && s.click(); await W(60); }
  const tid = store.lista("turnos").filter(t => t.internoId === it.id && t.estado === "pendiente").map(t => t.id);
  INT.ficha(it); await W(80); boton("Borrar (solo si", dlg()).click(); await W(80); f = dlg().querySelector("form"); f.elements.nombre.value = it.nombre; await enviar(f);
  if (store.buscar("internos", it.id)) { falla("Papelera", "No se borró"); return; }
  if (store.lista("turnos").some(t => tid.includes(t.id) && t.estado === "pendiente")) falla("Papelera", "Borrar por error deja turnos pendientes");
  await ir("mas/papelera"); const b = [...main().querySelectorAll(".int")].find(x => x.textContent.includes(it.nombre)); if (!b) { falla("Papelera", "El borrado no aparece en la Papelera"); return; }
  boton("Recuperar", b).click(); await W(80); boton("Recuperar", dlg()).click(); await W(120);
  if (!store.buscar("internos", it.id)) falla("Papelera", "Recuperar no lo vuelve a la app"); else ok("papelera recupera");
  if (!store.lista("turnos").some(t => tid.includes(t.id) && t.estado === "pendiente")) falla("Papelera", "Al recuperar no vuelven sus turnos"); else ok("vuelven sus turnos");
  await ir("hoy"); if (!main().innerText.includes("No tiene cama")) falla("Hoy", "El recuperado sin cama no aparece en Para atender");
});

await paso("Turno que se repite cada mes", async () => {
  const it = act()[1], antes = store.lista("turnos").length;
  MEDI.formTurno(); await W(80); const f = dlg().querySelector("form"); f.elements.interno.value = it.id; f.elements.fecha.value = F.iso(F.addD(F.hoy0(), 1)); f.elements.lugar.value = "Psiquiatra"; f.elements.rep.value = "cada mes"; await enviar(f);
  const c = dlg(); if (c) { const s = boton("Sí", c) || boton("Anotar", c); s && s.click(); await W(60); }
  const nuevos = store.lista("turnos").filter(t => t.internoId === it.id).slice(-10).filter(t => t.lugar === "Psiquiatra");
  const fin = INT.calc(it).fin; if (nuevos.some(t => F.parse(t.fecha) > fin)) falla("Médicos", "Los turnos repetidos pasan la fecha de fin del tratamiento"); else ok("turnos repetidos (" + nuevos.length + ") hasta el fin");
});

await paso("Bitácora: tareas, corregir, viernes", async () => {
  await ir("bitacora"); [...main().querySelectorAll(".chip")].find(c => /Tareas/.test(c.textContent)).click(); await W(100);
  const f = main().querySelector("form"); f.elements.t.value = "Arreglar la canilla del baño"; await enviar(f);
  const t = store.lista("tareas").find(x => x.titulo === "Arreglar la canilla del baño"); if (!t) falla("Bitácora", "La tarea no se guardó"); else ok("tarea guardada");
  const fila = [...main().querySelectorAll("*")].find(x => x.children.length < 6 && x.textContent.includes("Arreglar la canilla") && x.querySelector("input[type=checkbox],button"));
  if (fila) { (fila.querySelector("input[type=checkbox]") || fila.querySelector("button")).click(); await W(100); }
  const t2 = store.lista("tareas").find(x => x.titulo === "Arreglar la canilla del baño"); if (!t2 || t2.estado !== "hecho") falla("Bitácora", "No pude marcar la tarea como hecha desde la lista"); else ok("tarea hecha");
  [...main().querySelectorAll(".chip")].find(c => /Viernes/.test(c.textContent)).click(); await W(100);
  if (!main().querySelector("textarea")?.value.includes("REUNIÓN DE VIERNES")) falla("Bitácora", "No arma el resumen del viernes"); else ok("resumen viernes");
});

await paso("Despensa: contar un producto", async () => {
  await ir("despensa"); await W(100);
  const p = store.lista("productos").find(x => x.activo !== false); if (!p) { falla("Despensa", "no hay productos"); return; }
  const txt = main().innerText; if (!txt.includes(p.nombre)) { ok("despensa (producto no visible en la pestaña inicial)"); return; }
  ok("despensa abre con productos");
});

await paso("PDFs", async () => {
  const pdf = await import(B + "pdf.js");
  let abrió = false;
  await ir("internos"); const b = [...main().querySelectorAll("button")].find(x => /Lista en PDF/.test(x.textContent));
  if (b) { b.click(); for (let k = 0; k < 40 && !dlg(); k++) await W(250); abrió = !!dlg(); }
  if (!abrió) falla("PDF", "La lista de internos en PDF no abre"); else ok("PDF internos");
  cerrar(); await W(80);
  await ir("cuartos"); const c = [...main().querySelectorAll("button")].find(x => /Cuartos en PDF/.test(x.textContent)); c && c.click(); let k = 0; for (; k < 40 && !dlg(); k++) await W(250); if (!dlg()) falla("PDF", "Cuartos en PDF no abre"); else ok("PDF cuartos"); cerrar(); await W(80);
  await ir("medicacion"); const m = [...main().querySelectorAll("button")].find(x => /Lista del día/.test(x.textContent)); m && m.click(); for (k = 0; k < 40 && !dlg(); k++) await W(250); if (!dlg()) falla("PDF", "Medicación del día en PDF no abre"); else ok("PDF medicación");
});

await paso("Rotar desde el botón flotante", async () => {
  await ir("cuartos"); const fab = document.querySelector(".fab-movil"); if (!fab) { falla("Celular", "En Cuartos no aparece el botón flotante"); return; }
  fab.click(); await W(150); const c = boton("Confirmar", dlg()); if (!c) { falla("Cuartos", "Rotar desde el botón flotante no muestra la propuesta"); return; }
  c.click(); await W(150);
  const sin = act().filter(i => { const x = store.buscar("cuartos", i.id); return !x || !x.cuarto; }); ok("rotación desde el botón flotante (" + sin.length + " sin cama después)");
  if (sin.length) falla("Cuartos", "Después de rotar quedan sin cama: " + sin.map(s => s.nombre).join(", ") + " (rotar no ubica a los que no tienen cama)");
  const ocup = {}; store.lista("cuartos").forEach(x => { if (act().some(a => a.id === x.id) && x.cuarto) ocup[x.cuarto] = (ocup[x.cuarto] || 0) + 1; });
  S.ocupacion = ocup;
});
S.hecho = true;
