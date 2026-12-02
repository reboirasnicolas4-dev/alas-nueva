/* Simulación de 40 días de uso de la app nueva con 4 usuarios (solo modo prueba).
   Se carga dentro de la página ya abierta en ?prueba. No toca la base de verdad. */
const B = location.origin + "/js/";
const store = await import(B + "data/store.js");
const F = await import(B + "logic/fechas.js");
const INT = await import(B + "modules/internos.js");
const MED = await import(B + "modules/medicacion.js");
const BIT = await import(B + "modules/bitacora.js");
const MEDI = await import(B + "modules/medicos.js");
const CU = await import(B + "modules/cuartos.js");

const S = window.__sim = { dia: 0, paso: "", log: [], fallas: [], errores: [], hecho: false, stats: {} };
const falla = (area, txt) => { const k = area + ": " + txt; if (!S.fallas.some(f => f.k === k)) S.fallas.push({ k, area, txt, dia: S.dia }); };
const cnt = k => { S.stats[k] = (S.stats[k] || 0) + 1; };
window.addEventListener("error", e => S.errores.push("día " + S.dia + " · " + S.paso + " · " + e.message));
window.addEventListener("unhandledrejection", e => S.errores.push("día " + S.dia + " · " + S.paso + " · " + (e.reason && e.reason.message || e.reason)));
const oErr = console.error; console.error = (...a) => { S.errores.push("día " + S.dia + " · " + S.paso + " · console: " + a.map(String).join(" ").slice(0, 200)); oErr(...a); };

/* ---- reloj falso ---- */
const RD = Date; let offset = 0;
class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + offset); } static now() { return RD.now() + offset; } }
window.Date = FD;
const hora = (d, hh, mm = 0) => { const t = new RD(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm); offset = t - RD.now(); };

/* ---- ayudas de pantalla ---- */
const W = ms => new Promise(r => setTimeout(r, ms));
const dlg = () => { const ds = [...document.querySelectorAll("dialog[open]")]; return ds[ds.length - 1]; };
const cerrarTodo = () => document.querySelectorAll("dialog[open] .x").forEach(x => x.click());
const vis = el => el && el.offsetParent !== null;
const boton = (txt, root = document) => [...root.querySelectorAll("button")].find(b => b.textContent.includes(txt) && !b.disabled && (vis(b) || root !== document));
const ir = async h => { if (location.hash.slice(1) === h) { location.hash = "x"; await W(40); } location.hash = h; await W(120); };
const main = () => document.querySelector("main");
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const azar = l => l[Math.floor(Math.random() * l.length)];
const enviar = async f => { f.requestSubmit(); await W(80); };

const U = [...store.lista("usuarios")];
if (!U.find(u => u.id === "u4")) { const u4 = { id: "u4", nombre: "Operador medicación (prueba)", email: "med@prueba", rol: "Usuario", permisos: ["medicacion"] }; store.guardar("usuarios", u4); U.push(u4); }
const como = u => { store.setUsuario(u); try { sessionStorage.setItem("alas-v2-u", u.id); } catch (e) {} };
const dueno = U.find(u => u.rol === "Dueño"), admin = U.find(u => u.rol === "Admin"), usuario = U.find(u => u.id === "u3"), operador = U.find(u => u.id === "u4");

const activos = () => INT.activos();
const inicio = F.hoy0(new RD());
const NOMBRES = ["Bruno Silveira", "Ezequiel Ramos", "Joaquín Pintos", "Mauricio Techera", "Nahuel Correa", "Kevin Olivera"];

