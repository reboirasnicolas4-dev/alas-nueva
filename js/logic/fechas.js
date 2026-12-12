// Fechas y cálculos del tratamiento — misma lógica que la app actual de Internos,
// pero con las reglas leídas de Ajustes (no fijas en el código).

export const DAY = 864e5;

export const DEFAULT_REGLAS = {
  mesesTratamiento: 9,
  mesesPrimeraSalida: 3,
  diasSalidaCorta: 3,      // salidas 1.ª a 3.ª: sale y vuelve 3 días después (4 días contando los dos)
  salidasCortas: 3,
  diasSalidaLarga: 7,      // después: una semana
  avisoFinDias: 10,        // amarillo en finalización
  avisoSalidaDias: 7,      // amarillo en próxima salida
  // Excepciones de fechas (mes 1-12). dia 0 = ese período no salen.
  excepciones: [
    { anio: 2026, mes: 12, desde: 6, hasta: 20, dia: 13, nota: "Fiestas: salen todos el 13" },
    { anio: 2026, mes: 12, desde: 21, hasta: 31, dia: 0, nota: "Fiestas: no salen" }
  ]
};

export const parse = s => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
export const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const fd = d => String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
export const days = (a, b) => Math.round((b - a) / DAY);
export const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const hoy0 = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate());

export function toISO(v) {
  v = String(v || "").trim(); if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  const d = new Date(v); return isNaN(d) ? "" : iso(d);
}

// Suma meses manteniendo el día (si el mes es más corto, el último día)
export function addM(d, n) {
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
}
export function fullM(a, b) { let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (addM(a, m) > b) m--; return m; }
export function span(a, b) { const m = fullM(a, b), d = days(addM(a, m), b); return m + (m === 1 ? " mes, " : " meses, ") + d + (d === 1 ? " día" : " días"); }

export function ajustarSal(d, reglas = DEFAULT_REGLAS) {
  for (const a of reglas.excepciones || [])
    if (d.getFullYear() === a.anio && d.getMonth() === a.mes - 1 && d.getDate() >= a.desde && d.getDate() <= a.hasta)
      return a.dia ? new Date(a.anio, a.mes - 1, a.dia) : null;
  return d;
}

const largo = (n, r) => (n <= r.salidasCortas ? r.diasSalidaCorta : r.diasSalidaLarga);

export function planSalidas(ing, fin, r = DEFAULT_REGLAS) {
  const out = [];
  for (let n = 1; n < 40; n++) {
    const d0 = addM(ing, r.mesesPrimeraSalida + n - 1); if (d0 >= fin) break;
    const d = ajustarSal(d0, r); if (!d) continue;
    out.push({ n, d, v: addD(d, largo(n, r)) });
  }
  return out;
}

// Número de salida de una salida puesta a mano (tolera salidas adelantadas o atrasadas)
export const numSalida = (ing, s, r = DEFAULT_REGLAS) => Math.max(1, fullM(ing, addD(s, 15)) - r.mesesPrimeraSalida + 1);

/** Interno: { ingreso, salio?, vuelve?, salioConf?, noSalio? } (fechas ISO).
 *  Devuelve los mismos datos que la columna de la app actual. */
