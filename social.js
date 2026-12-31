// Bloquear, denunciar, salvar, editar e abas do feed
import { getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, updateDoc, addDoc, collection, query, where, onSnapshot, arrayUnion, arrayRemove, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = getApps()[0], db = getFirestore(app);
let eu, salvos = new Set(), bloqueados = new Set(), seguindo = new Set(), aba = "todos";
const el = (tag, classe, texto) => Object.assign(document.createElement(tag), { className: classe || "", textContent: texto || "" });
const botao = (texto, acao, classe) => Object.assign(el("button", classe, texto), { type: "button", onclick: acao });

document.head.append(el("style", "", `
.oculto{display:none!important}
.s-fundo{position:fixed;inset:0;z-index:9800;background:#000a;display:flex;align-items:flex-end}
.s-folha{width:100%;max-height:75%;overflow:auto;box-sizing:border-box;padding:14px 14px calc(18px + env(safe-area-inset-bottom));border-radius:26px 26px 0 0;background:#121212;color:#fff}
.s-folha button{display:block;width:100%;margin:6px 0;padding:14px;border:0;border-radius:14px;background:#1c1c1c;color:#fff;font-weight:600}
.s-folha textarea{width:100%;box-sizing:border-box;min-height:110px;padding:12px;background:#1c1c1c;color:#fff;border:0}
.s-folha .perigo{color:#f87171}
.s-abas{display:flex;gap:8px;margin:8px 0 14px}
.s-abas button{flex:1;padding:10px;border:0;border-radius:20px;background:#1c1c1c;color:#8f8f8f;font-weight:700}
.s-abas button.ativa{background:#8b5cf6;color:#fff}
.s-opcoes{border:0;background:none;color:inherit;font-size:22px;padding:4px 10px}
.post-card-header .s-opcoes{margin-left:6px}`));

function aviso(texto) {
  const a = el("div", "", texto);
  a.style.cssText = "position:fixed;z-index:9999;left:16px;right:16px;bottom:100px;padding:13px;border-radius:14px;background:#1c1c1c;color:#fff;text-align:center";
  document.body.append(a);
  setTimeout(() => a.remove(), 2600);
}
function folha(...itens) {
  const fundo = el("div", "s-fundo"), caixa = el("div", "s-folha");
  caixa.append(...itens, botao("Cancelar", () => fundo.remove()));
  caixa.addEventListener("click", e => { if (e.target.closest("button")) fundo.remove(); });
  fundo.onclick = e => { if (e.target === fundo) fundo.remove(); };
  fundo.append(caixa);
  document.body.append(fundo);
}
const tentar = async (acao, ok) => {
  try { await acao(); aviso(ok); } catch (e) { console.error(e); aviso("Não foi possível. Tente de novo."); }
};
const minhaConta = dados => updateDoc(doc(db, "users", eu.uid), dados);

function denunciar(tipo, alvo, postId = "") {
  const motivos = [["spam", "Spam"], ["harassment", "Assédio ou ódio"], ["inappropriate", "Conteúdo impróprio"], ["fake", "Perfil falso ou golpe"], ["other", "Outro"]];
  folha(el("h3", "", "Por que denunciar?"), ...motivos.map(([reason, nome]) =>
    botao(nome, () => tentar(() => addDoc(collection(db, "reports"), {
      reporterId: eu.uid, reportedId: alvo, reason, description: `${tipo} ${postId}`.trim(),
      status: "pending", createdAt: serverTimestamp()
    }), "Denúncia enviada."))));
}
const bloquear = uid => folha(el("p", "", "Você não vai mais ver publicações e comentários dessa pessoa."),
  botao("Bloquear", () => tentar(() => minhaConta({ blockedUsers: arrayUnion(uid) }), "Pessoa bloqueada."), "perigo"));

async function editar(ref, extra) {
  const atual = (await getDoc(ref)).data()?.text || "";
  const campo = el("textarea");
  campo.value = atual;
  campo.maxLength = 2000;
  folha(el("h3", "", "Editar"), campo, botao("Salvar", () => {
    if (!campo.value.trim()) return aviso("O texto não pode ficar vazio.");
    tentar(() => updateDoc(ref, { text: campo.value.trim(), ...extra }), "Alteração salva.");
  }));
}

function menuPost(id, dono) {
  const salvo = salvos.has(id);
  const itens = [botao(salvo ? "Remover dos salvos" : "Salvar publicação",
    () => tentar(() => minhaConta({ salvos: salvo ? arrayRemove(id) : arrayUnion(id) }), salvo ? "Removida dos salvos." : "Publicação salva."))];
  if (dono === eu.uid) itens.push(botao("Editar texto", () => editar(doc(db, "posts", id), { editedAt: serverTimestamp() })));
  else itens.push(botao("Denunciar", () => denunciar("post", dono, id), "perigo"), botao("Bloquear pessoa", () => bloquear(dono), "perigo"));
  folha(...itens);
}

function aplicar() {
  document.querySelectorAll("#posts .post-card, .tela-cheia .post-card").forEach(c => {
    const uid = c.dataset.uid;
    c.classList.toggle("oculto", bloqueados.has(uid) || (aba === "seguindo" && uid !== eu.uid && !seguindo.has(uid)));
    const local = c.querySelector(document.body.classList.contains("cheia") ? ".post-action-buttons" : ".post-card-header");
    let b = c.querySelector(".s-opcoes");
    if (!b) b = botao("⋯", e => { e.stopPropagation(); menuPost(c.dataset.postId, uid); }, "s-opcoes");
    if (local && b.parentElement !== local) local.append(b);
  });
  document.querySelectorAll(".comment-item").forEach(c => c.classList.toggle("oculto", bloqueados.has(c.dataset.uid)));
}

document.addEventListener("click", e => {
  const b = e.target.closest(".c-mais");
  if (!b) return;
  const { uid, cid, post } = b.closest(".comment-item").dataset;
  if (uid === eu.uid) editar(doc(db, "posts", post, "comments", cid), { editado: true });
  else folha(botao("Denunciar comentário", () => denunciar("comentario", uid, post), "perigo"),
    botao("Bloquear pessoa", () => bloquear(uid), "perigo"));
});

function menuFiltro(botaoFiltro, opcoes, atual, escolher) {
  if (!botaoFiltro) return;
  const menu = el("div", "f-menu");
  const fechar = () => menu.classList.remove("aberto");
  opcoes.forEach(([id, nome]) => menu.append(botao(nome, e => {
    [...menu.children].forEach(x => x.classList.toggle("ativa", x === e.currentTarget));
    fechar();
    escolher(id, nome);
  }, id === atual ? "ativa" : "")));
  botaoFiltro.parentElement.classList.add("f-ancora");
  botaoFiltro.after(menu);
  botaoFiltro.addEventListener("click", e => { e.stopPropagation(); menu.classList.toggle("aberto"); });
  document.addEventListener("click", e => { if (!menu.contains(e.target)) fechar(); });
}
function animarLista() {
  document.getElementById("posts")?.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.75,.25,1)" });
}
function filtros() {
  const posts = document.getElementById("filtro-posts");
  if (posts) menuFiltro(posts, [["tudo", "Tudo"], ["posts", "Só posts"], ["grupos", "Só grupos"]], "tudo", (id, nome) => {
    document.body.dataset.filtro = id;
    document.getElementById("filtro-nome").textContent = nome;
    animarLista();
  });
  else menuFiltro(document.querySelector(".feed-filter"), [["todos", "Para você"], ["seguindo", "Seguindo"]], aba, id => {
    aba = id;
    aplicar();
    animarLista();
  });
}
filtros();

