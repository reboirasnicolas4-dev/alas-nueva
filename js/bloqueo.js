// PIN y huella para abrir la app en este aparato (como la app actual).
// El PIN se guarda cifrado solo en este aparato; la huella usa el lector del celular (WebAuthn).
import { h, toast } from "./ui.js";

const K = "alas-v2-pin", KH = "alas-v2-huella", MIN_FUERA = 5;
let ocultaDesde = 0, bloqueada = false;
const leer = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const grabar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
async function cifrar(pin, sal) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sal + ":" + pin)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), deb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const tienePin = () => !!leer(K);
export const tieneHuella = () => !!leer(KH);
export const huellaDisponible = async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } };

export async function ponerPin(pin) { const sal = crypto.getRandomValues(new Uint32Array(2)).join("-"); grabar(K, { sal, h: await cifrar(pin, sal) }); }
export function quitarPin() { grabar(K, null); grabar(KH, null); }
export async function activarHuella(nombre) {
  const cred = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: "Alas de Libertad" },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: nombre || "usuario", displayName: nombre || "usuario" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }], authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" }, timeout: 60000 } });
  grabar(KH, { id: b64(cred.rawId) });
}
async function conHuella() {
  const x = leer(KH); if (!x) return false;
  await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: "public-key", id: deb64(x.id) }], userVerification: "required", timeout: 60000 } });
  return true;
}

/** Muestra la pantalla de PIN si corresponde. alOlvidar: vuelve a pedir la contraseña. */
export function proteger(alOlvidar) {
  if (!tienePin()) return;
  const bloquear = () => {
    if (bloqueada || !tienePin()) return; bloqueada = true;
    const err = h("p", { class: "bad small", role: "alert" });
    const inp = h("input", { type: "password", inputmode: "numeric", autocomplete: "off", maxlength: 8, style: { fontSize: "28px", textAlign: "center", letterSpacing: "8px" } });
    const capa = h("div", { style: { position: "fixed", inset: 0, zIndex: 100, background: "var(--bg)", display: "grid", placeItems: "center", padding: "20px" } },
      h("form", { class: "login", style: { margin: 0 }, onsubmit: async e => { e.preventDefault(); const x = leer(K);
        if (x && await cifrar(inp.value, x.sal) === x.h) abrir(); else { err.textContent = "PIN incorrecto"; inp.value = ""; } } },
        h("img", { src: "img/logo-256.png", alt: "" }), h("h2", { style: { margin: "12px 0" } }, "Ingresá tu PIN"), inp, err,
        h("button", { class: "btn pri", style: { width: "100%", marginTop: "10px" } }, "Entrar"),
        tieneHuella() ? h("button", { type: "button", class: "btn", style: { width: "100%", marginTop: "8px" }, onclick: () => conHuella().then(ok => ok && abrir()).catch(() => { err.textContent = "No se pudo con la huella. Usá el PIN."; }) }, "👆 Usar huella") : null,
        h("button", { type: "button", class: "btn chico", style: { marginTop: "14px" }, onclick: () => { quitarPin(); abrir(); alOlvidar(); } }, "Olvidé el PIN (entrar con la contraseña)")));
    const abrir = () => { capa.remove(); bloqueada = false; };
    document.body.append(capa); setTimeout(() => inp.focus(), 50);
    if (tieneHuella()) conHuella().then(ok => ok && abrir()).catch(() => {});
  };
  bloquear();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) ocultaDesde = Date.now(); else if (ocultaDesde && Date.now() - ocultaDesde > MIN_FUERA * 60e3) bloquear();
  });
}

/** Sección de ajustes del PIN y la huella (en Más) */
export function vistaSeguridad(cont, nombre) {
  const pinta = async () => {
    const hd = await huellaDisponible();
    cont.replaceChildren(h("h1", null, "🔒 PIN y huella"),
      h("p", { class: "mut" }, "Para abrir la app en este aparato sin escribir la contraseña. Se bloquea sola si la dejás de usar 5 minutos."),
      tienePin() ? h("div", { class: "card" }, h("p", null, "✓ Este aparato tiene PIN" + (tieneHuella() ? " y huella" : "") + "."),
        h("div", { class: "row wrap" },
          hd && !tieneHuella() ? h("button", { class: "btn pri", onclick: () => activarHuella(nombre).then(() => { toast("Huella activada"); pinta(); }).catch(() => toast("No se pudo activar la huella")) }, "👆 Activar huella") : null,
          h("button", { class: "btn peligro", onclick: () => { quitarPin(); toast("PIN quitado"); pinta(); } }, "Quitar PIN"))) :
        (() => { const a = h("input", { type: "password", inputmode: "numeric", maxlength: 8, placeholder: "4 a 8 números" }), b = h("input", { type: "password", inputmode: "numeric", maxlength: 8, placeholder: "Repetilo" });
          return h("form", { class: "card", onsubmit: async e => { e.preventDefault();
            if (!/^\d{4,8}$/.test(a.value)) { toast("El PIN tiene que tener de 4 a 8 números"); return; } if (a.value !== b.value) { toast("No coinciden"); return; }
            await ponerPin(a.value); toast("PIN guardado en este aparato"); pinta(); } }, h("label", { class: "f" }, h("span", null, "Elegí un PIN"), a), h("label", { class: "f" }, h("span", null, "Repetilo"), b), h("button", { class: "btn pri" }, "Guardar PIN")); })());
  };
  pinta();
}
