/* =====================================================================
   ALAS V2 · SERVIDOR  (Apps Script nuevo, aparte de los de la app actual)
   - copiarDatosDePrueba(): LEE las planillas de la app actual (permiso de SOLO LECTURA)
     y copia los datos a la base nueva (Firestore del proyecto alas-v2-bb7f0).
     No escribe nada en las planillas ni en las apps actuales.
   ===================================================================== */
const PROYECTO = "alas-v2-bb7f0";
const ZONA = "America/Montevideo";
const BASE_INTERNOS = "1080YulHbPg5JiyBVSfziPO_byBDrHsyBYWg3062-jw4";
const BASE_MEDICOS = "1GsimXo7c6tYlp5XO1CnG0vBmQxXtUjXa2DO190LKr94";
const BASE_DESPENSA = "1kyyY3ITRUXtbDU5UC2IVnYQRxhcezvz-QojcE0m-IKE";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];

/* ---------- Lectura (solo lectura) ---------- */
function filas_(libro, hoja) {
  // Lectura con el servicio de Google Sheets y permiso de SOLO LECTURA (no puede escribir en las planillas)
  let v;
  try { v = Sheets.Spreadsheets.Values.get(libro, "'" + hoja + "'", { valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "FORMATTED_STRING" }).values || []; }
  catch (e) { if (/parse range|analizar el rango|Unable to parse/i.test(String(e.message))) return []; throw e; }
  if (v.length < 2) return [];
  const cab = v[0].map(c => norm_(c));
  return v.slice(1).filter(f => f.some(x => x !== "" && x !== null)).map(f => { const o = {}; cab.forEach((c, i) => { if (c) o[c] = f[i] === undefined ? "" : f[i]; }); return o; });
}
function norm_(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, ""); }
function txt_(v) { return v === null || v === undefined ? "" : (v instanceof Date ? Utilities.formatDate(v, ZONA, "yyyy-MM-dd HH:mm") : String(v)).trim(); }
function fecha_(v) { // -> "yyyy-MM-dd"
  if (v instanceof Date) return Utilities.formatDate(v, ZONA, "yyyy-MM-dd");
  const s = String(v || "").trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[1] + "-" + m[2] + "-" + m[3];
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
  return "";
}
function instante_(v) { // -> ISO con hora
  if (v instanceof Date) return v.toISOString();
  const s = String(v || "").trim(); let m;
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/))) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0)).toISOString();
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/))) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0)).toISOString();
  return new Date().toISOString();
}
const ced_ = c => String(c || "").replace(/\D/g, "");
const nom_ = n => norm_(n);

