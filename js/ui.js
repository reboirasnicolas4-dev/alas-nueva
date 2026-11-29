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
export function toast(msg, deshacer) {
  const t = $("#toast"); clearTimeout(toastT);
  t.replaceChildren(h("span", null, msg), deshacer ? h("button", { onclick: () => { t.classList.add("hidden"); deshacer(); } }, "Deshacer") : null);
  t.classList.remove("hidden");
  toastT = setTimeout(() => t.classList.add("hidden"), deshacer ? 6000 : 2600);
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
