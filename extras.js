import { runTransaction as transacaoDm } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, updateDoc, getDoc, getDocs, writeBatch, serverTimestamp, increment, collection, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

let db, auth;
const vistos = new Map();   // uid -> último "online"
const digitando = new Map(); // conversa -> cancelar escuta

export function iniciarExtras(app) {
  if (db) return;
  db = getFirestore(app);
  auth = getAuth(app);
  onAuthStateChanged(auth, user => {
    if (!user) return;
    const marcar = () => updateDoc(doc(db, "publicUsers", user.uid),
      { online: document.hidden ? 0 : Date.now() }).catch(() => {});
    marcar();
    setInterval(() => { if (!document.hidden) marcar(); }, 25000);
    document.addEventListener("visibilitychange", marcar);
  });
}

// pontinho roxo sobre o avatar
export function observarOnline(elemento, uid, comFoto) {
  elemento.style.position = "relative";
  elemento.style.overflow = "visible";
  elemento.querySelectorAll("img").forEach(i => i.style.borderRadius = "50%");
  const ponto = document.createElement("i");
  ponto.style.cssText = "position:absolute;right:0;bottom:0;width:12px;height:12px;border-radius:50%;background:#8b5cf6;border:2px solid #fff;display:none";
  elemento.append(ponto);
  if (!vistos.has(uid)) {
    const v = { dados: {}, ouvintes: new Set() };
    vistos.set(uid, v);
    onSnapshot(doc(db, "publicUsers", uid), s => { v.dados = s.data() || {}; v.ouvintes.forEach(f => f()); });
    setInterval(() => v.ouvintes.forEach(f => f()), 20000);
  }
  const v = vistos.get(uid);
  const atualizar = () => {
    ponto.style.display = Date.now() - (v.dados.online || 0) < 60000 ? "block" : "none";
    if (comFoto) comFoto(v.dados);
  };
  v.ouvintes.add(atualizar);
  atualizar();
}

// "digitando..." na lista de conversas
export function observarDigitando(conversaId, texto) {
  digitando.get(conversaId)?.();
  const normal = texto.textContent;
  let sumir;
  const voltarTexto = () => { texto.textContent = normal; texto.style.color = ""; };
  digitando.set(conversaId, onSnapshot(collection(db, "conversations", conversaId, "typing"), s => {
    const outro = s.docs.some(d => d.id !== auth.currentUser?.uid);
    texto.textContent = outro ? "digitando..." : normal;
    texto.style.color = outro ? "#8b5cf6" : "";
    clearTimeout(sumir);
    sumir = setTimeout(voltarTexto, 4000);
  }, () => {}));
}

// conversas recentes em círculos na página inicial
export function mostrarRecentes(app) {
  iniciarExtras(app);
  const lista = document.getElementById("dm-list");
  if (!lista) return;
  lista.style.cssText = "display:flex;gap:14px;overflow-x:auto";
  onAuthStateChanged(auth, user => {
    if (!user) return;
    onSnapshot(query(collection(db, "conversations"), where("participants", "array-contains", user.uid)), s => {
      const recentes = s.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(c => !c.hiddenFor?.includes(user.uid))
        .sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0))
        .slice(0, 15);
      lista.replaceChildren();
      const vazio = document.getElementById("empty-friends");
      if (vazio) vazio.style.display = recentes.length ? "none" : "";
      for (const c of recentes) {
        const grupo = c.type === "group";
        const outro = c.participants.find(u => u !== user.uid);
        const link = document.createElement("a");
        link.href = "chat.html?" + (grupo ? "grupo=" + c.id : "uid=" + outro);
        link.style.cssText = "flex:0 0 64px;text-align:center;text-decoration:none;color:inherit;font-size:12px";
        const bola = document.createElement("div");
        const foto = document.createElement("div");
        foto.style.cssText = "width:58px;height:58px;border-radius:50%;background:#ddd center/cover;line-height:58px;font-size:22px;color:#333";
        const nome = document.createElement("div");
        nome.style.cssText = "overflow:hidden;white-space:nowrap;text-overflow:ellipsis";
        const preencher = d => {
          nome.textContent = d.displayName || d.name || "Grupo";
          foto.textContent = d.photoURL ? "" : nome.textContent.charAt(0).toUpperCase();
          if (d.photoURL) foto.style.backgroundImage = `url("${d.photoURL}")`;
        };
        bola.style.cssText = "width:58px;margin:auto";
        bola.append(foto);
        link.append(bola, nome);
        lista.append(link);
        if (grupo) preencher(c); else observarOnline(bola, outro, preencher);
      }
    });
  });
}

