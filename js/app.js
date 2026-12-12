import { h, $, campo, toast } from "./ui.js";
import * as store from "./data/store.js";
import { vistaHoy } from "./modules/hoy.js";
import { vistaInternos } from "./modules/internos.js";
import { vistaMedicacion } from "./modules/medicacion.js";
import { vistaMas } from "./modules/mas.js";
import { vistaMedicos } from "./modules/medicos.js";
import { vistaCuartos } from "./modules/cuartos.js";
import { vistaDespensa } from "./modules/despensa.js";
import { vistaBitacora } from "./modules/bitacora.js";
import { proteger } from "./bloqueo.js";
import { celularPrimero, esCelular } from "./movil.js";

export const VERSION = "1.2.10";

// Módulos de la app. Los que tienen "pronto" se construyen en las próximas etapas.
const MODULOS = [
  { id: "hoy", ic: "☀", nom: "Hoy", vista: vistaHoy },
  { id: "internos", ic: "👥", nom: "Internos", vista: vistaInternos },
  { id: "medicacion", ic: "💊", nom: "Medicación", vista: vistaMedicacion },
  { id: "cuartos", ic: "🛏", nom: "Cuartos", vista: vistaCuartos },
  { id: "medicos", extra: true, ic: "🩺", nom: "Médicos", vista: vistaMedicos },
  { id: "despensa", extra: true, ic: "🥫", nom: "Despensa", vista: vistaDespensa },
  { id: "bitacora", extra: true, ic: "📖", nom: "Bitácora", vista: vistaBitacora },
  { id: "mas", ic: "☰", nom: "Más", vista: vistaMas }
];

let actual = "hoy", sub = "";
const main = () => $("main");

export function ir(id, s = "") { actual = id; sub = s; location.hash = id + (s ? "/" + s : ""); pintar(); window.scrollTo(0, 0); }

function pintar() {
  const m = MODULOS.find(x => x.id === actual) || MODULOS[0];
  document.querySelectorAll("nav.tabs button").forEach(b => b.classList.toggle("on", b.dataset.id === m.id || (b.dataset.id === "mas" && m.extra && esCelular())));
  $("#subtit").textContent = m.nom;
  const cont = main();
  /* Redibujar sin parpadeo: se guarda la altura y dónde estaba la pantalla, y se vuelve al mismo lugar */
  const y = window.scrollY, alto = cont.offsetHeight, mismo = cont.dataset.vista === m.id;
  cont.dataset.vista = m.id;
  if (mismo) cont.style.minHeight = alto + "px";
  cont.replaceChildren();
  if (m.pronto) cont.append(h("div", { class: "card vacio" }, h("div", { style: { fontSize: "40px" } }, m.ic), h("h2", null, m.nom),
    h("p", null, "Este módulo se está construyendo en la próxima etapa. Va a tener todo lo que tiene hoy la app de " + m.nom + ", y más.")));
  else m.vista(cont, { sub, ir });
  try { diaPintado = new Date().toDateString(); } catch (e) {}
  if (mismo) { window.scrollTo(0, y); requestAnimationFrame(() => { cont.style.minHeight = ""; }); }
}

function pantallaEntrar() {
  const app = $("#app"); app.replaceChildren();
  const usuarios = store.lista("usuarios");
  app.append(h("div", { class: "login" },
    h("img", { src: "img/logo-256.png", alt: "Alas de Libertad" }),
    h("h1", { style: { marginTop: "12px" } }, "Alas de Libertad"),
    h("p", { class: "mut" }, "Comunidad Terapéutica en Adicciones"),
    h("p", { style: "display:inline-block;margin:6px auto 0;padding:3px 12px;border-radius:99px;background:#2ea043;color:#fff;font-weight:700;font-size:13px" }, "APP NUEVA · en prueba"),
    h("div", { class: "card" },
      h("div", { class: "banner" }, "Modo prueba: todos los datos son inventados y quedan solo en este aparato."),
      h("p", { class: "small mut" }, "Elegí con qué permiso querés probar:"),
      ...usuarios.map(u => h("button", { class: "btn", style: { width: "100%", marginBottom: "8px", textAlign: "left" }, onclick: () => entrar(u) },
        h("b", null, u.rol), " · ", h("span", { class: "mut" }, u.nombre))),
      nube ? h("button", { class: "btn chico", style: { marginTop: "6px" }, onclick: () => { try { sessionStorage.removeItem("alas-v2-modo"); } catch (e) {} location.reload(); } }, "‹ Volver a la app de verdad") : null)));
}