async function medicacion(dia, toma, hh) {
  hora(dia, hh); S.paso = "medicación " + toma;
  como(azar([dueno, admin, operador]));
  await ir("medicacion");
  const quien = MED.quienesToman(toma, F.hoy0());
  const chipOn = main().querySelector(".chip.on");
  if (chipOn && !chipOn.textContent.toLowerCase().startsWith(toma)) falla("Medicación", "A las " + hh + " h no elige sola la toma «" + toma + "» (eligió " + chipOn.textContent + ")");
  // nadie de salida ni egresado en la lista
  quien.forEach(i => { if (INT.calc(i).afuera) falla("Medicación", "Aparece para darle medicación alguien que está de salida"); if (i.estado !== "activo") falla("Medicación", "Aparece alguien que no está activo"); });
  const destallo = store.lista("internos").filter(i => i.destallo && !i.destallo.hasta);
  destallo.forEach(i => { if (quien.some(q => q.id === i.id)) falla("Medicación", "Aparece alguien del Destallo para darle medicación"); });
  let vueltas = 0;
  while (vueltas++ < 80) {
    const fila = [...main().querySelectorAll(".med")].find(m => boton("✓ Dada", m) && m.style.display !== "none");
    if (!fila) break;
    if (Math.random() < 0.06) {
      boton("No", fila).click(); await W(60);
      const d = dlg(); if (!d) { falla("Medicación", "El botón «No» no abre el motivo"); break; }
      const ch = azar([...d.querySelectorAll(".chip")]); ch.click(); await W(20);
      await enviar(d.querySelector("form")); cnt("no tomó");
    } else { boton("✓ Dada", fila).click(); cnt("dadas"); await W(30); }
  }
  const c = MED.cuenta(toma, F.hoy0());
  if (c.hechas !== c.tot) falla("Medicación", "Después de marcar a todos, el contador da " + c.hechas + "/" + c.tot);
  const chip = [...main().querySelectorAll(".chip")].find(x => x.textContent.toLowerCase().startsWith(toma));
  if (chip && !chip.textContent.includes(c.hechas + "/" + c.tot)) falla("Medicación", "El chip de la toma no muestra la cuenta correcta");
  // deshacer una marca y volver a marcar
  if (Math.random() < 0.3) {
    const d = boton("Deshacer", main());
    if (d) { d.click(); await W(80); const c2 = MED.cuenta(toma, F.hoy0()); if (c2.hechas !== c.hechas - 1) falla("Medicación", "Deshacer una marca no resta 1 en el contador");
      const fila = [...main().querySelectorAll(".med")].find(m => boton("✓ Dada", m)); if (fila) { boton("✓ Dada", fila).click(); await W(60); } else falla("Medicación", "Después de Deshacer no vuelve a aparecer el botón para marcar"); }
  }
  // duplicados
  const ents = store.lista("entregas").filter(e => e.fecha === F.iso(F.hoy0()) && e.toma === toma);
  const ids = ents.map(e => e.internoId); if (new Set(ids).size !== ids.length) falla("Medicación", "Quedan marcas repetidas para la misma persona en la misma toma");
}

async function usuarioSinPermiso() {
  S.paso = "permisos usuario";
  como(usuario); await ir("medicacion");
  if (boton("✓ Dada", main())) falla("Permisos", "Un Usuario sin permiso puede marcar medicación");
  await ir("internos");
  const fila = main().querySelector(".int"); if (fila) { fila.click(); await W(100); const d = dlg();
    if (d && (boton("Dar de egreso", d) || boton("Cambiar datos", d))) falla("Permisos", "Un Usuario sin permiso puede dar egresos o cambiar datos");
    cerrarTodo(); }
  await ir("mas");
  const t = main().innerText; if (/Registro|Mensualidad|Papelera|Fichas de ingreso/.test(t)) falla("Permisos", "Un Usuario ve en «Más» secciones solo para administradores (" + (t.match(/Registro|Mensualidad|Papelera|Fichas de ingreso/g) || []).join(", ") + ")");
  await ir("cuartos"); if (boton("Rotar cuartos", document)) falla("Permisos", "Un Usuario ve «Rotar cuartos»");
}

