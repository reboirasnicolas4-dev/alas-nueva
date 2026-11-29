// Reconoce en una nota de la Bitácora si se habla de un turno médico con fecha.
// No inventa: solo propone si hay una palabra médica Y una fecha clara (hoy o más adelante).
// La app siempre pregunta antes de agendar.

const MEDICO = /\b(m[eé]dic[oa]s?|doctor[a]?|dra?\.|consulta|turno|psiquiatr[ao]|psic[oó]log[oa]|dentista|odont[oó]log[oa]|an[aá]lisis|estudios?|ecograf[ií]a|radiograf[ií]a|placa|tomograf[ií]a|resonancia|electro|policl[ií]nica|hospital|sanatorio|mutualista|asse|casmu|cardi[oó]log[oa]|traumat[oó]log[oa]|oftalm[oó]log[oa]|dermat[oó]log[oa]|ginec[oó]log[oa]|nutricionista|vacuna|control m[eé]dico|carn[eé] de salud)\b/i;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const sinTildes = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ISO = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

/** Devuelve { fecha: "aaaa-mm-dd", hora: "hh:mm" | "", especialidad: "" } o null */
export function detectarTurno(texto, hoy = new Date()) {
  if (!texto || !MEDICO.test(texto)) return null;
  const t = sinTildes(texto), base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  let f = null, m;
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    let y = m[3] ? Number(m[3]) : base.getFullYear(); if (y < 100) y += 2000;
    f = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && f < base && (base - f) / 864e5 > 60) f = new Date(y + 1, Number(m[2]) - 1, Number(m[1])); // "el 5/1" escrito en diciembre
    if (f.getMonth() !== Number(m[2]) - 1) f = null;
  } else if ((m = t.match(new RegExp("\\b(\\d{1,2}) de (" + MESES.join("|") + ")\\b")))) {
    const mes = MESES.indexOf(m[2]); f = new Date(base.getFullYear(), mes, Number(m[1]));
    if (f < base && (base - f) / 864e5 > 60) f = new Date(base.getFullYear() + 1, mes, Number(m[1]));
  } else if (/\bpasado manana\b/.test(t)) f = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 2);
  else if (/\bmanana\b/.test(t) && !/\b(de|a la|por la|esta) manana\b/.test(t)) f = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  else if (/\bhoy\b/.test(t)) f = base;
  else if ((m = t.match(new RegExp("\\b(el |este |el proximo |proximo )(" + DIAS.join("|") + ")\\b")))) {
    const d = DIAS.indexOf(m[2]); let n = (d - base.getDay() + 7) % 7; if (n === 0) n = 7;
    f = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
  }
  if (!f || isNaN(f) || f < base) return null;
  let hora = "";
  if ((m = t.match(/\b(\d{1,2})[:.](\d{2})\s*(hs?|horas)?\b/)) && Number(m[1]) < 24 && !t.includes(m[0] + "/")) hora = m[1].padStart(2, "0") + ":" + m[2];
  else if ((m = t.match(/\ba las (\d{1,2})\b/)) || (m = t.match(/\b(\d{1,2})\s*(hs|horas)\b/))) { const n = Number(m[1]); if (n < 24) hora = String(n).padStart(2, "0") + ":00"; }
  const esp = (texto.match(/\b(psiquiatr[ao]|psic[oó]log[oa]|dentista|odont[oó]log[oa]|cardi[oó]log[oa]|traumat[oó]log[oa]|oftalm[oó]log[oa]|dermat[oó]log[oa]|ginec[oó]log[oa]|nutricionista|ecograf[ií]a|radiograf[ií]a|tomograf[ií]a|resonancia|an[aá]lisis|carn[eé] de salud)\b/i) || [])[0] || "";
  return { fecha: ISO(f), hora, especialidad: esp ? esp[0].toUpperCase() + esp.slice(1) : "" };
}
