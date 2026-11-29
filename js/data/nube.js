// Conexión con el proyecto de Firebase NUEVO (alas-v2). No tiene nada que ver con los
// proyectos de las apps actuales (alas-de-libertad y medicos-alas).
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCto6E8w1Utp9d3pOEzg2G92eoMuCr23WM",
  authDomain: "alas-v2-bb7f0.firebaseapp.com",
  projectId: "alas-v2-bb7f0",
  storageBucket: "alas-v2-bb7f0.firebasestorage.app",
  messagingSenderId: "520627428625",
  appId: "1:520627428625:web:02ad20a9046b311b2880b0"
};
export const DUENO_EMAIL = "reboirasnicolas4@gmail.com";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";

let fb = null;
export async function cargarSDK() {
  if (fb) return fb;
  const [app, auth, fs] = await Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js")]);
  const a = app.initializeApp(FIREBASE_CONFIG);
  let db;
  try { db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
  catch (e) { db = fs.getFirestore(a); }
  fb = { auth: auth.getAuth(a), db, A: auth, F: fs };
  return fb;
}

// ---- Sesión ----
export const alCambiarSesion = cb => fb.A.onAuthStateChanged(fb.auth, cb);
export const entrar = (email, clave) => fb.A.signInWithEmailAndPassword(fb.auth, email.trim(), clave);
export const salir = () => fb.A.signOut(fb.auth);
export const olvideClave = email => fb.A.sendPasswordResetEmail(fb.auth, email.trim());
export async function crearCuenta(nombre, email, clave) {
  const c = await fb.A.createUserWithEmailAndPassword(fb.auth, email.trim(), clave);
  const em = c.user.email.toLowerCase();
  await fb.F.setDoc(fb.F.doc(fb.db, "usuarios", c.user.uid), { id: c.user.uid, nombre: nombre.trim(), email: c.user.email, rol: em === DUENO_EMAIL ? "Dueño" : "Pendiente", pedido: new Date().toISOString() });
  return c.user;
}
export async function perfil(uid) { const s = await fb.F.getDoc(fb.F.doc(fb.db, "usuarios", uid)); return s.exists() ? s.data() : null; }

// ---- Datos ----
// Escucha una colección en tiempo real. entregas y registro se limitan a lo reciente.
export function escuchar(col, cb, err) {
  const { F, db } = fb; let q = F.collection(db, col);
  if (col === "entregas") { const d = new Date(Date.now() - 45 * 864e5); q = F.query(q, F.where("fecha", ">=", d.toISOString().slice(0, 10))); }
  if (col === "registro") q = F.query(q, F.orderBy("fecha", "desc"), F.limit(800));
  return F.onSnapshot(q, s => cb(s.docs.map(d => d.data())), err);
}
export const escribir = (col, obj) => fb.F.setDoc(fb.F.doc(fb.db, col, obj.id), limpiar(obj));
export const eliminar = (col, id) => fb.F.deleteDoc(fb.F.doc(fb.db, col, id));
// Firestore no acepta "undefined"
const limpiar = o => JSON.parse(JSON.stringify(o));
