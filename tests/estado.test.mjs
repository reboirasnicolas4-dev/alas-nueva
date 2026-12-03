import { test } from "node:test";
import assert from "node:assert/strict";
import * as store from "../js/data/store.js";
import * as E from "../js/data/estado.js";
import { calcular, parse, addD, addM, mesesDe, porIngreso, hoy0 } from "../js/logic/fechas.js";

store.iniciarPrueba(); store.setUsuario({ nombre: "Test", rol: "Dueño" });
const TOMAS = ["desayuno", "almuerzo", "merienda", "cena"];

test("medicación: la regla única da lo mismo que la regla vieja de Medicación", () => {
  const r = store.ajustes();
  for (let k = -20; k < 60; k++) { const f = addD(hoy0(), k);
    for (const t of TOMAS) {
      const viejo = store.lista("internos").filter(i => i.estado === "activo" && String(i.meds?.[t] || "").trim() && parse(i.ingreso) <= f && !calcular(i, f, r).afuera).sort(porIngreso).map(i => i.id);
      assert.deepEqual(E.tomanMedicacion(t, f).map(i => i.id), viejo, t + " " + f);
    } }
});
test("medicación: nunca egresados ni Destallo", () => {
  const it = E.activos()[0]; it.estado = "egresado"; it.destallo = { desde: "2026-11-01" };
  for (const t of TOMAS) assert.ok(!E.tomanMedicacion(t).some(x => x.id === it.id));
  assert.equal(E.estadoDe(it).donde, "destallo");
  it.estado = "activo"; delete it.destallo;
});
test("mensualidad: la regla única da lo mismo que la regla vieja", () => {
  const r = store.ajustes();
  for (const m of ["2026-10", "2026-11", "2026-12", "2027-01", "2027-03"]) {
    const [y, mm] = m.split("-").map(Number), ini = new Date(y, mm - 1, 1), fin = new Date(y, mm, 0);
    const dc = i => new Date(y, mm - 1, Math.min(parse(i.ingreso).getDate(), fin.getDate()));
    const viejo = store.lista("internos").filter(i => parse(i.ingreso) <= fin && (i.estado === "activo" || (i.egreso && parse(i.egreso.fecha) >= ini))).sort(porIngreso)
      .filter(i => { const c = dc(i), f = addM(parse(i.ingreso), mesesDe(i, r)); if (parse(i.ingreso) > c || c >= f) return false; if (i.estado === "activo") return true; return !!store.buscar("mensualidad", m + "|" + i.id); }).map(i => i.id);
    assert.deepEqual(E.paganEnMes(m).map(i => i.id), viejo, m);
  }
});
