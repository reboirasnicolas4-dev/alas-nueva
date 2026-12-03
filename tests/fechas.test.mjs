// Compara la lógica nueva con la de la app actual (copiada tal cual de registro-k7x2/index.html)
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, parse, iso, addM, DEFAULT_REGLAS, ajustarSal, porIngreso } from "../js/logic/fechas.js";

// ---- Código original de la app actual ----
const O = (() => {
  const DUR = 9, PRIMERA = 3, AV_FIN = 10, AV_SAL = 7, DAY = 864e5;
  const DIAS_SAL = n => n <= 3 ? 3 : 7;
  const AJUSTES_SAL = [{ y: 2026, m: 11, desde: 6, hasta: 20, dia: 13 }, { y: 2026, m: 11, desde: 21, hasta: 31, dia: 0 }];
  const days = (a, b) => Math.round((b - a) / DAY);
  function addM(d, n) { const t = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last)) }
  function fullM(a, b) { let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (addM(a, m) > b) m--; return m }
  function span(a, b) { const m = fullM(a, b), d = days(addM(a, m), b); return m + (m === 1 ? " mes, " : " meses, ") + d + (d === 1 ? " día" : " días") }
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d) };
  function ajustarSal(d) { for (const a of AJUSTES_SAL) if (d.getFullYear() === a.y && d.getMonth() === a.m && d.getDate() >= a.desde && d.getDate() <= a.hasta) return a.dia ? new Date(a.y, a.m, a.dia) : null; return d }
  function planSalidas(ing, fin) { const out = []; for (let n = 1; ; n++) { const d0 = addM(ing, PRIMERA + n - 1); if (d0 >= fin) break; const d = ajustarSal(d0); if (!d) continue; out.push({ n, d, v: new Date(d.getFullYear(), d.getMonth(), d.getDate() + DIAS_SAL(n)) }) } return out }
  function numSalidaD(ing, s) { return Math.max(1, fullM(ing, new Date(s.getFullYear(), s.getMonth(), s.getDate() + 15)) - PRIMERA + 1) }
  return function calc(it, hoy) {
    const pendiente = e => !e.conf;   // app nueva: solo cuenta como afuera si tocaron «Ya salió»
    const ing = parse(it.ingreso), fin = addM(ing, DUR);
    const skip = it.nosalio ? +parse(it.nosalio) : null;
    let man = it.salio && it.vuelve ? { n: numSalidaD(ing, parse(it.salio)), d: parse(it.salio), v: parse(it.vuelve), man: true, conf: !!it.salioconf && it.salioconf === it.salio } : null;
    if (man && !man.conf && +man.d === skip) man = null;
    const evs = planSalidas(ing, fin).filter(p => +p.d !== skip && !(man && man.n === p.n)).map(p => ({ d: p.d, v: p.v }));
    if (man) evs.push(man);
    let vuelve = "";
    for (const e of evs) if (!pendiente(e) && hoy >= e.d && hoy <= e.v) { const r = days(hoy, e.v); vuelve = r === 0 ? "Hoy" : r + (r === 1 ? " día" : " días") }
    const fut = evs.filter(e => e.d >= hoy).sort((a, b) => a.d - b.d);
    let sal = fut.length ? fut[0].d : null;
    return { fin, lleva: ing > hoy ? "Aún no ingresa" : span(ing, hoy), falta: fin <= hoy ? "Cumplido" : span(hoy, fin), sal, salF: sal ? (+sal === +hoy ? "Sale hoy" : span(hoy, sal)) : "", finSoon: fin >= hoy && days(hoy, fin) <= AV_FIN, salSoon: !!sal && days(hoy, sal) <= AV_SAL, vuelve };
  };
})();

// Generador pseudoaleatorio fijo (siempre los mismos casos)
let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const dia = (base, n) => iso(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n));

