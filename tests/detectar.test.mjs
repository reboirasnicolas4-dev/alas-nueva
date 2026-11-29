import test from "node:test";
import assert from "node:assert/strict";
import { detectarTurno } from "../js/logic/detectar.js";
const hoy = new Date(2026, 10, 29); // domingo 29/11/2026
test("reconoce turnos médicos con fecha", () => {
  assert.deepEqual(detectarTurno("Tiene consulta con el psiquiatra el 3/12 a las 10", hoy), { fecha: "2026-12-03", hora: "10:00", especialidad: "Psiquiatra" });
  assert.equal(detectarTurno("Mañana va al dentista 14:30", hoy).fecha, "2026-11-30");
  assert.equal(detectarTurno("mañana va al dentista 14:30", hoy).hora, "14:30");
  assert.equal(detectarTurno("El jueves tiene médico en la policlínica", hoy).fecha, "2026-12-03");
  assert.equal(detectarTurno("análisis de sangre el 5 de enero", hoy).fecha, "2027-01-05");
  assert.equal(detectarTurno("Turno en ASSE el 2/1", hoy).fecha, "2027-01-02");
});
test("no inventa", () => {
  assert.equal(detectarTurno("Hoy estuvo tranquilo, ayudó en la cocina", hoy), null);          // sin palabra médica
  assert.equal(detectarTurno("Habló con la psicóloga, le fue bien", hoy), null);              // sin fecha
  assert.equal(detectarTurno("Fue al médico el 20/11", hoy), null);           // fecha pasada
  assert.equal(detectarTurno("Fue al médico el 20/11/2026", hoy), null);
  assert.equal(detectarTurno("Se levantó temprano a la mañana, dolor de muela, ver dentista", hoy), null);
  assert.equal(detectarTurno("médico el 31/2", hoy), null);
});