export function calcular(it, hoy, r = DEFAULT_REGLAS) {
  const ing = parse(it.ingreso), ini = inicioTrat(it), fin = addM(ini, mesesDe(it, r));
  const skip = it.noSalio ? +parse(it.noSalio) : null;
  let man = it.salio && it.vuelve ? { n: numSalida(ing, parse(it.salio), r), d: parse(it.salio), v: parse(it.vuelve), man: true, conf: !!it.salioConf && it.salioConf === it.salio } : null;
  if (man && !man.conf && +man.d === skip) man = null;                 // «No salió» también vale para una salida puesta a mano
  const volvio = it.volvio && it.volvioDe === it.salio ? parse(it.volvio) : null;   // tocaron «Ya volvió»
  const evs = planSalidas(ing, fin, r).filter(p => +p.d !== skip && !(man && man.n === p.n)).map(p => ({ n: p.n, d: p.d, v: p.v }));
  if (man) evs.push(man);
  // Solo está afuera si tocaron «Ya salió», y deja de estarlo al tocar «Ya volvió» (o al pasar el día de vuelta).
  // Una salida que llegó y nadie marcó queda «para marcar» (pendSal): sigue en la casa.
  let vuelveEn = null, afuera = null, pendSal = null;
  for (const e of evs) {
    if (hoy < e.d || hoy > e.v) continue;
    if (e.conf) { if (!(e.man && volvio && hoy >= volvio)) { vuelveEn = days(hoy, e.v); afuera = e; } }
    else if (!pendSal || e.d < pendSal.d) pendSal = e;
  }
  // De contención con otro interno: está afuera esos días aunque no sea su salida (si volvió antes, desde ese día ya está en la casa)
  const cs = it.contSal;
  if (cs && cs.d && cs.v && !afuera) {
    const d = parse(cs.d), v = parse(cs.v), antes = cs.antes ? parse(cs.antes) : null;
    if (cs.conf && hoy >= d && hoy <= v && !(antes && hoy >= antes)) { afuera = { d, v, cont: true, de: cs.nombre || "" }; vuelveEn = days(hoy, v); }
  }
  const fut = evs.filter(e => e.d >= hoy).sort((a, b) => a.d - b.d);
  const sal = fut.length ? fut[0] : null;
  return {
    ing, fin, evs, afuera, vuelveEn, pendSal: afuera ? null : pendSal,
    lleva: ing > hoy ? "Aún no ingresa" : span(ing, hoy),
    limpio: +ini < +ing && ing <= hoy ? span(ini, hoy) : null,   // viene de otra comunidad: tiempo limpio total
    falta: fin <= hoy ? "Cumplido" : span(hoy, fin),
    terminado: fin <= hoy,
    sal: sal ? sal.d : null, salNum: sal ? sal.n : null,
    salTxt: sal ? (+sal.d === +hoy ? "Sale hoy" : span(hoy, sal.d)) : "Sin salidas pendientes",
    finPronto: fin >= hoy && days(hoy, fin) <= r.avisoFinDias,
    salPronto: !!sal && days(hoy, sal.d) <= r.avisoSalidaDias,
    saleHoyPendiente: !!sal && +sal.d === +hoy && !sal.conf
  };
}

/** Desde cuándo se cuenta su tratamiento: el día que entró, o «Limpio desde» si viene de otra comunidad */
export const inicioTrat = it => it && it.limpioDesde && parse(it.limpioDesde) < parse(it.ingreso) ? parse(it.limpioDesde) : parse(it.ingreso);
/** Día en que cumple el tiempo de tratamiento */
export const finTrat = (it, r = DEFAULT_REGLAS) => addM(inicioTrat(it), mesesDe(it, r));

/** Meses de tratamiento de este interno: los que decidió el equipo (reingresos) o los de siempre */
export const mesesDe = (it, r = DEFAULT_REGLAS) => Number(it && it.mesesTrat) > 0 ? Number(it.mesesTrat) : r.mesesTratamiento;

export const estaAfuera = (it, f, r = DEFAULT_REGLAS) => {
  const c = calcular(it, f, r); return !!c.afuera;
};

// Toma que corresponde por la hora (igual que la app actual)
export const tomaPorHora = (now = new Date()) => { const h = now.getHours() + now.getMinutes() / 60; return h < 11 ? "desayuno" : h < 15.5 ? "almuerzo" : h < 19 ? "merienda" : "cena"; };

// Orden pedido en todas las apps: el que más tiempo lleva en la casa, primero
export const porIngreso = (a, b) => String(a.ingreso).localeCompare(String(b.ingreso)) || String(a.nombre).localeCompare(String(b.nombre), "es");

/** Inicio de la semana de guardia: el viernes a las 12:00 más reciente */
export function inicioSemana(d = new Date(), atras = 0) {
  const x = new Date(d); x.setHours(12, 0, 0, 0);
  const dif = (x.getDay() - 5 + 7) % 7; x.setDate(x.getDate() - dif);
  if (x > d) x.setDate(x.getDate() - 7);
  x.setDate(x.getDate() - 7 * atras); return x;
}
