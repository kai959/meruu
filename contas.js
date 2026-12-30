// Cada conta salva fica num app Firebase próprio, que mantém a sessão dela
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, updateCurrentUser, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

async function authDe(uid) {
  const nome = "conta-" + uid;
  const app = getApps().find(a => a.name === nome) || initializeApp(getApp().options, nome);
  const auth = getAuth(app);
  await auth.authStateReady();
  return auth;
}
export async function guardar(uid) {
  const principal = getAuth(getApp());
  await principal.authStateReady();
  const conta = await authDe(uid);
  if (principal.currentUser?.uid === uid) await updateCurrentUser(conta, principal.currentUser);
  return !!conta.currentUser;
}
export async function entrar(uid) {
  const conta = await authDe(uid);
  if (!conta.currentUser) throw new Error("sem sessão salva");
  await conta.currentUser.getIdToken(true); // confere se ainda vale
  await updateCurrentUser(getAuth(getApp()), conta.currentUser);
}
export async function esquecer(uid) {
  await signOut(await authDe(uid));
}
