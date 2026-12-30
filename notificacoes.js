import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, where, orderBy, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = getApps()[0] || initializeApp({
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53"
});
const db = getFirestore(app);
const sino = document.querySelector('[aria-label="Notificações"]');

let eu, meuArroba = "", filtro = "todas", visto = 0, vistoAntes = 0;
const fontes = new Map();   // origem -> notificações
const escutas = new Map();  // postId -> funções para parar de ouvir
const perfis = new Map();

function criar(tag, classe = "", texto = "") {
    const el = document.createElement(tag);
    el.className = classe;
    el.textContent = texto;
    return el;
}
const hora = t => t?.toMillis() || Date.now();
const erro = e => console.error("Notificações:", e);

const ponto = criar("span", "notif-dot");
ponto.hidden = true;
sino.append(ponto);

const painel = criar("div", "notif-panel");
painel.hidden = true;
painel.innerHTML = `
    <div class="notif-top"><button type="button" aria-label="Voltar">‹</button><h2>Notificações</h2></div>
    <div class="notif-tabs"></div>
    <div class="notif-list"></div>`;
document.body.append(painel);
const lista = painel.querySelector(".notif-list");
const abas = painel.querySelector(".notif-tabs");

for (const [id, nome] of [["todas", "Todas"], ["seguir", "Seguidores"], ["curtida", "Curtidas"], ["mencao", "Menções"]]) {
    const b = criar("button", "", nome);
    b.type = "button";
    b.setAttribute("aria-pressed", id === filtro);
    b.addEventListener("click", () => {
        filtro = id;
        [...abas.children].forEach(x => x.setAttribute("aria-pressed", x === b));
        desenhar();
    });
    abas.append(b);
}

const todas = () => [...fontes.values()].flat().sort((a, b) => b.quando - a.quando);

function perfil(uid) {
    if (!perfis.has(uid)) {
        perfis.set(uid, getDoc(doc(db, "publicUsers", uid)).then(s => s.data() || {}).catch(() => ({})));
    }
    return perfis.get(uid);
}

function atualizar() {
    perfil(eu.uid).then(p => window.meruSalvar?.({ uid: eu.uid, email: eu.email, nome: p.displayName || eu.displayName || "Pessoa",
        user: p.username || "", foto: p.photoURL || eu.photoURL || "", n: painel.hidden ? todas().filter(n => n.quando > visto).length : 0 }));
    if (!painel.hidden) marcarVisto();
    ponto.hidden = !todas().some(n => n.quando > visto);
    if (!painel.hidden) desenhar();
}

function marcarVisto() {
    visto = Date.now();
    try { localStorage.setItem("meru-notif-" + eu.uid, visto); } catch {}
    ponto.hidden = true;
}

let versao = 0;
async function desenhar() {
    const vez = ++versao;
    const itens = todas().filter(n => filtro === "todas" || n.tipo === filtro).slice(0, 60);
    const pessoas = await Promise.all(itens.map(n => perfil(n.uid)));
    if (vez !== versao) return;

    lista.replaceChildren(...itens.map((n, i) => {
        const p = pessoas[i];
        const nome = p.displayName || n.nome || p.username || "Alguém";
        const item = criar("button", "notif-item" + (n.quando > vistoAntes ? " nova" : ""));
        item.type = "button";
        const foto = criar("span", "notif-foto", nome.charAt(0).toUpperCase());
        if (p.photoURL) {
            const img = criar("img");
            img.src = p.photoURL;
            img.alt = "";
            foto.replaceChildren(img);
        }
        const texto = criar("div");
        const frase = criar("p");
        frase.append(criar("strong", "", nome), " " + n.texto);
        texto.append(frase, criar("small", "", new Date(n.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })));
        item.append(foto, texto);
        item.addEventListener("click", () => abrir(n));
        return item;
    }));
    if (!itens.length) lista.append(criar("p", "notif-vazio", "Nada por aqui ainda."));
}

function abrir(n) {
    if (!n.post) {
        location.href = "explorar.html?u=" + encodeURIComponent(n.uid);
        return;
    }
    painel.hidden = true;
    const card = [...document.querySelectorAll("[data-post-id]")].find(c => c.dataset.postId === n.post);
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
}

sino.addEventListener("click", () => {
    vistoAntes = visto;
    painel.hidden = false;
    marcarVisto();
    desenhar();
});
painel.querySelector(".notif-top button").addEventListener("click", () => painel.hidden = true);

function mencionaMe(texto, mencoes) {
    if (Array.isArray(mencoes) && mencoes.some(m => m.uid === eu.uid)) return true;
    const nomes = String(texto || "").toLowerCase().match(/@[a-z0-9_.]+/g) || [];
    return !!meuArroba && nomes.some(x => x.slice(1).replace(/\.+$/, "") === meuArroba);
}

function ouvirPost(id, meu) {
    const paradas = [];
    if (meu) {
        paradas.push(onSnapshot(collection(db, "posts", id, "likes"), r => {
            fontes.set("likes-" + id, r.docs.filter(d => d.id !== eu.uid).map(d => ({
                tipo: "curtida", uid: d.id, post: id,
                texto: "curtiu o seu post", quando: hora(d.data().createdAt)
            })));
            atualizar();
        }, erro));
    }
    paradas.push(onSnapshot(collection(db, "posts", id, "comments"), r => {
        fontes.set("comments-" + id, r.docs.map(d => d.data())
            .filter(c => c.uid !== eu.uid && (meu || mencionaMe(c.text)))
            .map(c => ({
                tipo: mencionaMe(c.text) ? "mencao" : "comentario", uid: c.uid, nome: c.displayName, post: id,
                texto: mencionaMe(c.text) ? "mencionou ou respondeu você" : "comentou no seu post",
                quando: hora(c.createdAt)
            })));
        atualizar();
    }, erro));
    escutas.set(id, paradas);
}

onAuthStateChanged(getAuth(app), async user => {
    if (!user) return;
    eu = user;
    try {
        visto = Number(localStorage.getItem("meru-notif-" + eu.uid)) || 0;
    } catch {}
    const meus = (await getDoc(doc(db, "users", eu.uid))).data();
    meuArroba = String(meus?.username || "").replace(/^@/, "").toLowerCase();

    onSnapshot(query(collection(db, "follows"), where("followingId", "==", eu.uid)), r => {
        fontes.set("follows", r.docs.map(d => ({
            tipo: "seguir", uid: d.data().followerId,
            texto: "começou a seguir você", quando: d.data().createdAt ? hora(d.data().createdAt) : 0
        })));
        atualizar();
    }, erro);

    // observa as 30 publicações mais recentes
    onSnapshot(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(30)), r => {
        const atuais = new Set(r.docs.map(d => d.id));
        for (const [id, paradas] of escutas) {
            if (atuais.has(id)) continue;
            paradas.forEach(parar => parar());
            escutas.delete(id);
            fontes.delete("likes-" + id);
            fontes.delete("comments-" + id);
        }
        const mencoes = [];
        r.docs.forEach(d => {
            const p = d.data();
            const meu = p.uid === eu.uid;
            if (!escutas.has(d.id)) ouvirPost(d.id, meu);
            if (!meu && mencionaMe(p.text, p.mentions)) {
                mencoes.push({ tipo: "mencao", uid: p.uid, nome: p.displayName, post: d.id, texto: "mencionou você em um post", quando: hora(p.createdAt) });
            }
        });
        fontes.set("posts", mencoes);
        atualizar();
    }, erro);
});