async function bitacora(dia) {
  hora(dia, R(10, 22), R(0, 59)); S.paso = "bitácora";
  como(azar([dueno, admin, usuario, operador]));
  const n = R(1, 3);
  for (let k = 0; k < n; k++) {
    const it = azar(activos()); BIT.anotar(it); await W(60);
    const d = dlg(); if (!d) { falla("Bitácora", "No abre el formulario para anotar"); return; }
    const tipos = [...d.querySelectorAll(".chip")]; if (Math.random() < 0.15 && tipos.length) azar(tipos).click();
    d.querySelector("textarea").value = azar(["Hoy estuvo bien en el grupo.", "Habló con la familia por teléfono.", "Le costó levantarse, se habló con él.", "Pidió hablar con el psicólogo.", "Discusión en la cocina, se calmó.", "Tiene turno con el dentista el 15/12."]);
    await enviar(d.querySelector("form")); cnt("notas");
    await W(60); const otra = dlg(); if (otra) { cnt("propuso turno"); const no = boton("No", otra) || boton("Ahora no", otra) || boton("Cancelar", otra); if (no) no.click(); else cerrarTodo(); await W(40); }
    const guardada = store.lista("bitacora").filter(x => x.internoId === it.id).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    if (!guardada) falla("Bitácora", "La nota no se guardó");
  }
  await ir("bitacora");
  const notasHoy = store.lista("bitacora").filter(x => F.iso(new Date(x.fecha)) === F.iso(F.hoy0()) && !x.anulado);
  if (notasHoy.length && !notasHoy.some(x => main().innerText.includes(x.texto.slice(0, 20)))) falla("Bitácora", "Las notas de hoy no aparecen en el muro de la semana");
}

async function medicos(dia, k) {
  S.paso = "médicos"; hora(dia, 11); como(azar([dueno, admin]));
  if (k % 3 === 1) {
    MEDI.formTurno(); await W(80); const d = dlg(); if (!d) { falla("Médicos", "No abre el formulario de turno"); return; }
    const f = d.querySelector("form"), it = azar(activos());
    f.elements.interno.value = it.id; f.elements.fecha.value = F.iso(F.addD(F.hoy0(), R(1, 6))); f.elements.hora.value = "10:30";
    f.elements.lugar.value = azar(["Policlínica San José", "Hospital", "ASSE Libertad"]); f.elements.esp.value = azar(["Psiquiatra", "Dentista", "Médico general"]);
    f.elements.monto.value = String(azar([200, 300, 500]));
    if (f.elements.rep && Math.random() < 0.25) f.elements.rep.value = "cada semana";
    const antes = store.lista("turnos").length;
    await enviar(f); await W(60); const c = dlg(); if (c) { const si = boton("Sí", c) || boton("Igual", c) || boton("Anotar", c); if (si) si.click(); else cerrarTodo(); await W(60); }
    if (store.lista("turnos").length <= antes) falla("Médicos", "El turno no se guardó"); else cnt("turnos");
  }
  // los turnos de ayer o antes: anotar cómo fue
  const pas = store.lista("turnos").filter(t => t.estado === "pendiente" && t.fecha < F.iso(F.hoy0()) && activos().some(a => a.id === t.internoId));
  for (const t of pas.slice(0, 3)) {
    await ir("medicos"); const tar = [...main().querySelectorAll(".int")].find(b => b.textContent.includes(t.nombre) && b.textContent.includes(F.fd(F.parse(t.fecha))));
    if (!tar) { falla("Médicos", "Un turno que ya pasó no aparece en Próximos para anotar cómo fue"); continue; }
    tar.click(); await W(80); const d = dlg(); const fue = Math.random() < 0.85;
    const b = boton(fue ? "Fue al médico" : "No fue", d); if (!b) { falla("Médicos", "No aparece «Fue al médico / No fue» en un turno pasado"); cerrarTodo(); continue; }
    b.click(); await W(80); const d2 = dlg(); d2.querySelector("textarea").value = fue ? "Todo bien, control en un mes." : "Se suspendió."; await enviar(d2.querySelector("form"));
    if (store.buscar("turnos", t.id).estado !== (fue ? "fue" : "nofue")) falla("Médicos", "No se guardó si fue o no fue al médico"); else cnt("turnos cerrados");
  }
  // turnos de gente que ya no está
  store.lista("turnos").filter(t => t.estado === "pendiente").forEach(t => { const i = store.buscar("internos", t.internoId); if (!i || i.estado !== "activo") falla("Médicos", "Queda un turno pendiente de alguien que ya no está en la casa"); });
}

