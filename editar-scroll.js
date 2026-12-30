import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, query, where, addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = initializeApp({
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53"
});
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const video = $("video");
let user, arquivo, filtro = "";

// prévia em CSS e efeito equivalente no Cloudinary
const FILTROS = [
    ["Original", "none", ""],
    ["P&B", "grayscale(1)", "e_grayscale"],
    ["Vivo", "saturate(1.5)", "e_saturation:50"],
    ["Contraste", "contrast(1.3)", "e_contrast:30"],
    ["Claro", "brightness(1.2)", "e_brightness:20"],
    ["Suave", "saturate(.6)", "e_saturation:-40"]
];
for (const [nome, css, efeito] of FILTROS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.setAttribute("aria-pressed", !efeito);
    b.onclick = () => {
        filtro = efeito;
        video.style.filter = css;
        [...$("filtros").children].forEach(x => x.setAttribute("aria-pressed", x === b));
    };
    $("filtros").append(b);
}

/* CORTE */
const inicio = $("inicio"), fim = $("fim");
function cortar(mexido) {
    if (+fim.value - +inicio.value < 1) {
        if (mexido === inicio) inicio.value = Math.max(0, fim.value - 1);
        else fim.value = +inicio.value + 1;
    }
    $("t-inicio").textContent = (+inicio.value).toFixed(1) + "s";
    $("t-fim").textContent = (+fim.value).toFixed(1) + "s";
    video.currentTime = +mexido.value;
}
inicio.oninput = () => cortar(inicio);
fim.oninput = () => cortar(fim);
video.ontimeupdate = () => {
    if (+fim.value && video.currentTime >= +fim.value) video.currentTime = +inicio.value;
};
video.onclick = () => video.paused ? video.play() : video.pause();

function pronto() {
    if (!isFinite(video.duration)) {
        // vídeos gravados no navegador vêm sem duração; isso força o cálculo
        video.addEventListener("durationchange", pronto, { once: true });
        video.currentTime = 1e7;
        return;
    }
    inicio.max = fim.max = fim.value = video.duration;
    $("t-fim").textContent = video.duration.toFixed(1) + "s";
    video.currentTime = 0;
    $("avancar").disabled = false;
}

/* VÍDEO ESCOLHIDO NA TELA ANTERIOR */
const pedido = indexedDB.open("MeruMedia", 1);
pedido.onupgradeneeded = () => pedido.result.createObjectStore("videos");
pedido.onsuccess = () => {
    const busca = pedido.result.transaction("videos").objectStore("videos").get("pending-scroll");
    busca.onsuccess = () => {
        arquivo = busca.result;
        if (!arquivo) return location.replace("publicações.html");
        video.addEventListener("loadedmetadata", pronto, { once: true });
        video.src = URL.createObjectURL(arquivo);
    };
};
pedido.onerror = () => $("status").textContent = "Não foi possível abrir o vídeo.";

function etapa(detalhes) {
    $("editor").hidden = $("avancar").hidden = detalhes;
    $("dados").hidden = !detalhes;
}
$("avancar").onclick = () => etapa(true);
$("voltar").onclick = () => $("dados").hidden ? history.back() : etapa(false);

/* POSTAR */
$("dados").onsubmit = async e => {
    e.preventDefault();
    const nome = $("nome").value.trim();
    if (!nome || !user) return;
    if (arquivo.size > 100 * 1024 * 1024) return $("status").textContent = "O vídeo passa de 100 MB.";

    $("postar").disabled = true;
    $("status").textContent = "Enviando vídeo...";
    try {
        const form = new FormData();
        form.append("file", arquivo);
        form.append("upload_preset", "merusocial");
        const resposta = await fetch("https://api.cloudinary.com/v1_1/jvyomask/video/upload", { method: "POST", body: form });
        const envio = await resposta.json();
        if (!resposta.ok) throw new Error(envio.error?.message);

        const corte = `so_${(+inicio.value).toFixed(1)},eo_${(+fim.value).toFixed(1)}`;
        const efeitos = [corte, filtro, "q_auto"].filter(Boolean).join("/");
        const videoUrl = envio.secure_url
            .replace("/upload/", `/upload/${efeitos}/`)
            .replace(/\.\w+$/, ".mp4");

        const perfil = (await getDoc(doc(db, "users", user.uid))).data() || {};
        const descricao = $("descricao").value.trim();
        await addDoc(collection(db, "posts"), {
            type: "post",
            scroll: true,
            title: nome,
            text: descricao,
            mentions: (descricao.match(/@[a-zA-Z0-9_.]+/g) || []).map(m => ({ username: m.slice(1) })),
            videoUrl,
            uid: user.uid,
            displayName: perfil.displayName || "Usuário",
            username: perfil.username || "",
            createdAt: serverTimestamp()
        });
        // o Scroll já foi postado: erro aqui não pode pedir para postar de novo
        try {
            $("status").textContent = "Avisando seguidores...";
            const fs = { getDocs, query, where, collection };
            const autor = perfil.displayName || "Alguém";
            const mencoes = (descricao.match(/@[a-zA-Z0-9_.]+/g) || []).map(m => ({ username: m.slice(1).replace(/\.+$/, "") }));
            for (const id of await uidsDasMencoes(db, fs, mencoes)) {
                if (id !== user.uid) await avisarMencao(id, autor);
            }
            await avisarSeguidores(await listarSeguidores(db, fs, user.uid), autor);
        } catch (erro) {
            console.error(erro);
        }

        indexedDB.open("MeruMedia", 1).onsuccess = ev =>
            ev.target.result.transaction("videos", "readwrite").objectStore("videos").delete("pending-scroll");
        location.href = "Meru.html";
    } catch (erro) {
        console.error(erro);
        $("status").textContent = "Não foi possível postar. Tente de novo.";
        $("postar").disabled = false;
    }
};

onAuthStateChanged(getAuth(app), u => u ? user = u : location.href = "index.html");