function perfilProprio() {
  const grade = document.getElementById("grade");
  if (!grade) return;
  const lista = el("div");
  lista.style.cssText = "display:none;grid-template-columns:repeat(3,1fr);gap:3px";
  const abas = el("div", "s-abas");
  const trocar = async salvosAberto => {
    abas.children[0].classList.toggle("ativa", !salvosAberto);
    abas.children[1].classList.toggle("ativa", salvosAberto);
    grade.style.display = salvosAberto ? "none" : "";
    lista.style.display = salvosAberto ? "grid" : "none";
    if (!salvosAberto) return;
    const docs = await Promise.all([...salvos].reverse().map(id => getDoc(doc(db, "posts", id)).catch(() => null)));
    lista.replaceChildren(...docs.filter(d => d?.exists()).map(d => {
      const p = d.data();
      const item = botao("", () => p.videoUrl
        ? abrirPlayer(docs.filter(x => x?.exists()).map(x => ({ ...x.data(), id: x.id })), d.id)
        : location.href = "Meru.html#post-" + d.id);
      item.style.cssText = "aspect-ratio:1;padding:0;border:0;overflow:hidden;background:#1c1c1c;color:#fff";
      if (p.videoUrl || p.imageUrls?.length) {
        const midia = el(p.videoUrl ? "video" : "img");
        midia.src = p.videoUrl ? p.videoUrl + "#t=0.1" : p.imageUrls[0];
        midia.style.cssText = "width:100%;height:100%;object-fit:cover;pointer-events:none";
        item.append(midia);
      } else item.textContent = String(p.text || p.groupName || "").slice(0, 60);
      return item;
    }));
    if (!lista.children.length) lista.append(el("p", "", "Nada salvo ainda."));
  };
  abas.append(botao("Publicações", () => trocar(false), "ativa"), botao("Salvos", () => trocar(true)));
  grade.before(abas);
  grade.after(lista);
  document.querySelector("#menu nav")?.prepend(botao("Pessoas bloqueadas", telaBloqueados));
}

