import { abrirFigurinhas, criarFigurinha, mostrarRecentes, fotoNoComentario, ativarTelaCheia, compartilharNoChat } from "./extras.js?v=39";
import {
    initializeApp,
    getApps
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFirestore,
    collection,
    query,
    orderBy,
    onSnapshot,
    doc,
    getDoc,
    setDoc,
    deleteDoc,
    addDoc,
    getDocs,
    writeBatch,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

/* =========================================
FIREBASE
========================================= */

const firebaseConfig = {
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    storageBucket: "meru-app1709.firebasestorage.app",
    messagingSenderId: "777526580522",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53",
    measurementId: "G-KY0KXZL5PC"
};

const app = getApps().length
    ? getApps()[0]
    : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);
mostrarRecentes(app);

let currentUser = null;

let currentProfile = {
    displayName: "Usuário",
    username: "usuario"
};

const postUnsubscribers = new Map();
let observadorVideos = null;
if ("IntersectionObserver" in window) {
    observadorVideos = new IntersectionObserver(entries => {
        entries.forEach(({ target, isIntersecting }) => {
            if (!isIntersecting && !target.paused) target.pause();
        });
    }, { threshold: 0.15 });
}

/* =========================================
ANIMAÇÃO DE ENTRADA
========================================= */

function animarEntrada() {
    const elementos = [
        { seletor: ".header", atraso: 0 },
        { seletor: ".friends-section", atraso: 120 },
        { seletor: ".feed-divider", atraso: 210 },
        { seletor: ".feed", atraso: 280 },
        { seletor: ".bottom-navigation", atraso: 400 }
    ];

    document.documentElement.classList.remove("meru-loading");

    elementos.forEach(({ seletor, atraso }) => {
        const elemento = document.querySelector(seletor);

        if (!elemento) return;

        elemento.animate(
            [
                { opacity: 0, transform: "translateY(28px)" },
                { opacity: 1, transform: "translateY(0)" }
            ],
            {
                duration: 850,
                delay: atraso,
                easing: "cubic-bezier(0.16, 1, 0.3, 1)",
                fill: "both"
            }
        );
    });
}

/* =========================================
ELEMENTOS E UTILITÁRIOS
========================================= */

const postsContainer = document.getElementById("posts");
if (postsContainer) ativarTelaCheia(postsContainer);

function criarElemento(tag, classe, texto) {
    const elemento = document.createElement(tag);

    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;

    return elemento;
}

function mostrarAviso(mensagem) {
    let aviso = document.querySelector(".meru-toast");

    if (!aviso) {
        aviso = criarElemento("div", "meru-toast");
        document.body.appendChild(aviso);
    }

    aviso.textContent = mensagem;
    aviso.classList.add("visible");

    clearTimeout(aviso.timer);

    aviso.timer = setTimeout(() => {
        aviso.classList.remove("visible");
    }, 2600);
}

function icone(nome) {
    const caminhos = {
        heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
        comment: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
        share: '<path d="M12 16V3m0 0L7 8m5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
        more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
        trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14"/>'
    };

    const svg = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "svg"
    );

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.innerHTML = caminhos[nome] || "";

    return svg;
}

/* =========================================
DATA
========================================= */

function formatarData(timestamp) {
    if (!timestamp || typeof timestamp.toDate !== "function") {
        return "Agora mesmo";
    }

    const data = timestamp.toDate();
    const agora = new Date();

    const diferenca = Math.max(0, agora - data);
    const minutos = Math.floor(diferenca / 60000);
    const horas = Math.floor(diferenca / 3600000);
    const dias = Math.floor(diferenca / 86400000);

    if (minutos < 1) return "Agora mesmo";
    if (minutos < 60) return `Há ${minutos} min`;
    if (horas < 24) return `Há ${horas} h`;
    if (dias < 7) return `Há ${dias} d`;

    return data.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        year: data.getFullYear() !== agora.getFullYear()
            ? "numeric"
            : undefined
    });
}

/* =========================================
MENÇÕES
========================================= */

function adicionarTextoComMencoes(container, texto, mencoes = []) {
    const lista = Array.isArray(mencoes) ? mencoes : [];

    const nomesValidos = lista
        .map(item => String(item.username || "").replace(/^@/, ""))
        .filter(Boolean);

    const regex = /@[a-zA-Z0-9_.]+/g;

    let inicio = 0;
    let resultado;

    while ((resultado = regex.exec(texto)) !== null) {
        const nome = resultado[0].slice(1);

        container.appendChild(
            document.createTextNode(
                texto.slice(inicio, resultado.index)
            )
        );

        if (nomesValidos.includes(nome)) {
            container.appendChild(
                criarElemento("span", "post-mention", resultado[0])
            );
        } else {
            container.appendChild(
                document.createTextNode(resultado[0])
            );
        }

        inicio = resultado.index + resultado[0].length;
    }

    container.appendChild(
        document.createTextNode(texto.slice(inicio))
    );
}