async function salidas(dia) {
  S.paso = "salidas"; hora(dia, 9); como(azar([dueno, admin]));
  for (const it of activos()) {
    const c = INT.calc(it);
    if (c.sal && +c.sal === +F.hoy0() && !c.afuera) {
      INT.ficha(it, "salidas"); await W(80); const d = dlg();
      const b = [...d.querySelectorAll("button.btn.pri")].find(x => /Sali/.test(x.textContent));
      if (!b) { falla("Salidas", "El día de la salida no aparece el botón para marcar que salió"); cerrarTodo(); continue; }
      // contención la primera vez
      if (!S.stats["contención"] && it.cont == null) { cerrarTodo(); INT.contencion(it, INT.calc(it).evs.find(e => +e.d === +F.hoy0())); await W(80); const f = dlg().querySelector("form"); const op = [...f.elements.comp.options].filter(o => o.value); f.elements.comp.value = op[op.length - 1].value; await enviar(f); cnt("contención"); INT.ficha(it, "salidas"); await W(80); }
      const b2 = [...dlg().querySelectorAll("button.btn.pri")].find(x => /Sali/.test(x.textContent)); b2.click(); await W(80); cerrarTodo(); cnt("salidas");
      const it2 = store.buscar("internos", it.id); if (!INT.calc(it2).afuera) falla("Salidas", "Después de marcar «Salió», la app no lo cuenta como afuera");
      if (it2.cont) { const comp = store.buscar("internos", it2.cont.id); if (comp && !INT.calc(comp).afuera) falla("Contención", "El que va de contención no figura afuera el día de la salida"); }
    }
  }
}

async function egresosEIngresos(dia, k) {
  S.paso = "egresos/ingresos"; hora(dia, 15); como(dueno);
  if (k === 6 || k === 22) {     // uno se va antes
    const it = azar(activos().slice(5)); INT.egreso(it); await W(80); const f = dlg().querySelector("form");
    f.elements.motivo.value = "Se fue antes"; f.elements.nota.value = "Simulación"; await enviar(f); cnt("egresos");
    const e = store.buscar("internos", it.id); if (e.estado !== "egresado") falla("Egresos", "El egreso no se guardó");
    if (store.buscar("cuartos", it.id)) falla("Egresos", "Al egresar no se libera la cama");
    await ir("internos"); if (main().innerText.includes(it.nombre)) falla("Egresos", "El egresado sigue en la lista de Internos");
    if (k === 22) { INT.ficha(e); await W(80); const b = boton("Deshacer egreso", dlg()); if (!b) falla("Egresos", "No aparece «Deshacer egreso»"); else { b.click(); await W(80); const si = boton("Sí, deshacer", dlg()); si && si.click(); await W(80); if (store.buscar("internos", it.id).estado !== "activo") falla("Egresos", "Deshacer egreso no lo vuelve a la casa"); else cnt("egreso deshecho"); } cerrarTodo(); }
  }
  if (k === 14) {                // uno termina el tratamiento y sigue en el Destallo
    const it = activos().map(i => ({ i, c: INT.calc(i) })).sort((a, b) => a.c.fin - b.c.fin)[0].i;
    INT.egreso(it); await W(80); const f = dlg().querySelector("form"); f.elements.motivo.value = "Terminó tratamiento"; f.elements.motivo.dispatchEvent(new Event("change"));
    if (f.elements.destallo) f.elements.destallo.checked = true; await enviar(f); cnt("destallo");
    const e = store.buscar("internos", it.id); if (!e.destallo) falla("Destallo", "Al egresar con «Sigue haciendo el destallo» no queda en el Destallo");
  }
  if (k % 9 === 3) {             // ingreso nuevo (como lo deja la ficha de ingreso)
    const nombre = NOMBRES[(k / 9 | 0) % NOMBRES.length];
    const it = store.guardar("internos", { nombre, cedula: String(R(4000000, 5999999)), ingreso: F.iso(F.hoy0()), tipo: Math.random() < 0.5 ? "Privado" : "MIDES", estado: "activo", meds: { desayuno: "", almuerzo: "", merienda: "", cena: Math.random() < 0.6 ? "Quetiapina 25 mg" : "" } }, { accion: "Ingreso", detalle: nombre });
    cnt("ingresos"); hora(dia, 16); await ir("hoy");
    if (!main().innerText.includes("No tiene cama")) falla("Hoy", "Un ingreso nuevo sin cama no aparece en «Para atender»");
    await ir("internos"); if (!main().innerText.includes(nombre)) falla("Internos", "El ingreso nuevo no aparece en la lista");
    const ord = activos(); if (ord[ord.length - 1].id !== it.id) falla("Internos", "El ingreso nuevo no queda último (orden por fecha de ingreso)");
  }
}