/* ---------- Entrar con la base de verdad ---------- */
function pantallaNube(vista = "entrar", msg = "") {
  const app = $("#app"); app.replaceChildren();
  const err = h("p", { class: "bad small", role: "alert" }, msg);
  const ocupado = (f, si) => f.querySelectorAll("button,input").forEach(x => x.disabled = si);
  const traducir = e => {
    const c = String(e && e.code || e);
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "Correo o contraseña incorrectos.";
    if (/too-many-requests/.test(c)) return "Demasiados intentos. Esperá unos minutos y probá de nuevo.";
    if (/email-already-in-use/.test(c)) return "Ese correo ya tiene usuario. Entrá con tu contraseña.";
    if (/weak-password/.test(c)) return "La contraseña tiene que tener al menos 6 caracteres.";
    if (/network/.test(c)) return "No hay conexión a internet.";
    console.error("Error al entrar:", c);
    return "No se pudo entrar. Revisá la señal y probá de nuevo en un rato.";
  };
  let caja;
  if (vista === "entrar") {
    const f = h("form", { onsubmit: async e => { e.preventDefault(); ocupado(f, true); err.textContent = "";
      try { await nube.entrar(f.elements.email.value, f.elements.clave.value); } catch (x) { err.textContent = traducir(x); ocupado(f, false); } } },
      h("h2", null, "Entrar"),
      campo("Correo", h("input", { type: "email", name: "email", required: true, autocomplete: "username" })),
      campo("Contraseña", h("input", { type: "password", name: "clave", required: true, autocomplete: "current-password" })),
      err, h("button", { class: "btn pri", style: { width: "100%" } }, "Entrar"),
      h("div", { class: "row wrap", style: { marginTop: "12px", justifyContent: "space-between" } },
        h("button", { type: "button", class: "btn chico", onclick: () => pantallaNube("crear") }, "Crear usuario"),
        h("button", { type: "button", class: "btn chico", onclick: async () => { const em = f.elements.email.value; if (!em) { err.textContent = "Escribí tu correo arriba y tocá de nuevo."; return; }
          try { await nube.olvideClave(em); err.className = "ok small"; err.textContent = "Te mandamos un correo para elegir una contraseña nueva."; } catch (x) { err.textContent = traducir(x); } } }, "Olvidé mi contraseña")));
    caja = f;
  } else if (vista === "crear") {
    const f = h("form", { onsubmit: async e => { e.preventDefault(); err.textContent = "";
      const el = f.elements; if (el.clave.value !== el.clave2.value) { err.textContent = "Las contraseñas no coinciden."; return; }
      ocupado(f, true);
      try { await nube.crearCuenta(el.nombre.value, el.email.value, el.clave.value); } catch (x) { err.textContent = traducir(x); ocupado(f, false); } } },
      h("h2", null, "Crear usuario"),
      h("p", { class: "small mut" }, "Cuando lo crees, el administrador lo tiene que aprobar."),
      campo("Nombre y apellido", h("input", { type: "text", name: "nombre", required: true, autocomplete: "name" })),
      campo("Correo (va a ser tu usuario)", h("input", { type: "email", name: "email", required: true, autocomplete: "username" })),
      campo("Elegí tu contraseña (mínimo 6)", h("input", { type: "password", name: "clave", required: true, minlength: 6, autocomplete: "new-password" })),
      campo("Repetila", h("input", { type: "password", name: "clave2", required: true, minlength: 6, autocomplete: "new-password" })),
      err, h("button", { class: "btn pri", style: { width: "100%" } }, "Crear usuario"),
      h("button", { type: "button", class: "btn chico", style: { marginTop: "12px" }, onclick: () => pantallaNube("entrar") }, "‹ Volver a Entrar"));
    caja = f;
  } else { // pendiente
    caja = h("div", null, h("h2", null, "Falta que te aprueben"),
      h("p", null, "Tu usuario ya está creado. Cuando el administrador lo apruebe, vas a poder entrar."),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => location.reload() }, "Ya me aprobaron"), h("button", { class: "btn", onclick: () => nube.salir() }, "Salir")));
  }
  app.append(h("div", { class: "login" },
    h("img", { src: "img/logo-256.png", alt: "Alas de Libertad" }),
    h("h1", { style: { marginTop: "12px" } }, "Alas de Libertad"),
    h("p", { class: "mut" }, "Comunidad Terapéutica en Adicciones"),
    h("p", { style: "display:inline-block;margin:6px auto 0;padding:3px 12px;border-radius:99px;background:#2ea043;color:#fff;font-weight:700;font-size:13px" }, "APP NUEVA · en prueba"),
    h("div", { class: "card" }, caja),
    botonInstalar(),
    h("button", { class: "btn chico", style: { marginTop: "14px" }, onclick: () => { try { sessionStorage.setItem("alas-v2-modo", "prueba"); } catch (e) {} location.reload(); } }, "Probar con datos inventados")));
}

