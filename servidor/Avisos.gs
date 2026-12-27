/* =====================================================================
   ALAS V2 · SERVIDOR · avisos, resumen por correo, copia semanal y fotos
   Todo sobre la base NUEVA (alas-v2). No toca las apps ni planillas actuales.
   Correr una vez: instalarActivadores()
   ===================================================================== */
const APP_URL = "https://alas-v2-bb7f0.web.app/";
const DIAS_TXT = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/* ---------- Leer la base nueva ---------- */
function desValor_(v) {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(desValor_);
  if ("mapValue" in v) { const o = {}; Object.keys(v.mapValue.fields || {}).forEach(k => o[k] = desValor_(v.mapValue.fields[k])); return o; }
  if ("timestampValue" in v) return v.timestampValue;
  return null;
}
function leer_(col) {
  const out = []; let tok = "";
  do {
    const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + PROYECTO + "/databases/(default)/documents/" + col + "?pageSize=300" + (tok ? "&pageToken=" + tok : ""),
      { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("leer " + col + ": " + r.getContentText().slice(0, 200));
    const j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(d => out.push(desValor_({ mapValue: { fields: d.fields || {} } })));
    tok = j.nextPageToken || "";
  } while (tok);
  return out;
}
function borrarDoc_(col, id) {
  UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + PROYECTO + "/databases/(default)/documents/" + col + "/" + id, { method: "delete", headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
}

/* ---------- Cálculo de salidas (igual que la app) ---------- */
const REGLAS_DEF = { mesesTratamiento: 9, mesesPrimeraSalida: 3, diasSalidaCorta: 3, salidasCortas: 3, diasSalidaLarga: 7,
  excepciones: [{ anio: 2026, mes: 12, desde: 6, hasta: 20, dia: 13 }, { anio: 2026, mes: 12, desde: 21, hasta: 31, dia: 0 }] };
const P_ = s => { const a = String(s).slice(0, 10).split("-").map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const ISO_ = d => Utilities.formatDate(d, ZONA, "yyyy-MM-dd");
const ADD_D = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function addM_(d, n) { const t = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last)); }
function fullM_(a, b) { let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (addM_(a, m) > b) m--; return m; }
/* Igual que la app: los meses se cuentan desde «Limpio desde» (si viene de otra comunidad); las salidas, desde que entró acá.
   Una salida solo cuenta como «está afuera» si tocaron «Ya salió», y termina al tocar «Ya volvió». */
function salidas_(it, r) {
  const ing = P_(it.ingreso), ini = it.limpioDesde && P_(it.limpioDesde) < ing ? P_(it.limpioDesde) : ing;
  const fin = addM_(ini, Number(it.mesesTrat) > 0 ? Number(it.mesesTrat) : r.mesesTratamiento), skip = it.noSalio ? +P_(it.noSalio) : null;
  let man = it.salio && it.vuelve ? { n: Math.max(1, fullM_(ing, ADD_D(P_(it.salio), 15)) - r.mesesPrimeraSalida + 1), d: P_(it.salio), v: P_(it.vuelve), conf: !!it.salioConf && it.salioConf === it.salio, man: true } : null;
  if (man && !man.conf && +man.d === skip) man = null;
  const volvio = it.volvio && it.volvioDe === it.salio ? P_(it.volvio) : null;
  const evs = [];
  for (let n = 1; n < 40; n++) {
    let d = addM_(ing, r.mesesPrimeraSalida + n - 1); if (d >= fin) break;
    const ex = (r.excepciones || []).find(a => d.getFullYear() === a.anio && d.getMonth() === a.mes - 1 && d.getDate() >= a.desde && d.getDate() <= a.hasta);
    if (ex) { if (!ex.dia) continue; d = new Date(ex.anio, ex.mes - 1, ex.dia); }
    if (+d === skip || (man && man.n === n)) continue;
    evs.push({ n, d, v: ADD_D(d, n <= r.salidasCortas ? r.diasSalidaCorta : r.diasSalidaLarga), conf: false });
  }
  if (man) { man.volvio = !!(volvio && man.conf); evs.push(man); }
  return { fin, evs };
}
/* Hora que lo vienen a buscar: vale solo para la salida de ese día */
const horaDe_ = (it, d) => it.horaSal && (!it.horaDe || it.horaDe === ISO_(d)) ? it.horaSal : "";
const hoy_ = () => P_(ISO_(new Date()));
const reglas_ = () => Object.assign({}, REGLAS_DEF, (leer_("ajustes").find(a => a.id === "reglas")) || {});

/* ---------- Avisos al celular ---------- */
function enviar_(token, titulo, cuerpo, tag) {
  const r = UrlFetchApp.fetch("https://fcm.googleapis.com/v1/projects/" + PROYECTO + "/messages:send", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ message: { token, webpush: { notification: { title: titulo, body: cuerpo, icon: APP_URL + "img/icon-alas-192.png", tag: tag || "alas", renotify: true }, fcm_options: { link: APP_URL } } } }) });
  return r.getResponseCode() === 404 || (r.getResponseCode() === 400 && /UNREGISTERED|not a valid/i.test(r.getContentText())) ? "borrar" : r.getResponseCode();
}
function avisar_(tipo, titulo, cuerpo, tag, filtro) {
  let n = 0;
  leer_("dispositivos").filter(d => (d.tipos || []).indexOf(tipo) >= 0 && (!filtro || filtro(d))).forEach(d => {
    const r = enviar_(d.token, titulo, cuerpo, tag); if (r === "borrar") borrarDoc_("dispositivos", d.id); else n++;
  });
  return n;
}
const esAdmin_ = d => d.rol === "Admin" || d.rol === "Dueño";

