// Funciona sin señal: siempre pide la versión nueva (revalidando), y si no hay internet usa la última guardada
const C = "alas-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(r.url, { cache: "no-cache", credentials: "same-origin" })
    .then(res => { if (res.ok) { const c = res.clone(); caches.open(C).then(x => x.put(r.url, c)); } return res; })
    .catch(() => caches.match(r.url)));
});
