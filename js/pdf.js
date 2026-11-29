// PDF de una hoja A4 para compartir (WhatsApp, etc.) o imprimir. Usa jsPDF (se carga solo cuando hace falta).
import { h, hoja, toast } from "./ui.js";

let cargando = null;
function cargarJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  if (!cargando) cargando = new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    s.onload = () => ok(window.jspdf.jsPDF);
    s.onerror = () => { cargando = null; mal(new Error("No se pudo cargar el generador de PDF. Revisá la conexión.")); };
    document.head.append(s);
  });
  return cargando;
}
let logo = null;
async function logoData() {
  if (logo !== null) return logo;
  try {   // logo chico en JPG con fondo blanco: el PDF queda liviano para mandar por WhatsApp
    const img = new Image(); img.src = "img/logo-256.png"; await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = 160;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 160, 160); x.drawImage(img, 0, 0, 160, 160);
    logo = c.toDataURL("image/jpeg", 0.85);
  } catch (e) { logo = ""; }
  return logo;
}

const MARRON = [92, 58, 22], NARANJA = [242, 140, 30];
/** Encabezado de Alas (logo, nombre, título y fecha). Devuelve la altura usada (mm). */
export async function encabezado(doc, titulo, subtitulo) {
  const W = doc.internal.pageSize.getWidth(), lg = await logoData();
  if (lg) doc.addImage(lg, "JPEG", 12, 9, 18, 18);
  doc.setTextColor(...MARRON); doc.setFont("times", "bold"); doc.setFontSize(15);
  doc.text("Comunidad Terapéutica “Alas de Libertad”", 34, 16);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.text("SAN JOSÉ, URUGUAY", 34, 21.5, { charSpace: 0.6 });
  doc.setDrawColor(...MARRON); doc.setLineWidth(0.3); doc.line(12, 29, W - 12, 29);
  doc.setDrawColor(...NARANJA); doc.setLineWidth(1.1); doc.line(12, 30.6, W - 12, 30.6);
  doc.setTextColor(20); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(titulo, W / 2, 39, { align: "center" });
  if (subtitulo) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90); doc.text(subtitulo, W / 2, 44, { align: "center" }); }
  doc.setTextColor(20);
  return subtitulo ? 48 : 43;
}

/** Arma el PDF con dibujar(doc, jsPDF) y muestra Compartir / Descargar. */
export async function hacerPDF(nombreArchivo, dibujar) {
  let doc;
  try { const jsPDF = await cargarJsPDF(); doc = new jsPDF({ unit: "mm", format: "a4" }); await dibujar(doc); }
  catch (e) { toast(e.message || "No se pudo armar el PDF"); return; }
  const blob = doc.output("blob"), archivo = new File([blob], nombreArchivo, { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
  hoja("PDF listo", h("div", null,
    h("p", { class: "mut" }, nombreArchivo + " · una hoja A4"),
    puedeCompartir ? h("button", { class: "btn pri", style: { width: "100%", marginTop: "8px" }, onclick: async () => {
      try { await navigator.share({ files: [archivo], title: nombreArchivo }); } catch (e) { if (e.name !== "AbortError") toast("No se pudo compartir"); } } }, "📤 Compartir (WhatsApp…)") : null,
    h("a", { class: "btn" + (puedeCompartir ? "" : " pri"), style: { display: "block", textAlign: "center", width: "100%", marginTop: "8px", boxSizing: "border-box" }, href: url, download: nombreArchivo }, "⬇ Descargar"),
    h("a", { class: "btn", style: { display: "block", textAlign: "center", width: "100%", marginTop: "8px", boxSizing: "border-box" }, href: url, target: "_blank" }, "🖨 Abrir para imprimir")));
}

/** Tamaño de letra y alto de fila para que n filas entren en el alto disponible */
export function ajustar(n, alto, { max = 7.5, min = 3.6 } = {}) {
  const fila = Math.max(min, Math.min(max, alto / Math.max(n, 1)));
  return { fila, letra: Math.max(6, Math.min(11, fila * 1.45)) };
}

/** Corta un texto para que entre en un ancho (mm) */
export function cortar(doc, txt, ancho) {
  txt = String(txt ?? ""); if (doc.getTextWidth(txt) <= ancho) return txt;
  while (txt.length > 1 && doc.getTextWidth(txt + "…") > ancho) txt = txt.slice(0, -1);
  return txt + "…";
}