// bio com links roxos, botão "Abrir link" e edição ao tocar
export function mostrarBio(app, el, texto) {
  iniciarExtras(app);
  el.replaceChildren();
  el.style.whiteSpace = "pre-wrap";
  let primeiro = null;
  for (const parte of (texto || "Adicione uma bio").split(/(https?:\/\/\S+)/)) {
    const span = document.createElement("span");
    span.textContent = parte;
    if (/^https?:\/\//.test(parte)) { span.style.color = "#8b5cf6"; primeiro ||= parte; }
    el.append(span);
  }
  if (primeiro) {
    const abrir = document.createElement("button");
    abrir.type = "button";
    abrir.textContent = "Abrir link";
    abrir.style.cssText = "display:block;margin:8px auto 0 0;padding:8px 16px;border:0;border-radius:20px;background:#8b5cf6;color:#fff";
    abrir.onclick = e => { e.stopPropagation(); window.open(primeiro, "_blank"); };
    el.append(abrir);
  }
  el.onclick = null;
  el.style.position = "relative";
  el.style.paddingRight = "40px";
  const lapis = document.createElement("button");
  lapis.type = "button";
  lapis.setAttribute("aria-label", "Editar bio");
  lapis.style.cssText = "position:absolute;right:0;top:0;width:34px;height:34px;padding:8px;border:0;border-radius:50%;background:#121212;color:#fff";
  lapis.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>';
  lapis.onclick = () => editarBio(app, el, texto || "");
  el.append(lapis);
}

function editarBio(app, el, atual) {
  const fundo = document.createElement("div");
  fundo.style.cssText = "position:fixed;inset:0;z-index:9999;background:#000b;display:flex;align-items:flex-end";
  const folha = document.createElement("div");
  folha.style.cssText = "width:100%;box-sizing:border-box;background:#000000;border-radius:24px 24px 0 0;padding:20px 16px calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px";
  const titulo = document.createElement("strong");
  titulo.textContent = "Editar bio";
  titulo.style.fontSize = "18px";
  const campo = document.createElement("textarea");
  campo.className = "com-mencao";
  campo.value = atual;
  campo.maxLength = 200;
  campo.placeholder = "Fale sobre você. Use @ e #";
  campo.style.cssText = "height:130px;resize:none;padding:14px;border:1px solid #1c1c1c;border-radius:14px;background:#000;color:#fff;font:16px/1.5 inherit";
  const conta = document.createElement("small");
  conta.style.cssText = "text-align:right;color:#8b8b93";
  const contar = () => conta.textContent = campo.value.length + "/200";
  campo.addEventListener("input", contar);
  contar();
  const salvar = document.createElement("button");
  salvar.textContent = "Salvar bio";
  const cancelar = document.createElement("button");
  cancelar.textContent = "Cancelar";
  salvar.style.cssText = "padding:14px;border:0;border-radius:14px;background:#fafafa;color:#000;font-weight:800";
  cancelar.style.cssText = "padding:10px;border:0;background:none;color:#8b8b93";
  folha.append(titulo, campo, conta, salvar, cancelar);
  fundo.append(folha);
  document.body.append(fundo);
  campo.focus();
  cancelar.onclick = () => fundo.remove();
  salvar.onclick = async () => {
    const bio = campo.value.trim();
    const uid = auth.currentUser.uid;
    const lote = writeBatch(db);
    lote.update(doc(db, "users", uid), { bio });
    lote.update(doc(db, "publicUsers", uid), { bio });
    try {
      await lote.commit();
      fundo.remove();
      mostrarBio(app, el, bio);
    } catch {
      salvar.textContent = "Erro: confira as regras";
    }
  };
}

// ===== Tema por conversa (salvo só neste aparelho) =====
const lerTema = id => { try { return JSON.parse(localStorage.getItem("tema_" + id)) || {}; } catch { return {}; } };

export function aplicarTema(id) {
  let estilo = document.getElementById("temaChat");
  if (!estilo) { estilo = document.createElement("style"); estilo.id = "temaChat"; document.head.append(estilo); }
  const t = lerTema(id);
  estilo.textContent =
    (t.meu ? `#chatScreen .own-message .message-bubble{background:${t.meu}}` : "") +
    (t.outro ? `#chatScreen .message-row:not(.own-message) .message-bubble{background:${t.outro};color:#fff}` : "") +
    (t.fundo ? `#chatScreen .chat-messages{background:url("${t.fundo}") center/cover}` : "");
}

function tela(titulo) {
  const t = document.createElement("div");
  t.className = "meru-tela";
  t.style.cssText = "position:fixed;inset:0;z-index:9999;overflow:auto;padding:20px;background:#121212;color:#fff;text-align:center";
  const fechar = document.createElement("button");
  fechar.innerHTML = window.meruX || "✕";
  fechar.className = "x-fechar";
  fechar.dataset.svgControlDone = "1";
  fechar.setAttribute("aria-label", "Fechar");
    fechar.onclick = () => t.remove();
  const h = document.createElement("h2");
  h.textContent = titulo;
  t.append(fechar, h);
  document.body.append(t);
  return t;
}

export function abrirTema(id) {
  const t = tela("Tema da conversa");
  const salvar = mudanca => {
    try {
      localStorage.setItem("tema_" + id, JSON.stringify({ ...lerTema(id), ...mudanca }));
      aplicarTema(id);
    } catch { window.meruAviso("Imagem grande demais."); }
  };
  for (const [rotulo, chave] of [["Meus balões", "meu"], ["Balões dos outros", "outro"]]) {
    const p = document.createElement("p");
    p.textContent = rotulo;
    t.append(p);
    for (const cor of ["#8b5cf6", "#2563eb", "#059669", "#db2777", "#ea580c", "#374151"]) {
      const b = document.createElement("button");
      b.style.cssText = `width:40px;height:40px;margin:4px;border-radius:50%;border:2px solid #fff;background:${cor}`;
      b.onclick = () => salvar({ [chave]: cor });
      t.append(b);
    }
  }
  const p = document.createElement("p");
  p.textContent = "Imagem de fundo";
  const arquivo = document.createElement("input");
  arquivo.type = "file";
  arquivo.accept = "image/*";
  arquivo.onchange = async () => {
    if (!arquivo.files[0]) return;
    const img = await createImageBitmap(arquivo.files[0]);
    const escala = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * escala;
    c.height = img.height * escala;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    salvar({ fundo: c.toDataURL("image/jpeg", 0.7) });
  };
  const limpar = document.createElement("button");
  limpar.textContent = "Voltar ao padrão";
  limpar.style.cssText = "display:block;margin:24px auto;padding:12px 20px;border:0;border-radius:20px";
  limpar.onclick = () => { localStorage.removeItem("tema_" + id); aplicarTema(id); };
  t.append(p, arquivo, limpar);
}

// ===== Foto em círculo + mídias da conversa =====
export async function abrirMidias(conversa, meuUid, nome) {
  const t = tela(nome);
  const foto = document.createElement("div");
  foto.style.cssText = "width:120px;height:120px;margin:auto;border-radius:50%;background:#8b5cf6 center/cover;line-height:120px;font-size:44px";
  foto.textContent = nome.charAt(0).toUpperCase();
  const grade = document.createElement("div");
  grade.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:24px";
  const eNome = document.createElement("strong"), arroba = document.createElement("span");
  eNome.textContent = nome;
  eNome.style.cssText = "display:block;margin-top:12px;font-size:20px;text-align:center";
  arroba.style.cssText = "display:block;color:#8b5cf6;text-align:center";
  t.append(foto, eNome, arroba, grade);
  if (conversa.type === "dm") {
    const outro = conversa.participants.find(u => u !== meuUid);
    eNome.onclick = arroba.onclick = () => location.href = "explorar.html?u=" + encodeURIComponent(outro);
    getDoc(doc(db, "publicUsers", outro)).then(s => {
      const user = s.data()?.username;
      if (user) arroba.textContent = "@" + user.replace(/^@/, "");
      const url = s.data()?.photoURL;
      if (url) foto.onclick = () => window.verFoto(url);
      if (url) { foto.textContent = ""; foto.style.backgroundImage = `url("${url}")`; }
    });
  }
  const s = await getDocs(query(collection(db, "conversations", conversa.id, "messages"), where("type", "==", "image")));
  const fotos = s.docs.map(d => d.data()).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  const semFigurinhas = fotos.filter(m => !m.sticker);
  if (!semFigurinhas.length) grade.textContent = "Nenhuma mídia ainda.";
  for (const m of semFigurinhas) {
    const img = document.createElement("img");
    img.src = m.imageURL;
    img.style.cssText = "width:100%;aspect-ratio:1;object-fit:cover";
    img.onclick = () => window.open(m.imageURL, "_blank");
    grade.append(img);
  }
}

// ===== Foto ao lado de cada comentário =====
const fotos = new Map();
export function fotoNoComentario(item, comment) {
  item.dataset.autor = comment.uid || "";
  const foto = document.createElement("div");
  foto.style.cssText = "float:left;width:34px;height:34px;margin-right:10px;border-radius:50%;background:#8b5cf6 center/cover;color:#fff;text-align:center;line-height:34px";
  foto.textContent = String(comment.displayName || "U").charAt(0).toUpperCase();
  item.prepend(foto);
  item.style.overflow = "hidden";
  if (!fotos.has(comment.uid)) fotos.set(comment.uid, getDoc(doc(db, "publicUsers", comment.uid)).then(s => s.data()?.photoURL));
  fotos.get(comment.uid).then(url => {
    if (url) { foto.textContent = ""; foto.style.backgroundImage = `url("${url}")`; }
  }).catch(() => {});
}

// ===== Feed em tela cheia =====
export function ativarTelaCheia(feed) {
  const css = document.createElement("style");
  css.textContent = `
  .tela-cheia{position:fixed!important;inset:0;z-index:9000;margin:0!important;padding:0!important;max-width:none!important;overflow-y:auto;overflow:hidden;touch-action:pan-x;scroll-behavior:auto!important;background:#000000!important;display:block!important}
  .tela-cheia .so-texto .post-card-text,.tela-cheia .tc-legenda.aberta{touch-action:pan-y}
  .tela-cheia.so-videos>:not(:has(video)){display:none!important}
  .tela-cheia .post-card{position:relative;height:100%;margin:0!important;padding:0!important;border:0;border-radius:0!important;box-shadow:none;transform:none!important;background:#000000;color:#fff;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
  .tela-cheia .post-card *{color:#fff}
  .tela-cheia .post-card-header,.tela-cheia .scroll-title,.tela-cheia .post-card:not(.so-texto) .post-card-content>.post-card-text{display:none}
  .tela-cheia .post-card-content{position:absolute;inset:0;margin:0;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:bottom .28s,padding .28s}
  .tela-cheia .so-texto .post-card-text{padding:0 70px 0 24px;font-size:22px;line-height:1.4;max-height:60%;overflow:auto}
  .tela-cheia .scroll-post{flex:1 0 100%;width:100%;height:100%;max-width:none;max-height:none;padding:0;border:0;border-radius:0;margin:0;display:flex;justify-content:center;align-items:center}
  .tela-cheia .scroll-video{width:100%!important;height:100%!important;max-height:none!important;margin:0;border-radius:0;object-fit:cover;aspect-ratio:auto!important;max-width:none}
  .tela-cheia .post-image-gallery{display:flex;width:100%;height:100%;margin:0;gap:0;overflow-x:auto;scroll-snap-type:x mandatory}
  .tela-cheia .post-image{flex:0 0 100%;width:100%!important;height:100%!important;max-height:none!important;border-radius:0;object-fit:contain;scroll-snap-align:center}
  .tela-cheia .post-interactions{position:static;margin:0;padding:0;border:0}
  .tela-cheia .post-action-buttons{position:absolute;right:8px;bottom:72px;display:flex;flex-direction:column;gap:18px;z-index:2;border:0;padding:0}
  .tela-cheia .post-action{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:52px;padding:0;background:none;border:0;font-size:12px;font-weight:600;filter:drop-shadow(0 1px 3px #000a)}
  .tela-cheia .post-action svg{width:29px;height:29px}
  .tela-cheia .post-action-share .action-count{display:none}
  .tela-cheia .post-menu-area{position:absolute;right:14px;bottom:18px;z-index:3}
  .tela-cheia .post-menu{top:auto;bottom:100%;right:0}
  .tc-info,.tc-progresso,.c-tempo,.c-autor,.c-nome,.c-emojis,.c-eu,.c-ver,.c-para{display:none}
  .tela-cheia .tc-info{display:block;position:absolute;left:0;right:0;bottom:0;padding:50px 76px calc(16px + env(safe-area-inset-bottom)) 14px;background:none;z-index:1;text-shadow:0 1px 3px #000a}
  .tc-autor{display:flex;align-items:center;gap:10px;font-weight:700;font-size:14px}
  .tc-foto{width:38px;height:38px;border-radius:50%;border:2px solid #8b5cf6;background:#8b5cf6 var(--foto,none) center/cover;display:grid;place-items:center}
  .tc-legenda{margin-top:10px;font-size:14px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tc-legenda.aberta{white-space:pre-wrap;max-height:35vh;overflow:auto}
  .tela-cheia .tc-progresso{display:block;position:absolute;left:0;bottom:0;height:3px;width:0;background:#8b5cf6;z-index:2}
  .fechar-cheia{position:fixed;top:0;left:0;right:0;z-index:9001;padding:calc(14px + env(safe-area-inset-top)) 16px 24px;font-size:20px;font-weight:800;background:none;text-shadow:0 1px 3px #000a;color:#fff;pointer-events:none}
  .fechar-cheia span{pointer-events:auto;display:inline-block;padding-right:14px}

  body.cheia .meru-toast{z-index:9999}
  body.cheia.comments-sheet-visible .tela-cheia{overflow:hidden}
  body.cheia.comments-sheet-visible .post-card-content{bottom:66%;padding:10px 12px;box-sizing:border-box}
  body.cheia.comments-sheet-visible .scroll-video{width:auto!important;max-width:100%!important;object-fit:contain;border-radius:18px}
  body.cheia.comments-sheet-visible :is(.post-action-buttons,.post-menu-area,.tc-info),body.cheia.comments-sheet-visible .fechar-cheia{display:none}
  body .comments-panel.sheet-open{height:66%;max-height:none;padding:0 0 env(safe-area-inset-bottom);border:0;border-radius:26px 26px 0 0;background:#121212;box-shadow:0 -1px 0 #262626}
  body .comments-panel.sheet-open:has(.comment-input:focus){height:90%}
  body .comments-sheet-header{min-height:54px;padding-top:8px;touch-action:none;border-bottom:1px solid #ffffff0f}
  body .comments-sheet-handle{top:8px;background:#2a2a2a}
  body .comments-sheet-title{font-size:15px;font-weight:800}
  body .comments-sheet-title::after{content:".";color:#8b5cf6;font-size:22px}
  body .comments-sheet-close{right:12px;top:14px;background:#ffffff12}
  body .sheet-open .comments-list{padding:8px 0}
  body .comment-item{position:relative;margin:0;padding:8px 14px 4px 62px;background:none;border:0;border-radius:0;overflow:visible!important;color:#fff}
  body .comment-item>div[style]{position:absolute;left:14px;top:10px;float:none!important;width:38px!important;height:38px!important;line-height:38px!important;margin:0!important;box-shadow:0 0 0 2px #8b5cf6}
  body .comment-author-line{display:flex;align-items:center;gap:6px;margin:0 0 4px}
  body .comment-author,body .comment-username{display:none}
  body .c-nome{display:inline;font-size:13px;font-weight:700}
  body .c-tempo,body .c-autor{display:inline;font-size:11px;color:#8f8f8f}
  body .c-autor{color:#8b5cf6;font-weight:700}
  body .comment-text{width:fit-content;max-width:100%;box-sizing:border-box;margin:0;padding:9px 13px;border-radius:4px 16px 16px 16px;background:#1c1c1c;font-size:14px;line-height:19px;white-space:pre-wrap;overflow-wrap:anywhere}
  body .comment-text .c-mencao{color:#8b5cf6;font-weight:600}
  body .c-acoes{display:flex;gap:18px;padding:2px 4px}
  body .c-acoes button,.c-acoes button{border:0;background:none;padding:5px 0;color:#8f8f8f;font-size:12px;font-weight:700}
  body .c-acoes .c-apagar{color:#f87171}
  body .c-resposta{padding-left:98px}
  body .c-resposta>div[style]{left:62px;width:28px!important;height:28px!important;line-height:28px!important}
  body .c-grupo:not(.aberto){display:none}
  body .c-ver{display:block;margin:0;padding:6px 0 6px 62px;border:0;background:none;color:#8b5cf6;font-size:12px;font-weight:700}
  body .c-para:not([hidden]){display:block;width:100%;border:0;border-radius:0;padding:8px 16px;text-align:left;background:#1c1c1c;color:#8b5cf6;font-size:12px}
  body .c-emojis{display:flex;gap:6px;overflow-x:auto;padding:8px 12px 2px;border-top:1px solid #ffffff0f}
  body .c-emojis button{flex:1;min-width:36px;height:36px;padding:0;border:0;border-radius:18px;background:#ffffff0d;font-size:19px}
  body .sheet-open .comment-form{display:flex;align-items:center;gap:8px;padding:8px 12px 12px;border:0;background:#121212}
  body .c-eu{display:block;flex:0 0 36px}
  body .c-eu>div{float:none!important;margin:0!important;width:36px!important;height:36px!important;line-height:36px!important}
  body .sheet-open .comment-input{flex:1;min-width:0;height:44px;padding:0 16px;border:1px solid #ffffff14;border-radius:22px!important;background:#1c1c1c;color:#fff}
  body .comment-form>.c-figura{order:2;flex:0 0 38px;height:38px;padding:7px;border:0;background:none;color:#8b5cf6}
  body .comment-send{order:3;flex:0 0 40px;height:40px;padding:10px;border:0;border-radius:50%;background:#8b5cf6;color:#fff}
  body .comment-input:placeholder-shown~.comment-send{display:none}`;
  document.head.append(css);
  let marca, voltar;
  function decorar() {
    feed.querySelectorAll(".post-card").forEach(c => {
      if (c.querySelector(".tc-info")) return;
      const texto = c.querySelector(".post-card-text");
      const titulo = c.querySelector(".scroll-title")?.textContent;
      const video = c.querySelector("video");
      const soTexto = !video && !c.querySelector(".post-image,.group-post-name");
      c.classList.toggle("so-texto", soTexto);
      const info = document.createElement("div");
      info.className = "tc-info";
      const autor = document.createElement("div");
      autor.className = "tc-autor";
      const foto = document.createElement("span");
      foto.className = "tc-foto";
      foto.textContent = c.querySelector(".post-avatar")?.textContent || "";
      const nome = document.createElement("span");
      nome.textContent = c.querySelector(".post-author-name")?.textContent || "";
      autor.append(foto, nome);
      info.append(autor);
      const legenda = document.createElement("div");
      legenda.className = "tc-legenda";
      if (titulo) legenda.append(titulo, texto && !soTexto ? " · " : "");
      if (texto && !soTexto) legenda.append(...texto.cloneNode(true).childNodes);
      if (legenda.textContent) {
        legenda.onclick = () => legenda.classList.toggle("aberta");
        info.append(legenda);
      }
      c.append(info);
      if (video) {
        const barra = document.createElement("div");
        barra.className = "tc-progresso";
        video.addEventListener("timeupdate", () => c.classList.contains("arrastando") || video.seeking || (barra.style.width = (video.currentTime / video.duration * 100 || 0) + "%"));
        c.append(barra);
      }
      if (c.dataset.uid) getDoc(doc(db, "publicUsers", c.dataset.uid)).then(p => {
        const url = p.data()?.photoURL;
        if (url) { foto.textContent = ""; foto.style.setProperty("--foto", `url("${url}")`); }
      }).catch(() => {});
    });
  }
  new MutationObserver(() => { if (feed.classList.contains("tela-cheia")) decorar(); }).observe(feed, { childList: true });
  let som = true, espera;
  const visiveis = () => [...feed.children].filter(c => c.offsetHeight);
  // arrasto pesado entre publicações
  let toque = null, quadro = 0;
  const comentando = () => document.body.classList.contains("comments-sheet-visible");
  function irPara(destino) {
    cancelAnimationFrame(quadro);
    const de = feed.scrollTop, inicio = performance.now();
    const passo = agora => {
      const t = Math.min(1, (agora - inicio) / 420);
      feed.scrollTop = de + (destino - de) * (1 - Math.pow(1 - t, 4));
      if (t < 1) quadro = requestAnimationFrame(passo);
      else { quadro = 0; tocarAtual(); }
    };
    quadro = requestAnimationFrame(passo);
  }
  feed.addEventListener("touchstart", e => {
    toque = null;
    if (!feed.classList.contains("tela-cheia") || comentando() || quadro || e.touches.length > 1 ||
        e.target.closest("button,.tc-legenda.aberta,.so-texto .post-card-text")) return;
    const p = e.touches[0];
    toque = { x: p.clientX, y: p.clientY, topo: feed.scrollTop, t: e.timeStamp, dy: 0, eixo: "" };
  }, { passive: true });
  feed.addEventListener("touchmove", e => {
    if (!toque) return;
    const dx = e.touches[0].clientX - toque.x, dy = e.touches[0].clientY - toque.y;
    if (!toque.eixo && Math.hypot(dx, dy) > 12) toque.eixo = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
    if (toque.eixo !== "y") return;
    toque.dy = dy;
    if (toque.pintando) return;
    const atual = toque;
    atual.pintando = requestAnimationFrame(() => {
      atual.pintando = 0;
      if (toque === atual) feed.scrollTop = atual.topo - (atual.dy - Math.sign(atual.dy) * 12) * 0.45;
    });
  }, { passive: true });
  function soltar(e) {
    if (!toque) return;
    const { dy, topo, t, eixo } = toque;
    toque = null;
    if (eixo !== "y") return;
    const h = feed.clientHeight;
    const passa = e.type === "touchend" && (Math.abs(dy) > h * 0.18 || (Math.abs(dy) > 55 && e.timeStamp - t < 250));
    const atual = Math.round(topo / h);
    const alvo = Math.max(0, Math.min(visiveis().length - 1, atual + (passa ? (dy < 0 ? 1 : -1) : 0)));
    irPara(alvo * h);
  }
  feed.addEventListener("touchend", soltar);
  feed.addEventListener("touchcancel", soltar);
  window.addEventListener("resize", () => {
    if (feed.classList.contains("tela-cheia")) feed.scrollTop = Math.round(feed.scrollTop / feed.clientHeight) * feed.clientHeight;
  });
  function tocarAtual() {
    if (!feed.classList.contains("tela-cheia") || !feed.clientHeight || toque || quadro) return;
    const lista = visiveis();
    const atual = lista[Math.round(feed.scrollTop / feed.clientHeight)];
    lista.forEach(c => {
      const v = c.querySelector("video");
      if (!v) return;
      if (c !== atual) return v.pause();
      v.muted = !som;
      v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    });
    // rolagem sem fim: no último, o primeiro vai para o final da fila
    if (lista.length > 1 && atual === lista.at(-1)) {
      const altura = lista[0].offsetHeight, topo = feed.scrollTop;
      feed.append(lista[0]);
      feed.scrollTop = topo - altura;
    }
  }
  feed.addEventListener("scroll", () => { clearTimeout(espera); espera = setTimeout(tocarAtual, 120); }, { passive: true });
  feed.addEventListener("click", e => {
    if (feed.classList.contains("tela-cheia") && e.target.matches("video")) som = !e.target.muted;
  });
  function abrir(card) {
    som = true;
    feed.classList.toggle("so-videos", !!card.querySelector("video"));
    marca = document.createComment("feed");
    feed.before(marca);
    document.body.append(feed);
    feed.classList.add("tela-cheia");
    document.body.classList.add("cheia");
    voltar = document.createElement("div");
    voltar.className = "fechar-cheia";
    const seta = document.createElement("span");
    seta.textContent = "←";
    seta.setAttribute("role", "button");
    seta.setAttribute("aria-label", "Voltar");
    const sair = () => {
      window.removeEventListener("popstate", aoVoltar);
      document.querySelector(".comments-panel.sheet-open")?._closeSheet();
      feed.classList.remove("tela-cheia", "so-videos");
      [...feed.children].sort((a, b) => a.dataset.ordem - b.dataset.ordem).forEach(c => feed.append(c));
      document.body.classList.remove("cheia");
      marca.replaceWith(feed);
      voltar.remove();
    };
    function aoVoltar() { if (!history.state?.cheia) sair(); }
    history.pushState({ cheia: true }, "");
    window.addEventListener("popstate", aoVoltar);
    seta.onclick = () => history.state?.cheia ? history.back() : sair();
    voltar.append("Publicações");
    document.body.append(voltar);
    decorar();
    card.scrollIntoView({ behavior: "instant" });
    setTimeout(tocarAtual, 60);
  }
  feed.abrirCheia = abrir;
  if ("fixo" in feed.dataset) {
    feed.classList.add("tela-cheia", "so-videos");
    document.body.classList.add("cheia");
    new MutationObserver(() => { clearTimeout(espera); espera = setTimeout(tocarAtual, 150); }).observe(feed, { childList: true });
  }
  feed.addEventListener("click", e => {
    const sheet = document.querySelector(".comments-panel.sheet-open");
    if (sheet && e.target.closest(".post-card") && e.target.closest(".post-image,.scroll-video,video")) {
      sheet._closeSheet?.();
      return;
    }
    const card = e.target.closest(".post-card");
    if (!card) return;
    if (!feed.classList.contains("tela-cheia")) {
      if (e.target.matches(".post-image,.scroll-video")) {
        abrir(card);
        const v = card.querySelector("video");
        if (v) { v.muted = false; v.play().catch(() => {}); e.stopPropagation(); }
      }
    }
  }, true);
}

// ===== Compartilhar para conversas e grupos =====
export async function compartilharNoChat(post, outrosApps) {
  const eu = auth.currentUser;
  const t = tela("Enviar para");
  folha(t, "70vh");
  const el = (tag, css, txt = "") => { const e = document.createElement(tag); e.style.cssText = css; e.textContent = txt; return e; };
  const botaoCss = "width:100%;margin-top:10px;padding:13px;border:0;border-radius:14px;color:#fff;background:";
  const msg = el("input", "width:100%;box-sizing:border-box;padding:12px;margin-bottom:14px;border:0;background:#1c1c1c;color:#fff");
  msg.placeholder = "Escreva uma mensagem…";
  const busca = el("input", "width:100%;box-sizing:border-box;padding:12px;margin-bottom:14px;border:0;background:#1c1c1c;color:#fff");
  busca.type = "search";
  busca.placeholder = "Pesquisar pessoas";
  msg.maxLength = 500;
  const grade = el("div", "display:flex;flex-wrap:wrap;gap:12px");
  const enviar = el("button", botaoCss + "#8b5cf6", "Enviar");
  const rodape = el("div", "position:sticky;bottom:0;background:#000000;padding:10px 0");
  msg.style.marginBottom = "0";
  rodape.append(msg, enviar);
  rodape.hidden = true;
  t.append(busca, grade, rodape);
  const marcadas = new Map();
  const s = await getDocs(query(collection(db, "conversations"), where("participants", "array-contains", eu.uid)));
  const meuNome = (await getDoc(doc(db, "publicUsers", eu.uid))).data()?.displayName || "Usuário";
  const itens = new Map(), dms = new Map();
  function criarItem(id, c, nome, url) {
    if (itens.has(id)) return itens.get(id);
    const item = el("button", "width:68px;padding:0;border:0;background:none;color:#fff;font-size:11px");
    item.type = "button";
    const circulo = el("span", "position:relative;display:grid;place-items:center;width:60px;height:60px;margin:0 auto 4px;border-radius:50%;background:#8b5cf6;font-size:22px", nome[0].toUpperCase());
    if (url) {
      const img = el("img", "position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover");
      img.src = url;
      circulo.append(img);
    }
    const certo = el("i", "position:absolute;right:-2px;bottom:-2px;width:20px;height:20px;border-radius:50%;background:#8b5cf6;border:2px solid #000000;font:700 12px/20px sans-serif", "✓");
    certo.hidden = true;
    circulo.append(certo);
    item.append(circulo, el("span", "display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", nome));
    item.onclick = () => {
      if (marcadas.delete(id)) certo.hidden = true;
      else { marcadas.set(id, c); certo.hidden = false; }
      rodape.hidden = !marcadas.size;
    };
    itens.set(id, item);
    return item;
  }
  const principais = [];
  for (const d of s.docs) {
    const c = d.data();
    const uid = c.participants.find(u => u !== eu.uid);
    const grupo = c.type === "group";
    if (!grupo) dms.set(uid, d.id);
    if (c.hiddenFor?.includes(eu.uid)) continue;
    const outro = c.participantsData?.[uid];
    const nome = (grupo ? c.name : outro?.displayName) || (grupo ? "Grupo" : "Usuário");
    principais.push({ nome, item: criarItem(d.id, c, nome, grupo ? c.photoURL : outro?.photoURL) });
  }
  const limpo = x => (x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^@/, "").trim();
  let pessoas;
  async function mostrar() {
    const q = limpo(busca.value);
    if (!q) return grade.replaceChildren(...principais.map(p => p.item));
    pessoas ||= getDocs(collection(db, "publicUsers")).then(r => r.docs.map(x => ({ ...x.data(), uid: x.id })));
    let lista;
    try { lista = await pessoas; } catch { pessoas = null; return grade.replaceChildren("Não foi possível pesquisar."); }
    if (q !== limpo(busca.value)) return;
    const achados = lista.filter(u => u.uid !== eu.uid && (limpo(u.displayName).includes(q) || limpo(u.username).includes(q))).slice(0, 40).map(u => {
      const id = dms.get(u.uid) || `dm_${[eu.uid, u.uid].sort().join("_")}`;
      const c = { participants: [eu.uid, u.uid].sort(), novo: dms.has(u.uid) ? null : u };
      return criarItem(id, c, u.displayName || u.username || "Usuário", u.photoURL);
    });
    const grupos = principais.filter(p => limpo(p.nome).includes(q)).map(p => p.item);
    grade.replaceChildren(...new Set([...achados, ...grupos]));
    if (!grade.children.length) grade.textContent = "Ninguém encontrado.";
  }
  busca.oninput = mostrar;
  mostrar();
  enviar.onclick = async () => {
    enviar.disabled = true;
    const imagem = post.videoUrl ? null : post.imageUrls?.[0] || post.images?.[0]?.url;
    const texto = msg.value.trim() || "Publicação";
    const tipo = "text";
    const dadosPost = {
      postId: post.id, postAutor: post.displayName || "Alguém", postFoto: post.photoURL || null, postTexto: post.text || "",
      ...(post.videoUrl ? { videoURL: post.videoUrl } : {}), ...(imagem ? { postImagem: imagem } : {})
    };
    try {
      for (const [id, c] of marcadas) {
        if (c.novo) await criarDm(id, c, eu);
        const lote = writeBatch(db);
        lote.set(doc(collection(db, "conversations", id, "messages")), {
          senderId: eu.uid, senderName: meuNome, type: tipo, text: texto,
          ...dadosPost,
          createdAt: serverTimestamp(), readBy: [eu.uid], edited: false
        });
        const mudancas = {
          lastMessage: { text: "Publicação compartilhada", senderId: eu.uid, type: tipo, createdAt: serverTimestamp() },
          updatedAt: serverTimestamp(), hiddenFor: [], [`unreadCount.${eu.uid}`]: 0
        };
        for (const u of c.participants) if (u !== eu.uid) mudancas[`unreadCount.${u}`] = increment(1);
        lote.update(doc(db, "conversations", id), mudancas);
        await lote.commit();
        marcadas.delete(id);
      }
      t.remove();
    } catch (e) {
      console.error(e);
      enviar.textContent = "Não foi possível enviar. Tentar de novo (" + (e.code || e.message) + ")";
      enviar.disabled = false;
    }
  };
}

// Transforma uma tela cheia em painel que sobe de baixo
function folha(t, altura) {
  const fundo = document.createElement("div");
  fundo.style.cssText = "position:fixed;inset:0;z-index:9998;background:#0009";
  const fechar = t.remove.bind(t);
  t.remove = () => { fundo.remove(); fechar(); };
  fundo.onclick = () => t.remove();
  document.body.append(fundo);
  Object.assign(t.style, { top: "auto", height: altura, boxSizing: "border-box", borderRadius: "24px 24px 0 0", background: "#000000" });
}

// ===== Figurinhas (salvas neste aparelho) =====
const salvas = () => { try { return JSON.parse(localStorage.getItem("figurinhas")) || []; } catch { return []; } };
const guardar = f => localStorage.setItem("figurinhas",
  JSON.stringify([f, ...salvas().filter(x => x.url !== f.url)].slice(0, 200)));

export function abrirFigurinhas(enviar) {
  const t = tela("Figurinhas");
  folha(t, "60vh");
  const criar = document.createElement("input");
  criar.type = "file";
  criar.accept = "image/*";
  const aviso = document.createElement("p");
  criar.hidden = true;
  const mais = document.createElement("button");
  mais.type = "button";
  mais.textContent = "+";
  mais.setAttribute("aria-label", "Criar figurinha");
  mais.style.cssText = "aspect-ratio:1;border:2px dashed #8b5cf6;border-radius:16px;background:none;color:#8b5cf6;font-size:24px;padding:0";
  mais.onclick = () => criar.click();
  const grade = document.createElement("div");
  grade.style.cssText = "display:grid;grid-template-columns:repeat(5,1fr);gap:6px";
  const adicionar = f => {
    const img = document.createElement("img");
    img.src = f.url;
    img.style.cssText = "width:100%;aspect-ratio:1;object-fit:contain";
    img.onclick = () => { t.remove(); enviar(f); };
    grade.append(img);
    return img;
  };
  grade.append(mais);
  salvas().forEach(adicionar);
  criar.onchange = async () => {
    if (!criar.files[0]) return;
    aviso.textContent = "Criando...";
    try {
      const img = await createImageBitmap(criar.files[0]);
      const escala = 512 / Math.max(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = 512;
      const w = img.width * escala, h = img.height * escala;
      c.getContext("2d").drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h);
      const dados = new FormData();
      dados.append("file", await new Promise(r => c.toBlob(r, "image/png")), "figurinha.png");
      dados.append("upload_preset", "merusocial");
      dados.append("folder", "meru");
      const res = await (await fetch("https://api.cloudinary.com/v1_1/jvyomask/image/upload", { method: "POST", body: dados })).json();
      if (!res.secure_url) throw new Error();
      const f = { url: res.secure_url, criador: auth.currentUser.uid };
      guardar(f);
      mais.after(adicionar(f));
      criar.value = "";
      aviso.textContent = "Criada! Toque nela para enviar.";
    } catch {
      aviso.textContent = "Não foi possível criar.";
    }
  };
  // abas: Figurinhas e GIFs
  const abas = document.createElement("div");
  abas.style.cssText = "display:flex;gap:8px;margin-bottom:12px";
  const figurinhas = document.createElement("div"), gifs = document.createElement("div");
  figurinhas.append(criar, aviso, grade);
  const botoes = ["Figurinhas", "GIFs"].map((nome, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.style.cssText = "flex:1;padding:7px;font-size:13px;border:0;border-radius:999px;color:#fff;font-weight:700";
    b.onclick = () => mostrar(i);
    abas.append(b);
    return b;
  });
  function mostrar(i) {
    figurinhas.hidden = i !== 0;
    gifs.hidden = i !== 1;
    botoes.forEach((b, n) => b.style.background = n === i ? "#8b5cf6" : "#1c1c1c");
    // só busca os GIFs quando a aba é aberta (poupa o limite da chave)
    if (i === 1 && !gifs.firstChild) gifs.append(blocoGifs(f => { t.remove(); enviar(f); }));
  }
  t.append(abas, figurinhas, gifs);
  mostrar(0);
}

export function criarFigurinha(url, criador) {
  const img = document.createElement("img");
  img.src = url;
  img.style.cssText = "display:block;width:140px;height:140px;object-fit:contain";
  img.onclick = e => {
    e.stopPropagation();
    const t = tela("Figurinha");
    folha(t, "auto");
    t.style.maxHeight = "80vh";
    const grande = img.cloneNode();
    grande.style.cssText = "width:110px;height:110px;margin:auto;display:block";
    t.append(grande);
    const acoes = document.createElement("div");
    acoes.style.cssText = "display:flex;justify-content:center;gap:8px;margin-top:12px";
    t.append(acoes);
    const botao = (texto, acao) => {
      const b = document.createElement("button");
      b.textContent = texto;
      b.style.cssText = "padding:8px 16px;border:0;border-radius:999px;background:#8b5cf6;color:#fff;font-size:13px;font-weight:700";
      b.onclick = () => acao(b);
      acoes.append(b);
    };
    botao("Salvar", b => { guardar({ url, criador }); b.textContent = "Salva ✓"; });
    botao("Ver criador", async () => {
      const perfil = (await getDoc(doc(db, "publicUsers", criador))).data();
      if (perfil && !perfil.private) return location.href = "explorar.html?u=" + encodeURIComponent(criador);
      const aviso = tela(perfil ? "Perfil privado" : "Perfil não encontrado");
      const ok = document.createElement("button");
      ok.textContent = "Ok";
      ok.style.cssText = "padding:12px 40px;border:0;border-radius:20px";
      ok.onclick = () => aviso.remove();
      aviso.append(ok);
    });
  };
  return img;
}

// ===== Sugestões de @ na bio e nos comentários =====
let pessoas;
document.addEventListener("input", async e => {
  const campo = e.target;
  if (!campo.matches?.(".comment-input,.com-mencao")) return;
  const achou = () => campo.value.slice(0, campo.selectionStart).match(/(^|\s)@([\p{L}\p{N}_.]*)$/u);
  let caixa = document.getElementById("sugestoes-arroba");
  if (!achou()) return caixa?.remove();
  pessoas ||= getDocs(collection(db, "publicUsers")).then(r => r.docs.map(d => d.data())).catch(() => { pessoas = null; return []; });
  const todos = await pessoas, m = achou();
  caixa = document.getElementById("sugestoes-arroba");
  caixa?.remove();
  if (!m) return;
  const termo = m[2].toLowerCase();
  const lista = todos.filter(u => u.username && (u.username + " " + (u.displayName || "")).toLowerCase().includes(termo)).slice(0, 5);
  if (!lista.length) return;
  caixa = document.createElement("div");
  caixa.id = "sugestoes-arroba";
  caixa.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:100000;max-height:40vh;overflow:auto;background:#121212;border-radius:16px;padding:6px";
  for (const u of lista) {
    const nome = u.username.replace(/^@/, "");
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = (u.displayName || nome) + "  @" + nome;
    b.style.cssText = "display:block;width:100%;padding:12px;border:0;background:none;color:#fff;text-align:left";
    b.onpointerdown = ev => ev.preventDefault();
    b.onclick = () => {
      const pos = campo.selectionStart, ini = pos - m[2].length - 1;
      campo.setRangeText("@" + nome + " ", ini, pos, "end");
      caixa.remove();
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    };
    caixa.append(b);
  }
  document.body.append(caixa);
});
document.addEventListener("focusout", () => setTimeout(() => {
  if (!document.activeElement?.matches(".comment-input,.com-mencao")) document.getElementById("sugestoes-arroba")?.remove();
}, 200));

// ===== GIFs (GIPHY) =====
const CHAVE_GIPHY = ""; // cole aqui sua chave de developers.giphy.com
function blocoGifs(escolher) {
  const caixa = document.createElement("div");
  caixa.innerHTML = '<input type="search" placeholder="Buscar GIFs" style="width:100%;padding:10px;margin-bottom:8px"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:32vh;overflow:auto"></div><small>Powered by GIPHY</small>';
  const [busca, grade] = caixa.children;
  let espera;
  async function carregar() {
    if (!CHAVE_GIPHY) return void (grade.textContent = "Falta a chave do GIPHY em extras.js.");
    const q = busca.value.trim();
    try {
      const r = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?api_key=${CHAVE_GIPHY}&limit=18&rating=g&q=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error(r.status);
      const { data } = await r.json();
      grade.replaceChildren(...data.map(g => {
        const img = document.createElement("img");
        img.src = g.images.fixed_width.url; img.alt = g.title; img.style.width = "100%";
        img.onclick = () => escolher({ url: img.src, criador: null });
        return img;
      }));
    } catch { grade.textContent = "Não deu para carregar os GIFs."; }
  }
  busca.oninput = () => { clearTimeout(espera); espera = setTimeout(carregar, 400); };
  carregar();
  return caixa;
}

async function criarDm(id, c, eu) {
  const meu = (await getDoc(doc(db, "publicUsers", eu.uid))).data() || {};
  const dados = (uid, p) => ({ uid, displayName: p.displayName || "Usuário", username: p.username || "", photoURL: p.photoURL || null });
  const ref = doc(db, "conversations", id);
  await transacaoDm(db, async t => {
    if ((await t.get(ref)).exists()) return;
    t.set(ref, {
      type: "dm", participants: c.participants,
      participantsData: { [eu.uid]: dados(eu.uid, meu), [c.novo.uid]: dados(c.novo.uid, c.novo) },
      createdBy: eu.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), lastMessage: null,
      unreadCount: { [eu.uid]: 0, [c.novo.uid]: 0 }, hiddenFor: [], blockedUsers: []
    });
  });
}
