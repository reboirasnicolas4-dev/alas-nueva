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
test("mensualidad: los que no son del Destallo, igual que la regla vieja", () => {
  const r = store.ajustes();
  for (const m of ["2026-10", "2026-11", "2026-12", "2027-01", "2027-03"]) {
    const [y, mm] = m.split("-").map(Number), ini = new Date(y, mm - 1, 1), fin = new Date(y, mm, 0);
    const dc = i => new Date(y, mm - 1, Math.min(parse(i.ingreso).getDate(), fin.getDate()));
    const viejo = store.lista("internos").filter(i => parse(i.ingreso) <= fin && (i.estado === "activo" || (i.egreso && parse(i.egreso.fecha) >= ini))).sort(porIngreso)
      .filter(i => { const c = dc(i), f = addM(parse(i.ingreso), mesesDe(i, r)); if (parse(i.ingreso) > c || (c >= f && i.estado !== "activo")) return false; if (i.estado === "activo") return true; return !!store.buscar("mensualidad", m + "|" + i.id); }).map(i => i.id);
    const nuevo = E.paganEnMes(m).filter(i => !E.esDestalloEnMes(i, y, mm)).map(i => i.id);
    assert.deepEqual(nuevo, viejo, m);
  }
});
test("mensualidad: los privados del Destallo pagan mientras están en el Destallo", () => {
  const it = { id: "dz", nombre: "Destallo Prueba", ingreso: "2026-01-10", tipo: "Privado", estado: "egresado", meds: {}, destallo: { desde: "2026-10-10" } };
  const busca = m => E.paganEnMes(m).some(i => i.id === "dz");
  store.guardar("internos", it);
  assert.ok(!busca("2026-01") && !E.esDestalloEnMes(it, 2026, 9), "antes del Destallo no es Destallo");
  assert.ok(busca("2026-10") && busca("2026-11") && busca("2027-02"), "en el Destallo sí");
  assert.ok(E.esDestalloEnMes(it, 2026, 11));
  store.guardar("internos", { ...it, destallo: { desde: "2026-10-10", hasta: "2026-12-05" } });
  assert.ok(!busca("2026-12"), "terminó el 5/12: en diciembre ya no");
  store.guardar("mensualidad", { id: "2026-11|dz", mes: "2026-11", internoId: "dz" });
  assert.ok(busca("2026-11"), "noviembre queda como constancia si pagó");
  store.borrar("mensualidad", "2026-11|dz");
  store.guardar("internos", { ...it, tipo: "MIDES", destallo: { desde: "2026-10-10" } });
  assert.ok(!busca("2026-11"), "MIDES del Destallo no");
  store.borrar("internos", "dz");
});

test("viene de otra comunidad: «Limpio desde» adelanta el fin; salidas desde que entró acá", () => {
  const r = store.ajustes(), base = { id: "pz", nombre: "Paolo Prueba", ingreso: "2026-07-04", tipo: "Privado", estado: "activo", meds: {} };
  const sin = calcular(base, parse("2026-12-04"), r), con = calcular({ ...base, limpioDesde: "2026-03-04" }, parse("2026-12-04"), r);
  assert.equal(+sin.fin, +parse("2027-04-04"));
  assert.equal(+con.fin, +parse("2026-12-04")); assert.ok(con.terminado && !sin.terminado);
  assert.ok(con.limpio && con.limpio.startsWith("9 meses"), con.limpio);
  assert.equal(+calcular({ ...base, limpioDesde: "2026-03-04" }, parse("2026-08-01"), r).evs[0].d, +sin.evs[0].d, "primera salida igual: cuenta desde que entró acá");
  store.guardar("internos", { ...base, limpioDesde: "2026-03-04" });
  assert.ok(E.paganEnMes("2027-01").some(i => i.id === "pz"), "sigue activo sin el alta: sigue pagando");
  store.borrar("internos", "pz");
});
