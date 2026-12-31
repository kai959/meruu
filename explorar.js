import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, collection, query, where, limit, orderBy, getCountFromServer, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

/* AJUSTE AQUI */
const urlDoPost = id => "Meru.html#post-" + id;
const urlDoChat = uid => "chat.html?uid=" + encodeURIComponent(uid);

const app = getApps()[0] || initializeApp({
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53"
});
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);

function criar(tag, classe = "", texto = "") {
    const el = document.createElement(tag);
    el.className = classe;
    el.textContent = texto;
    return el;
}
function aviso(texto) {
    const el = criar("div", "toast", texto);
    el.setAttribute("role", "status");
    document.body.append(el);
    setTimeout(() => el.remove(), 3000);
}

let eu = null;
let usuarios = null;      // cache da busca
let aberto = null;        // uid do perfil na tela
let seguindoDocs = [];

/* SELO DE VERIFICADO */
const ADMIN_UID = "COLE_SEU_UID_AQUI";
let verificados = new Set();
function selo() {
    const el = criar("span", "verified-badge", "✓");
    el.setAttribute("aria-label", "Verificado");
    return el;
}
const btnSelo = criar("button");
btnSelo.type = "button";
$("report-profile-button").before(btnSelo);

function marcarSelo() {
    const tem = verificados.has(aberto);
    btnSelo.textContent = tem ? "Remover selo de verificado" : "Dar selo de verificado";
    btnSelo.hidden = eu.uid !== ADMIN_UID;
    $("profile-name").querySelector(".verified-badge")?.remove();
    if (tem) $("profile-name").append(selo());
}
const carregarSelos = () => getDocs(collection(db, "verified"))
    .then(r => verificados = new Set(r.docs.map(d => d.id)))
    .catch(console.error);

btnSelo.addEventListener("click", async () => {
    const uid = aberto;
    const ref = doc(db, "verified", uid);
    try {
        if (verificados.has(uid)) {
            await deleteDoc(ref);
            verificados.delete(uid);
        } else {
            await setDoc(ref, { createdAt: serverTimestamp() });
            verificados.add(uid);
        }
        marcarSelo();
    } catch (e) {
        console.error(e);
        aviso("Não foi possível alterar o selo.");
    }
});

/* Botões Seguir e Mensagens */
const acoes = criar("div", "profile-actions");
const btnSeguir = criar("button", "follow-button", "Seguir");
const btnMensagem = criar("button", "message-button", "Mensagens");
btnSeguir.type = btnMensagem.type = "button";
acoes.append(btnSeguir, btnMensagem);
$("profile-bio").after(acoes);

/* BUSCA */
const limpo = t => (t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^@/, "").trim();

const carregarUsuarios = () => usuarios ||= getDocs(query(collection(db, "publicUsers"), limit(500)))
    .then(r => r.docs.map(d => ({ ...d.data(), uid: d.id })).filter(u => u.uid !== eu.uid && (u.displayName || u.username)))
    .catch(e => { usuarios = null; throw e; });

let videos = null;
const carregarVideos = () => videos ||= getDocs(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(300)))
    .then(r => r.docs.map(d => ({ ...d.data(), id: d.id })).filter(p => p.videoUrl))
    .catch(e => { videos = null; throw e; });

function cartaoVideo(p) {
    const botao = criar("button", "video-result");
    const video = criar("video");
    botao.type = "button";
    video.src = p.videoUrl + "#t=0.1";
    video.muted = video.playsInline = true;
    video.preload = "metadata";
    botao.append(video, criar("span", "", p.title || p.text || "Vídeo"));
    botao.addEventListener("click", () => {
        guardar($("search-input").value);
        location.href = urlDoPost(p.id);
    });
    return botao;
}