test("cálculos iguales a la app actual (salvo: afuera solo con «Ya salió») en 20.000 casos", () => {
  const base = new Date(2025, 6, 1);
  for (let k = 0; k < 20000; k++) {
    const it = { ingreso: dia(base, rnd(700)) };
    if (rnd(4) === 0) { const s = dia(parse(it.ingreso), 80 + rnd(200)); it.salio = s; it.vuelve = dia(parse(s), 3 + rnd(5)); if (rnd(2)) it.salioconf = s; }
    if (rnd(5) === 0) it.nosalio = iso(addM(parse(it.ingreso), 3 + rnd(5)));
    const hoy = parse(dia(parse(it.ingreso), rnd(320) - 20));
    const a = O(it, hoy);
    const b = calcular({ ingreso: it.ingreso, salio: it.salio, vuelve: it.vuelve, salioConf: it.salioconf, noSalio: it.nosalio }, hoy, DEFAULT_REGLAS);
    const ctx = JSON.stringify({ it, hoy: iso(hoy) });
    assert.equal(+b.fin, +a.fin, ctx);
    assert.equal(b.lleva, a.lleva, ctx);
    assert.equal(b.falta, a.falta, ctx);
    assert.equal(b.sal ? +b.sal : null, a.sal ? +a.sal : null, ctx);
    if (a.salF) assert.equal(b.salTxt, a.salF, ctx);
    assert.equal(b.finPronto, a.finSoon, ctx);
    assert.equal(b.salPronto, a.salSoon, ctx);
    const vu = b.vuelveEn === null ? "" : b.vuelveEn === 0 ? "Hoy" : b.vuelveEn + (b.vuelveEn === 1 ? " día" : " días");
    assert.equal(vu, a.vuelve, ctx);
  }
});

test("diciembre 2026: del 6 al 20 salen el 13; del 21 al 31 no salen", () => {
  assert.equal(iso(ajustarSal(parse("2026-12-09"))), "2026-12-13");
  assert.equal(ajustarSal(parse("2026-12-25")), null);
  assert.equal(iso(ajustarSal(parse("2026-12-03"))), "2026-12-03");
});

test("orden: el que más tiempo lleva primero", () => {
  const l = [{ nombre: "B", ingreso: "2026-05-01" }, { nombre: "A", ingreso: "2026-02-10" }];
  assert.deepEqual(l.sort(porIngreso).map(x => x.nombre), ["A", "B"]);
});

import { rotar, lugarDe, CUARTOS_DEF } from "../js/logic/cuartos.js";
test("rotación: respeta camas, no juntar, Tropilla y cuarto 3", () => {
  let s = 3; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const ps = Array.from({ length: 22 }, (_, i) => ({ id: "p" + i }));
  const A = {}; ps.forEach((p, i) => A[p.id] = i < 4 ? { sector: "Cocina" } : i < 6 ? { cuarto: "3" } : { cuarto: ["0", "1", "2", "4"][i % 4] });
  const nj = [{ a: "p8", b: "p9" }, { a: "p10", b: "p11" }];
  const r = rotar(ps, A, CUARTOS_DEF, nj, rnd);
  for (const k of ["0", "1", "2", "4"]) assert.ok(Object.values(r.reparto).filter(v => v === k).length <= CUARTOS_DEF.camas[k]);
  assert.ok(!("p0" in r.reparto) && !("p4" in r.reparto), "Tropilla y cuarto 3 no rotan");
  assert.equal(r.choques, 0);
  assert.notEqual(r.reparto.p8, r.reparto.p9);
  assert.equal(r.quedan, 0, "todos cambian de cuarto");
  assert.equal(lugarDe({ sector: "Huerta" }), "tropilla");
});

import { inicioSemana } from "../js/logic/fechas.js";
test("Bitácora: la semana empieza el viernes al mediodía", () => {
  const vie11 = new Date(2026, 11, 4, 11, 59), vie12 = new Date(2026, 11, 4, 12, 0), mar = new Date(2026, 11, 1, 9);
  assert.equal(inicioSemana(vie11).getDate(), 27); // todavía es la semana anterior (vie 27/11)
  assert.equal(inicioSemana(vie12).getDate(), 4);
  assert.equal(inicioSemana(mar).getDate(), 27);
  assert.equal(inicioSemana(mar, 1).getDate(), 20);
});
