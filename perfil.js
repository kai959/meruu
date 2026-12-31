import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { mostrarBio } from "./extras.js?v=39";
import { getAuth, onAuthStateChanged, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, where, onSnapshot, writeBatch, getCountFromServer, getDocs } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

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

/* MENU LATERAL */
const menu = aberto => $("menu").classList.toggle("aberto", aberto);
$("menuBotao").addEventListener("click", () => menu(true));
$("menu").addEventListener("click", event => {
    if (event.target === $("menu")) menu(false);
});
$("sair").addEventListener("click", async () => {
    try {
        await desativarNotificacoes().catch(console.error);
        await signOut(auth);
    } catch (error) {
        console.error(error);
        $("estado").hidden = false;
        $("estado").textContent = "Não foi possível sair.";
    }
});
$("voltar").addEventListener("click", () => location.href = "Meru.html");

/* VISUALIZADOR */
function fechar() {
    $("visor").hidden = true;
    $("visorConteudo").replaceChildren(); // também para o vídeo
}
$("fechar").addEventListener("click", fechar);

function abrir(post) {
    const itens = [];

    if (post.videoUrl) {
        const video = criar("video");
        video.src = post.videoUrl;
        video.controls = true;
        video.playsInline = true;
        itens.push(video);
    }
    for (const url of post.imageUrls || []) {
        const img = criar("img");
        img.src = url;
        img.alt = "";
        itens.push(img);
    }
    if (post.groupName) itens.push(criar("h2", "", post.groupName));
    if (post.text) itens.push(criar("p", "", post.text));

    $("visorConteudo").replaceChildren(...itens);
    $("visor").hidden = false;
}

/* GRADE DE POSTS */
function mostrarPosts(posts) {
    $("total").textContent = posts.length;
    $("estado").hidden = posts.length > 0;
    $("estado").textContent = "Você ainda não publicou nada.";

    $("grade").replaceChildren(...posts.map((post, i) => {
        const item = criar("button", "post");
        item.type = "button";
        item.style.animationDelay = Math.min(i, 9) * 50 + "ms";

        if (post.videoUrl) {
            const video = criar("video");
            video.src = post.videoUrl + "#t=0.1"; // mostra o primeiro quadro
            video.muted = true;
            video.preload = "metadata";
            item.append(video, criar("span", "selo", "▶"));
        } else if (post.imageUrls?.length) {
            const img = criar("img");
            img.src = post.imageUrls[0];
            img.alt = "";
            img.loading = "lazy";
            item.append(img);
            if (post.imageUrls.length > 1) item.append(criar("span", "selo", "❐"));
        } else {
            item.append(criar("p", "", post.groupName || post.text || ""));
        }

        item.addEventListener("click", () => post.videoUrl ? abrirPlayer(posts, post.id) : abrir(post));
        return item;
    }));
}

/* SENHA E E-MAIL */
let campoEditado = "senha";

for (const tipo of ["senha", "email"]) {
    $("editar-" + tipo).addEventListener("click", () => {
        campoEditado = tipo;
        menu(false);
        $("conta").reset();
        $("contaTitulo").textContent = tipo === "senha" ? "Editar senha" : "Editar e-mail";
        $("novo").type = tipo === "senha" ? "password" : "email";
        $("novo").placeholder = tipo === "senha" ? "Nova senha (mín. 6)" : "Novo e-mail";
        $("aviso").textContent = "";
        $("contaTela").hidden = false;
    });
}
$("cancelarConta").addEventListener("click", () => $("contaTela").hidden = true);

$("conta").addEventListener("submit", async event => {
    event.preventDefault();
    const user = auth.currentUser;
    $("salvarConta").disabled = true;
    try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, $("atual").value));
        if (campoEditado === "senha") {
            await updatePassword(user, $("novo").value);
            $("aviso").textContent = "Senha alterada.";
        } else {
            await verifyBeforeUpdateEmail(user, $("novo").value);
            $("aviso").textContent = "Abra o link enviado ao novo e-mail para confirmar.";
        }
    } catch (error) {
        console.error(error);
        const erros = {
            "auth/invalid-credential": "Senha atual incorreta.",
            "auth/wrong-password": "Senha atual incorreta.",
            "auth/weak-password": "A nova senha é fraca demais."
        };
        $("aviso").textContent = erros[error.code] || "Erro: " + error.code;
    } finally {
        $("salvarConta").disabled = false;
    }
});