function entrar(u) {
  store.setUsuario(u);
  try { sessionStorage.setItem("alas-v2-u", u.id); } catch (e) {}
  armar();
}
/* ---------- Botón «Instalar» (se instala con un toque cuando Chrome lo permite) ---------- */
let pedidoInstalar = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedidoInstalar = e; document.querySelectorAll(".btn-instalar").forEach(b => b.hidden = false); mostrarBarraInstalar(); });
/* Barra fija abajo, en cualquier pantalla, para instalar con un toque */
const SAMSUNG = "";
function mostrarBarraInstalar() {
  if (document.getElementById("barra-instalar") || matchMedia("(display-mode: standalone)").matches) return;
  if (!pedidoInstalar) {   // Chrome no deja instalar: ofrece abrirla en Samsung Internet (Android)
    if (!SAMSUNG || !/Android/i.test(navigator.userAgent) || /SamsungBrowser/i.test(navigator.userAgent)) return;
    const b = h("div", { id: "barra-instalar", style: { position: "fixed", left: "10px", right: "10px", bottom: "78px", zIndex: 9999, background: "#2ea043", color: "#fff", borderRadius: "14px", padding: "10px 12px", display: "flex", alignItems: "center", gap: "10px", boxShadow: "0 6px 20px rgba(0,0,0,.35)" } },
      h("b", { style: { flex: 1 } }, "📲 Para instalarla, abrila en Samsung Internet"),
      h("a", { class: "btn", href: SAMSUNG, style: { background: "#fff", color: "#1a5e2a", fontWeight: 700 } }, "Abrir"),
      h("button", { class: "btn chico", style: { background: "transparent", color: "#fff", border: 0 }, onclick: () => b.remove() }, "✕"));
    document.body.append(b); return;
  }
  const b = h("div", { id: "barra-instalar", style: { position: "fixed", left: "10px", right: "10px", bottom: "78px", zIndex: 9999, background: "#2ea043", color: "#fff", borderRadius: "14px", padding: "10px 12px", display: "flex", alignItems: "center", gap: "10px", boxShadow: "0 6px 20px rgba(0,0,0,.35)" } },
    h("b", { style: { flex: 1 } }, "📲 Instalá Alas Nueva en el celular"),
    h("button", { class: "btn", style: { background: "#fff", color: "#1a5e2a", fontWeight: 700 }, onclick: async () => {
      if (!pedidoInstalar) return; pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; pedidoInstalar = null; b.remove();
      if (r.outcome === "accepted") toast("Instalando…"); } }, "Instalar"),
    h("button", { class: "btn chico", style: { background: "transparent", color: "#fff", border: 0 }, onclick: () => b.remove() }, "✕"));
  document.body.append(b);
}
setTimeout(() => mostrarBarraInstalar(), 3000);
window.addEventListener("appinstalled", () => { pedidoInstalar = null; document.querySelectorAll(".btn-instalar").forEach(b => b.hidden = true); toast("✓ App instalada"); });
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
export function botonInstalar() {
  if (instalada()) return null;
  const enNavegadorDeOtraApp = /; wv\)|FBAN|FBAV|Instagram|WhatsApp|Claude/i.test(navigator.userAgent);
  return h("div", { style: { marginTop: "14px", textAlign: "center" } },
    h("button", { class: "btn pri btn-instalar", hidden: !pedidoInstalar, onclick: async () => {
      if (!pedidoInstalar) return; pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; pedidoInstalar = null;
      if (r.outcome === "accepted") toast("Instalando…"); } }, "📲 Instalar la app"),
    h("p", { class: "small mut", style: { marginTop: "6px" } }, enNavegadorDeOtraApp
      ? "Para instalarla, abrí este link en la app Chrome (no desde WhatsApp ni desde otra app)."
      : "Si no aparece el botón: menú ⋮ de Chrome → «Instalar app»."));
}
window.__alas = { get VERSION() { return VERSION; }, salir: (...a) => salir(...a) };
export function salir() {
  if (store.enModo() === "nube") { store.cortarNube(); store.setUsuario(null); nube.salir(); return; }
  try { sessionStorage.removeItem("alas-v2-u"); } catch (e) {} store.setUsuario(null); pantallaEntrar();
}