async function semana(dia) {
  S.paso = "cuartos de la semana"; hora(dia, 12); como(dueno);
  await ir("cuartos");
  if ([...main().querySelectorAll(".chip")].find(c => /Sectores/.test(c.textContent))) [...main().querySelectorAll(".chip")].find(c => /Sectores/.test(c.textContent)).click();
  await W(80);
  const bs = boton("Borrar todos los sectores", document) || (() => { const m = main().querySelector(".mas-movil"); return null; })();
  if (bs) { bs.click(); await W(80); const si = boton("Sí, borrar sectores", dlg()); si && si.click(); await W(80); }
  const sectores = (store.ajustes().sectores || ["Cocina", "Panadería", "Huerta", "Almox"]);
  activos().slice(0, 8).forEach((i, n) => CU.ponerSector(i, sectores[n % sectores.length]));
  await W(60);
  activos().slice(0, 8).forEach(i => { const c = store.buscar("cuartos", i.id); if (!c || c.cuarto !== "tropilla") falla("Cuartos", "Alguien con sector no quedó en Tropilla"); });
  [...main().querySelectorAll(".chip")].find(c => /Cuartos/.test(c.textContent))?.click(); await W(80);
  const rot = boton("Rotar cuartos", document); if (!rot) { falla("Cuartos", "No aparece «Rotar cuartos»"); return; }
  rot.click(); await W(120); const ok = boton("Confirmar", dlg()); if (!ok) { falla("Cuartos", "La rotación no muestra «Confirmar»"); cerrarTodo(); return; } ok.click(); await W(120); cnt("rotaciones");
  // revisar camas: capacidad y que nadie quede sin cama
  const A = {}; store.lista("cuartos").forEach(c => { if (activos().some(a => a.id === c.id)) (A[c.cuarto || ""] = A[c.cuarto || ""] || []).push(c.id); });
  const cfg = store.ajustes().cuartos || [];
  (Array.isArray(cfg) ? cfg : []).forEach(q => { if (q.camas && (A[q.id] || []).length > q.camas) falla("Cuartos", "La rotación pone más gente que camas en el cuarto " + q.id); });
  const sin = activos().filter(i => { const c = store.buscar("cuartos", i.id); return !c || !c.cuarto; });
  if (sin.length) falla("Cuartos", "Después de rotar quedan " + sin.length + " sin cama (" + sin.map(s => s.nombre).join(", ") + ")");
  store.lista("cuartos").forEach(c => { const i = store.buscar("internos", c.id); if (!i || i.estado !== "activo") { if (c.cuarto && c.cuarto !== "fuera") falla("Cuartos", "Queda en un cuarto alguien que ya no está en la casa"); } });
}

