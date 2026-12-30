import { getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

document.addEventListener("click", async e => {
  const caixa = e.target.closest("p,.profile-stat");
  if (!caixa?.querySelector("#seguidores,#profile-followers")) return;
  const app = getApps()[0], db = getFirestore(app), eu = getAuth(app).currentUser?.uid;
  const uid = caixa.querySelector("#seguidores") ? eu : new URLSearchParams(location.search).get("u");
  if (!eu || !uid) return;
  const tela = document.createElement("div");
  tela.style.cssText = "position:fixed;inset:0;z-index:9999;overflow:auto;background:#000;color:#fff;padding:16px";
  tela.innerHTML = '<button type="button" style="border:0;background:none;color:#fff;font-size:17px;padding:8px 0">‹ Voltar</button><h2>Seguidores</h2><p>Carregando...</p>';
  tela.querySelector("button").onclick = () => tela.remove();
  document.body.append(tela);
  const aviso = tela.querySelector("p");
  try {
    const perfil = (await getDoc(doc(db, "publicUsers", uid))).data();
    const r = await getDocs(query(collection(db, "follows"), where("followingId", "==", uid)));
    const ids = r.docs.map(d => d.data().followerId);
    if (perfil?.private && uid !== eu && !ids.includes(eu)) { aviso.textContent = "Esta conta é privada."; return; }
    const pessoas = await Promise.all(ids.map(async id => ({ id, ...(await getDoc(doc(db, "publicUsers", id))).data() })));
    aviso.textContent = pessoas.length ? "" : "Nenhum seguidor ainda.";
    for (const p of pessoas) {
      const linha = document.createElement("a");
      linha.href = "explorar.html?u=" + encodeURIComponent(p.id);
      linha.style.cssText = "display:flex;align-items:center;gap:12px;padding:10px 0;color:#fff;text-decoration:none";
      const foto = document.createElement(p.photoURL ? "img" : "span");
      foto.style.cssText = "width:48px;height:48px;flex:none;border-radius:50%;object-fit:cover;background:#1d1d21;display:grid;place-items:center";
      if (p.photoURL) foto.src = p.photoURL;
      else foto.textContent = (p.displayName || "?").charAt(0).toUpperCase();
      const nome = document.createElement("strong");
      nome.textContent = p.displayName || "Usuário";
      linha.append(foto, nome);
      tela.append(linha);
    }
  } catch (erro) {
    console.error(erro);
    aviso.textContent = "Não foi possível carregar os seguidores.";
  }
});