async function telaBloqueados() {
  document.getElementById("menu")?.classList.remove("aberto");
  const tela = el("div");
  tela.className = "bl-tela";
  const voltar = botao("‹ Voltar", () => tela.remove());
  voltar.className = "bl-voltar";
  const aviso = el("p", "", "Carregando...");
  tela.append(voltar, el("h2", "", "Pessoas bloqueadas"), aviso);
  document.body.append(tela);
  const vazio = () => { aviso.textContent = "Você não bloqueou ninguém."; tela.append(aviso); };
  try {
    const conta = await getDoc(doc(db, "users", eu.uid));
    const ids = conta.data()?.blockedUsers || [];
    const pessoas = await Promise.all(ids.map(async uid => ({ uid, ...(await getDoc(doc(db, "publicUsers", uid))).data() })));
    if (!pessoas.length) return vazio();
    aviso.remove();
    tela.classList.add("com-lista");
    let restam = pessoas.length;
    for (const p of pessoas) {
      const linha = el("div");
      linha.className = "bl-linha";
      const foto = el(p.photoURL ? "img" : "span");
      foto.className = "bl-foto";
      if (p.photoURL) foto.src = p.photoURL;
      else foto.textContent = (p.displayName || "?").charAt(0).toUpperCase();
      const nomes = el("div");
      nomes.className = "bl-nomes";
      const arroba = el("small", "", p.username ? "@" + p.username.replace(/^@/, "") : "");
      arroba.className = "bl-arroba";
      nomes.append(el("strong", "", p.displayName || "Usuário"), arroba);
      const tirar = botao("Desbloquear", async () => {
        tirar.disabled = true;
        try {
          await updateDoc(doc(db, "users", eu.uid), { blockedUsers: arrayRemove(p.uid) });
          // desbloqueia também a conversa
          await updateDoc(doc(db, "conversations", "dm_" + [eu.uid, p.uid].sort().join("_")), { blockedUsers: arrayRemove(eu.uid) }).catch(console.error);
          linha.remove();
          if (!--restam) vazio();
        } catch {
          tirar.disabled = false;
          tirar.textContent = "Tentar de novo";
        }
      });
      tirar.style.cssText = "flex:none;border:0;border-radius:12px;padding:10px 14px;background:#fafafa;color:#000;font-weight:700";
      tirar.className = "bl-tirar";
      linha.append(foto, nomes, tirar);
      tela.append(linha);
    }
  } catch (erro) {
    console.error(erro);
    aviso.textContent = "Não foi possível carregar a lista.";
  }
}

function perfilAlheio() {
  const tela = document.getElementById("profile-section");
  const menu = document.getElementById("profile-menu");
  if (!tela || !menu) return;
  menu.append(botao("Bloquear", () => {
    menu.hidden = true;
    if (tela.dataset.uid !== eu.uid) bloquear(tela.dataset.uid);
  }));
}

onAuthStateChanged(getAuth(app), user => {
  if (!user || eu) return;
  eu = user;
  perfilProprio(); perfilAlheio();
  onSnapshot(doc(db, "users", eu.uid), d => {
    salvos = new Set(d.data()?.salvos || []);
    bloqueados = new Set(d.data()?.blockedUsers || []);
    if (!d.metadata.fromCache) liberarConversas().catch(console.error);
    aplicar();
  });
  onSnapshot(query(collection(db, "follows"), where("followerId", "==", eu.uid)), r => {
    seguindo = new Set(r.docs.map(d => d.data().followingId));
    aplicar();
  });
  let marcado = false;
  new MutationObserver(() => {
    if (marcado) return;
    marcado = true;
    requestAnimationFrame(() => { marcado = false; aplicar(); });
  }).observe(document.body, { childList: true, subtree: true });
});

// tira o meu bloqueio das conversas de quem já não está na minha lista
async function liberarConversas() {
  const r = await getDocs(query(collection(db, "conversations"), where("participants", "array-contains", eu.uid)));
  for (const d of r.docs) {
    const c = d.data();
    if (c.type !== "dm" || !c.blockedUsers?.includes(eu.uid)) continue;
    const outro = c.participants.find(u => u !== eu.uid);
    if (!bloqueados.has(outro)) await updateDoc(d.ref, { blockedUsers: arrayRemove(eu.uid) });
  }
}