function avisoSalidas() {
  const hoy = hoy_(), r = reglas_(), salen = {}, vuelven = { 0: [], 1: [] };
  leer_("internos").filter(i => i.estado === "activo" && i.ingreso).forEach(i => salidas_(i, r).evs.forEach(e => {
    const ds = Math.round((e.d - hoy) / 864e5), dv = Math.round((e.v - hoy) / 864e5);
    if (!e.conf && ds >= 0 && ds <= 4) (salen[ds] = salen[ds] || []).push(i.nombre + (horaDe_(i, e.d) ? " · " + horaDe_(i, e.d) : "") + (i.cont && i.cont.d === ISO_(e.d) ? " · con " + i.cont.nombre + " de contención" : ""));
    if (e.conf && !e.volvio && (dv === 0 || dv === 1)) vuelven[dv].push(i.nombre);
  }));
  const L = [], g = (t, l) => { if (l && l.length) L.push(t + ":\n" + l.map(x => "• " + x).join("\n")); };
  g("Sale hoy", salen[0]); g("Sale mañana", salen[1]); for (let k = 2; k <= 4; k++) g("Sale en " + k + " días", salen[k]); g("Vuelve mañana", vuelven[1]); g("Vuelve hoy", vuelven[0]);
  return L.length ? avisar_("salidas", "🚪 Salidas", L.join("\n\n"), "salidas", esAdmin_) : 0;
}

/* Recetas: avisa 7, 3 y 1 día antes, el día que vence y mientras siga vencida */
function recetasPorVencer_(dias) {
  const hoy = hoy_(), out = [];
  leer_("internos").filter(i => i.estado === "activo").forEach(i => (i.recetas || []).forEach(rc => { if (!rc.vence) return;
    const d = Math.round((P_(rc.vence) - hoy) / 864e5); if (d <= dias) out.push({ i, rc, d }); }));
  return out.sort((a, b) => a.d - b.d);
}
const txtVence_ = d => d < 0 ? "venció hace " + (-d) + " d" : d === 0 ? "vence HOY" : d === 1 ? "vence mañana" : "vence en " + d + " días";
function avisoRecetas() {
  const l = recetasPorVencer_(7).filter(x => x.d <= 1 || x.d === 3 || x.d === 7);
  if (!l.length) return 0;
  return avisar_("medicos", "📄 Recetas para pedir", l.map(x => "• " + x.i.nombre + ": " + x.rc.med + " (" + txtVence_(x.d) + ")").join("\n"), "recetas", esAdmin_);
}

