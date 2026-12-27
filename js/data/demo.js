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
  // Despensa: la lista inicial de productos de la app actual
  const INI = [["Arroz", "Almacén", "kg", 10, "25"], ["Fideos", "Almacén", "kg", 15, "3,5"], ["Cocoa", "Almacén", "kg", 3, "2"], ["Azúcar", "Almacén", "kg", 8, "25,1"], ["Harina", "Almacén", "kg", 10, ""],
    ["Levadura", "Almacén", "sobre", 6, ""], ["Porotos", "Almacén", "kg", 3, ""], ["Lentejas", "Almacén", "kg", 3, ""], ["Arvejas", "Almacén", "lata", 6, ""], ["Pulpa de tomate", "Almacén", "u", 8, ""],
    ["Caldos", "Almacén", "caja", 4, ""], ["Mayonesa", "Almacén", "u", 2, ""], ["Dulce de membrillo", "Almacén", "kg", 2, ""], ["Jugos", "Almacén", "sobre", 20, ""], ["Muzzarella", "Frío", "kg", 3, ""],
    ["Manteca", "Frío", "u", 4, ""], ["Detergente", "Limpieza", "L", 3, ""], ["Perfumol", "Limpieza", "L", 3, ""], ["Papel higiénico", "Limpieza", "rollo", 24, ""], ["Sal", "Condimentos", "paq", 2, ""],
    ["Pimentón", "Condimentos", "paq", 2, ""], ["Ajo", "Condimentos", "paq", 2, ""], ["Perejil", "Condimentos", "paq", 2, ""], ["Adobo", "Condimentos", "paq", 2, ""], ["Orégano", "Condimentos", "paq", 2, ""]];
  const productos = INI.map(([nombre, categoria, unidad, habitual, bolsas], i) => { const stock = Math.round(habitual * (i % 5 === 0 ? 0.15 : 0.7) * 10) / 10;
    return { id: "p" + (i + 1), nombre, categoria, unidad, minimo: 0, stock, habitual, activo: true, orden: i + 1, medida2: nombre === "Cocoa" || nombre === "Azúcar" ? "taza" : "", equiv: nombre === "Cocoa" || nombre === "Azúcar" ? 2 : 0, referencia: habitual, bolsas: bolsas ? bolsas.split(",").map(Number) : [] }; });
  const ahora = Date.now();
  const bitacora = [["urgente", 4, "Discutió fuerte con un compañero en la cena. Se habló con los dos y quedó tranquilo."], ["familiar", 7, "Llamó la madre: viene a visitarlo el domingo."], ["interno", 11, "Muy bien en la huerta, con buena actitud toda la semana."]]
    .map(([tipo, n, texto], k) => ({ id: "b" + k, fecha: new Date(ahora - (k + 1) * 5 * 3600e3).toISOString(), tipo, internoId: internos[n].id, nombre: internos[n].nombre, texto, quien: "Prueba", email: "", anulado: "", editado: "", antes: "" }));
  const tareas = [{ id: "ta1", titulo: "Arreglar la canilla del baño de Tropilla", estado: "pendiente", creada: new Date(ahora - 864e5).toISOString(), creadapor: "Prueba", hecha: "" }];
  const usuarios = [
    { id: "u1", nombre: "Nicolás (prueba)", email: "dueno@prueba", rol: "Dueño" },
    { id: "u2", nombre: "Admin de prueba", email: "admin@prueba", rol: "Admin" },
    { id: "u3", nombre: "Usuario de prueba", email: "usuario@prueba", rol: "Usuario" }
  ];
  // Cigarros: algunos fuman; las familias de los privados trajeron cajas y Alas compró para los MIDES
  internos.forEach((it, k) => { if (k % 3 !== 2) it.fuma = true; });
  const hoyI = new Date(), f = d => new Date(hoyI.getFullYear(), hoyI.getMonth(), hoyI.getDate() - d).toISOString().slice(0, 10);
  const cigarrosMov = internos.filter(it => it.fuma && it.tipo !== "MIDES").map((it, k) => ({ id: "cm" + k, fecha: f(10 + k), tipo: "trajo", internoId: it.id, nombre: it.nombre, cajas: [30, 15, 31, 4, 20, 10][k % 6], nota: "", por: "Prueba" }))
    .concat([{ id: "cmA", fecha: f(12), tipo: "compra", internoId: "", nombre: "", cajas: 60, nota: "", por: "Prueba" }]);
  return { internos: [...internos, ...egresados], cuartos, entregas, usuarios, registro: [], turnos, rotaciones: [], nojuntar: [], productos, movimientos: [], bitacora, tareas, fichas: [], mensualidad: [], cigarros: [], cigarrosMov };
}
