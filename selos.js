// Selos, fotos atualizadas e administração
import { getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, deleteDoc, collection, onSnapshot, writeBatch, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = getApps()[0], db = getFirestore(app), auth = getAuth(app);
let eu, admins = new Set(), verificados = new Set(), punidos = new Map();
const pessoas = new Map();
const el = (tag, classe, texto) => Object.assign(document.createElement(tag), { className: classe || "", textContent: texto || "" });
const botao = (texto, acao, classe) => Object.assign(el("button", classe, texto), { type: "button", onclick: acao });
const pessoa = uid => {
  if (!pessoas.has(uid)) pessoas.set(uid, getDoc(doc(db, "publicUsers", uid)).then(d => d.data() || {}).catch(() => ({})));
  return pessoas.get(uid);
};
const ESCUDO = '<svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 2l8 3v6c0 5.5-3.5 9.3-8 11-4.500-1.7-8-5.500-8-11V5z" fill="#8b5cf6"/><path d="M8 12l3 3 5-6" fill="none" stroke="#fff" stroke-width="2.4"/></svg>';
const CONFERE = '<svg viewBox="0 0 24 24" width="15" height="15"><circle cx="12" cy="12" r="10" fill="#ede9fe" stroke="#8b5cf6" stroke-width="2.5"/><path d="M7.5 12.5l3 3 6-6.500" fill="none" stroke="#8b5cf6" stroke-width="2.8"/></svg>';

document.head.append(el("style", "", `
.verified-badge,.typing-indicator[hidden]{display:none!important}
.m-selos{display:inline-flex;gap:3px;margin-left:4px;vertical-align:middle}
.a-fundo{position:fixed;inset:0;z-index:99000;background:#000b;display:flex;align-items:flex-end}
.a-folha{width:100%;max-height:85%;overflow:auto;box-sizing:border-box;padding:16px;border-radius:26px 26px 0 0;background:#121212;color:#fff}
.a-folha button,.a-folha input{display:block;width:100%;box-sizing:border-box;margin:6px 0;padding:13px;border:0;border-radius:14px;background:#1c1c1c;color:#fff}
.a-folha .item{border:1px solid #262626;border-radius:16px;padding:12px;margin:10px 0;overflow-wrap:anywhere}
.a-sirene{background:none;border:0;color:#8b5cf6;width:40px;height:40px;padding:8px;margin-left:auto}`));

function folha(titulo, ...itens) {
  const fundo = el("div", "a-fundo"), caixa = el("div", "a-folha");
  caixa.append(el("h3", "", titulo), ...itens, botao("Fechar", () => fundo.remove(), "a-fechar"));
  fundo.append(caixa);
  document.body.append(fundo);
  return fundo;
}
const tentar = async (acao, ok) => {
  try { await acao(); folha(ok); } catch (e) { console.error(e); folha("Não foi possível. Confira as regras do Firebase."); }
};

function pintar() {
  document.querySelectorAll("[data-selo], .post-card .post-author-name, .tc-autor > span:last-child, .comment-item .c-nome, .comment-item .comment-author, #profile-name, #nome, .result-name").forEach(alvo => {
    const uid = alvo.dataset.selo || (alvo.id === "nome" ? eu.uid : alvo.closest("[data-uid]")?.dataset.uid);
    if (!uid) return;
    const chave = uid + admins.has(uid) + verificados.has(uid);
    let caixa = alvo.querySelector(":scope > .m-selos");
    if (caixa?.dataset.chave === chave) return;
    caixa?.remove();
    caixa = el("span", "m-selos");
    caixa.dataset.chave = chave;
    caixa.innerHTML = (admins.has(uid) ? ESCUDO : "") + (verificados.has(uid) ? CONFERE : "");
    alvo.append(caixa);
  });
  document.querySelectorAll("[data-foto]:not([data-ok])").forEach(async alvo => {
    alvo.dataset.ok = "1";
    const url = (await pessoa(alvo.dataset.foto)).photoURL;
    if (!url) return;
    const img = el("img");
    img.src = url;
    img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:50%";
    alvo.replaceChildren(img);
  });
  extras();
}

const punir = (uid, dados) => tentar(() => setDoc(doc(db, "moderation", uid), { ...dados, por: eu.uid, em: serverTimestamp() }), "Punição aplicada.");
const liberar = uid => tentar(() => deleteDoc(doc(db, "moderation", uid)), "Punição removida.");

function administrar(uid) {
  const itens = [botao(verificados.has(uid) ? "Remover verificado" : "Dar verificado", () => tentar(
    () => verificados.has(uid) ? deleteDoc(doc(db, "verified", uid)) : setDoc(doc(db, "verified", uid), { em: serverTimestamp() }), "Selo atualizado."), "a-grad")];
  if (!admins.has(uid)) {
    const p = punidos.get(uid);
    if (p) itens.push(botao(p.banned ? "Desbanir" : "Tirar suspensão", () => liberar(uid)));
    for (const [nome, horas] of [["1 hora", 1], ["1 dia", 24], ["7 dias", 168], ["30 dias", 720]])
      itens.push(botao("Suspender por " + nome, () => punir(uid, { banned: false, suspendedUntil: Timestamp.fromMillis(Date.now() + horas * 3600000) }), "a-meio"));
    itens.push(botao("Banir", () => folha("Banir esta pessoa?", botao("Sim, banir", () => punir(uid, { banned: true }), "a-perigo")), "a-perigo"));
  }
  folha("Administrar", ...itens);
}

async function denuncias() {
  try {
    const r = await getDocs(collection(db, "reports"));
    const itens = await Promise.all(r.docs.map(async d => {
      const x = d.data(), [a, b] = await Promise.all([pessoa(x.reportedId), pessoa(x.reporterId)]);
      const caixa = el("div", "item");
      const post = String(x.description || "").match(/^(?:post|comentario) (\S+)/)?.[1];
      caixa.append(el("b", "", a.displayName || "Usuário"), el("p", "", `Motivo: ${x.reason} · ${x.description || ""}`), el("small", "", "Denunciado por " + (b.displayName || "Usuário")),
        botao("Ver perfil", () => location.href = "explorar.html?u=" + encodeURIComponent(x.reportedId)));
      if (post) caixa.append(botao("Ver publicação", () => location.href = "Meru.html#post-" + post));
      caixa.append(botao("Marcar como resolvida", async () => { await deleteDoc(d.ref); caixa.remove(); }));
      return caixa;
    }));
    folha(itens.length ? "Denúncias" : "Nenhuma denúncia", ...itens);
  } catch { folha("Não foi possível carregar as denúncias."); }
}

async function painel() {
  if (!admins.has(eu.uid)) {
    const campo = el("input");
    campo.type = "password";
    campo.placeholder = "Código de administrador";
    const f = folha("Administração", campo, botao("Entrar", async () => {
      try {
        const lote = writeBatch(db);
        lote.set(doc(db, "adminKeys", eu.uid), { codigo: campo.value });
        lote.set(doc(db, "admins", eu.uid), { em: serverTimestamp() });
        await lote.commit();
        f.remove();
        folha("Você agora é administrador.");
      } catch { campo.value = ""; campo.placeholder = "Código incorreto"; }
    }));
    return;
  }
  const lista = await Promise.all([...punidos].map(async ([uid, p]) =>
    botao(`${p.banned ? "Desbanir" : "Tirar suspensão de"} ${(await pessoa(uid)).displayName || "Usuário"}`, () => liberar(uid))));
  folha("Administração", el("p", "", "Denúncias ficam na sirene do chat. Para punir, abra o perfil da pessoa."), ...lista,
    botao("Sair da administração", () => tentar(() => deleteDoc(doc(db, "admins", eu.uid)), "Você saiu da administração.")));
}

function extras() {
  const sou = admins.has(eu.uid);
  const menu = document.querySelector("#menu nav");
  if (menu && !menu.querySelector(".a-entrar")) menu.querySelector("#sair").before(botao("Administração", painel, "a-entrar"));
  const mais = document.querySelector(".create-group-button");
  let sirene = document.querySelector(".a-sirene");
  if (mais && sou && !sirene) {
    sirene = botao("", denuncias, "a-sirene");
    sirene.setAttribute("aria-label", "Denúncias");
    sirene.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 18v-6a5 5 0 0 1 10 0v6M5 21h14v-3H5zM12 3V1.500M4 6L2.500 4.500M20 6l1.500-1.500M10 12a2 2 0 0 1 2-2"/></svg>';
    mais.before(sirene);
  }
  if (sirene) sirene.hidden = !sou;
  const acoes = document.getElementById("profile-menu");
  if (acoes) {
    let b = acoes.querySelector(".a-administrar");
    if (!b) acoes.append(b = botao("Administrar", () => administrar(document.getElementById("profile-section").dataset.uid), "a-administrar"));
    if (b.hidden === sou) b.hidden = !sou;
  }
}

function bloqueio(p) {
  document.querySelector(".a-aviso")?.remove();
  if (!p) return;
  const ate = p.suspendedUntil?.toDate();
  if (!p.banned && !(ate > new Date())) return;
  const a = el("div", "a-aviso", p.banned ? "Sua conta foi banida." : `Conta suspensa até ${ate.toLocaleString("pt-BR")}. Você não pode comentar nem conversar.`);
  a.style.cssText = "position:fixed;z-index:98000;left:0;right:0;top:0;padding:14px;background:#8b5cf6;color:#fff;text-align:center";
  if (p.banned) {
    a.style.cssText += ";bottom:0;display:flex;flex-direction:column;justify-content:center;gap:20px;background:#121212";
    a.append(botao("Sair da conta", () => signOut(auth)));
  }
  document.body.append(a);
}

onAuthStateChanged(auth, user => {
  if (!user || eu) return;
  eu = user;
  let marcado = false;
  const agendar = () => {
    if (marcado) return;
    marcado = true;
    requestAnimationFrame(() => { marcado = false; pintar(); });
  };
  const erro = e => console.error(e);
  onSnapshot(collection(db, "admins"), r => {
    admins = new Set(r.docs.map(d => d.id));
    if (admins.has(eu.uid) && !painel.ouvindo) painel.ouvindo = onSnapshot(collection(db, "moderation"), m => punidos = new Map(m.docs.map(d => [d.id, d.data()])), erro);
    agendar();
  }, erro);
  onSnapshot(collection(db, "verified"), r => { verificados = new Set(r.docs.map(d => d.id)); agendar(); }, erro);
  onSnapshot(doc(db, "moderation", eu.uid), d => bloqueio(d.data()), erro);
  new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
});
