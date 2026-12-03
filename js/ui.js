import * as store from "./data/store.js";
// Ayudas para armar pantallas sin riesgo (los datos nunca se insertan como HTML)
// append/replaceChildren ignoran los vacíos (null/false), así no aparece "null" en pantalla
for (const m of ["append", "replaceChildren"]) { const o = Element.prototype[m]; Element.prototype[m] = function (...n) { return o.apply(this, n.flat(Infinity).filter(x => x != null && x !== false)); }; }
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // solo para íconos fijos del código
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);

let toastT;
/* Aviso abajo. Si recién se guardó algo con este toque, trae «Deshacer» solo (vuelve todo como estaba). */
export function toast(msg, deshacer, sinAuto) {
  if (!deshacer && !sinAuto && !/no se|revis|no coincide|no puede|falta|error|^se deshizo/i.test(msg)) { const d = store.accionRecien(); if (d) { store.olvidarAccion(); deshacer = () => { d(); toast("Se deshizo", null, true); }; } }
  const t = $("#toast"); clearTimeout(toastT);
  t.replaceChildren(h("span", null, msg), deshacer ? h("button", { onclick: () => { t.classList.add("hidden"); document.body.classList.remove("con-toast"); deshacer(); } }, "Deshacer") : null);
  t.classList.remove("hidden"); document.body.classList.add("con-toast");
  toastT = setTimeout(() => { t.classList.add("hidden"); document.body.classList.remove("con-toast"); }, deshacer ? 6000 : 2600);
}

// Panel que sube desde abajo (en PC, ventana centrada)
export function hoja(titulo, contenido, { pie } = {}) {
  const d = h("dialog", { class: "hoja" },
    h("div", { class: "cab" }, h("h2", null, titulo), h("button", { class: "x", "aria-label": "Cerrar", onclick: () => cerrar() }, "×")),
    h("div", { class: "cuerpo" }, contenido, pie || null));
  document.body.append(d);
  const cerrar = () => { d.close(); d.remove(); document.dispatchEvent(new Event("hoja-cerrada")); };
  d.addEventListener("cancel", e => { e.preventDefault(); cerrar(); });
  d.addEventListener("click", e => { if (e.target === d) cerrar(); });
  d.showModal();
  return { el: d, cerrar };
}

export function confirmar(titulo, texto, { si = "Sí", peligro = false } = {}) {
  return new Promise(res => {
    const p = hoja(titulo, h("div", null, h("p", null, texto),
      h("div", { class: "row" }, h("span", { class: "spacer" }),
        h("button", { class: "btn", onclick: () => { p.cerrar(); res(false); } }, "Cancelar"),
        h("button", { class: "btn " + (peligro ? "peligro" : "pri"), onclick: () => { p.cerrar(); res(true); } }, si))));
  });
}

const COLORES = ["#f5c38a", "#8db4ff", "#9fd78a", "#c9a7f5", "#f0a3a3", "#7fd3c6", "#f7d26b"];
export function avatar(p) {
  const ini = String(p.nombre || "?").trim().split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase();
  let n = 0; for (const c of String(p.id || p.nombre)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const a = h("div", { class: "av", style: { background: COLORES[n % COLORES.length] } });
  if (p.foto) a.append(h("img", { src: p.foto, alt: "" })); else a.append(ini);
  return a;
}

export const campo = (etiqueta, input) => h("label", { class: "f" }, h("span", null, etiqueta), input);
export const nombreCorto = n => String(n || "").trim().split(/\s+/).slice(0, 2).join(" ");
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = d => DIAS[d.getDay()][0].toUpperCase() + DIAS[d.getDay()].slice(1) + " " + d.getDate() + " de " + MESES[d.getMonth()];
export const TOMAS = [["desayuno", "Desayuno"], ["almuerzo", "Almuerzo"], ["merienda", "Merienda"], ["cena", "Cena"]];

/* ---------- Buscador por nombre y apellido ----------
   Escribís las primeras letras del nombre o del apellido (o de los dos) y la lista se va achicando.
   No importan mayúsculas ni tildes: "jo ra" encuentra a "Joaquín Ramos". */
const sinTildes = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function coincide(nombre, q, extra = "") {
  const ps = sinTildes(q).split(/\s+/).filter(Boolean); if (!ps.length) return true;
  const palabras = sinTildes(nombre).split(/[\s.,-]+/).filter(Boolean);
  const ext = String(extra || "").replace(/\D/g, "");
  return ps.every(p => palabras.some(w => w.startsWith(p)) || (/^[\d.\-]+$/.test(p) && ext.includes(p.replace(/\D/g, ""))));
}
/** Caja de búsqueda que esconde (sin redibujar) los elementos con data-nom que no coinciden.
 *  Los bloques con data-grupo que se quedan sin nadie también se esconden. */
export function buscador(contenedor, estado, placeholder = "Buscar por nombre o apellido") {
  const aplicar = () => {
    const q = estado.q || "";
    contenedor.querySelectorAll("[data-nom]").forEach(e => { e.style.display = coincide(e.dataset.nom, q) ? "" : "none"; });
    contenedor.querySelectorAll("[data-grupo]").forEach(g => { const ps = [...g.querySelectorAll("[data-nom]")];
      g.style.display = !q || ps.some(e => e.style.display !== "none") ? "" : "none"; });
    let v = contenedor.querySelector(".nadie-busqueda");
    const alguno = [...contenedor.querySelectorAll("[data-nom]")].some(e => e.style.display !== "none");
    if (q && !alguno) { if (!v) { v = h("div", { class: "vacio nadie-busqueda" }, "Nadie con ese nombre."); contenedor.append(v); } }
    else if (v) v.remove();
  };
  const marcar = () => caja.classList.toggle("con-texto", !!(estado.q || ""));
  const inp = h("input", { type: "search", placeholder, value: estado.q || "", autocomplete: "off", enterkeyhint: "search", oninput: e => { estado.q = e.target.value; marcar(); aplicar(); } });
  const caja = h("div", { class: "buscar" }, inp, h("button", { class: "borrar-q", type: "button", "aria-label": "Borrar", onclick: () => { estado.q = ""; inp.value = ""; marcar(); aplicar(); inp.focus(); } }, "✕"));
  marcar();
  queueMicrotask(aplicar);
  return caja;
}