function activos_() { const s = {}; leer_("internos").forEach(i => { if (i.estado === "activo") s[i.id] = true; }); return s; }
function avisoMedicos() {
  const hoy = hoy_(), manana = new Date().getHours() < 12, LLEVA = ["Cédula", "Carné de salud", "Estudios", "Receta"], act = activos_();
  leer_("turnos").filter(t => t.estado === "pendiente" && t.fecha && act[t.internoId]).forEach(t => {
    const n = Math.round((P_(t.fecha) - hoy) / 864e5);
    if ((n === 0 && !manana) || (n === -1 && manana)) { avisar_("medicos", "❔ ¿Fue " + t.nombre + " al médico?", (n === 0 ? "Era hoy" : "Era ayer") + (t.hora ? " a las " + t.hora : "") + ". Anotá en la app cómo salió.", "fue-" + t.id); return; }
    if (!((n === 5 && manana) || (n >= 0 && n <= 3))) return;
    const falta = [];
    if (t.viatico === "sin") falta.push("💸 Pedir la plata a la familia" + (t.monto ? " ($" + t.monto + ")" : ""));
    else if (t.viatico === "pedido" && n <= 2) falta.push("⏳ Confirmar que llegue la plata");
    if (n <= 3 && (!t.acompana || !t.medio)) falta.push("🚐 Organizar el viaje");
    if (n <= 1) { const fp = LLEVA.filter(x => (t.lleva || []).indexOf(x) < 0); if (fp.length) falta.push("🪪 Preparar: " + fp.join(", ")); }
    const d = P_(t.fecha), cuando = n === 0 ? "HOY" : n === 1 ? "Mañana" : "En " + n + " días (" + DIAS_TXT[d.getDay()] + " " + t.fecha.slice(8, 10) + "/" + t.fecha.slice(5, 7) + ")";
    avisar_("medicos", (falta.length ? "⚠️ " : "🩺 ") + "Médico: " + t.nombre, cuando + (t.hora ? " a las " + t.hora : "") + (t.lugar ? " en " + t.lugar : "") + (t.contencion ? "\n🤝 Va " + t.contencion + " de contención" : "") + (falta.length ? "\nFALTA:\n" + falta.join("\n") : "\n✅ Todo listo"), "turno-" + t.id);
  });
}

function avisoUrgentes() {
  const props = PropertiesService.getScriptProperties(), desde = props.getProperty("urg_desde") || new Date(Date.now() - 5 * 60e3).toISOString();
  const nuevas = leer_("bitacora").filter(b => b.tipo === "urgente" && !b.anulado && b.fecha > desde).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  nuevas.forEach(b => avisar_("urgentes", "⚠ Urgente: " + b.nombre, b.texto.slice(0, 180) + "\n— " + b.quien, "urg-" + b.id, d => d.email !== b.email));
  if (nuevas.length) props.setProperty("urg_desde", nuevas[nuevas.length - 1].fecha); else if (!props.getProperty("urg_desde")) props.setProperty("urg_desde", desde);
}

