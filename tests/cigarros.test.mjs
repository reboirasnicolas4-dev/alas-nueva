import test from "node:test";
import assert from "node:assert/strict";
globalThis.Element ??= class {}; globalThis.document ??= { createElement: () => ({ style: {}, append() {}, setAttribute() {}, addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: { classList: { add() {}, remove() {}, toggle() {} } } }; globalThis.window ??= globalThis;
globalThis.localStorage ??= { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
globalThis.sessionStorage ??= globalThis.localStorage;
const store = await import("../js/data/store.js");
store.iniciarPrueba();
const C = await import("../js/modules/cigarros.js");
const { iso, hoy0 } = await import("../js/logic/fechas.js");

test("cigarros: el saldo de un privado es lo que trajo menos lo que se le dio, y se arrastra de un mes a otro", () => {
  const it = { id: "cz", nombre: "Cigarro Prueba", ingreso: "2026-01-10", tipo: "Privado", estado: "activo", fuma: true, meds: {} };
  store.guardar("internos", it);
  store.guardar("cigarrosMov", { id: "m1", fecha: "2026-11-05", tipo: "trajo", internoId: "cz", cajas: 10 });
  for (let d = 1; d <= 12; d++) store.guardar("cigarros", { id: "c|2026-11-" + String(d).padStart(2, "0") + "|cz", fecha: "2026-11-" + String(d).padStart(2, "0"), internoId: "cz", tipo: "Privado" });
  assert.equal(C.saldoDe(it), -2, "trajo 10, se le dieron 12: debe 2");
  store.guardar("cigarrosMov", { id: "m2", fecha: "2026-12-02", tipo: "trajo", internoId: "cz", cajas: 30 });
  const dic = C.datosMes("2026-12").priv.find(f => f.i.id === "cz");
  assert.deepEqual([dic.antes, dic.trajo, dic.dadas, dic.saldo], [-2, 30, 0, 28], "diciembre arranca debiendo 2");
});
test("cigarros: las cajas de MIDES se descuentan de las de Alas", () => {
  const antes = C.stockAlas();
  const it = { id: "cm", nombre: "Mides Prueba", ingreso: "2026-01-10", tipo: "MIDES", estado: "activo", fuma: true, meds: {} };
  store.guardar("internos", it);
  store.guardar("cigarros", { id: "c|" + iso(hoy0()) + "|cm", fecha: iso(hoy0()), internoId: "cm", tipo: "MIDES" });
  assert.equal(C.stockAlas(), antes - 1);
  assert.equal(C.dadaHoy(it), true);
  assert.equal(C.saldoDe(it), 0, "a un MIDES no se le descuenta saldo");
});