/* =========================================
CABEÇALHO
========================================= */

function criarCabecalho(post) {
    const header = criarElemento("div", "post-card-header");

    const avatar = criarElemento("div", "post-avatar");

    const nome = String(post.displayName || "Usuário");

    if (post.uid) avatar.dataset.foto = post.uid;

    avatar.textContent =
        nome.trim().charAt(0).toUpperCase() || "?";

    const informacoes = criarElemento("div", "post-author-info");

    const nomeElemento = criarElemento(
        "strong",
        "post-author-name",
        nome
    );

    const username = String(post.username || "usuario")
        .replace(/^@/, "");

    const usuarioElemento = criarElemento(
        "span",
        "post-author-username",
        "@" + username
    );

    const data = criarElemento(
        "span",
        "post-date",
        formatarData(post.createdAt)
    );

    informacoes.append(nomeElemento, usuarioElemento);

    header.append(avatar, informacoes, data);

    return header;
}

/* =========================================
IMAGENS
========================================= */

function criarImagens(post) {
    const urls = Array.isArray(post.imageUrls)
        ? post.imageUrls
        : Array.isArray(post.images)
            ? post.images.map(imagem => imagem.url).filter(Boolean)
            : [];

    if (!urls.length) return null;

    const galeria = criarElemento(
        "div",
        "post-image-gallery"
    );

    urls.forEach(url => {
        if (typeof url !== "string") return;

        try {
            const endereco = new URL(url);

            if (endereco.protocol !== "https:") return;

            const imagem = document.createElement("img");

            imagem.className = "post-image";
            imagem.src = endereco.href;
            imagem.alt = "Imagem da publicação";
            imagem.loading = "lazy";

            imagem.addEventListener("error", () => {
                imagem.remove();
            });

            galeria.appendChild(imagem);

        } catch {
            // URL inválida.
        }
    });

    return galeria.children.length ? galeria : null;
}

/* =========================================
PUBLICAÇÃO NORMAL
========================================= */

/* SCROLLS: toca quando aparece na tela e pausa ao sair */
const observadorScrolls = new IntersectionObserver(entradas => {
    entradas.forEach(({ target, intersectionRatio }) => {
        // som ligado só no scroll que está na tela
        if (intersectionRatio >= 0.6) {
            target.dataset.visivel = "1";
            target.muted = false;
            target.play().catch(() => { target.muted = true; target.play().catch(() => {}); });
        } else {
            delete target.dataset.visivel;
            target.muted = true;
            target.pause();
        }
    });
}, { threshold: [0, 0.6] });

function criarScroll(post) {
    const caixa = criarElemento("div", "scroll-post");
    const video = criarElemento("video", "scroll-video");
    video.src = post.videoUrl;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "metadata";
    // na tela cheia, tocar pausa
    video.addEventListener("click", () => {
        if (!video.closest(".tela-cheia")) return;
        if (video.paused) video.play().catch(() => {});
        else video.pause();
    });
    video.addEventListener("mouseenter", () => { if (!video.closest(".tela-cheia")) video.play().catch(() => {}); });
    observadorScrolls.observe(video);
    caixa.append(video, criarElemento("h3", "scroll-title", post.title || ""));
    return caixa;
}

function criarPost(post, id) {
    const card = criarElemento("article", "post-card");

    card.dataset.postId = id;
    card.dataset.uid = post.uid || "";

    card.appendChild(criarCabecalho(post));

    const conteudo = criarElemento(
        "div",
        "post-card-content"
    );

    if (post.videoUrl) {
        conteudo.appendChild(criarScroll(post));
    }

    if (post.text) {
        const texto = criarElemento(
            "p",
            "post-card-text"
        );

        adicionarTextoComMencoes(
            texto,
            String(post.text),
            post.mentions
        );

        conteudo.appendChild(texto);
    }

    const imagens = criarImagens(post);

    if (imagens) {
        conteudo.appendChild(imagens);
    }

    card.appendChild(conteudo);

    return card;
}

/* =========================================
PUBLICAÇÃO DE GRUPO
========================================= */