async function mensualidad(dia) {
  S.paso = "mensualidad"; hora(dia, 10); como(azar([dueno, admin]));
  await ir("mas/mensualidad"); await W(80);
  const hoyD = F.hoy0();
  const lis = [...main().querySelectorAll("label.int")];
  for (const l of lis) {
    const nom = l.querySelector(".nom")?.textContent, it = store.lista("internos").find(i => i.nombre === nom);
    if (!it) continue;
    if (it.estado !== "activo" && !l.querySelector("input").checked) falla("Mensualidad", "Le aparece para cobrar a alguien que ya no está (" + it.estado + ")");
    if (it.tipo === "MIDES") falla("Mensualidad", "En Privados aparece alguien del MIDES");
    if (/HOY/.test(l.textContent) && !l.querySelector("input").checked) {
      const dIng = F.parse(it.ingreso).getDate(), fin = new RD(hoyD.getFullYear(), hoyD.getMonth() + 1, 0).getDate();
      if (Math.min(dIng, fin) !== hoyD.getDate()) falla("Mensualidad", "Dice «Le toca HOY» a alguien que no cobra hoy");
      l.querySelector("input").click(); await W(80); cnt("pagos");
    }
  }
}

async function despensa(dia) {
  S.paso = "despensa"; hora(dia, 18); como(azar([dueno, admin]));
  await ir("despensa"); await W(60);
  const t = main().innerText; if (!t || t.length < 30) falla("Despensa", "La despensa se ve vacía");
  store.lista("productos").forEach(p => { if (Number(p.stock) < 0) falla("Despensa", "Hay un producto con stock negativo (" + p.nombre + ")"); });
}

async function buscador() {
  S.paso = "buscador"; como(dueno); await ir("internos");
  const it = azar(activos()), inp = main().querySelector(".buscar input");
  inp.value = it.nombre.split(" ")[1].slice(0, 3); inp.dispatchEvent(new Event("input")); await W(80);
  const vis = [...main().querySelectorAll(".int")].filter(x => x.offsetParent !== null).map(x => x.textContent);
  if (!vis.some(v => v.includes(it.nombre))) falla("Buscador", "Buscar por apellido no encuentra a la persona");
  inp.value = ""; inp.dispatchEvent(new Event("input"));
}

async function hoyPantalla(dia) {
  S.paso = "Hoy"; hora(dia, 8); como(azar(U)); await ir("hoy");
  const t = main().innerText;
  if (!t || t.length < 40) falla("Hoy", "La pantalla Hoy sale vacía");
  if (/NaN|undefined|Invalid Date/.test(t)) falla("Hoy", "Aparece texto roto (NaN/undefined) en Hoy");
  for (const m of ["internos", "medicacion", "cuartos", "medicos", "despensa", "bitacora", "mas"]) { await ir(m); const x = main().innerText; if (/NaN|undefined|Invalid Date|\[object/.test(x)) falla("Pantallas", "Texto roto en " + m + ": " + (x.match(/.{0,30}(NaN|undefined|Invalid Date|\[object).{0,20}/) || [""])[0]); }
}

export async function correr(dias = 40) {
  try {
    for (let k = 0; k < dias; k++) {
      S.dia = k + 1; const dia = F.addD(inicio, k);
      await hoyPantalla(dia);
      await salidas(dia);
      await medicacion(dia, "desayuno", 8); await medicacion(dia, "almuerzo", 13); await medicacion(dia, "merienda", 17); await medicacion(dia, "cena", 21);
      await bitacora(dia);
      await medicos(dia, k);
      await egresosEIngresos(dia, k);
      if (dia.getDay() === 5) await semana(dia);
      await mensualidad(dia);
      if (dia.getDay() === 6) await despensa(dia);
      if (k % 10 === 0) { await usuarioSinPermiso(); await buscador(); }
      cerrarTodo();
      S.log.push("Día " + (k + 1) + " " + F.fd(dia) + " ok");
    }
  } catch (e) { S.errores.push("CORTE día " + S.dia + " · " + S.paso + " · " + (e && e.stack || e)); }
  window.Date = RD; offset = 0; S.hecho = true;
}