function armar() {
  const u = store.usuario(), app = $("#app"); app.replaceChildren();
  app.append(
    h("header", { class: "top" },
      h("img", { src: "img/logo-256.png", alt: "" }),
      h("div", { class: "tit" }, h("b", null, "Alas de Libertad"), h("span", { id: "subtit" }, "")),
      h("span", { id: "pend", class: "tag hidden", style: { background: "var(--warn)", color: "var(--warnx)", borderColor: "var(--warn)" } }),
      h("span", { class: "tag", title: u.nombre }, u.rol)),
    h("nav", { class: "tabs" }, h("div", { class: "in" }, MODULOS.map(m =>
      h("button", { "data-id": m.id, class: m.extra ? "extra" : null, onclick: () => ir(m.id) }, h("span", { class: "ic", "aria-hidden": "true" }, m.ic), h("span", null, m.nom))))),
    h("main"));
  celularPrimero($("main"));
  store.alPendientes(n => { const p = $("#pend"); if (!p) return; p.classList.toggle("hidden", !n);
    p.textContent = navigator.onLine ? "⏳ Guardando " + n + "…" : "📵 Sin señal · " + n + (n === 1 ? " cambio espera" : " cambios esperan"); });
  const [a, s] = (location.hash.slice(1) || "hoy").split("/");
  actual = MODULOS.some(m => m.id === a) ? a : "hoy"; sub = s || "";
  pintar();
}

