// Avisos al celular (Firebase Cloud Messaging del proyecto nuevo). Cada aparato elige qué avisos recibe.
import { h, toast } from "./ui.js";
import * as store from "./data/store.js";
const VAPID = "BAMFBzpj6g2UWAMmunAndM8yixloVwBt1uVorbQh_2WlB3-jwIzOH4mLGcCjfrjN4p5yM4m08qt3rQ0zMqpYOsg";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const TIPOS = [["salidas", "🚪 Salidas y vueltas (8 y 17 h)"], ["medicos", "🩺 Médicos (5 días antes, y desde 3 días antes a las 7 y 17 h)"], ["urgentes", "⚠ Urgentes de la Bitácora (al instante)"], ["resumen", "☀ Resumen de la mañana (7 h)"]];
const KT = "alas-v2-token";

async function token() {
  const nube = await import("./data/nube.js"); const fb = await nube.cargarSDK();
  const m = await import(SDK + "firebase-messaging.js");
  const reg = await navigator.serviceWorker.register("sw.js");
  const app = (await import(SDK + "firebase-app.js")).getApp();
  return { t: await m.getToken(m.getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg }), fb };
}
export async function vistaAvisos(cont) {
  const u = store.usuario(), sop = "Notification" in window && "serviceWorker" in navigator;
  let guardado = null; try { guardado = JSON.parse(localStorage.getItem(KT) || "null"); } catch (e) {}
  const elegidos = new Set(guardado?.tipos || ["salidas", "medicos", "urgentes"]);
  cont.append(h("h1", null, "🔔 Avisos al celular"),
    !sop ? h("div", { class: "banner" }, "Este navegador no permite avisos. En iPhone: agregá la app a la pantalla de inicio y abrila desde ahí.") : null,
    store.enModo() === "prueba" ? h("div", { class: "banner" }, "En modo prueba no se mandan avisos.") : null,
    h("p", { class: "mut" }, guardado ? "✓ Este aparato recibe avisos." : "Elegí qué avisos querés recibir en este aparato:"),
    h("div", { class: "card" }, TIPOS.filter(([k]) => k !== "salidas" || store.puede("editar")).map(([k, n]) => h("label", { class: "row", style: { padding: "6px 0" } },
      h("input", { type: "checkbox", checked: elegidos.has(k), onchange: e => e.target.checked ? elegidos.add(k) : elegidos.delete(k) }), n))),
    h("div", { class: "row wrap" },
      h("button", { class: "btn pri", disabled: !sop || store.enModo() === "prueba", onclick: async e => {
        e.target.disabled = true;
        try {
          if (await Notification.requestPermission() !== "granted") throw new Error("no diste permiso de notificaciones");
          const { t, fb } = await token();
          const d = { id: t.slice(-60).replace(/[^\w-]/g, "_"), token: t, uid: fb.auth.currentUser.uid, email: u.email, nombre: u.nombre, rol: u.rol, tipos: [...elegidos], dispositivo: navigator.userAgent.slice(0, 120), actualizado: new Date().toISOString() };
          await fb.F.setDoc(fb.F.doc(fb.db, "dispositivos", d.id), d);
          localStorage.setItem(KT, JSON.stringify({ id: d.id, tipos: d.tipos })); toast("✓ Avisos activados en este aparato"); cont.replaceChildren(); vistaAvisos(cont);
        } catch (x) { toast("No se pudo: " + (x.message || x)); e.target.disabled = false; } } }, guardado ? "Guardar cambios" : "Activar avisos en este aparato"),
      guardado ? h("button", { class: "btn", onclick: async () => {
        try { const nube = await import("./data/nube.js"); const fb = await nube.cargarSDK(); await fb.F.deleteDoc(fb.F.doc(fb.db, "dispositivos", guardado.id)); } catch (x) {}
        localStorage.removeItem(KT); toast("Avisos desactivados"); cont.replaceChildren(); vistaAvisos(cont); } }, "Desactivar") : null));
}
