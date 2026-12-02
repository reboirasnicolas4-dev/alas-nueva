/* Celular primero.
   En el celular, la parte de arriba de cada pantalla queda con el título y nada más:
   - el botón principal (el naranja) pasa a ser un botón flotante abajo a la derecha, cerca del pulgar;
   - los demás botones van a un menú «⋯» que se abre desde abajo.
   En la compu no cambia nada. Los botones originales siguen siendo los mismos (el menú los "toca"). */
import { h, hoja } from "./ui.js";

export const esCelular = () => matchMedia("(max-width: 899px)").matches;

function acomodar(main) {
  if (!esCelular()) return;
  const cab = [...main.querySelectorAll(":scope > .row")].find(r => r.querySelector(":scope > h1"));
  if (cab && cab.dataset.movil) return;      // ya está acomodada
  main.querySelectorAll(":scope > .fab-movil").forEach(b => b.remove());
  if (!cab) return;
  cab.dataset.movil = "1"; cab.classList.add("cab-movil");
  const botones = [...cab.querySelectorAll(":scope > button.btn")].filter(b => !b.hidden);
  if (!botones.length) return;
  const pri = botones.find(b => b.classList.contains("pri"));
  const otros = botones.filter(b => b !== pri);
  botones.forEach(b => b.classList.add("solo-pc"));
  if (pri) main.append(h("button", { class: "fab-movil", onclick: () => pri.click() }, pri.textContent));
  if (otros.length) cab.append(h("button", { class: "mas-movil", "aria-label": "Más opciones", onclick: () => {
    const p = hoja("Más opciones", h("div", { class: "menu-movil" }, otros.map(b =>
      h("button", { class: "opc" + (b.classList.contains("peligro") ? " peligro" : ""), disabled: b.disabled, onclick: () => { p.cerrar(); b.click(); } }, b.textContent))));
  } }, "⋯"));
}

export function celularPrimero(main) {
  let t = null;
  const correr = () => { t = null; acomodar(main); };
  new MutationObserver(() => { if (!t) { t = 1; queueMicrotask(correr); } }).observe(main, { childList: true });
  correr();
}