/* ENVIO DE FOTO E BANNER */
let fotoAtual = null;

function mostrarFoto(url) {
    fotoAtual = url;
    const img = criar("img");
    img.src = url;
    img.alt = "";
    $("avatar").replaceChildren(img);
}

async function salvarImagem(arquivo, campo) {
    const dados = new FormData();
    dados.append("file", arquivo, "imagem.jpg");
    dados.append("upload_preset", "merusocial");
    const resposta = await fetch("https://api.cloudinary.com/v1_1/jvyomask/image/upload", { method: "POST", body: dados });
    if (!resposta.ok) throw new Error("Falha no envio.");
    const url = (await resposta.json()).secure_url;

    const uid = auth.currentUser.uid;
    const lote = writeBatch(db);
    lote.update(doc(db, "users", uid), { [campo]: url });
    lote.set(doc(db, "publicUsers", uid), { uid, [campo]: url }, { merge: true });
    await lote.commit();
    return url;
}

$("banner").addEventListener("click", () => $("arquivoBanner").click());
$("arquivoBanner").addEventListener("change", async () => {
    const arquivo = $("arquivoBanner").files[0];
    $("arquivoBanner").value = "";
    if (!arquivo) return;
    $("banner").textContent = "Enviando...";
    try {
        const url = await salvarImagem(arquivo, "bannerURL");
        $("banner").style.backgroundImage = `url("${url}")`;
        $("banner").textContent = "";
    } catch (error) {
        console.error(error);
        $("banner").textContent = "Não foi possível enviar.";
    }
});

/* OPÇÕES DA FOTO */
$("avatar").addEventListener("click", () => {
    $("editarAtual").hidden = !fotoAtual;
    $("opcoes").hidden = false;
});
$("opcoes").addEventListener("click", () => $("opcoes").hidden = true);
$("novaFoto").addEventListener("click", () => $("arquivoFoto").click());
$("editarAtual").addEventListener("click", () => abrirEditor(fotoAtual));
$("arquivoFoto").addEventListener("change", () => {
    const arquivo = $("arquivoFoto").files[0];
    $("arquivoFoto").value = "";
    if (arquivo) abrirEditor(URL.createObjectURL(arquivo));
});

/* EDITOR: 1 dedo move, 2 dedos dão zoom e giram */
const tela = $("tela");
const ctx = tela.getContext("2d");
const LADO = tela.width;
const dedos = new Map();
let imagem = null;
let pos = { x: 0, y: 0, escala: 1, giro: 0, base: 1 };

function desenhar(contexto = ctx) {
    contexto.fillStyle = "#121212";
    contexto.fillRect(0, 0, LADO, LADO);
    contexto.save();
    contexto.translate(LADO / 2 + pos.x, LADO / 2 + pos.y);
    contexto.rotate(pos.giro);
    contexto.scale(pos.escala, pos.escala);
    contexto.drawImage(imagem, -imagem.width / 2, -imagem.height / 2);
    contexto.restore();
}

function abrirEditor(url) {
    const nova = new Image();
    nova.crossOrigin = "anonymous";
    nova.onload = () => {
        imagem = nova;
        const base = LADO / Math.min(nova.width, nova.height);
        pos = { x: 0, y: 0, escala: base, giro: 0, base };
        dedos.clear();
        $("editor").hidden = false;
        desenhar();
    };
    nova.onerror = () => window.meruAviso("Não foi possível abrir a imagem.");
    nova.src = url;
}

function ponto(event) {
    const r = tela.getBoundingClientRect();
    return {
        x: (event.clientX - r.left) * LADO / r.width - LADO / 2,
        y: (event.clientY - r.top) * LADO / r.height - LADO / 2
    };
}

function gesto() {
    const [a, b] = [...dedos.values()];
    if (!b) return { x: a.x, y: a.y, distancia: 0, angulo: 0 };
    return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        distancia: Math.hypot(b.x - a.x, b.y - a.y),
        angulo: Math.atan2(b.y - a.y, b.x - a.x)
    };
}