/* ---------- Resumen diario por correo (a los Admin) ---------- */
function resumenDiario() {
  const hoy = hoy_(), ayer = ADD_D(hoy, -1), sAyer = ISO_(ayer), r = reglas_(), ints = leer_("internos");
  const act = ints.filter(i => i.estado === "activo" && i.ingreso), salen = [], vuelven = [], terminan = [], ingresaron = [], sinAlta = [];
  act.forEach(i => { const s = salidas_(i, r);
    s.evs.forEach(e => { if (+e.d === +hoy) salen.push(i.nombre + (horaDe_(i, e.d) ? " (" + horaDe_(i, e.d) + ")" : "") + (i.cont && i.cont.d === ISO_(e.d) ? " · con " + i.cont.nombre + " de contención" : "")); if (+e.v === +hoy && e.conf && !e.volvio) vuelven.push(i.nombre); });
    const df = Math.round((s.fin - hoy) / 864e5); if (df >= 0 && df <= 7) terminan.push(i.nombre + " (" + Utilities.formatDate(s.fin, ZONA, "dd/MM") + ")");
    if (df < 0) sinAlta.push(i.nombre + (i.sigueMotivo ? ": " + i.sigueMotivo : ": falta el alta o el egreso"));
    if (i.ingreso === sAyer) ingresaron.push(i.nombre + " (" + i.tipo + ")"); });
  const egresaron = ints.filter(i => i.egreso && i.egreso.fecha === sAyer).map(i => i.nombre + ": " + i.egreso.motivo + (i.egreso.nota ? " · " + i.egreso.nota : ""));
  const urg = leer_("bitacora").filter(b => b.tipo === "urgente" && !b.anulado && b.fecha.slice(0, 10) >= sAyer).map(b => b.nombre + ": " + b.texto.slice(0, 140));
  const noTomo = leer_("entregas").filter(e => e.fecha === sAyer && e.estado === "no").map(e => e.nombre + " (" + e.toma + ")" + (e.motivo ? ": " + e.motivo : ""));
  const enCasa = {}; act.forEach(i => enCasa[i.id] = true);
  const meds = leer_("turnos").filter(t => t.estado === "pendiente" && enCasa[t.internoId] && t.fecha >= ISO_(hoy) && t.fecha <= ISO_(ADD_D(hoy, 3))).map(t => t.fecha.slice(8, 10) + "/" + t.fecha.slice(5, 7) + " " + t.nombre + (t.especialidad ? " · " + t.especialidad : "") + (t.contencion ? " · con " + t.contencion : ""));
  const bloque = (t, l) => "<h3 style='font-family:Georgia;margin:16px 0 4px'>" + t + "</h3>" + (l.length ? "<ul>" + l.map(x => "<li>" + String(x).replace(/</g, "&lt;") + "</li>").join("") + "</ul>" : "<p style='color:#888'>Nada.</p>");
  const html = "<div style='font-family:Arial;max-width:600px'><h2 style='font-family:Georgia;color:#7a4a12'>Alas de Libertad · resumen del " + Utilities.formatDate(hoy, ZONA, "dd/MM/yyyy") + "</h2><p>En la casa: <b>" + act.length + "</b></p>" +
    bloque("🚪 Salen hoy", salen) + bloque("🏠 Vuelven hoy", vuelven) + bloque("🏁 Terminan en 7 días", terminan) + bloque("➕ Ingresaron ayer", ingresaron) + bloque("➖ Egresaron ayer", egresaron) +
    bloque("🏁 Cumplieron el tiempo y siguen", sinAlta) + bloque("📄 Recetas para pedir (7 días)", recetasPorVencer_(7).map(x => x.i.nombre + ": " + x.rc.med + " · " + txtVence_(x.d))) + bloque("⚠ Urgentes desde ayer", urg) + bloque("💊 No tomaron la medicación ayer", noTomo) + bloque("🩺 Médicos en los próximos 3 días", meds) +
    "<p><a href='" + APP_URL + "'>Abrir la app</a></p></div>";
  const para = leer_("usuarios").filter(u => u.rol === "Admin" || u.rol === "Dueño").map(u => u.email).filter(String);
  if (para.length) MailApp.sendEmail({ to: para.join(","), subject: "Alas de Libertad · resumen del día", htmlBody: html });
  avisar_("resumen", "☀ Resumen del día", "En la casa: " + act.length + " · salen hoy: " + salen.length + " · vuelven: " + vuelven.length + " · urgentes: " + urg.length, "resumen");
}

/* ---------- Copia de seguridad diaria (archivo en tu Drive, carpeta «Copias Alas v2») ---------- */
const COLS = ["internos", "entregas", "registro", "usuarios", "cuartos", "turnos", "productos", "movimientos", "bitacora", "tareas", "fichas", "mensualidad", "rotaciones", "nojuntar", "papelera", "cigarros", "cigarrosMov", "ajustes"];
function copiaSemanal() {
  const datos = { fecha: new Date().toISOString() }; COLS.forEach(c => datos[c] = leer_(c));
  const nombre = "Copia Alas v2 " + Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd") + ".json";
  const props = PropertiesService.getScriptProperties();
  let carpeta = props.getProperty("carpeta_copias");
  if (!carpeta) { carpeta = Drive.Files.create({ name: "Copias Alas v2", mimeType: "application/vnd.google-apps.folder" }).id; props.setProperty("carpeta_copias", carpeta); }
  Drive.Files.create({ name: nombre, parents: [carpeta], mimeType: "application/json" }, Utilities.newBlob(JSON.stringify(datos), "application/json", nombre));
  // guarda las 14 últimas (dos semanas)
  const viejas = Drive.Files.list({ q: "'" + carpeta + "' in parents and trashed=false", orderBy: "createdTime desc", fields: "files(id,name)" }).files || [];
  viejas.slice(14).forEach(f => Drive.Files.update({ trashed: true }, f.id));
}