let nube = null;
async function arrancar() {
  try { const t = localStorage.getItem("alas-v2-tema"); if (t) document.documentElement.dataset.tema = t; } catch (e) {}
  window.addEventListener("hashchange", () => { const [a, s] = location.hash.slice(1).split("/"); if (a && (a !== actual || (s || "") !== sub)) { actual = a; sub = s || ""; if (store.usuario()) pintar(); } });
  // Si algo cambia con una ventanita abierta, se redibuja apenas se cierra (antes quedaba la lista vieja)
  let pendiente = false;
  store.alCambiar(() => { if (!store.usuario()) return; if (document.querySelector("dialog[open]")) pendiente = true; else pintar(); });
  document.addEventListener("hoja-cerrada", () => { if (pendiente && !document.querySelector("dialog[open]")) { pendiente = false; pintar(); } });
  store.setAlError(e => { console.error(e); const c = String(e && e.code || e);
    if (/permission/i.test(c)) toast("No tenés permiso para cambiar eso.");
    else if (!/unavailable|network|offline/i.test(c)) toast("No se pudo guardar. Probá de nuevo; si sigue, avisale a Nicolás."); });
  let prueba = /[?&]prueba/.test(location.search); try { prueba = prueba || sessionStorage.getItem("alas-v2-modo") === "prueba"; } catch (e) {}
  if (!prueba) {
    try { nube = await import("./data/nube.js"); await nube.cargarSDK(); }
    catch (e) { console.warn("Sin conexión con Firebase; queda el modo prueba", e); nube = null; prueba = true; }
  }
  if (prueba) {
    store.iniciarPrueba();
    let uid = null; try { uid = sessionStorage.getItem("alas-v2-u"); } catch (e) {}
    const u = uid && store.lista("usuarios").find(x => x.id === uid);
    if (u) { store.setUsuario(u); armar(); } else pantallaEntrar();
    return;
  }
  $("#app").replaceChildren(h("p", { class: "vacio" }, "Cargando…"));
  nube.alCambiarSesion(async user => {
    if (!user) { store.cortarNube(); store.setUsuario(null); pantallaNube(); return; }
    /* Seguridad: si en este aparato no se usó la app por más de 30 días, la sesión se cierra sola */
    let ult = 0; try { ult = Number(localStorage.getItem("alas-v2-uso")) || 0; } catch (e) {}
    if (ult && Date.now() - ult > 30 * 864e5) { try { localStorage.removeItem("alas-v2-uso"); } catch (e) {} await nube.salir(); setTimeout(() => toast("Por seguridad: hace más de un mes que no se usaba en este aparato. Entrá de nuevo."), 600); return; }
    try { localStorage.setItem("alas-v2-uso", String(Date.now())); } catch (e) {}
    let p = null;
    for (let i = 0; i < 5 && !p; i++) { try { p = await nube.perfil(user.uid); } catch (e) {} if (!p) await new Promise(r => setTimeout(r, 700)); }
    if (!p || p.rol === "Pendiente") { pantallaNube("pendiente"); return; }
    store.setUsuario(p);
    $("#app").replaceChildren(h("p", { class: "vacio" }, "Cargando los datos…"));
    await store.iniciarNube(nube);
    armar();
    proteger(() => { store.cortarNube(); nube.salir(); });
  });
}
export const repintar = () => pintar();
/* Como una app: no se agranda ni se achica con los dedos (en iPhone también) */
["gesturestart", "gesturechange"].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
document.addEventListener("touchmove", e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
/* Si la app quedó abierta de un día para otro, se pone al día sola (antes marcaba con la fecha de ayer).
   Y si hay una versión nueva publicada, se recarga sola al volver a la app (sin cortar nada que se esté escribiendo). */
let diaPintado = new Date().toDateString();
const ocupado = () => document.querySelector("dialog[open]") || document.getElementById("capa-ficha") || store.hayPendientes() || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
async function ponerseAlDia(revisarVersion) {
  if (!store.usuario() || !$("main") || ocupado()) return;
  if (new Date().toDateString() !== diaPintado) { diaPintado = new Date().toDateString(); pintar(); }
  if (!revisarVersion || !navigator.onLine) return;
  try { const t = await (await fetch("index.html?nv=" + Date.now(), { cache: "no-store" })).text(), v = (t.match(/app\.js\?v=([\w.]+)/) || [])[1];
    if (v && v !== VERSION && !ocupado()) location.reload(); } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { ponerseAlDia(true); if (store.usuario() && store.enModo() === "nube") try { localStorage.setItem("alas-v2-uso", String(Date.now())); } catch (e) {} } });
setInterval(() => ponerseAlDia(false), 60e3);
setInterval(() => { if (document.visibilityState === "visible") ponerseAlDia(true); }, 15 * 60e3);

matchMedia("(max-width: 899px)").addEventListener("change", () => { if (store.usuario() && $("main")) pintar(); });
arrancar();
