function publicarAhora() { return publicarWeb(); }   // publica la app en https://alas-v2-bb7f0.web.app
/* =====================================================================
   ALAS V2 · PUBLICAR LA APP EN SU PROPIA DIRECCIÓN: https://alas-v2-bb7f0.web.app
   Toma los archivos del proyecto de GitHub (alas-nueva) y los sube a Firebase Hosting.
   Se usa abriendo el enlace de la «aplicación web» de este proyecto (doGet) o corriendo publicarWeb().
   No toca las apps actuales.
   ===================================================================== */
const SITIO = "alas-v2-bb7f0", REPO = "reboirasnicolas4-dev/alas-nueva";
const NO_PUBLICAR = /^(servidor\/|tests\/|firebase\.json$|\.firebaserc$|package\.json$|firestore\.rules$|.*\.md$|\.)/;

function hex_(bytes) { return bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, "0")).join(""); }
function api_(metodo, url, cuerpo) {
  const r = UrlFetchApp.fetch(url, { method: metodo, contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": SITIO }, payload: cuerpo ? JSON.stringify(cuerpo) : undefined });
  if (r.getResponseCode() >= 300) throw new Error(metodo + " " + url.split("/v1beta1/")[1] + ": " + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText() || "{}");
}

function publicarWeb() {
  // 1) lista de archivos del proyecto
  const lista = UrlFetchApp.fetch("https://raw.githubusercontent.com/" + REPO + "/main/archivos.txt?x=" + Date.now()).getContentText();
  const rutas = lista.split("\n").map(x => x.trim()).filter(x => x && !NO_PUBLICAR.test(x));
  // 2) bajar, comprimir y calcular la huella de cada uno
  const archivos = {}, datos = {};
  rutas.forEach(p => {
    const b = UrlFetchApp.fetch("https://raw.githubusercontent.com/" + REPO + "/main/" + p.split("/").map(encodeURIComponent).join("/")).getBlob();
    const gz = Utilities.gzip(b).getBytes(), h = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, gz));
    archivos["/" + p] = h; datos[h] = gz;
  });
  // 3) versión nueva en Firebase Hosting
  const base = "https://firebasehosting.googleapis.com/v1beta1/sites/" + SITIO;
  const v = api_("post", base + "/versions", { config: { headers: [{ glob: "**/*.@(js|html|webmanifest|json)", headers: { "Cache-Control": "no-cache" } }] } });
  const pop = api_("post", "https://firebasehosting.googleapis.com/v1beta1/" + v.name + ":populateFiles", { files: archivos });
  (pop.uploadRequiredHashes || []).forEach(h => {
    const r = UrlFetchApp.fetch(pop.uploadUrl + "/" + h, { method: "post", contentType: "application/octet-stream", payload: datos[h], muteHttpExceptions: true,
      headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "x-goog-user-project": SITIO } });
    if (r.getResponseCode() >= 300) throw new Error("subir " + h + ": " + r.getContentText().slice(0, 200));
  });
  api_("patch", "https://firebasehosting.googleapis.com/v1beta1/" + v.name + "?update_mask=status", { status: "FINALIZED" });
  api_("post", base + "/releases?versionName=" + encodeURIComponent(v.name), { message: "Publicado desde GitHub " + new Date().toISOString() });
  const txt = "Publicada: " + rutas.length + " archivos en https://" + SITIO + ".web.app";
  Logger.log(txt); return txt;
}

function doGet() {
  let txt; try { txt = "✅ " + publicarWeb(); } catch (e) { txt = "❌ " + e.message; }
  return HtmlService.createHtmlOutput("<meta name='viewport' content='width=device-width'><div style='font:18px Arial;padding:20px'>" + txt.replace(/</g, "&lt;") + "</div>");
}