/* ---------- Fotos: copia una miniatura de cada foto de la app actual (solo lectura del Drive) ---------- */
function copiarFotos() {
  const filas = filas_(BASE_INTERNOS, "Internos"), docs = []; let n = 0;
  filas.forEach(f => {
    const id = String(f.id || ""), m = String(f.foto || "").match(/[-\w]{25,}/); if (!id || !m) return;
    try {
      const info = Drive.Files.get(m[0], { fields: "thumbnailLink" });
      if (!info.thumbnailLink) return;
      const img = UrlFetchApp.fetch(info.thumbnailLink.replace(/=s\d+$/, "=s240"), { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() } }).getBlob();
      docs.push({ id, foto: "data:" + (img.getContentType() || "image/jpeg") + ";base64," + Utilities.base64Encode(img.getBytes()) }); n++;
    } catch (e) { Logger.log("foto " + id + ": " + e); }
  });
  // solo cambia el campo foto de cada interno
  const base = "projects/" + PROYECTO + "/databases/(default)/documents/";
  for (let i = 0; i < docs.length; i += 100) {
    const writes = docs.slice(i, i + 100).map(d => ({ update: { name: base + "internos/" + d.id, fields: { foto: { stringValue: d.foto } } }, updateMask: { fieldPaths: ["foto"] }, currentDocument: { exists: true } }));
    UrlFetchApp.fetch("https://firestore.googleapis.com/v1/" + base.replace(/\/$/, "") + ":commit", { method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ writes }) });
  }
  Logger.log(n + " fotos copiadas"); return n;
}

/* ---------- Horarios ---------- */
function cadaMinuto() { try { avisoUrgentes(); } catch (e) { Logger.log(e); } }
function cadaHora() {
  const h = Number(Utilities.formatDate(new Date(), ZONA, "H")), dia = Utilities.formatDate(new Date(), ZONA, "u"), hoy = ISO_(new Date()), props = PropertiesService.getScriptProperties();
  const una = (clave, f) => { if (props.getProperty(clave) !== hoy) { props.setProperty(clave, hoy); try { f(); } catch (e) { Logger.log(clave + ": " + e); } } };
  if (h === 7) { una("resumen", resumenDiario); una("medicos7", avisoMedicos); una("recetas7", avisoRecetas); }
  if (h === 8) una("salidas8", avisoSalidas);
  if (h === 17) { una("medicos17", avisoMedicos); una("salidas17", avisoSalidas); }
}
function copiaDiaria() { copiaSemanal(); }
/* La copia diaria anda sola, aunque los avisos estén apagados */
function instalarCopiaDiaria() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "copiaDiaria").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("copiaDiaria").timeBased().everyDays(1).atHour(3).inTimezone(ZONA).create();
  return verActivadores();
}
function verActivadores() { const l = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()); Logger.log("Activadores: " + (l.join(", ") || "ninguno")); return l; }
function instalarActivadores() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("cadaMinuto").timeBased().everyMinutes(1).create();
  ScriptApp.newTrigger("cadaHora").timeBased().everyHours(1).create();
  ScriptApp.newTrigger("copiaDiaria").timeBased().everyDays(1).atHour(3).inTimezone(ZONA).create();
  return "Activadores instalados: urgentes cada minuto; resumen, médicos y recetas 7 h, médicos 17 h, salidas 8 y 17 h, copia todos los días 3 h";
}

/* ---------- Reglas de seguridad de la base (firestore.rules del proyecto de GitHub) ----------
   publicarReglas(): guarda cuáles había y pone las nuevas. volverReglas(): vuelve a las de antes. */
