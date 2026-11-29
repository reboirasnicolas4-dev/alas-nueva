import { h, $ } from "./ui.js";
import * as store from "./data/store.js";
import { vistaHoy } from "./modules/hoy.js";
import { vistaInternos } from "./modules/internos.js";
import { vistaMedicacion } from "./modules/medicacion.js";
import { vistaMas } from "./modules/mas.js";

export const VERSION = "0.1.0";

// Módulos de la app. Los que tienen "pronto" se construyen en las próximas etapas.
const MODULOS = [
  { id: "hoy", ic: "☀", nom: "Hoy", vista: vistaHoy },
  { id: "internos", ic: "👥", nom: "Internos", vista: vistaInternos },
  { id: "medicacion", ic: "💊", nom: "Medicación", vista: vistaMedicacion },
  { id: "cuartos", ic: "🛏", nom: "Cuartos", pronto: true },
  { id: "medicos", ic: "🩺", nom: "Médicos", pronto: true },
  { id: "despensa", ic: "🥫", nom: "Despensa", pronto: true },
  { id: "bitacora", ic: "📖", nom: "Bitácora", pronto: true },
  { id: "mas", ic: "☰", nom: "Más", vista: vistaMas }
];

let actual = "hoy", sub = "";
const main = () => $("main");

export function ir(id, s = "") { actual = id; sub = s; location.hash = id + (s ? "/" + s : ""); pintar(); window.scrollTo(0, 0); }

function pintar() {
  const m = MODULOS.find(x => x.id === actual) || MODULOS[0];
  document.querySelectorAll("nav.tabs button").forEach(b => b.classList.toggle("on", b.dataset.id === m.id));
  $("#subtit").textContent = m.nom;
  const cont = main(); cont.replaceChildren();
  if (m.pronto) cont.append(h("div", { class: "card vacio" }, h("div", { style: { fontSize: "40px" } }, m.ic), h("h2", null, m.nom),
    h("p", null, "Este módulo se está construyendo en la próxima etapa. Va a tener todo lo que tiene hoy la app de " + m.nom + ", y más.")));
  else m.vista(cont, { sub, ir });
}

function pantallaEntrar() {
  const app = $("#app"); app.replaceChildren();
  const usuarios = store.lista("usuarios");
  app.append(h("div", { class: "login" },
    h("img", { src: "img/logo-256.png", alt: "Alas de Libertad" }),
    h("h1", { style: { marginTop: "12px" } }, "Alas de Libertad"),
    h("p", { class: "mut" }, "Comunidad Terapéutica en Adicciones"),
    h("div", { class: "card" },
      h("div", { class: "banner" }, "Modo prueba: todos los datos son inventados y quedan solo en este aparato."),
      h("p", { class: "small mut" }, "Elegí con qué permiso querés probar:"),
      ...usuarios.map(u => h("button", { class: "btn", style: { width: "100%", marginBottom: "8px", textAlign: "left" }, onclick: () => entrar(u) },
        h("b", null, u.rol), " · ", h("span", { class: "mut" }, u.nombre))))));
}

function entrar(u) {
  store.setUsuario(u);
  try { sessionStorage.setItem("alas-v2-u", u.id); } catch (e) {}
  armar();
}
export function salir() { try { sessionStorage.removeItem("alas-v2-u"); } catch (e) {} store.setUsuario(null); pantallaEntrar(); }

function armar() {
  const u = store.usuario(), app = $("#app"); app.replaceChildren();
  app.append(
    h("header", { class: "top" },
      h("img", { src: "img/logo-256.png", alt: "" }),
      h("div", { class: "tit" }, h("b", null, "Alas de Libertad"), h("span", { id: "subtit" }, "")),
      h("span", { class: "tag", title: u.nombre }, u.rol)),
    h("nav", { class: "tabs" }, h("div", { class: "in" }, MODULOS.map(m =>
      h("button", { "data-id": m.id, onclick: () => ir(m.id) }, h("span", { class: "ic", "aria-hidden": "true" }, m.ic), h("span", null, m.nom))))),
    h("main"));
  const [a, s] = (location.hash.slice(1) || "hoy").split("/");
  actual = MODULOS.some(m => m.id === a) ? a : "hoy"; sub = s || "";
  pintar();
}

function arrancar() {
  try { const t = localStorage.getItem("alas-v2-tema"); if (t) document.documentElement.dataset.tema = t; } catch (e) {}
  store.iniciar();
  store.alCambiar(() => { if (store.usuario() && !document.querySelector("dialog[open]")) pintar(); });
  window.addEventListener("hashchange", () => { const [a, s] = location.hash.slice(1).split("/"); if (a && (a !== actual || (s || "") !== sub)) { actual = a; sub = s || ""; if (store.usuario()) pintar(); } });
  let uid = null; try { uid = sessionStorage.getItem("alas-v2-u"); } catch (e) {}
  const u = uid && store.lista("usuarios").find(x => x.id === uid);
  if (u) { store.setUsuario(u); armar(); } else pantallaEntrar();
}
export const repintar = () => pintar();
arrancar();