// pares de letras em comum: acha nomes parecidos mesmo com erro de digitação
function parecido(a, b) {
    const pares = t => new Set([...t].slice(1).map((c, i) => t[i] + c));
    const x = pares(a), y = pares(b);
    return x.size && y.size ? 2 * [...x].filter(p => y.has(p)).length / (x.size + y.size) : 0;
}
function nota(u, termo) {
    const nome = limpo(u.displayName), arroba = limpo(u.username);
    if (arroba === termo) return 5;
    if (arroba.startsWith(termo)) return 4;
    if (nome.startsWith(termo)) return 3;
    if (nome.includes(termo) || arroba.includes(termo)) return 2;
    return Math.max(...[arroba, ...nome.split(" ")].map(p => parecido(termo, p)));
}

function avatar(el, u) {
    el.textContent = (u.displayName || u.username || "?").charAt(0).toUpperCase();
    if (!u.photoURL) return;
    const img = criar("img");
    img.src = u.photoURL;
    img.alt = "";
    el.replaceChildren(img);
}

function item(u) {
    const botao = criar("button", "result-item");
    const foto = criar("span", "result-avatar");
    botao.dataset.uid = u.uid || u.id || "";
    const texto = criar("span", "result-info");
    botao.type = "button";
    avatar(foto, u);
    texto.append(
        criar("div", "result-name", u.displayName || u.username),
        criar("div", "result-username", u.username ? "@" + u.username : ""));
    if (verificados.has(u.uid)) texto.firstChild.append(selo());
    botao.append(foto, texto);
    botao.addEventListener("click", () => {
        guardar($("search-input").value);
        history.pushState({ interno: true }, "", "?u=" + encodeURIComponent(u.uid));
        rota();
    });
    return botao;
}

let espera, busca = 0;
async function pesquisarHashtag(tag, lista, vez) {
    try {
        const r = await getDocs(query(collection(db, "posts"), limit(500)));
        if (vez !== busca) return;
        const alvo = tag.toLowerCase();
        const posts = r.docs.map(d => ({ ...d.data(), id: d.id })).filter(p =>
            (Object.values(p).filter(v => typeof v === "string").join(" ").toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || []).includes(alvo))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        const grade = criar("div", "video-results");
        grade.append(...posts.map(p => {
            if (p.videoUrl) return cartaoVideo(p);
            const b = criar("button", "profile-post");
            b.type = "button";
            if (p.imageUrls?.[0]) {
                const img = criar("img");
                img.src = p.imageUrls[0];
                b.append(img);
            } else b.append(criar("span", "profile-post-text", p.groupName || p.text || tag));
            b.onclick = () => location.href = "Meru.html#post-" + p.id;
            return b;
        }));
        lista.replaceChildren(posts.length ? grade : criar("p", "no-results", `Nada com ${tag} ainda.`));
    } catch (e) {
        console.error(e);
        lista.replaceChildren(criar("p", "no-results", "Não foi possível pesquisar. Tente de novo."));
    }
}
async function pesquisar() {
    const valor = $("search-input").value;
    const termo = limpo(valor);
    const vez = ++busca;
    $("clear-search").classList.toggle("visible", !!valor);
    $("history-section").hidden = !!termo;
    $("results-section").classList.toggle("visible", !!termo);
    if (!termo || !eu) return;

    const lista = $("results-list");
    if (valor.trim().startsWith("#")) return pesquisarHashtag(valor.trim(), lista, vez);
    try {
        const [todos] = await Promise.all([carregarUsuarios(), carregarSelos()]);
        if (vez !== busca) return;
        const ordem = todos.map(u => [u, nota(u, termo)]).sort((a, b) => b[1] - a[1]);
        const achados = ordem.filter(([, n]) => n >= 2).slice(0, 20).map(([u]) => u);
        const sugestoes = ordem.filter(([, n]) => n > .2 && n < 2).slice(0, 5).map(([u]) => u);

        lista.replaceChildren(...achados.map(item));
        if (!achados.length) lista.append(criar("p", "no-results", `Ninguém encontrado para “${valor}”.`));
        if (sugestoes.length) lista.append(criar("h3", "suggestions-title", "Sugestões para você"), ...sugestoes.map(item));

        const palavras = termo.split(/\s+/);
        const clips = (await carregarVideos()).filter(p => {
            const alvo = limpo((p.title || "") + " " + (p.text || ""));
            return palavras.every(x => alvo.includes(x));
        });
        if (vez !== busca || !clips.length) return;
        const grade = criar("div", "video-results");
        grade.append(...clips.slice(0, 30).map(cartaoVideo));
        lista.append(criar("h3", "suggestions-title", "Vídeos"), grade);
    } catch (e) {
        console.error(e);
        lista.replaceChildren(criar("p", "no-results", "Não foi possível pesquisar. Tente de novo."));
    }
}
$("search-input").addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(pesquisar, 250);
});
$("clear-search").addEventListener("click", () => {
    $("search-input").value = "";
    pesquisar();
    $("search-input").focus();
});

