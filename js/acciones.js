/* ============================================================================
   ACCIONES — un solo lugar para todo lo que se "hace" en la app
   (salió, volvió, egreso, cambiar de cuarto, pagó, turno, nota…).
   Cada acción:
     1) guarda los cambios,
     2) deja UN renglón en el Registro (quién, qué, cuándo, de quién),
     3) muestra el aviso con «Deshacer», que vuelve todo como estaba.
   Así todas las pantallas hacen lo mismo de la misma manera.
   ========================================================================== */
import * as store from "./data/store.js";
import { toast } from "./ui.js";

/** hacer("Salió", () => { ...cambios... }, { detalle, internoId, aviso, sinDeshacer }) */
export function hacer(titulo, fn, { detalle = "", internoId = "", aviso = "", sinDeshacer = false, callado = false } = {}) {
  const r = store.accion(titulo, { detalle, internoId }, fn);
  store.olvidarAccion();
  if (!callado) toast(aviso || titulo, sinDeshacer || !r.hubo ? null : () => { r.deshacer(); toast("Se deshizo: " + titulo); }, true);
  return r;
}