/* ---------- Escritura en la base nueva (Firestore por REST) ---------- */
function valor_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor_) } };
  if (typeof v === "object") { const f = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) f[k] = valor_(v[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
}
function escribir_(col, docs) {
  const base = "projects/" + PROYECTO + "/databases/(default)/documents/";
  for (let i = 0; i < docs.length; i += 400) {
    const writes = docs.slice(i, i + 400).map(d => ({ update: { name: base + col + "/" + String(d.id).replace(/\//g, "_"), fields: valor_(d).mapValue.fields } }));
    const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/" + base.replace(/\/documents\/$/, "/documents") + ":commit", {
      method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ writes }) });
    if (r.getResponseCode() !== 200) throw new Error(col + ": " + r.getResponseCode() + " " + r.getContentText().slice(0, 300));
  }
  return docs.length;
}

/* ---------- Copia de prueba ---------- */
/* Campos que carga solo la app nueva: una copia desde la app actual no los borra */
const CONSERVAR_ = ["recetas", "limpioDesde", "sigueMotivo", "mesesTrat", "fuma"];
let PREVIOS_ = null;   // copiaLimpia guarda acá los internos antes de vaciar
function copiarDatosDePrueba() {
  const res = {}, porCed = {}, porNom = {};
  const indice = o => { if (ced_(o.cedula)) porCed[ced_(o.cedula)] = o; porNom[nom_(o.nombre)] = o; };
  const buscar = (ced, nombre) => porCed[ced_(ced)] || porNom[nom_(nombre)] || null;

  // Internos activos
  const internos = filas_(BASE_INTERNOS, "Internos").filter(f => txt_(f.nombredelinterno || f.nombre)).map((f, i) => {
    const hs = txt_(f.horasal), o = { id: txt_(f.id) || "i" + (i + 1), nombre: txt_(f.nombredelinterno || f.nombre), cedula: txt_(f.cedula), ingreso: fecha_(f.fechadeingreso), tipo: txt_(f.tipo) || "Privado",
      meds: { desayuno: txt_(f.desayuno), almuerzo: txt_(f.almuerzo), merienda: txt_(f.merienda), cena: txt_(f.cena) },
      salio: fecha_(f.salioel), vuelve: fecha_(f.vuelveel), noSalio: fecha_(f.nosalioel), salioConf: fecha_(f.salioconf), horaSal: (hs.match(/(\d{1,2}:\d{2})/) || [""])[0], foto: "", estado: "activo" };
    indice(o); return o; });
  // Egresados
  const egresados = filas_(BASE_INTERNOS, "Egresados").filter(f => txt_(f.nombre)).map((f, i) => {
    const o = { id: txt_(f.id) || "e" + (i + 1), nombre: txt_(f.nombre), cedula: txt_(f.cedula), ingreso: fecha_(f.fechadeingreso) || fecha_(f.fechadeegreso), tipo: txt_(f.tipo) || "Privado", meds: {}, estado: "egresado", foto: "",
      egreso: { fecha: fecha_(f.fechadeegreso), motivo: txt_(f.motivo) || "Otro", nota: txt_(f.nota) } };
    if (porCed[ced_(o.cedula)] && porCed[ced_(o.cedula)].estado === "activo") o.id = "e-" + o.id;
    indice(o); return o; });
  // Destallo: se marca en el egresado (o se crea si no está)
  filas_(BASE_INTERNOS, "Destallo").filter(f => txt_(f.nombre)).forEach((f, i) => {
    let o = buscar(f.cedula, f.nombre);
    if (!o || o.estado !== "egresado") { o = { id: "d" + (i + 1), nombre: txt_(f.nombre), cedula: txt_(f.cedula), ingreso: fecha_(f.fecha), tipo: "Privado", meds: {}, estado: "egresado", foto: "", egreso: { fecha: fecha_(f.fecha), motivo: "Terminó tratamiento", nota: "" } }; egresados.push(o); indice(o); }
    o.destallo = { desde: fecha_(f.fecha), nota: txt_(f.nota), hasta: fecha_(f.terminoel), motivo: txt_(f.motivodesalida), notaSalida: txt_(f.notadesalida) };
  });
  // Lo que solo existe en la app nueva (recetas, «Limpio desde», «Por qué sigue», duración) se conserva
  const previos = PREVIOS_ || leer_("internos"), porId = {}, porCedP = {};
  previos.forEach(p => { porId[p.id] = p; if (ced_(p.cedula)) porCedP[ced_(p.cedula)] = p; });
  internos.concat(egresados).forEach(o => { const p = porId[o.id] || porCedP[ced_(o.cedula)]; if (!p) return;
    CONSERVAR_.forEach(k => { if (p[k] !== undefined && p[k] !== "" && (o[k] === undefined || o[k] === "")) o[k] = p[k]; }); });
  res.internos = escribir_("internos", internos.concat(egresados));

  // Medicación entregada
  const ents = filas_(BASE_INTERNOS, "Entregas medicación").filter(f => fecha_(f.fecha) && txt_(f.id)).map(f => {
    const t = norm_(f.toma), fe = fecha_(f.fecha);
    return { id: fe + "|" + t + "|" + txt_(f.id), fecha: fe, toma: t, internoId: txt_(f.id), nombre: txt_(f.interno), estado: /no/i.test(txt_(f.estado)) ? "no" : "dada", motivo: txt_(f.motivo), medicacion: txt_(f.medicacion), usuario: txt_(f.usuario), hora: txt_(f.hora).slice(-5) };
  });
  res.entregas = escribir_("entregas", ents);

  // Cuartos y rotaciones
  res.cuartos = escribir_("cuartos", filas_(BASE_INTERNOS, "Cuartos").filter(f => txt_(f.id)).map(f => {
    const s = txt_(f.sector), c = txt_(f.cuarto), fuera = /fuera/i.test(s) || /fuera/i.test(c);
    return { id: txt_(f.id), sector: fuera ? "" : s, cuarto: fuera ? "" : (s ? "tropilla" : c), fuera, antes: txt_(f.antes) }; }));
  res.rotaciones = escribir_("rotaciones", filas_(BASE_INTERNOS, "Rotaciones").map((f, i) => ({ id: "rot" + (i + 1), fecha: instante_(f.fecha), por: txt_(f.guardadopor), cambios: txt_(f.cambios).split(/\n|;\s*/).filter(String), reparto: {} })));

  // Bitácora y tareas
  res.bitacora = escribir_("bitacora", filas_(BASE_INTERNOS, "Bitacora").filter(f => txt_(f.id)).map(f => {
    const cat = norm_(f.categoria), pr = norm_(f.prioridad), ints = txt_(f.internos).split(/[,;]\s*/).filter(String);
    const o = buscar(String(f.cedulas || "").split(/[,;]/)[0], String(f.nombres || "").split(/[,;]/)[0]);
    return { id: txt_(f.id), fecha: instante_(f.fecha), tipo: pr === "urgente" || cat === "urgente" ? "urgente" : cat === "familiar" ? "familiar" : "interno",
      internoId: (o && o.id) || ints[0] || "", nombre: txt_(f.nombres) || (o && o.nombre) || "", texto: txt_(f.texto), quien: txt_(f.operador) || txt_(f.quien), email: txt_(f.email), anulado: txt_(f.anulado), editado: txt_(f.editado), antes: txt_(f.antes) }; }));
  res.tareas = escribir_("tareas", filas_(BASE_INTERNOS, "Tareas Bitacora").filter(f => txt_(f.id)).map(f => ({ id: txt_(f.id), titulo: txt_(f.titulo), estado: /hech/i.test(txt_(f.estado)) ? "hecho" : "pendiente",
    creada: instante_(f.creada), creadapor: txt_(f.creadapor), hecha: txt_(f.hecha), anulado: txt_(f.anulado) })));

  // Registro, fichas de ingreso y mensualidad
  res.registro = escribir_("registro", filas_(BASE_INTERNOS, "Registro").map((f, i) => ({ id: "old" + (i + 1), fecha: instante_(f.fecha), usuario: txt_(f.usuario), accion: txt_(f.accion), internoId: txt_(f.id), detalle: [txt_(f.interno), txt_(f.detalle)].filter(String).join(": ") })));
  res.fichas = escribir_("fichas", filas_(BASE_INTERNOS, "Fichas de ingreso").filter(f => txt_(f.id)).map(f => ({ id: txt_(f.id), ingreso: fecha_(f.fechadeingreso), nombre: txt_(f.nombre), cedula: txt_(f.cedula), por: txt_(f.guardadapor), act: txt_(f.actualizada), datos: txt_(f.datos) || "{}" })));
  res.mensualidad = escribir_("mensualidad", filas_(BASE_INTERNOS, "Mensualidad").filter(f => txt_(f.id)).map(f => {
    const m = txt_(f.mes).toLowerCase().match(/([a-zá-ú]+) de (\d{4})/), mes = m ? m[2] + "-" + ("0" + (MESES.indexOf(m[1].replace("septiembre", "setiembre")) + 1)).slice(-2) : txt_(f.clave).slice(0, 7);
    return { id: mes + "|" + txt_(f.id), mes, internoId: txt_(f.id), nombre: txt_(f.nombre), tildado: instante_(f.tildadoel), por: txt_(f.por) }; }));

  // Médicos
  const VIA = { "falta pedir": "sin", "pedido a la familia": "pedido", "plata recibida": "recibido", "no precisa": "no" };
  const EST = { pendiente: "pendiente", fue: "fue", "no fue": "nofue" };
  res.turnos = escribir_("turnos", filas_(BASE_MEDICOS, "Turnos").filter(f => txt_(f.id)).map(f => {
    const o = buscar("", f.interno), notas = txt_(f.notas).split("\n"), x = { medio: "", sale: "", lleva: [] }, resto = [];
    notas.forEach(l => { let m; if ((m = l.match(/^🚐 Va en: (.+)$/))) x.medio = m[1].trim(); else if ((m = l.match(/^🕒 Sale: (.+)$/))) x.sale = m[1].trim(); else if ((m = l.match(/^Lleva: ?(.*)$/))) x.lleva = m[1].split(",").map(s => s.trim()).filter(String); else if (l.trim()) resto.push(l); });
    return { id: txt_(f.id), internoId: (o && o.id) || "", nombre: txt_(f.interno), fecha: fecha_(f.fecha), hora: txt_(f.hora), lugar: txt_(f.lugar), especialidad: txt_(f.medicooespecialidad), acompana: txt_(f.quienlolleva),
      medio: x.medio, sale: x.sale, lleva: x.lleva, monto: txt_(f.montoviaticos).replace(/\D/g, ""), familia: txt_(f.familiarconquiensehablo), telefono: txt_(f.telefonofamiliar),
      viatico: VIA[txt_(f.viaticos).toLowerCase()] || "sin", estado: EST[txt_(f.estado).toLowerCase()] || "pendiente", notas: resto.join("\n"), anotadoPor: txt_(f.anotadopor), resultado: "" }; }));

  // Despensa
  res.productos = escribir_("productos", filas_(BASE_DESPENSA, "Productos").filter(f => txt_(f.id)).map(f => ({ id: txt_(f.id), nombre: txt_(f.nombre), categoria: txt_(f.categoria) || "Almacén", unidad: txt_(f.unidad) || "u",
    minimo: Number(f.minimo) || 0, stock: Number(f.stock) || 0, habitual: Number(f.habitual) || 0, activo: !/^(false|no|0)$/i.test(txt_(f.activo)), orden: Number(f.orden) || 0,
    medida2: txt_(f.medida2), equiv: Number(f.equiv) || 0, referencia: Number(f.referencia) || 0, bolsas: txt_(f.bolsas).split(/[;,]/).map(Number).filter(n => n > 0) })));
  res.movimientos = escribir_("movimientos", filas_(BASE_DESPENSA, "Movimientos").filter(f => txt_(f.id)).map(f => ({ id: txt_(f.id), fecha: instante_(f.fecha), tipo: txt_(f.tipo), productoId: txt_(f.productoid), producto: txt_(f.producto),
    cantidad: Number(f.cantidad) || 0, unidad: txt_(f.unidad), stockDespues: Number(f.stockdespues) || 0, para: txt_(f.para), quien: txt_(f.quien), nota: txt_(f.nota), lote: txt_(f.lote), anulado: txt_(f.anulado), detalle: txt_(f.detalle), pidio: txt_(f.pidio) })));

  Logger.log(JSON.stringify(res));
  return res;
}

/* ---------- Copia limpia: guarda una copia de la base nueva en Drive, vacía los datos y copia todo de nuevo ----------
   Solo toca la base NUEVA. Usuarios, ajustes, dispositivos, «no juntar», papelera y borradores no se tocan.
   Las planillas de la app actual se LEEN con permiso de solo lectura. */
const COLS_COPIA = ["internos", "entregas", "cuartos", "rotaciones", "bitacora", "tareas", "registro", "fichas", "mensualidad", "turnos", "productos", "movimientos"];
function nombresDocs_(col) {
  const out = []; let tok = "";
  do {
    const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + PROYECTO + "/databases/(default)/documents/" + col + "?pageSize=300&mask.fieldPaths=__x" + (tok ? "&pageToken=" + tok : ""),
      { headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error("listar " + col + ": " + r.getContentText().slice(0, 200));
    const j = JSON.parse(r.getContentText()); (j.documents || []).forEach(d => out.push(d.name)); tok = j.nextPageToken || "";
  } while (tok);
  return out;
}
function vaciar_(col) {
  const nombres = nombresDocs_(col);
  for (let i = 0; i < nombres.length; i += 400) {
    const r = UrlFetchApp.fetch("https://firestore.googleapis.com/v1/projects/" + PROYECTO + "/databases/(default)/documents:commit", { method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() }, payload: JSON.stringify({ writes: nombres.slice(i, i + 400).map(n => ({ delete: n })) }) });
    if (r.getResponseCode() !== 200) throw new Error("vaciar " + col + ": " + r.getContentText().slice(0, 300));
  }
  return nombres.length;
}
function copiaLimpia() {
  copiaSemanal();                                   // 1) respaldo de la base nueva en Drive («Copias Alas v2»)
  PREVIOS_ = leer_("internos");                     // lo que solo tiene la app nueva, para no perderlo
  const antes = {}; COLS_COPIA.forEach(c => antes[c] = vaciar_(c));   // 2) vacía solo los datos
  const res = copiarDatosDePrueba();                // 3) copia todo de la app actual (solo lectura)
  let fotos = 0; try { fotos = copiarFotos(); } catch (e) { Logger.log("fotos: " + e); }
  Logger.log("COPIA LIMPIA · borrados " + JSON.stringify(antes) + " · copiados " + JSON.stringify(res) + " · fotos " + fotos);
  return { antes, res, fotos };
}