/* HISTÓRICO */
const chave = () => "meru-buscas-" + eu.uid;
function ler() {
    try { return JSON.parse(localStorage.getItem(chave())) || []; } catch { return []; }
}
function salvar(lista) {
    try { localStorage.setItem(chave(), JSON.stringify(lista)); } catch {}
    desenharHistorico(lista);
}
function guardar(t) {
    t = t.trim();
    if (t) salvar([t, ...ler().filter(x => x !== t)].slice(0, 8));
}
function desenharHistorico(lista = ler()) {
    $("clear-history").hidden = !lista.length;
    $("history-list").replaceChildren(...lista.map(t => {
        const linha = criar("div", "history-item");
        const nome = criar("button", "history-name", t);
        const x = criar("button", "remove-history", "×");
        x.setAttribute("aria-label", "Remover " + t);
        nome.addEventListener("click", () => { $("search-input").value = t; pesquisar(); });
        x.addEventListener("click", () => salvar(ler().filter(i => i !== t)));
        linha.append(nome, x);
        return linha;
    }));
    if (!lista.length) $("history-list").append(criar("p", "empty-history", "Nenhuma pesquisa recente."));
}
$("clear-history").addEventListener("click", () => salvar([]));

/* PERFIL */
const follows = () => collection(db, "follows");
const contar = async q => {
    try {
        return (await getCountFromServer(q)).data().count;
    } catch {
        try {
            return (await getDocs(q)).size;
        } catch (erro) {
            const a = document.createElement("div");
            a.textContent = "Erro ao carregar os números: " + erro.code;
            a.style.cssText = "position:fixed;z-index:9999;left:12px;right:12px;bottom:90px;padding:12px;border-radius:12px;background:#8b5cf6;color:#fff;text-align:center";
            document.body.append(a);
            setTimeout(() => a.remove(), 6000);
            throw erro;
        }
    }
};

async function seguidores(uid) {
    const [a, b] = await Promise.all([
        contar(query(follows(), where("followingId", "==", uid))),
        contar(query(follows(), where("followerId", "==", uid)))
    ]);
    if (uid !== aberto) return;
    $("profile-followers").textContent = a;
    $("profile-following").textContent = b;
}

function estadoSeguir() {
    const sigo = seguindoDocs.length > 0;
    btnSeguir.textContent = sigo ? "Seguindo" : "Seguir";
    btnSeguir.classList.toggle("following", sigo);
}

