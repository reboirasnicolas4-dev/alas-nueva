// Datos INVENTADOS para probar. Ningún nombre, cédula ni medicación es real.
import { iso, hoy0, addD } from "../logic/fechas.js";

const NOMBRES = ["Martín Acosta", "Diego Pereira", "Lucas Fernández", "Matías Rodríguez", "Santiago López", "Facundo Silva",
  "Gonzalo Méndez", "Rodrigo Suárez", "Andrés Cabrera", "Sebastián Núñez", "Joaquín Ramos", "Federico Castro",
  "Bruno Olivera", "Emiliano Sosa", "Agustín Díaz", "Pablo Vázquez", "Nahuel Correa", "Maximiliano Rivas",
  "Ignacio Benítez", "Thiago Morales", "Cristian Duarte", "Franco Medina", "Leandro Pintos", "Kevin Rosas"];
const MEDS = ["", "", "Med. A 10 mg", "Med. B 25 mg ½", "Med. C 5 mg", "Med. D 50 mg + Med. E 1 mg"];
const SECTORES = ["Cocina", "Huerta", "Almox", "Panadería", "Animales"];

export function datosDePrueba() {
  const hoy = hoy0();
  let s = 7; const r = n => { s = (s * 9301 + 49297) % 233280; return Math.floor(s / 233280 * n); };
  const internos = NOMBRES.map((nombre, i) => {
    const ingreso = iso(addD(hoy, -(8 + i * 11 + r(6))));
    const meds = {}; for (const t of ["desayuno", "almuerzo", "merienda", "cena"]) meds[t] = MEDS[r(MEDS.length)];
    return { id: "i" + (i + 1), nombre, cedula: (1 + r(5)) + "." + (100 + r(900)) + "." + (100 + r(900)) + "-" + r(10),
      ingreso, tipo: i % 2 ? "MIDES" : "Privado", meds, estado: "activo", foto: "" };
  });
  // Uno que está de salida ahora mismo, puesto a mano
  const fuera = internos[9]; fuera.salio = iso(addD(hoy, -1)); fuera.vuelve = iso(addD(hoy, 2)); fuera.salioConf = fuera.salio;

  const egresados = [
    { nombre: "Héctor Ibarra", motivo: "Terminó tratamiento", dias: 20 }, { nombre: "Walter Gómez", motivo: "Se fue antes", dias: 45 },
    { nombre: "Rubén Paz", motivo: "Derivado", dias: 70 }
  ].map((e, i) => ({ id: "e" + (i + 1), nombre: e.nombre, cedula: "9.000.00" + i + "-1", ingreso: iso(addD(hoy, -(e.dias + 270))), tipo: i ? "MIDES" : "Privado",
    meds: {}, estado: "egresado", egreso: { fecha: iso(addD(hoy, -e.dias)), motivo: e.motivo, nota: "" } }));
  egresados[0].destallo = { desde: iso(addD(hoy, -19)), nota: "Ayuda en cocina", hasta: "", motivo: "" };

  const cuartos = internos.map((x, i) => ({ id: x.id, sector: i < 10 ? SECTORES[i % 5] : "", cuarto: i < 10 ? "" : String([0, 1, 2, 4][i % 4]) }));

  const entregas = [];
  internos.slice(12).forEach(x => { if (x.meds.desayuno) entregas.push({ id: "m" + x.id, fecha: iso(hoy), toma: "desayuno", internoId: x.id, estado: "dada", motivo: "", usuario: "Prueba", hora: "08:40" }); });

  const turnos = [[2, 0, "10:30", "San José", "Psiquiatra", "sin", 300], [5, 3, "08:00", "Montevideo", "Odontólogo", "pedido", 500], [1, 6, "14:00", "Policlínica", "Médico general", "recibido", 200]]
    .map(([d, n, hora, lugar, esp, viatico, monto], k) => ({ id: "t" + k, internoId: internos[n].id, nombre: internos[n].nombre, fecha: iso(addD(hoy, d)), hora, lugar, especialidad: esp,
      acompana: k === 2 ? "Operador de guardia" : "", medio: k === 2 ? "camioneta" : "", sale: "", lleva: ["Cédula"], monto: String(monto), familia: "Madre", telefono: "", viatico, estado: "pendiente", notas: "", anotadoPor: "Prueba" }));
  const usuarios = [
    { id: "u1", nombre: "Nicolás (prueba)", email: "dueno@prueba", rol: "Dueño" },
    { id: "u2", nombre: "Admin de prueba", email: "admin@prueba", rol: "Admin" },
    { id: "u3", nombre: "Usuario de prueba", email: "usuario@prueba", rol: "Usuario" }
  ];
  return { internos: [...internos, ...egresados], cuartos, entregas, usuarios, registro: [], turnos, rotaciones: [], nojuntar: [], productos: [], movimientos: [], bitacora: [], tareas: [], fichas: [], mensualidad: [] };
}