function criarGrupo(post, id) {
    const card = criarElemento(
        "article",
        "post-card group-post-card"
    );

    card.dataset.postId = id;
    card.dataset.uid = post.uid || "";

    card.appendChild(criarCabecalho(post));

    const conteudo = criarElemento(
        "div",
        "post-card-content"
    );

    const etiqueta = criarElemento(
        "span",
        "group-post-label",
        "DIVULGAÇÃO DE GRUPO"
    );

    const nome = criarElemento(
        "h3",
        "group-post-name",
        String(post.groupName || "Grupo")
    );

    const descricao = criarElemento(
        "p",
        "post-card-text",
        String(post.text || "")
    );

    conteudo.append(etiqueta, nome, descricao);

    if (post.groupId) {
        const entrar = criarElemento("a", "group-post-link", "Entrar no grupo");
        entrar.href = "chat.html?grupo=" + encodeURIComponent(post.groupId);
        conteudo.appendChild(entrar);

    } else if (post.groupLink) {
        try {
            const url = new URL(post.groupLink);

            if (
                url.protocol === "https:" ||
                url.protocol === "http:"
            ) {
                const link = criarElemento(
                    "a",
                    "group-post-link",
                    "Acessar grupo"
                );

                link.href = url.href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";

                conteudo.appendChild(link);
            }
        } catch {
            // Link inválido.
        }
    }

    card.appendChild(conteudo);

    return card;
}
/* =========================================
BOTÕES DE INTERAÇÃO
========================================= */

function criarBotaoAcao(tipo, texto) {
    const botao = criarElemento(
        "button",
        `post-action post-action-${tipo}`
    );

    botao.type = "button";
    botao.appendChild(icone(tipo));

    botao.appendChild(
        criarElemento("span", "action-count", texto)
    );

    return botao;
}

/* =========================================
MODAL DE CONFIRMAÇÃO
========================================= */