tela.addEventListener("pointerdown", event => {
    if (dedos.size === 2) return;
    tela.setPointerCapture(event.pointerId);
    dedos.set(event.pointerId, ponto(event));
});

tela.addEventListener("pointermove", event => {
    if (!dedos.has(event.pointerId)) return;
    const antes = gesto();
    dedos.set(event.pointerId, ponto(event));
    const agora = gesto();

    let zoom = antes.distancia ? agora.distancia / antes.distancia : 1;
    zoom = Math.min(Math.max(pos.escala * zoom, pos.base * 0.5), pos.base * 8) / pos.escala;
    const giro = dedos.size === 2 ? agora.angulo - antes.angulo : 0;
    const dx = pos.x - antes.x;
    const dy = pos.y - antes.y;

    pos.x = agora.x + zoom * (dx * Math.cos(giro) - dy * Math.sin(giro));
    pos.y = agora.y + zoom * (dx * Math.sin(giro) + dy * Math.cos(giro));
    pos.escala *= zoom;
    pos.giro += giro;
    desenhar();
});

for (const fim of ["pointerup", "pointercancel"]) {
    tela.addEventListener(fim, event => dedos.delete(event.pointerId));
}

$("fecharEditor").addEventListener("click", () => $("editor").hidden = true);
$("aplicar").addEventListener("click", () => {
    $("aplicar").disabled = true;
    $("aplicar").textContent = "Salvando...";

    tela.toBlob(async blob => {
        try {
            mostrarFoto(await salvarImagem(blob, "photoURL"));
            $("editor").hidden = true;
        } catch (error) {
            console.error(error);
            window.meruAviso("Não foi possível salvar a foto.");
        } finally {
            $("aplicar").disabled = false;
            $("aplicar").textContent = "Aplicar";
        }
    }, "image/jpeg", 0.92);
});

/* CONTADORES */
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

async function contarSeguidores(uid) {
    const follows = collection(db, "follows");
    try {
        $("seguidores").textContent = await contar(query(follows, where("followingId", "==", uid)));
        $("seguindo").textContent = await contar(query(follows, where("followerId", "==", uid)));
    } catch (error) {
        console.error("Erro nos seguidores:", error);
    }
}

async function contarCurtidas(ids) {
    try {
        const totais = await Promise.all(ids.map(id => contar(collection(db, "posts", id, "likes"))));
        $("curtidas").textContent = totais.reduce((a, b) => a + b, 0);
    } catch (error) {
        console.error("Erro nas curtidas:", error);
    }
}

let parar = null;

onAuthStateChanged(auth, async user => {
    parar?.();
    if (!user) return location.href = "index.html";

    try {
        const perfil = (await getDoc(doc(db, "users", user.uid))).data() || {};
        const nome = perfil.displayName || "Pessoa";

        $("nome").textContent = nome;
        $("usuario").textContent = perfil.username ? "@" + perfil.username : "";
        mostrarBio(getApps()[0], $("bio"), perfil.bio);
        $("avatar").textContent = nome.charAt(0).toUpperCase();

        window.meruSalvar?.({ uid: user.uid, email: user.email, nome, user: perfil.username || "", foto: perfil.photoURL || "" });
        if (perfil.photoURL) mostrarFoto(perfil.photoURL);
        if (perfil.bannerURL) {
            $("banner").style.backgroundImage = `url("${perfil.bannerURL}")`;
            $("banner").textContent = "";
        }
    } catch (error) {
        console.error("Erro no perfil:", error);
    }

    contarSeguidores(user.uid);

    parar = onSnapshot(
        query(collection(db, "posts"), where("uid", "==", user.uid)),
        resultado => {
            contarCurtidas(resultado.docs.map(d => d.id));
            mostrarPosts(resultado.docs
                .map(d => ({ ...d.data(), id: d.id }))
                .sort((a, b) => (b.createdAt?.toMillis() ?? Date.now()) - (a.createdAt?.toMillis() ?? Date.now())));
        },
        error => {
            console.error("Erro nos posts:", error);
            $("estado").hidden = false;
            $("estado").textContent = "Erro ao carregar: " + error.code;
        }
    );
});

window.meruDesligarPush = desativarNotificacoes;