async function abrirPerfil(uid) {
    aberto = uid;
    $("profile-section").dataset.uid = uid;
    const tela = $("profile-section");
    tela.hidden = false;
    tela.classList.add("visible");
    tela.scrollTop = 0;
    document.body.style.overflow = "hidden";

    $("profile-name").textContent = "Carregando...";
    $("profile-header-title").textContent = "Perfil";
    $("profile-username").textContent = "";
    $("profile-bio").hidden = true;
    $("profile-avatar").textContent = "";
    $("profile-banner").style.backgroundImage = "";
    for (const id of ["likes", "followers", "following"]) $("profile-" + id).textContent = "–";
    $("profile-posts-grid").replaceChildren(criar("p", "profile-loading", "Carregando publicações..."));
    acoes.hidden = $("profile-menu-button").hidden = uid === eu.uid;
    btnSeguir.disabled = true;
    seguindoDocs = [];
    estadoSeguir();

    try {
        const snap = await getDoc(doc(db, "publicUsers", uid));
        if (uid !== aberto) return;
        if (!snap.exists()) {
            $("profile-name").textContent = "Perfil não encontrado";
            $("profile-posts-grid").replaceChildren();
            acoes.hidden = $("profile-menu-button").hidden = true;
            return;
        }
        const u = snap.data();
        $("profile-name").textContent = $("profile-header-title").textContent = u.displayName || u.username || "Pessoa";
        $("profile-username").textContent = u.username ? "@" + u.username : "";
        $("profile-bio").textContent = u.bio || "";
        $("profile-bio").hidden = !u.bio;
        avatar($("profile-avatar"), u);
        await carregarSelos();
        if (uid !== aberto) return;
        marcarSelo();
        if (u.bannerURL) $("profile-banner").style.backgroundImage = `url(${JSON.stringify(u.bannerURL)})`;
    } catch (e) {
        console.error(e);
        aviso("Não foi possível carregar o perfil.");
    }

    seguidores(uid).catch(console.error);
    getDocs(query(follows(), where("followerId", "==", eu.uid), where("followingId", "==", uid))).then(r => {
        if (uid !== aberto) return;
        seguindoDocs = r.docs.map(d => d.ref);
        btnSeguir.disabled = false;
        estadoSeguir();
    }).catch(console.error);
    carregarPosts(uid);
}

async function carregarPosts(uid) {
    const grade = $("profile-posts-grid");
    try {
        const r = await getDocs(query(collection(db, "posts"), where("uid", "==", uid)));
        if (uid !== aberto) return;
        const posts = r.docs.map(d => ({ ...d.data(), id: d.id }))
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));

        grade.replaceChildren(...posts.map(p => {
            const el = criar("button", "profile-post");
            el.type = "button";
            el.setAttribute("aria-label", "Abrir publicação");
            if (p.videoUrl) {
                const v = criar("video");
                v.src = p.videoUrl + "#t=0.1";
                v.muted = v.playsInline = true;
                v.preload = "metadata";
                el.append(v, criar("span", "profile-post-badge", "▶"));
            } else if (p.imageUrls?.length) {
                const img = criar("img");
                img.src = p.imageUrls[0];
                img.alt = "";
                img.loading = "lazy";
                el.append(img);
                if (p.imageUrls.length > 1) el.append(criar("span", "profile-post-badge", "❐"));
            } else {
                el.append(criar("span", "profile-post-text", p.groupName || p.text || ""));
            }
            el.addEventListener("click", () => p.videoUrl ? abrirPlayer(posts, p.id) : location.href = urlDoPost(p.id));
            return el;
        }));
        if (!posts.length) grade.append(criar("p", "profile-empty-posts", "Nenhuma publicação ainda."));

        const likes = await Promise.all(posts.map(p => contar(collection(db, "posts", p.id, "likes"))));
        if (uid === aberto) $("profile-likes").textContent = likes.reduce((a, b) => a + b, 0);
    } catch (e) {
        console.error(e);
        if (uid === aberto) grade.replaceChildren(criar("p", "profile-empty-posts", "Não foi possível carregar as publicações."));
    }
}

