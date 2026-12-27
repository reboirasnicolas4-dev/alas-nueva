// Funciona sin señal: siempre pide la versión nueva (revalidando), y si no hay internet usa la última guardada.
// También muestra los avisos al celular (Firebase Cloud Messaging) cuando la app está cerrada.
try {
  // si no hay señal al instalar, que igual funcione sin avisos (antes fallaba toda la instalación)
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
  firebase.initializeApp({ apiKey: "AIzaSyCto6E8w1Utp9d3pOEzg2G92eoMuCr23WM", authDomain: "alas-v2-bb7f0.firebaseapp.com", projectId: "alas-v2-bb7f0", storageBucket: "alas-v2-bb7f0.firebasestorage.app", messagingSenderId: "520627428625", appId: "1:520627428625:web:02ad20a9046b311b2880b0" });
  firebase.messaging();
} catch (e) {}
const C = "alas-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(r.url, { cache: "no-cache", credentials: "same-origin" })
    .then(res => { if (res.ok) { const c = res.clone(); caches.open(C).then(x => x.put(r.url, c)); } return res; })
    .catch(() => caches.match(r.url).then(x => x || caches.match(r.url, { ignoreSearch: true }))));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.openWindow("./")); });