function reglasApi_(metodo, ruta, cuerpo) {
  const r = UrlFetchApp.fetch("https://firebaserules.googleapis.com/v1/projects/" + PROYECTO + ruta, { method: metodo, contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": PROYECTO }, payload: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.getResponseCode() >= 300) throw new Error(metodo + " " + ruta + ": " + r.getContentText().slice(0, 400));
  return JSON.parse(r.getContentText() || "{}");
}
function reglasActuales_() { const rel = reglasApi_("get", "/releases/cloud.firestore"); const rs = reglasApi_("get", "/" + rel.rulesetName.split("/").slice(2).join("/"));
  return { rulesetName: rel.rulesetName, fuente: ((rs.source && rs.source.files) || [])[0].content }; }
function verReglas() { const a = reglasActuales_(); Logger.log(a.rulesetName + "\n" + a.fuente); return a; }
function publicarReglas() {
  const fuente = UrlFetchApp.fetch("https://raw.githubusercontent.com/" + REPO + "/main/firestore.rules?x=" + Date.now()).getContentText();
  const antes = reglasActuales_();
  if (antes.fuente.trim() === fuente.trim()) { Logger.log("Las reglas ya están al día."); return "sin cambios"; }
  const nuevo = reglasApi_("post", "/rulesets", { source: { files: [{ name: "firestore.rules", content: fuente }] } });   // si tienen un error, falla acá y no se cambia nada
  PropertiesService.getScriptProperties().setProperty("reglas_antes", antes.rulesetName);
  reglasApi_("patch", "/releases/cloud.firestore", { release: { name: "projects/" + PROYECTO + "/releases/cloud.firestore", rulesetName: nuevo.name } });
  Logger.log("Reglas nuevas puestas: " + nuevo.name + " (antes: " + antes.rulesetName + ")"); return nuevo.name;
}
function volverReglas() {
  const antes = PropertiesService.getScriptProperties().getProperty("reglas_antes"); if (!antes) throw new Error("No hay reglas anteriores guardadas.");
  reglasApi_("patch", "/releases/cloud.firestore", { release: { name: "projects/" + PROYECTO + "/releases/cloud.firestore", rulesetName: antes } });
  Logger.log("Volvieron las reglas de antes: " + antes); return antes;
}
/* Prueba las reglas puestas con casos de ejemplo (no escribe nada en la base) */
function probarReglas() {
  const fuente = reglasActuales_().fuente, auth = { uid: "u1", token: { email: "reboirasnicolas4@gmail.com" } }, base = "/databases/(default)/documents/";
  const caso = (esperado, metodo, ruta, datos) => ({ expectation: esperado, request: { auth, method: metodo, path: base + ruta, time: new Date().toISOString() },
    resource: metodo === "update" ? { data: { nombre: "X", ingreso: "2026-01-01" } } : undefined,
    functionMocks: [{ function: "exists", args: [{ anyValue: {} }], result: { value: true } }, { function: "get", args: [{ anyValue: {} }], result: { value: { data: { rol: "Admin" } } } }],
    ...(datos ? { request: { auth, method: metodo, path: base + ruta, time: new Date().toISOString(), resource: { data: datos } } } : {}) });
  const casos = [
    caso("ALLOW", "create", "internos/a1", { nombre: "Prueba", ingreso: "2026-12-01", tipo: "Privado" }),
    caso("DENY", "create", "internos/a2", { nombre: "", ingreso: "2026-12-01" }),
    caso("DENY", "create", "internos/a3", { nombre: "Sin fecha" }),
    caso("ALLOW", "update", "internos/a1", { nombre: "Prueba", ingreso: "2026-12-01", recetas: [] }),
    caso("ALLOW", "create", "entregas/e1", { fecha: "2026-12-01", toma: "cena" }),
    caso("ALLOW", "create", "turnos/t1", { fecha: "2026-12-20" }),
    caso("DENY", "create", "turnos/t2", { fecha: "mañana" })
  ];
  const r = reglasApi_("post", ":test", { source: { files: [{ name: "firestore.rules", content: fuente }] }, testSuite: { testCases: casos } });
  const res = (r.testResults || []).map((t, k) => casos[k].expectation + " " + casos[k].request.method + " " + casos[k].request.path.split("/").slice(-2).join("/") + " → " + t.state);
  Logger.log(res.join("\n")); return res;
}