btnSeguir.addEventListener("click", async () => {
    const uid = aberto;
    btnSeguir.disabled = true;
    try {
        let refs = [];
        if (seguindoDocs.length) {
            await Promise.all(seguindoDocs.map(deleteDoc));
        } else {
            const ref = doc(db, "follows", `${eu.uid}_${uid}`);
            await setDoc(ref, { followerId: eu.uid, followingId: uid, createdAt: serverTimestamp() });
            refs = [ref];
            getDoc(doc(db, "users", eu.uid))
                .then(p => avisarNovoSeguidor(uid, p.data()?.displayName || "Alguém"))
                .catch(console.error);
        }
        if (uid !== aberto) return;
        seguindoDocs = refs;
        estadoSeguir();
        seguidores(uid).catch(console.error);
    } catch (e) {
        console.error(e);
        aviso("Não foi possível atualizar. Tente de novo.");
    } finally {
        if (uid === aberto) btnSeguir.disabled = false;
    }
});

btnMensagem.addEventListener("click", () => {
    location.href = urlDoChat(aberto);
});

/* NAVEGAÇÃO: o botão voltar do celular também funciona */
function rota() {
    if (!eu) return;
    $("profile-menu").hidden = $("report-modal").hidden = true;
    const params = new URLSearchParams(location.search);
    const uid = params.get("u"), arroba = params.get("at"), tag = params.get("q");
    if (uid) return abrirPerfil(uid);
    if (arroba) return carregarUsuarios().then(todos => {
        const limpa = v => String(v || "").replace(/^@/, "").toLowerCase();
        const achado = todos.find(x => limpa(x.username) === limpa(arroba));
        history.replaceState(null, "", achado ? "?u=" + encodeURIComponent(achado.uid || achado.id) : "?");
        if (achado) rota();
        else { $("search-input").value = "@" + arroba; pesquisar(); }
    });
    if (tag) { $("search-input").value = tag; pesquisar(); }
    aberto = null;
    $("profile-section").hidden = true;
    $("profile-section").classList.remove("visible");
    document.body.style.overflow = "";
}
addEventListener("popstate", rota);
$("profile-back").addEventListener("click", () => {
    if (history.state?.interno) return history.back();
    history.replaceState(null, "", location.pathname);
    rota();
});
$("back-button").addEventListener("click", () => location.href = "Meru.html");

/* MENU E DENÚNCIA */
$("profile-menu-button").addEventListener("click", e => {
    e.stopPropagation();
    $("profile-menu").hidden = !$("profile-menu").hidden;
});
document.addEventListener("click", () => $("profile-menu").hidden = true);
$("report-profile-button").addEventListener("click", () => {
    $("report-reason").value = $("report-description").value = "";
    $("report-modal").hidden = false;
});
$("cancel-report").addEventListener("click", () => $("report-modal").hidden = true);
$("submit-report").addEventListener("click", async () => {
    const motivo = $("report-reason").value;
    if (!motivo) return aviso("Selecione um motivo.");
    $("submit-report").disabled = true;
    try {
        await addDoc(collection(db, "reports"), {
            reporterId: eu.uid, reportedId: aberto, reason: motivo,
            description: $("report-description").value.trim(),
            status: "pending", createdAt: serverTimestamp()
        });
        $("report-modal").hidden = true;
        aviso("Denúncia enviada.");
    } catch (e) {
        console.error(e);
        aviso("Não foi possível enviar a denúncia.");
    } finally {
        $("submit-report").disabled = false;
    }
});

/* copia os dados públicos do próprio usuário para ele aparecer na busca */
async function publicarMeuPerfil() {
    const dados = (await getDoc(doc(db, "users", eu.uid))).data() || {};
    const publico = { uid: eu.uid };
    for (const c of ["displayName", "username", "bio", "photoURL", "bannerURL"]) {
        if (dados[c] !== undefined) publico[c] = dados[c];
    }
    await setDoc(doc(db, "publicUsers", eu.uid), publico, { merge: true });
}

onAuthStateChanged(auth, user => {
    if (!user) return location.href = "index.html";
    eu = user;
    usuarios = videos = null;
    desenharHistorico();
    publicarMeuPerfil().catch(console.error);
    rota();
    pesquisar();
});