function confirmarExclusao() {
    return new Promise(resolve => {
        const overlay = criarElemento(
            "div",
            "meru-confirm-overlay"
        );

        overlay.innerHTML = `
            <div class="meru-confirm-box">
                <div class="meru-confirm-icon">!</div>

                <div class="meru-confirm-title">
                    Excluir publicação?
                </div>

                <div class="meru-confirm-text">
                    Tem certeza que deseja excluir esta publicação?
                    Essa ação não pode ser desfeita.
                </div>

                <div class="meru-confirm-actions">
                    <button
                        type="button"
                        class="meru-confirm-cancel">
                        Cancelar
                    </button>

                    <button
                        type="button"
                        class="meru-confirm-delete">
                        Excluir
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        function fechar(resultado) {
            overlay.remove();
            resolve(resultado);
        }

        overlay.querySelector(
            ".meru-confirm-cancel"
        ).addEventListener("click", () => {
            fechar(false);
        });

        overlay.querySelector(
            ".meru-confirm-delete"
        ).addEventListener("click", () => {
            fechar(true);
        });

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                fechar(false);
            }
        });

        function teclaEscape(event) {
            if (event.key === "Escape") {
                fechar(false);
                document.removeEventListener(
                    "keydown",
                    teclaEscape
                );
            }
        }

        document.addEventListener("keydown", teclaEscape);
    });
}

/* =========================================
ANIMAÇÃO DO CORAÇÃO
========================================= */

function animarCoracao(elemento) {
    // Animado por JavaScript e por cima de tudo: não depende do CSS do cartão
    const coracao = elemento.cloneNode(true);
    coracao.classList.remove("show");
    coracao.style.cssText = "position:fixed;left:50%;top:50%;z-index:9400;opacity:0;pointer-events:none";
    document.body.appendChild(coracao);

    const quadro = (escala, opacity) => ({ opacity, transform: `translate(-50%,-50%) scale(${escala})` });
    coracao.animate(
        [quadro(.2, 0), quadro(1.25, 1), quadro(.95, 1), quadro(1.1, 0)],
        { duration: 850, easing: "ease-out" }
    );

    setTimeout(() => coracao.remove(), 900);
}

/* =========================================
EXCLUIR PUBLICAÇÃO E SUBCOLEÇÕES
========================================= */

async function apagarSubcolecao(postId, nome) {
    const referencia = collection(
        db,
        "posts",
        postId,
        nome
    );

    while (true) {
        const snapshot = await getDocs(referencia);

        if (snapshot.empty) break;

        const lote = writeBatch(db);

        snapshot.docs.slice(0, 400).forEach(documento => {
            lote.delete(documento.ref);
        });

        await lote.commit();
    }
}

async function excluirPublicacao(id) {
    await apagarSubcolecao(id, "likes");
    await apagarSubcolecao(id, "comments");

    await deleteDoc(
        doc(db, "posts", id)
    );
}

/* =========================================
INTERAÇÕES DAS PUBLICAÇÕES
========================================= */

function criarInteracoes(card, post, id) {
    const area = criarElemento(
        "div",
        "post-interactions"
    );

    const botoes = criarElemento(
        "div",
        "post-action-buttons"
    );

    const likeButton = criarBotaoAcao("heart", "0");
    const commentButton = criarBotaoAcao("comment", "0");
    const shareButton = criarBotaoAcao("share", "Compartilhar");

    const menuArea = criarElemento(
        "div",
        "post-menu-area"
    );

    botoes.append(
        likeButton,
        commentButton,
        shareButton
    );

    /* MENU DE EXCLUSÃO */

    if (post.uid === currentUser.uid) {
        const menuButton = criarElemento(
            "button",
            "post-menu-button"
        );

        menuButton.type = "button";

        menuButton.setAttribute(
            "aria-label",
            "Opções da publicação"
        );

        menuButton.appendChild(icone("more"));

        const menu = criarElemento(
            "div",
            "post-menu"
        );

        menu.hidden = true;

        const deleteButton = criarElemento(
            "button",
            "post-menu-delete",
            "Excluir publicação"
        );

        deleteButton.type = "button";
        deleteButton.prepend(icone("trash"));

        menu.appendChild(deleteButton);

        menuArea.append(
            menuButton,
            menu
        );

        menuButton.addEventListener("click", event => {
            event.stopPropagation();
            menu.hidden = !menu.hidden;
        });

        deleteButton.addEventListener(
            "click",
            async () => {
                menu.hidden = true;

                const confirmar = await confirmarExclusao();

                if (!confirmar) return;

                deleteButton.disabled = true;

                try {
                    await excluirPublicacao(id);

                    mostrarAviso("Publicação excluída.");

                } catch (error) {
                    console.error(
                        "Erro ao excluir publicação:",
                        error
                    );

                    mostrarAviso(
                        "Não foi possível excluir a publicação."
                    );

                    deleteButton.disabled = false;
                }
            }
        );
    }

    area.append(
        botoes,
        menuArea
    );

    card.appendChild(area);

    /* CORAÇÃO ANIMADO */

    const heartOverlay = criarElemento(
        "div",
        "post-heart-animation"
    );

    heartOverlay.appendChild(icone("heart"));

    card.appendChild(heartOverlay);

    /* CURTIDAS EM TEMPO REAL */

    const likeRef = collection(
        db,
        "posts",
        id,
        "likes"
    );

    const unsubscribeLikes = onSnapshot(
        likeRef,

        snapshot => {
            const liked = snapshot.docs.some(
                item => item.id === currentUser.uid
            );

            likeButton.classList.toggle(
                "liked",
                liked
            );

            likeButton.querySelector(
                ".action-count"
            ).textContent = snapshot.size;

            card.dataset.liked = liked
                ? "true"
                : "false";
        },

        error => {
            console.error(
                "Erro nas curtidas:",
                error
            );
        }
    );

    likeButton.addEventListener(
        "click",
        async () => {
            likeButton.disabled = true;

            try {
                const ref = doc(
                    db,
                    "posts",
                    id,
                    "likes",
                    currentUser.uid
                );

                const existing = await getDoc(ref);

                if (existing.exists()) {
                    await deleteDoc(ref);
                } else {
                    animarCoracao(heartOverlay);
                    await setDoc(ref, {
                        uid: currentUser.uid,
                        createdAt: serverTimestamp()
                    });
                }

            } catch (error) {
                console.error(error);

                mostrarAviso(
                    "Não foi possível atualizar a curtida."
                );

            } finally {
                likeButton.disabled = false;
            }
        }
    );

    /* COMENTÁRIOS */

    const commentsPanel = criarElemento(
        "section",
        "comments-panel"
    );
    commentsPanel.hidden = true;

    // Cabeçalho do painel inferior: permite fechar ou arrastar para baixo.
    const commentsHeader = criarElemento("div", "comments-sheet-header");
    const commentsHandle = criarElemento("span", "comments-sheet-handle");
    const commentsTitle = criarElemento("strong", "comments-sheet-title", "Comentários");
    const closeComments = criarElemento("button", "comments-sheet-close", "×");
    closeComments.type = "button";
    closeComments.setAttribute("aria-label", "Fechar comentários");
    commentsHeader.append(commentsHandle, commentsTitle, closeComments);

    const commentsList = criarElemento(
        "div",
        "comments-list"
    );

    const commentsForm = criarElemento(
        "form",
        "comment-form"
    );

    const commentInput = document.createElement("input");

    commentInput.className = "comment-input";
    commentInput.type = "text";
    commentInput.placeholder = "Escreva um comentário...";
    commentInput.maxLength = 2000;
    commentInput.autocomplete = "off";

    const sendComment = criarElemento(
        "button",
        "comment-send",
        "Enviar"
    );

    sendComment.type = "submit";
    sendComment.setAttribute("aria-label", "Enviar");
    sendComment.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';

    const figura = document.createElement("button");
    figura.type = "button";
    figura.className = "c-figura";
    sendComment.onpointerdown = ev => ev.preventDefault();
    figura.setAttribute("aria-label", "Figurinhas");
    figura.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14.5c2 2.6 6 2.6 8 0M9 9.5v.5M15 9.5v.5"/></svg>';
    figura.addEventListener("click", () => abrirFigurinhas(f =>
        addDoc(collection(db, "posts", id, "comments"), {
            uid: currentUser.uid,
            displayName: currentProfile.displayName,
            username: currentProfile.username,
            text: "Figurinha",
            stickerURL: f.url,
            creatorId: f.criador,
            createdAt: serverTimestamp()
        }).catch(() => mostrarAviso("Não foi possível comentar."))));

    commentsForm.append(
        figura,
        commentInput,
        sendComment
    );

    commentsPanel.append(
        commentsHeader,
        commentsList,
        commentsForm
    );

    card.appendChild(commentsPanel);
    const commentsPlaceholder = document.createComment("painel de comentários");
    let commentsAberto = false;

    function fecharComentarios() {
        if (!commentsAberto) return;
        commentsAberto = false;
        window.removeEventListener("popstate", aoVoltar);
        if (history.state?.comentarios) history.back();
        commentsPanel.classList.remove("sheet-open");
        commentsPanel.hidden = true;
        if (commentsPlaceholder.parentNode) {
            commentsPlaceholder.parentNode.insertBefore(commentsPanel, commentsPlaceholder);
            commentsPlaceholder.remove();
        }
        document.body.classList.remove("comments-sheet-visible");
    }

    function aoVoltar() {
        if (!history.state?.comentarios) fecharComentarios();
    }

    function abrirComentarios() {
        if (commentsAberto) return;
        commentsAberto = true;
        commentsPanel.before(commentsPlaceholder);
        document.body.appendChild(commentsPanel);
        commentsPanel.hidden = false;
        commentsPanel.classList.add("sheet-open");
        if (!commentsPanel.querySelector(".c-emojis")) {
            const barra = criarElemento("div", "c-emojis");
            ["❤️","🙌","🔥","👏","😢","😍","😮","😂"].forEach(e => {
                const b = criarElemento("button", "", e);
                b.type = "button";
                b.onpointerdown = ev => ev.preventDefault();
                b.onclick = () => { commentInput.value += e; commentInput.dispatchEvent(new Event("input")); };
                barra.append(b);
            });
            commentsForm.before(chip, barra);
            const eu = criarElemento("div", "c-eu");
            fotoNoComentario(eu, { uid: currentUser.uid, displayName: currentProfile.displayName });
            commentsForm.prepend(eu);
        }
        commentInput.placeholder = document.body.classList.contains("cheia")
            ? "Participe da conversa..." : "Escreva um comentário...";
        document.body.classList.add("comments-sheet-visible");
        if (document.body.classList.contains("cheia")) {
            history.pushState({ cheia: true, comentarios: true }, "");
            window.addEventListener("popstate", aoVoltar);
        }
        iniciarComentarios();
    }
    commentsPanel._closeSheet = fecharComentarios;
    closeComments.addEventListener("click", fecharComentarios);

    let inicioArraste = null;
    commentsHeader.addEventListener("pointerdown", event => {
        inicioArraste = event.clientY;
        commentsHeader.setPointerCapture?.(event.pointerId);
    });
    commentsHeader.addEventListener("pointerup", event => {
        if (inicioArraste !== null && event.clientY - inicioArraste > 55) fecharComentarios();
        inicioArraste = null;
    });
    commentsHeader.addEventListener("pointercancel", () => { inicioArraste = null; });

    let unsubscribeComments = null;
    let respondendo = null;
    const chip = criarElemento("button", "c-para");
    chip.type = "button";
    chip.hidden = true;
    chip.onclick = () => { marcar(null); commentInput.value = ""; };
    function marcar(r) {
        respondendo = r;
        chip.hidden = !r;
        chip.textContent = r ? `Respondendo a ${r.nome}  ✕` : "";
    }
    const abertas = new Set();

    function iniciarComentarios() {
        if (unsubscribeComments) return;

        const commentsRef = collection(
            db,
            "posts",
            id,
            "comments"
        );

        unsubscribeComments = onSnapshot(
            query(
                commentsRef,
                orderBy("createdAt", "asc")
            ),

            snapshot => {
                const posicao = commentsList.scrollTop;
                const itens = new Map();
                let meuNovo = null;
                commentsList.innerHTML = "";
                commentsTitle.textContent = snapshot.size ? `Comentários · ${snapshot.size}` : "Comentários";

                commentButton.querySelector(
                    ".action-count"
                ).textContent = snapshot.size;

                if (snapshot.empty) {
                    commentsList.appendChild(
                        criarElemento(
                            "p",
                            "comments-empty",
                            "Ainda não há comentários."
                        )
                    );

                    return;
                }

                snapshot.forEach(documento => {
                    const comment = documento.data();

                    const item = criarElemento(
                        "div",
                        "comment-item"
                    );

                    const author = criarElemento(
                        "div",
                        "comment-author",
                        comment.displayName || "Usuário"
                    );

                    const username = criarElemento(
                        "span",
                        "comment-username",
                        "@" + String(
                            comment.username || "usuario"
                        ).replace(/^@/, "")
                    );

                    const text = criarElemento(
                        "p",
                        "comment-text",
                        String(comment.text || "")
                    );

                    const authorLine = criarElemento(
                        "div",
                        "comment-author-line"
                    );

                    authorLine.append(
                        author,
                        username
                    );

                    item.append(
                        authorLine,
                        text
                    );

                    // Extras visíveis só na tela cheia
                    authorLine.append(criarElemento("span", "c-tempo",
                        formatarData(comment.createdAt).replace(/^Há /, "") + (comment.editado ? " · editado" : "")));
                    Object.assign(item.dataset, { uid: comment.uid, cid: documento.id, post: id });
                    if (comment.uid === post.uid)
                        authorLine.append(criarElemento("span", "c-autor", "• Autor"));
                    const responder = criarElemento("button", "c-responder", "Responder");
                    responder.type = "button";
                    responder.onclick = () => {
                        commentInput.value = "@" + String(comment.username || "usuario").replace(/^@/, "") + " ";
                        marcar({
                            pai: comment.parentId || documento.id,
                            nome: commentInput.value.trim()
                        });
                        commentInput.focus();
                    };
                    const acoes = criarElemento("div", "c-acoes");
                    acoes.append(responder);
                    if (comment.uid === currentUser.uid || post.uid === currentUser.uid) {
                        const apagar = criarElemento("button", "c-apagar", "Apagar");
                        apagar.type = "button";
                        apagar.onclick = async () => {
                            if (apagar.textContent === "Apagar") {
                                apagar.textContent = "Confirmar?";
                                setTimeout(() => apagar.textContent = "Apagar", 3000);
                                return;
                            }
                            apagar.disabled = true;
                            try {
                                await deleteDoc(doc(db, "posts", id, "comments", documento.id));
                            } catch {
                                apagar.disabled = false;
                                mostrarAviso("Não foi possível apagar o comentário.");
                            }
                        };
                        acoes.append(apagar);
                    }
                    const mais = criarElemento("button", "c-mais", comment.uid === currentUser.uid ? "Editar" : "⋯");
                    mais.type = "button";
                    if (!(comment.uid === currentUser.uid && comment.stickerURL)) acoes.append(mais);
                    item.append(acoes);

                    if (comment.stickerURL) text.replaceWith(criarFigurinha(comment.stickerURL, comment.creatorId));
                    fotoNoComentario(item, comment);
                    const nick = String(comment.username || "usuario").replace(/^@/, "");
                    authorLine.prepend(criarElemento("span", "c-nome", nick));
                    const mencao = text.textContent.match(/^@[\w.]+/);
                    if (mencao && !comment.stickerURL) {
                        const resto = text.textContent.slice(mencao[0].length);
                        text.replaceChildren(criarElemento("span", "c-mencao", mencao[0]), resto);
                    }

                    const pai = itens.get(comment.parentId);
                    if (pai) {
                        item.classList.add("c-resposta");
                        pai.respostas.push(item);
                    } else {
                        itens.set(documento.id, { item, respostas: [] });
                        commentsList.appendChild(item);
                    }
                    if (documento.metadata.hasPendingWrites && comment.uid === currentUser.uid) {
                        meuNovo = item;
                        if (pai) abertas.add(comment.parentId);
                    }
                });

                itens.forEach(({ item, respostas }, cid) => {
                    if (!respostas.length) return;
                    const grupo = criarElemento("div", "c-grupo");
                    grupo.append(...respostas);
                    const ver = criarElemento("button", "c-ver");
                    ver.type = "button";
                    const mostrar = () => {
                        const aberto = abertas.has(cid);
                        grupo.classList.toggle("aberto", aberto);
                        ver.textContent = aberto ? "Ocultar respostas"
                            : respostas.length === 1 ? "Ver 1 resposta"
                            : `Ver mais ${respostas.length} respostas`;
                    };
                    ver.onclick = () => {
                        if (!abertas.delete(cid)) abertas.add(cid);
                        mostrar();
                    };
                    mostrar();
                    item.after(grupo, ver);
                });

                commentsList.scrollTop = posicao;
                meuNovo?.scrollIntoView({ block: "nearest" });
            },

            error => {
                console.error(
                    "Erro nos comentários:",
                    error
                );

                commentsList.textContent =
                    "Não foi possível carregar os comentários.";
            }
        );
    }

    commentButton.addEventListener("click", () => {
        if (commentsAberto) fecharComentarios();
        else abrirComentarios();
    });

    commentsForm.addEventListener("submit", async event => {
        event.preventDefault();
        const text = commentInput.value.trim();
        if (!text) return;

        const dados = {
            uid: currentUser.uid,
            displayName: currentProfile.displayName,
            username: currentProfile.username,
            text,
            createdAt: serverTimestamp()
        };
        const destino = collection(db, "posts", id, "comments");
        const pai = respondendo && text.startsWith(respondendo.nome) ? respondendo.pai : null;
        marcar(null);
        commentInput.value = "";

        try {
            try {
                await addDoc(destino, pai ? { ...dados, parentId: pai } : dados);
            } catch (erro) {
                if (!pai) throw erro;
                await addDoc(destino, dados);
            }
        } catch (error) {
            console.error(error);
            if (!commentInput.value) commentInput.value = text;
            mostrarAviso("Não foi possível enviar o comentário.");
        }
    });

        /* =========================================
    COMPARTILHAMENTO
    ========================================= */

    if (post.videoUrl) {
        const aviao = '<svg viewBox="0 0 24 24" width="22" height="22" style="fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg>';
        const antigo = shareButton.querySelector("svg");
        if (antigo) antigo.outerHTML = aviao; else shareButton.insertAdjacentHTML("afterbegin", aviao);
    }

    shareButton.addEventListener(
        "click",
        () => compartilharNoChat({ ...post, id }, async () => {
            const url = new URL(window.location.href);

            url.hash = "post-" + id;

            const dados = {
                title: "Meru",
                text: `Confira esta publicação de ${post.displayName || "alguém"} no Meru.`,
                url: url.href
            };

            try {
                if (navigator.share) {
                    await navigator.share(dados);

                } else if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(url.href);

                    mostrarAviso("Link copiado!");

                } else {
                    window.prompt(
                        "Copie o link da publicação:",
                        url.href
                    );
                }

            } catch (error) {
                if (error.name !== "AbortError") {
                    console.error(error);

                    mostrarAviso(
                        "Não foi possível compartilhar."
                    );
                }
            }
        })
    );

    /* =========================================
    TOQUE DUPLO PARA CURTIR
    ========================================= */

    let ultimoToque = 0;
    card.style.touchAction = "manipulation";

    card.addEventListener(
        "click",
        event => {
            if (
                event.target.closest(
                    "button, a, input, textarea, form, .post-menu"
                )
            ) {
                return;
            }

            const agora = Date.now();

            if (agora - ultimoToque < 450) {
                curtirPorToqueDuplo();
                animarCoracao(heartOverlay);

                ultimoToque = 0;

            } else {
                ultimoToque = agora;
            }
        }
    );

    async function curtirPorToqueDuplo() {
        try {
            const ref = doc(
                db,
                "posts",
                id,
                "likes",
                currentUser.uid
            );

            const existing = await getDoc(ref);

            if (!existing.exists()) {
                await setDoc(ref, {
                    uid: currentUser.uid,
                    createdAt: serverTimestamp()
                });
            }

        } catch (error) {
            console.error(
                "Erro ao curtir por toque duplo:",
                error
            );
        }
    }

    /* =========================================
    RETORNO DOS LISTENERS
    ========================================= */

    return [
        unsubscribeLikes,
        () => {
            fecharComentarios();
            if (unsubscribeComments) {
                unsubscribeComments();
            }
        }
    ];
}

/* =========================================
LIMPAR LISTENERS ANTIGOS
========================================= */

function limparListeners() {
    observadorScrolls.disconnect();

    postUnsubscribers.forEach(listeners => {
        listeners.forEach(unsubscribe => {
            if (typeof unsubscribe === "function") {
                unsubscribe();
            }
        });
    });

    postUnsubscribers.clear();
}

/* =========================================
RENDERIZAR PUBLICAÇÕES
========================================= */

function renderizarPublicacao(documento) {
    const post = documento.data();
    const id = documento.id;

    const card = post.type === "group"
        ? criarGrupo(post, id)
        : criarPost(post, id);

    const listeners = criarInteracoes(
        card,
        post,
        id
    );

    // Carregamento progressivo e menor trabalho de renderização no feed.
    card.querySelectorAll("img").forEach(img => {
        img.loading = "lazy";
        img.decoding = "async";
    });
    card.querySelectorAll("video").forEach(video => {
        video.preload = "metadata";
        video.playsInline = true;
        if (observadorVideos) observadorVideos.observe(video);
    });

    postUnsubscribers.set(id, listeners);

    return card;
}

/* =========================================
CARREGAR PUBLICAÇÕES
========================================= */

function carregarPublicacoes() {
    if (!postsContainer) {
        console.error(
            'Elemento com id "posts" não encontrado.'
        );

        return;
    }

    const postsQuery = query(
        collection(db, "posts"),
        orderBy("createdAt", "desc")
    );

    onSnapshot(
        postsQuery,

        snapshot => {
            const vivos = new Set(snapshot.docs.map(d => d.id));
            Array.from(postsContainer.children).forEach(el => {
                const pid = el.dataset.postId;
                if (pid && vivos.has(pid)) return;
                if (pid) {
                    postUnsubscribers.get(pid)?.forEach(u => u?.());
                    postUnsubscribers.delete(pid);
                }
                el.remove();
            });

            if (snapshot.empty) {
                const vazio = criarElemento("div", "empty-posts");
                vazio.innerHTML = `
                    <div class="empty-posts-icon">✦</div>
                    <h3>Nenhuma publicação ainda</h3>
                    <p>Quando alguém publicar algo, aparecerá aqui.</p>
                `;
                postsContainer.appendChild(vazio);
                return;
            }

            const atuais = new Map(Array.from(postsContainer.children, el => [el.dataset.postId, el]));
            let anterior = null;
            snapshot.docs.forEach((documento, ordem) => {
                const assinatura = JSON.stringify(documento.data());
                let card = atuais.get(documento.id);
                if (!card || card._assinatura !== assinatura) {
                    const velho = card;
                    if (velho) postUnsubscribers.get(documento.id)?.forEach(u => u?.());
                    card = renderizarPublicacao(documento);
                    card._assinatura = assinatura;
                    if (velho) velho.replaceWith(card);
                    else if (anterior) anterior.after(card);
                    else postsContainer.prepend(card);
                }
                card.dataset.ordem = ordem;
                anterior = card;
            });

            if (window.location.hash.startsWith("#post-")) {
                const postId = window.location.hash.slice(6);

                const alvo = Array.from(
                    postsContainer.children
                ).find(
                    elemento => elemento.dataset.postId === postId
                );

                if (alvo) {
                    // tira o #post- para não reabrir a cada atualização
                    history.replaceState(history.state, "", location.pathname);
                    setTimeout(() => postsContainer.abrirCheia?.(alvo), 100);
                }
            }
        },

        error => {
            console.error(
                "Erro ao carregar publicações:",
                error
            );

            postsContainer.innerHTML = "";

            const erro = criarElemento(
                "div",
                "feed-error",
                "Não foi possível carregar as publicações."
            );

            postsContainer.appendChild(erro);
        }
    );
}
/* =========================================
CARREGAR PERFIL
========================================= */

async function carregarPerfil(user) {
    try {
        const referencia = doc(
            db,
            "users",
            user.uid
        );

        const snapshot = await getDoc(referencia);

        if (snapshot.exists()) {
            const dados = snapshot.data();

            currentProfile = {
                displayName: dados.displayName || "Usuário",
                username: dados.username || "usuario"
            };
        }

    } catch (error) {
        console.error(
            "Erro ao carregar perfil:",
            error
        );
    }
}

/* =========================================
INICIALIZAÇÃO DO MERU
========================================= */

function iniciarMeru() {
    if (!postsContainer) {
        console.error(
            'Não foi encontrado o elemento "posts".'
        );

        return;
    }

    animarEntrada();
    carregarPublicacoes();
}

/* =========================================
AUTENTICAÇÃO
========================================= */

auth.onAuthStateChanged(async user => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    currentUser = user;

    await carregarPerfil(user);

    ativarNotificacoes(user.uid);

    iniciarMeru();
});
// se o navegador bloqueou o som, o primeiro toque libera
document.addEventListener("pointerup", () => document.querySelectorAll("video[data-visivel]").forEach(v => v.muted = false), true);
