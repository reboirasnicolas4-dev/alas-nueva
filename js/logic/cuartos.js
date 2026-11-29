// Reglas de los cuartos (iguales a la app de Cuartos actual, pero con las camas en Ajustes)
export const CUARTOS_DEF = { camasTropilla: 14, camas: { "0": 4, "1": 6, "2": 6, "3": 4, "4": 6 }, manuales: ["3"], mesesCuarto3: 6,
  sectores: ["Cocina", "Huerta", "Almox", "Panadería", "Animales"] };

/** Dónde duerme cada uno: "tropilla" (tiene sector o fue puesto ahí), "0".."4", "fuera" (otra chacra) o "" (sin cama) */
export function lugarDe(c) { if (!c) return ""; if (c.fuera) return "fuera"; if (c.sector || c.cuarto === "tropilla") return "tropilla"; return c.cuarto || ""; }

/** Rotación: reparte entre los cuartos automáticos (no el 3, no Tropilla, no fuera) tratando de que
 *  cada uno cambie de cuarto y respetando "no juntar". Devuelve { reparto: {id: cuarto}, quedan, choques }. */
export function rotar(personas, asign, cfg, noJuntar, rnd = Math.random) {
  const auto = Object.keys(cfg.camas).filter(k => !cfg.manuales.includes(k));
  const mueven = personas.filter(p => auto.includes(lugarDe(asign[p.id])) || lugarDe(asign[p.id]) === "");
  const separar = (a, b) => noJuntar.some(n => (n.a === a && n.b === b) || (n.a === b && n.b === a));
  let mejor = null;
  for (let intento = 0; intento < 300; intento++) {
    const orden = [...mueven].sort(() => rnd() - .5), libres = {}, reparto = {}, enCuarto = {};
    auto.forEach(k => { libres[k] = cfg.camas[k]; enCuarto[k] = []; });
    let quedan = 0, choques = 0;
    for (const p of orden) {
      const antes = lugarDe(asign[p.id]);
      const opciones = auto.filter(k => libres[k] > 0).sort((x, y) => {
        const px = (x === antes ? 10 : 0) + (enCuarto[x].some(o => separar(o, p.id)) ? 100 : 0) - libres[x] * .01;
        const py = (y === antes ? 10 : 0) + (enCuarto[y].some(o => separar(o, p.id)) ? 100 : 0) - libres[y] * .01;
        return px - py || rnd() - .5;
      });
      const k = opciones[0];
      if (!k) { reparto[p.id] = ""; continue; }
      if (k === antes) quedan++;
      if (enCuarto[k].some(o => separar(o, p.id))) choques++;
      reparto[p.id] = k; enCuarto[k].push(p.id); libres[k]--;
    }
    const puntos = choques * 100 + quedan;
    if (!mejor || puntos < mejor.puntos) mejor = { reparto, quedan, choques, puntos };
    if (puntos === 0) break;
  }
  return mejor || { reparto: {}, quedan: 0, choques: 0 };
}
