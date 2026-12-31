import { abrirFigurinhas, criarFigurinha, aplicarTema, abrirTema, abrirMidias, iniciarExtras, observarOnline, observarDigitando } from "./extras.js?v=39";
// ==========================================
// MERU CHAT — PARTE 1/8
// IMPORTS E CONFIGURAÇÃO
// ==========================================

import {
    initializeApp,
    getApps
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    limit,
    onSnapshot,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    deleteField,
    increment,
    runTransaction
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ==========================================
// FIREBASE
// ==========================================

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

// ==========================================
// ESTADO GLOBAL
// ==========================================

let currentUser = null;
let currentProfile = null;

let conversas = [];
let conversaAtual = null;
let mensagensAtuais = [];

let unsubscribeConversas = null;
let unsubscribeMensagens = null;
let unsubscribeDigitacao = null;

let chatInicializado = false;
let carregandoConversas = false;
let listenerAtivo = false;
let enviandoMensagem = false;

let mensagemRespondida = null;
let pesquisaAtual = "";

let digitandoTimeout = null;

let messagesContainer = null;
let messageInput = null;
let sendMessageButton = null;
let typingIndicator = null;

const conversasVistas = new Set();
let mensagensVistas = null;

// ==========================================
// ELEMENTOS HTML
// ==========================================

const conversationsList =
    document.getElementById("conversationsList");

const chatSearch =
    document.getElementById("chatSearch");

const chatLoading =
    document.getElementById("chatLoading");

const chatEmpty =
    document.getElementById("chatEmpty");

const chatNoResults =
    document.getElementById("chatNoResults");

const backButton =
    document.getElementById("backButton");

const createGroupButton =
    document.getElementById("createGroupButton");

// ==========================================
// FUNÇÕES BÁSICAS
// ==========================================

function criarElemento(tag, classe = "") {
    const elemento = document.createElement(tag);

    if (classe) {
        elemento.className = classe;
    }

    return elemento;
}

function escaparHTML(valor = "") {
    return String(valor).replace(/[&<>"']/g, caractere => {
        const entidades = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entidades[caractere];
    });
}

function mostrarAviso(mensagem) {
    let aviso = document.getElementById("chatToast");

    if (!aviso) {
        aviso = criarElemento("div", "chat-toast");
        aviso.id = "chatToast";
        document.body.appendChild(aviso);
    }

    aviso.textContent = mensagem;
    aviso.classList.add("visible");

    clearTimeout(aviso.timeout);

    aviso.timeout = setTimeout(() => {
        aviso.classList.remove("visible");
    }, 3000);
}

function obterTimestamp(valor) {
    if (!valor) return 0;

    if (typeof valor.toMillis === "function") {
        return valor.toMillis();
    }

    if (valor.seconds) {
        return valor.seconds * 1000;
    }

    if (typeof valor === "number") {
        return valor;
    }

    return 0;
}

function formatarHorario(valor) {
    const timestamp = obterTimestamp(valor);

    if (!timestamp) return "";

    return new Date(timestamp).toLocaleTimeString(
        "pt-BR",
        {
            hour: "2-digit",
            minute: "2-digit"
        }
    );
}

function formatarDataConversa(valor) {
    const timestamp = obterTimestamp(valor);

    if (!timestamp) return "";

    const data = new Date(timestamp);
    const hoje = new Date();

    if (data.toDateString() === hoje.toDateString()) {
        return formatarHorario(valor);
    }

    return data.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit"
    });
}

// ==========================================
// CARREGAR PERFIL
// ==========================================

async function carregarPerfilAtual(user = currentUser) {
    if (!user) {
        throw new Error("Usuário não autenticado.");
    }

    const referencia = doc(db, "users", user.uid);
    const resultado = await getDoc(referencia);

    if (!resultado.exists()) {
        throw new Error("Perfil do usuário não encontrado.");
    }

    currentProfile = {
        uid: user.uid,
        ...resultado.data()
    };

    return currentProfile;
}
// ==========================================
// MERU CHAT — PARTE 2/8
// CONVERSAS
// ==========================================

function obterNomeConversa(conversa) {
    if (conversa.type === "group") {
        return conversa.name || "Grupo";
    }

    const outraPessoa = obterOutraPessoa(conversa);

    return outraPessoa?.displayName || "Usuário";
}

function obterUsernameConversa(conversa) {
    if (conversa.type === "group") {
        return "";
    }

    const outraPessoa = obterOutraPessoa(conversa);

    return outraPessoa?.username || "";
}

function obterOutraPessoa(conversa) {
    if (!conversa?.participantsData) {
        return null;
    }

    return Object.values(conversa.participantsData).find(
        pessoa => pessoa.uid !== currentUser?.uid
    ) || null;
}

function obterUltimaMensagem(conversa) {
    const mensagem = conversa.lastMessage;

    if (!mensagem) return "Nenhuma mensagem ainda";

    if (mensagem.type === "image") {
        return "📷 Imagem";
    }

    if (mensagem.type === "group-invite") {
        return "Convite para um grupo";
    }

    return mensagem.text || "Mensagem";
}

function obterNaoLidas(conversa) {
    return Number(
        conversa.unreadCount?.[currentUser.uid] || 0
    );
}

// ==========================================
// LIMPAR LISTENERS
// ==========================================

function limparListenerConversas() {
    if (unsubscribeConversas) {
        unsubscribeConversas();
        unsubscribeConversas = null;
    }

    listenerAtivo = false;
}

function limparListenerMensagens() {
    if (unsubscribeMensagens) {
        unsubscribeMensagens();
        unsubscribeMensagens = null;
    }

    if (unsubscribeDigitacao) {
        unsubscribeDigitacao();
        unsubscribeDigitacao = null;
    }
}

// ==========================================
// AVATAR
// ==========================================

function criarAvatar(conversa) {
    const avatar = criarElemento("div", "chat-avatar");

    let foto = null;
    const outroUid = conversa.type !== "group" && conversa.participants?.find(u => u !== currentUser.uid);
    if (outroUid) avatar.dataset.foto = outroUid;

    if (conversa.type === "group") {
        foto = conversa.photoURL || null;
    } else {
        foto = obterOutraPessoa(conversa)?.photoURL || null;
    }

    if (foto) {
        const imagem = document.createElement("img");

        imagem.src = foto;
        imagem.alt = "";
        imagem.onerror = () => {
            imagem.remove();
            avatar.textContent =
                obterNomeConversa(conversa).charAt(0).toUpperCase();
        };

        avatar.appendChild(imagem);
    } else {
        avatar.textContent =
            obterNomeConversa(conversa).charAt(0).toUpperCase();
    }

    return avatar;
}

// ==========================================
// ITEM DA CONVERSA
// ==========================================

function criarItemConversa(conversa) {
    const item = criarElemento("button", "conversation-item");

    item.type = "button";

    const avatar = criarAvatar(conversa);

    const conteudo = criarElemento("div", "conversation-content");

    const topo = criarElemento("div", "conversation-top");

    const nome = criarElemento("span", "conversation-name");

    nome.textContent = obterNomeConversa(conversa);
    if (conversa.type !== "group") nome.dataset.selo = conversa.participants?.find(u => u !== currentUser.uid) || "";

    const horario = criarElemento("span", "conversation-time");

    horario.textContent = formatarDataConversa(
        conversa.updatedAt
    );

    topo.append(nome, horario);

    const inferior = criarElemento(
        "div",
        "conversation-bottom"
    );

    const ultimaMensagem = criarElemento(
        "span",
        "conversation-preview"
    );

    ultimaMensagem.textContent = obterUltimaMensagem(conversa);

    inferior.appendChild(ultimaMensagem);

    const naoLidas = obterNaoLidas(conversa);

    if (naoLidas > 0) {
        nome.classList.add("unread");
        item.classList.add("has-unread");

        const indicador = criarElemento(
            "span",
            "conversation-unread"
        );

        inferior.appendChild(indicador);
    }

    conteudo.append(topo, inferior);

    item.append(avatar, conteudo);
    iniciarExtras(getApps()[0]);
    observarDigitando(conversa.id, ultimaMensagem);
    if (conversa.type === "dm") {
        const outro = conversa.participants.find(u => u !== currentUser.uid);
        if (outro) observarOnline(avatar, outro);
    }

    item.addEventListener("click", () => {
        abrirConversa(conversa.id);
    });

    if (conversa.type === "dm") {
        configurarPressaoConversa(item, conversa);
    }

    return item;
}

// ==========================================
// RENDERIZAR CONVERSAS
// ==========================================

function renderizarConversas() {
    if (!conversationsList) return;

    conversationsList.replaceChildren();

    if (carregandoConversas) {
        if (chatLoading) {
            chatLoading.hidden = false;
            conversationsList.appendChild(chatLoading);
        }

        if (chatEmpty) chatEmpty.hidden = true;
        if (chatNoResults) chatNoResults.hidden = true;

        return;
    }

    if (chatLoading) {
        chatLoading.hidden = true;
    }

    const filtradas = conversas.filter(conversa => {
        const escondida =
            conversa.hiddenFor?.includes(currentUser.uid);

        if (escondida) return false;

        const nome = obterNomeConversa(conversa).toLowerCase();

        const username = obterUsernameConversa(
            conversa
        ).toLowerCase();

        const pesquisa = pesquisaAtual.toLowerCase();

        return nome.includes(pesquisa) ||
            username.includes(pesquisa);
    });

    if (filtradas.length === 0) {
        if (pesquisaAtual) {
            if (chatNoResults) chatNoResults.hidden = false;
            if (chatEmpty) chatEmpty.hidden = true;
        } else {
            if (chatEmpty) chatEmpty.hidden = false;
            if (chatNoResults) chatNoResults.hidden = true;
        }

        return;
    }

    if (chatEmpty) chatEmpty.hidden = true;
    if (chatNoResults) chatNoResults.hidden = true;

    filtradas.forEach(conversa => {
        const item = criarItemConversa(conversa);

        if (!conversasVistas.has(conversa.id)) {
            item.classList.add("nova");
            item.style.animationDelay =
                Math.min(conversationsList.childElementCount, 8) * 45 + "ms";
            conversasVistas.add(conversa.id);
        }

        conversationsList.appendChild(item);
    });
}

// ==========================================
// PESQUISA
// ==========================================

chatSearch?.addEventListener("input", evento => {
    pesquisaAtual = evento.target.value.trim();

    renderizarConversas();
});

// ==========================================
// CARREGAR CONVERSAS DO FIRESTORE
// ==========================================

async function carregarConversas() {
    if (!currentUser) return;

    limparListenerConversas();

    carregandoConversas = true;
    conversas = [];

    renderizarConversas();

    try {
        const referencia = collection(db, "conversations");

        const consulta = query(
            referencia,
            where(
                "participants",
                "array-contains",
                currentUser.uid
            )
        );

        unsubscribeConversas = onSnapshot(
            consulta,

            snapshot => {
                listenerAtivo = true;
                carregandoConversas = false;

                conversas = snapshot.docs
                    .map(documento => ({
                        id: documento.id,
                        ...documento.data()
                    }))
                    .sort((a, b) => {
                        return obterTimestamp(b.updatedAt) -
                            obterTimestamp(a.updatedAt);
                    });

                renderizarConversas();
            },

            error => {
                console.error(
                    "Erro ao carregar conversas:",
                    error.code,
                    error.message
                );

                listenerAtivo = false;
                carregandoConversas = false;
                conversas = [];

                renderizarConversas();

                mostrarAviso(
                    "Erro ao carregar: " +
                    (error.code || error.message)
                );
            }
        );

    } catch (error) {
        console.error("Erro ao iniciar conversas:", error);

        carregandoConversas = false;
        conversas = [];

        renderizarConversas();

        mostrarAviso(
            "Erro: " + (error.code || error.message)
        );
    }
}
// ==========================================
// MERU CHAT — PARTE 3/8
// TELA DE CONVERSA
// ==========================================

function voltarParaConversas() {
    limparListenerMensagens();

    conversaAtual = null;
    mensagensAtuais = [];
    mensagemRespondida = null;

    const tela = document.getElementById("chatScreen");

    if (tela) {
        tela.remove();
    }

    const pagina = document.querySelector(".chat-page");

    if (pagina) {
        pagina.style.display = "";
    }
}

function animarEntrada(elemento) {
    elemento.classList.add("chat-enter");

    requestAnimationFrame(() => {
        elemento.classList.add("chat-enter-active");
    });
}

// ==========================================
// ABRIR CONVERSA
// ==========================================

async function abrirConversa(id) {
    try {
        const referencia = doc(db, "conversations", id);
        const resultado = await getDoc(referencia);

        if (!resultado.exists()) {
            mostrarAviso("Conversa não encontrada.");
            return;
        }

        const conversa = {
            id: resultado.id,
            ...resultado.data()
        };

        if (!conversa.participants?.includes(currentUser.uid)) {
            mostrarAviso("Você não participa desta conversa.");
            return;
        }

        if (conversa.blockedUsers?.includes(currentUser.uid)) {
            mostrarAviso("Esta conversa está bloqueada.");
            return;
        }

        // Conversa excluída da lista volta ao ser aberta
        if (conversa.hiddenFor?.includes(currentUser.uid)) {
            await updateDoc(referencia, { hiddenFor: arrayRemove(currentUser.uid) });
            conversa.hiddenFor = conversa.hiddenFor.filter(u => u !== currentUser.uid);
        }

        conversaAtual = conversa;

        mostrarTelaConversa(conversa);

        carregarMensagens(id);
        observarDigitacao(id);

    } catch (error) {
        console.error("Erro ao abrir conversa:", error);
        mostrarAviso("Não foi possível abrir a conversa.");
    }
}

// ==========================================
// CRIAR TELA
// ==========================================

function mostrarTelaConversa(conversa) {
    voltarParaConversas();

    conversaAtual = conversa;

    const pagina = document.querySelector(".chat-page");

    if (pagina) {
        pagina.style.display = "none";
    }

    const tela = criarElemento("div", "chat-screen");
    tela.id = "chatScreen";

    const cabecalho = criarElemento("header", "chat-screen-header");

    const voltar = criarElemento("button", "chat-back-button");
    voltar.type = "button";
    voltar.textContent = "‹";
    voltar.addEventListener("click", voltarParaConversas);

    const avatar = criarAvatar(conversa);

    const informacoes = criarElemento("div", "chat-header-info");

    const nome = criarElemento("h2");
    nome.textContent = obterNomeConversa(conversa);

    if (conversa.type !== "group") nome.dataset.selo = conversa.participants?.find(u => u !== currentUser.uid) || "";

    const status = criarElemento("span");
    status.className = "chat-user-status";
    status.textContent = conversa.type === "group"
        ? `${conversa.participants?.length || 0} participantes`
        : "Conversa";

    informacoes.append(nome, status);

    const opcoes = criarElemento("button", "chat-options-button");
    opcoes.type = "button";
    opcoes.textContent = "⋮";

    opcoes.addEventListener("click", event => {
        event.stopPropagation();
        if (conversaAtual?.type === "group") {
            abrirMenuGrupo();
        } else if (conversaAtual) {
            abrirMenuConversa(conversaAtual, true);
        }
    });

    cabecalho.append(voltar, avatar, informacoes, opcoes);
    iniciarExtras(getApps()[0]);
    if (conversa.type === "dm") {
        const outro = conversa.participants.find(u => u !== currentUser.uid);
        if (outro) observarOnline(avatar, outro);
    }

    iniciarExtras(getApps()[0]);
    aplicarTema(conversa.id);
    for (const alvo of [avatar, informacoes]) {
        alvo.addEventListener("click", () =>
            abrirMidias(conversa, currentUser.uid, obterNomeConversa(conversa)));
    }

    const mensagens = criarElemento("main", "chat-messages");
    mensagens.id = "chatMessages";

    const digitacao = criarElemento("div", "typing-indicator");
    digitacao.id = "typingIndicator";
    digitacao.hidden = true;

    digitacao.innerHTML = '<span class="typing-dots" aria-label="Digitando"><i></i><i></i><i></i></span>';

    const area = criarElemento("footer", "chat-input-area");

    const botaoAnexo = criarElemento("button", "chat-attach-button");
    botaoAnexo.type = "button";
    botaoAnexo.textContent = "+";

    botaoAnexo.addEventListener("click", abrirMenuAnexos);

    const input = document.createElement("textarea");
    input.className = "chat-message-input";
    input.id = "messageInput";
    input.placeholder = "Escreva uma mensagem...";
    input.rows = 1;

    const enviar = criarElemento("button", "chat-send-button");
    enviar.type = "button";
    enviar.textContent = "➤";
    enviar.id = "sendMessageButton";

    enviar.addEventListener("click", enviarMensagem);

    input.addEventListener("input", () => {
        ajustarAlturaInput();
        atualizarDigitacao();
    });

    input.addEventListener("keydown", evento => {
        if (
            evento.key === "Enter" &&
            !evento.shiftKey
        ) {
            evento.preventDefault();
            enviarMensagem();
        }
    });

    configurarAudio(enviar, input, botaoAnexo);

    const botaoFigura = criarElemento("button", "chat-attach-button");
    botaoFigura.type = "button";
    botaoFigura.innerHTML = icone("figura");
    botaoFigura.addEventListener("click", () => {
        const conversa = conversaAtual;
        abrirFigurinhas(f => enviarFigurinha(f, conversa));
    });

    area.append(botaoAnexo, botaoFigura, input, enviar);

    tela.append(cabecalho, mensagens, digitacao, area);

    document.body.appendChild(tela);

    animarEntrada(tela);

    messagesContainer = mensagens;
    queueMicrotask(() => botaoRecentes(mensagens));
    messageInput = input;
    sendMessageButton = enviar;
    typingIndicator = digitacao;

    input.focus();
}

// ==========================================
// INPUT
// ==========================================

function ajustarAlturaInput() {
    if (!messageInput) return;

    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 120) + "px";
}

// ==========================================
// RESPOSTA A MENSAGENS
// ==========================================

function cancelarResposta() {
    mensagemRespondida = null;

    document.getElementById("replyPreview")?.remove();
}

function responderMensagem(mensagem) {
    mensagemRespondida = mensagem;

    let preview = document.getElementById("replyPreview");

    if (!preview) {
        preview = criarElemento("div", "reply-preview");
        preview.id = "replyPreview";

        const tela = document.getElementById("chatScreen");

        const area = tela?.querySelector(".chat-input-area");

        if (area) {
            area.before(preview);
        }
    }

    preview.replaceChildren();

    const texto = criarElemento("span");

    texto.textContent =
        "Respondendo: " +
        (mensagem.text || "Mensagem");

    const fechar = criarElemento("button");

    fechar.type = "button";
    fechar.textContent = "×";
    fechar.addEventListener("click", cancelarResposta);

    preview.append(texto, fechar);

    messageInput?.focus();
}

// ==========================================
// CARREGAR MENSAGENS
// ==========================================

function carregarMensagens(conversaId) {
    limparListenerMensagens();

    mensagensAtuais = [];
    mensagensVistas = null;

    const referencia = collection(
        db,
        "conversations",
        conversaId,
        "messages"
    );

    const consulta = query(
        referencia,
        orderBy("createdAt", "asc")
    );

    unsubscribeMensagens = onSnapshot(
        consulta,

        snapshot => {
            mensagensAtuais = snapshot.docs.map(documento => ({
                id: documento.id,
                ...documento.data()
            }));

            renderizarMensagens();

            marcarMensagensComoLidas();
        },

        error => {
            console.error("Erro nas mensagens:", error);

            mostrarAviso(
                "Erro nas mensagens: " +
                (error.code || error.message)
            );
        }
    );
}

// ==========================================
// VISUALIZADOR DE IMAGENS DAS DMs
// ==========================================
let visualizadorImagem = null;

function criarVisualizadorImagem() {
    if (visualizadorImagem) return visualizadorImagem;

    const overlay = document.createElement("div");
    overlay.className = "meru-image-viewer";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Imagem em tela cheia");

    const imagem = document.createElement("img");
    imagem.className = "meru-image-viewer-photo";
    imagem.alt = "Imagem enviada na conversa";

    const acoes = document.createElement("div");
    acoes.className = "meru-image-viewer-actions";

    const baixar = document.createElement("button");
    baixar.type = "button";
    baixar.className = "meru-image-viewer-button";
    baixar.setAttribute("aria-label", "Baixar imagem");
    baixar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 17v3h14v-3"/></svg><span>Baixar</span>';

    const fechar = document.createElement("button");
    fechar.type = "button";
    fechar.className = "meru-image-viewer-button meru-image-viewer-close";
    fechar.setAttribute("aria-label", "Fechar imagem");
    fechar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';

    acoes.append(baixar, fechar);
    overlay.append(imagem, acoes);
    document.body.appendChild(overlay);

    const fecharViewer = () => {
        overlay.classList.remove("aberto");
        document.body.classList.remove("meru-image-viewer-open");
        setTimeout(() => { if (!overlay.classList.contains("aberto")) imagem.removeAttribute("src"); }, 180);
    };

    fechar.addEventListener("click", fecharViewer);
    overlay.addEventListener("click", evento => {
        if (evento.target === overlay) fecharViewer();
    });
    baixar.addEventListener("click", async () => {
        const url = imagem.src;
        if (!url) return;
        const nome = `meru-imagem-${Date.now()}.jpg`;
        baixar.disabled = true;
        try {
            const resposta = await fetch(url);
            if (!resposta.ok) throw new Error("Não foi possível baixar a imagem");
            const blob = await resposta.blob();
            const temporaria = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = temporaria;
            link.download = nome;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(temporaria), 1500);
        } catch (erro) {
            // Fallback para URLs que não permitem fetch por CORS.
            const link = document.createElement("a");
            link.href = url;
            link.target = "_blank";
            link.rel = "noopener";
            link.download = nome;
            link.click();
        } finally {
            baixar.disabled = false;
        }
    });

    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape" && overlay.classList.contains("aberto")) fecharViewer();
    });

    visualizadorImagem = { overlay, imagem };
    return visualizadorImagem;
}

function abrirImagemEmTelaCheia(url) {
    if (!url) return;
    const viewer = criarVisualizadorImagem();
    viewer.imagem.src = url;
    viewer.overlay.classList.add("aberto");
    document.body.classList.add("meru-image-viewer-open");
}

// RENDERIZAR MENSAGENS
// ==========================================

function renderizarMensagens() {
    if (!messagesContainer) return;

    const noFim = messagesContainer.scrollHeight -
        messagesContainer.scrollTop -
        messagesContainer.clientHeight < 80;
    const posicao = messagesContainer.scrollTop;
    const primeiraVez = !mensagensVistas;
    let chegouNova = false;
    mensagensVistas = mensagensVistas || new Set();

    messagesContainer.replaceChildren();

    mensagensAtuais.forEach(mensagem => {
        const propria =
            mensagem.senderId === currentUser.uid;

        const linha = criarElemento(
            "div",
            propria ? "message-row own-message" : "message-row"
        );

        const bolha = criarElemento("div", "message-bubble");

        if (mensagem.sticker) {
            bolha.appendChild(criarFigurinha(mensagem.imageURL, mensagem.creatorId));

        } else if (mensagem.type === "image") {
            const imagem = document.createElement("img");

            imagem.src = mensagem.imageURL || "";
            imagem.alt = "Imagem enviada";
            imagem.className = "message-image";
            imagem.loading = "lazy";
            imagem.decoding = "async";
            imagem.tabIndex = 0;
            imagem.setAttribute("role", "button");
            imagem.setAttribute("aria-label", "Abrir imagem em tela cheia");
            imagem.addEventListener("click", () => abrirImagemEmTelaCheia(imagem.src));
            imagem.addEventListener("keydown", evento => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    abrirImagemEmTelaCheia(imagem.src);
                }
            });

            bolha.appendChild(imagem);

        } else if (mensagem.type === "audio") {
            const player = criarElemento("div", "meru-audio-player");
            const audio = document.createElement("audio");
            audio.preload = "metadata";
            audio.src = mensagem.audioURL || "";
            audio.setAttribute("aria-label", "Áudio recebido");

            const play = criarElemento("button", "audio-play");
            play.type = "button";
            play.setAttribute("aria-label", "Reproduzir áudio");
            play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

            const trilha = criarElemento("div", "audio-track");
            const onda = criarElemento("div", "audio-wave");
            onda.innerHTML = Array.from({length: 28}, () => '<i></i>').join("");
            const progresso = criarElemento("span", "audio-progress");
            trilha.append(onda, progresso);

            const duracao = criarElemento("span", "audio-duration");
            duracao.textContent = "0:00";
            play.addEventListener("click", async () => {
                if (audio.paused) {
                    document.querySelectorAll(".meru-audio-player audio").forEach(a => { if (a !== audio) a.pause(); });
                    try { await audio.play(); } catch {}
                } else audio.pause();
            });
            audio.addEventListener("play", () => { play.classList.add("playing"); play.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM15 5h4v14h-4z"/></svg>'; });
            audio.addEventListener("pause", () => { play.classList.remove("playing"); play.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; });
            audio.addEventListener("loadedmetadata", () => { duracao.textContent = formatarDuracaoAudio(audio.duration); });
            audio.addEventListener("timeupdate", () => {
                const pct = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
                progresso.style.width = pct + "%";
                duracao.textContent = formatarDuracaoAudio(audio.currentTime);
            });
            audio.addEventListener("ended", () => { progresso.style.width = "0%"; duracao.textContent = formatarDuracaoAudio(audio.duration); });
            trilha.addEventListener("click", e => {
                if (audio.duration) audio.currentTime = Math.max(0, Math.min(1, (e.clientX - trilha.getBoundingClientRect().left) / trilha.clientWidth)) * audio.duration;
            });
            player.append(audio, play, trilha, duracao);
            bolha.appendChild(player);

        } else if (mensagem.type === "group-invite") {
            const convite = criarElemento("div", "group-invite-message");

            convite.textContent =
                mensagem.text || "Convite para um grupo";

            bolha.appendChild(convite);

            if (mensagem.groupId) {
                const entrar = criarElemento("button", "group-invite-button");
                entrar.type = "button";
                entrar.textContent = conversas.some(c => c.id === mensagem.groupId)
                    ? "Abrir grupo"
                    : "Entrar no grupo";

                // não abre o menu da mensagem ao tocar no botão
                entrar.addEventListener("touchstart", e => e.stopPropagation(), { passive: true });
                entrar.addEventListener("click", () => entrarNoGrupo(mensagem.groupId, entrar));

                bolha.appendChild(entrar);
            }

        } else {
            const texto = criarElemento("p", "message-text");

            texto.textContent = mensagem.text || "";

            bolha.appendChild(texto);
        }

        const horario = criarElemento("span", "message-time");

        horario.textContent = formatarHorario(
            mensagem.createdAt
        );

        bolha.appendChild(horario);

        if (mensagem.edited) {
            const editada = criarElemento("span", "message-edited");

            editada.textContent = "Editada";

            bolha.appendChild(editada);
        }

        if (propria && mensagem.readBy?.length > 1) {
            const lida = criarElemento("span", "message-read");

            lida.textContent = "●";

            bolha.appendChild(lida);
        }

        if (!mensagensVistas.has(mensagem.id)) {
            mensagensVistas.add(mensagem.id);
            chegouNova = true;
            if (!primeiraVez) linha.classList.add("nova");
        }

        adicionarReacoes(bolha, mensagem);

        // Só em grupo: foto e nome de quem enviou
        if (conversaAtual?.type === "group" && !propria) {
            const autor = conversaAtual.participantsData?.[mensagem.senderId] || {};
            const nomeAutor = autor.displayName || autor.username || "Usuário";

            const foto = criarElemento("span", "message-author-photo");
            foto.textContent = nomeAutor.charAt(0).toUpperCase();
            foto.dataset.foto = mensagem.senderId;

            if (autor.photoURL) {
                const img = document.createElement("img");
                img.src = autor.photoURL;
                img.alt = "";
                foto.replaceChildren(img);
            }

            const rotulo = criarElemento("strong", "message-author-name");
            rotulo.textContent = nomeAutor;
            rotulo.dataset.selo = mensagem.senderId;

            bolha.prepend(rotulo);
            linha.appendChild(foto);
        }

        if (mensagem.sticker) bolha.classList.add("so-figurinha");
        if (mensagem.postId) {
            // vai o próprio post, solto; só a mensagem escrita ganha balão
            bolha.classList.add("so-figurinha");
            const escrito = bolha.querySelector(".message-text");
            if (escrito) {
                if (mensagem.text === "Publicação") escrito.hidden = true;
                else escrito.style.cssText = "display:table;padding:8px 13px;border-radius:18px;background:#8b5cf6;color:#fff;margin:0";
            }
            bolha.prepend(cartaoDoPost(mensagem));
        }
        if (mensagem.replyTo) {
            const citacao = criarElemento("div", "citacao");
            const autor = document.createElement("b");
            autor.textContent = mensagem.replyTo.senderName || "Usuário";
            citacao.append(autor, mensagem.replyTo.text || "Mídia");
            bolha.prepend(citacao);
        }
        arrastarParaResponder(linha, mensagem);
        linha.appendChild(bolha);

        linha.addEventListener("contextmenu", evento => {
            evento.preventDefault();
            abrirMenuMensagem(mensagem);
        });

        let pressionando = false;
        let temporizador = null;

        linha.addEventListener("touchstart", () => {
            pressionando = true;

            temporizador = setTimeout(() => {
                if (pressionando) {
                    abrirMenuMensagem(mensagem);
                }
            }, 550);
        });

        linha.addEventListener("touchend", () => {
            pressionando = false;
            clearTimeout(temporizador);
        });

        linha.addEventListener("touchmove", () => {
            pressionando = false;
            clearTimeout(temporizador);
        }, { passive: true });

        messagesContainer.appendChild(linha);
    });

    messagesContainer.scrollTop =
        primeiraVez || chegouNova || noFim
            ? messagesContainer.scrollHeight
            : posicao;
}
// ==========================================
// MERU CHAT — PARTE 4/8
// ENVIO E GERENCIAMENTO DE MENSAGENS
// ==========================================

// ==========================================
// ENVIAR MENSAGEM
// ==========================================

// Avisa os outros participantes (quem silenciou o grupo fica de fora)
async function notificarConversa(conversaId, previa) {
    try {
        const dados = (await getDoc(doc(db, "conversations", conversaId))).data();
        if (!dados) return;

        const destinos = (dados.participants || []).filter(uid =>
            uid !== currentUser.uid &&
            !dados.mutedBy?.includes(uid) &&
            !dados.blockedUsers?.includes(uid)
        );

        const grupo = dados.type === "group";
        const nome = currentProfile?.displayName || "Usuário";

        await avisarMensagem({
            destinos,
            foto: currentProfile?.photoURL,
            nome: grupo ? `${nome} • ${dados.name || dados.groupName || "Grupo"}` : nome,
            previa,
            pagina: grupo
                ? `chat.html?grupo=${conversaId}`
                : `chat.html?uid=${currentUser.uid}`
        });
    } catch (error) {
        console.error("Erro ao notificar mensagem:", error);
    }
}

async function enviarMensagem() {
    if (!currentUser || !conversaAtual || enviandoMensagem) {
        return;
    }

    const texto = messageInput?.value.trim();

    if (!texto) return;

    enviandoMensagem = true;

    if (sendMessageButton) {
        sendMessageButton.disabled = true;
    }

    const replyTo = mensagemRespondida
        ? {
            id: mensagemRespondida.id,
            text: mensagemRespondida.text || "",
            senderId: mensagemRespondida.senderId,
            senderName: mensagemRespondida.senderName || "Usuário"
        }
        : null;

    try {
        const conversaId = conversaAtual.id;

        const mensagem = {
            senderId: currentUser.uid,
            senderName: currentProfile?.displayName || "Usuário",
            senderUsername: currentProfile?.username || "",
            text: texto,
            type: "text",
            createdAt: serverTimestamp(),
            readBy: [currentUser.uid],
            edited: false,
            replyTo
        };

        const mensagemRef = await addDoc(
            collection(db, "conversations", conversaId, "messages"),
            mensagem
        );

        const atualizacoes = {
            lastMessage: {
                text: texto,
                senderId: currentUser.uid,
                type: "text",
                createdAt: serverTimestamp()
            },
            updatedAt: serverTimestamp(),
            [`unreadCount.${currentUser.uid}`]: 0,
            hiddenFor: []
        };

        for (const uid of conversaAtual?.participants || []) {
            if (uid !== currentUser.uid) {
                atualizacoes[`unreadCount.${uid}`] = increment(1);
            }
        }

        await updateDoc(
            doc(db, "conversations", conversaId),
            atualizacoes
        );

        notificarConversa(conversaId, texto);

        messageInput.value = "";
        if (sendMessageButton) sendMessageButton.innerHTML = icone("mic");
        ajustarAlturaInput();
        cancelarResposta();

        await marcarMensagensComoLidas();

    } catch (error) {
        console.error("Erro ao enviar mensagem:", error);
        mostrarAviso("Não foi possível enviar a mensagem.");
    } finally {
        enviandoMensagem = false;

        if (sendMessageButton) {
            sendMessageButton.disabled = false;
        }
    }
}

// ==========================================
// MARCAR MENSAGENS COMO LIDAS
// ==========================================

async function marcarMensagensComoLidas() {
    if (!currentUser || !conversaAtual) return;

    const pendentes = mensagensAtuais.filter(mensagem =>
        mensagem.senderId !== currentUser.uid &&
        !mensagem.readBy?.includes(currentUser.uid)
    );

    try {
        for (const mensagem of pendentes) {
            await updateDoc(
                doc(
                    db,
                    "conversations",
                    conversaAtual.id,
                    "messages",
                    mensagem.id
                ),
                {
                    readBy: arrayUnion(currentUser.uid)
                }
            );
        }

        await updateDoc(
            doc(db, "conversations", conversaAtual.id),
            {
                [`unreadCount.${currentUser.uid}`]: 0
            }
        );

    } catch (error) {
        console.error("Erro ao marcar mensagens como lidas:", error);
    }
}

// ==========================================
// INDICADOR DE DIGITAÇÃO
// ==========================================

async function atualizarDigitacao() {
    if (!currentUser || !conversaAtual) return;

    const referencia = doc(
        db,
        "conversations",
        conversaAtual.id,
        "typing",
        currentUser.uid
    );

    try {
        if (messageInput && !messageInput.value.trim()) {
            await deleteDoc(referencia);
            return;
        }
        await setDoc(referencia, {
            uid: currentUser.uid,
            displayName: currentProfile?.displayName || "Usuário",
            updatedAt: serverTimestamp()
        });

        clearTimeout(digitandoTimeout);

        digitandoTimeout = setTimeout(async () => {
            try {
                await deleteDoc(referencia);
            } catch (error) {
                console.error("Erro ao limpar digitação:", error);
            }
        }, 3000);

    } catch (error) {
        console.error("Erro ao atualizar digitação:", error);
    }
}

function observarDigitacao(conversaId) {
    if (unsubscribeDigitacao) {
        unsubscribeDigitacao();
        unsubscribeDigitacao = null;
    }

    const referencia = collection(
        db,
        "conversations",
        conversaId,
        "typing"
    );
    let sumirDigitando;
    let primeira = true;
    if (typingIndicator) typingIndicator.hidden = true;

    unsubscribeDigitacao = onSnapshot(
        referencia,
        snapshot => {
            // a primeira leitura pode trazer registros velhos: ignora
            if (primeira) {
                primeira = false;
                return;
            }
            if (!typingIndicator) return;
            snapshot.docChanges().forEach(mudanca => {
                if (mudanca.doc.id === currentUser.uid) return;
                clearTimeout(sumirDigitando);
                typingIndicator.hidden = mudanca.type === "removed";
                if (mudanca.type === "removed") return;
                typingIndicator.textContent = mudanca.doc.data().displayName + " está digitando...";
                sumirDigitando = setTimeout(() => { typingIndicator.hidden = true; }, 4000);
            });
        },
        error => {
            console.error("Erro no indicador de digitação:", error);
        }
    );
}

// ==========================================
// EDITAR MENSAGEM
// ==========================================

async function editarMensagem(mensagem) {
    if (mensagem.senderId !== currentUser.uid) {
        return;
    }

    const novoTexto = await dialogo({
        titulo: "Editar mensagem",
        valor: mensagem.text || "",
        botao: "Salvar"
    });

    if (novoTexto === null) return;

    const texto = novoTexto.trim();

    if (!texto || texto === mensagem.text) return;

    try {
        await updateDoc(
            doc(
                db,
                "conversations",
                conversaAtual.id,
                "messages",
                mensagem.id
            ),
            {
                text: texto,
                edited: true,
                editedAt: serverTimestamp()
            }
        );

        mostrarAviso("Mensagem editada.");

    } catch (error) {
        console.error("Erro ao editar mensagem:", error);
        mostrarAviso("Não foi possível editar.");
    }
}

// ==========================================
// EXCLUIR MENSAGEM
// ==========================================

async function excluirMensagem(mensagem) {
    if (mensagem.senderId !== currentUser.uid) {
        return;
    }

    const confirmar = await dialogo({
        titulo: "Deseja excluir esta mensagem?",
        botao: "Excluir",
        perigo: true
    });

    if (!confirmar) return;

    try {
        await deleteDoc(
            doc(
                db,
                "conversations",
                conversaAtual.id,
                "messages",
                mensagem.id
            )
        );

        mostrarAviso("Mensagem excluída.");

    } catch (error) {
        console.error("Erro ao excluir mensagem:", error);
        mostrarAviso("Não foi possível excluir.");
    }
}
// ==========================================
// MERU CHAT — PARTE 5/8
// ANEXOS E IMAGENS
// ==========================================

let seletorImagem = null;

// ==========================================
// MENU DE ANEXOS
// ==========================================

function abrirMenuAnexos() {
    const menuAntigo = document.getElementById("attachmentMenu");
    if (menuAntigo) {
        menuAntigo.remove();
        return;
    }

    const menu = criarElemento("div", "attachment-menu");
    menu.id = "attachmentMenu";

    const botaoImagem = criarElemento("button", "attachment-option");
    botaoImagem.type = "button";
    botaoImagem.textContent = "Imagens";
    botaoImagem.addEventListener("click", () => {
        menu.remove();
        selecionarImagem();
    });

    const botaoGrupo = criarElemento("button", "attachment-option");
    botaoGrupo.type = "button";
    botaoGrupo.textContent = "Grupos";
    botaoGrupo.addEventListener("click", () => {
        menu.remove();
        abrirListaGrupos();
    });

    menu.append(botaoImagem, botaoGrupo);
    document.body.appendChild(menu);

    const botaoMais = document.querySelector(
        "#chatPlusButton, #attachmentButton, .chat-plus, [data-chat-attachments]"
    );

    if (botaoMais) {
        const rect = botaoMais.getBoundingClientRect();

        menu.style.position = "fixed";
        menu.style.left = `${rect.left}px`;
        menu.style.bottom = `${window.innerHeight - rect.top + 8}px`;
    }
}

// Detecta o botão + da tela de conversa.
document.addEventListener("click", event => {
    const botao = event.target.closest(
        "#chatPlusButton, #attachmentButton, .chat-plus, [data-chat-attachments]"
    );

    if (botao) {
        event.preventDefault();
        abrirMenuAnexos();
    }
});

// ==========================================
// SELECIONAR IMAGEM
// ==========================================

function selecionarImagem() {
    if (!seletorImagem) {
        seletorImagem = document.createElement("input");
        seletorImagem.type = "file";
        seletorImagem.accept = "image/*";
        seletorImagem.hidden = true;

        seletorImagem.addEventListener("change", async () => {
            const arquivo = seletorImagem.files?.[0];

            if (arquivo) {
                await enviarImagem(arquivo);
            }

            seletorImagem.value = "";
        });

        document.body.appendChild(seletorImagem);
    }

    seletorImagem.click();
}

// ==========================================
// ENVIAR IMAGEM PELO CLOUDINARY
// ==========================================

async function enviarImagem(arquivo) {
    if (!currentUser || !conversaAtual || enviandoMensagem) {
        return;
    }

    if (!arquivo.type.startsWith("image/")) {
        mostrarAviso("Selecione uma imagem válida.");
        return;
    }

    if (arquivo.size > 10 * 1024 * 1024) {
        mostrarAviso("A imagem deve ter no máximo 10 MB.");
        return;
    }

    enviandoMensagem = true;

    if (sendMessageButton) {
        sendMessageButton.disabled = true;
    }

    mostrarAviso("Enviando imagem...");

    try {
        const dados = new FormData();

        dados.append("file", arquivo);
        dados.append("upload_preset", "merusocial");
        dados.append("folder", "meru");

        const resposta = await fetch(
            "https://api.cloudinary.com/v1_1/jvyomask/image/upload",
            {
                method: "POST",
                body: dados
            }
        );

        const resultado = await resposta.json();

        if (!resposta.ok || !resultado.secure_url) {
            throw new Error(
                resultado.error?.message || "Falha no upload."
            );
        }

        const conversaId = conversaAtual.id;

        await addDoc(
            collection(db, "conversations", conversaId, "messages"),
            {
                senderId: currentUser.uid,
                senderName: currentProfile?.displayName || "Usuário",
                senderUsername: currentProfile?.username || "",
                text: "Imagem",
                type: "image",
                imageURL: resultado.secure_url,
                createdAt: serverTimestamp(),
                readBy: [currentUser.uid],
                edited: false
            }
        );

        const atualizacoes = {
            lastMessage: {
                text: "Imagem",
                senderId: currentUser.uid,
                type: "image",
                createdAt: serverTimestamp()
            },
            updatedAt: serverTimestamp(),
            [`unreadCount.${currentUser.uid}`]: 0,
            hiddenFor: []
        };

        for (const uid of conversaAtual.participants || []) {
            if (uid !== currentUser.uid) {
                atualizacoes[`unreadCount.${uid}`] = increment(1);
            }
        }

        await updateDoc(
            doc(db, "conversations", conversaId),
            atualizacoes
        );

        notificarConversa(conversaId, "📷 Imagem");

        mostrarAviso("Imagem enviada.");

    } catch (error) {
        console.error("Erro ao enviar imagem:", error);
        mostrarAviso("Não foi possível enviar a imagem.");
    } finally {
        enviandoMensagem = false;

        if (sendMessageButton) {
            sendMessageButton.disabled = false;
        }
    }
}

// ==========================================
// LISTAR GRUPOS PARA CONVITE
// ==========================================

async function abrirListaGrupos() {
    if (!currentUser || !conversaAtual) return;

    const modalAntigo = document.getElementById("groupInviteModal");
    if (modalAntigo) modalAntigo.remove();

    const modal = criarElemento("div", "chat-modal-overlay");
    modal.id = "groupInviteModal";

    const caixa = criarElemento("div", "chat-modal");
    const titulo = criarElemento("h2");
    titulo.textContent = "Enviar convite de grupo";

    const fechar = criarElemento("button", "chat-modal-close");
    fechar.type = "button";
    fechar.textContent = "×";
    fechar.addEventListener("click", () => modal.remove());

    const lista = criarElemento("div", "chat-modal-list");
    lista.textContent = "Carregando grupos...";

    const cabecalho = criarElemento("div", "chat-modal-header");
    cabecalho.append(titulo, fechar);

    caixa.append(cabecalho, lista);
    modal.appendChild(caixa);
    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });

    try {
        const resultado = await getDocs(
            query(
                collection(db, "conversations"),
                where("participants", "array-contains", currentUser.uid)
            )
        );

        const grupos = resultado.docs
            .map(documento => ({
                id: documento.id,
                ...documento.data()
            }))
            .filter(grupo =>
                grupo.type === "group" &&
                grupo.id !== conversaAtual.id &&
                !grupo.hiddenFor?.includes(currentUser.uid)
            );

        lista.replaceChildren();

        if (grupos.length === 0) {
            lista.textContent = "Você ainda não participa de grupos.";
            return;
        }

        grupos.forEach(grupo => {
            const item = criarElemento("button", "chat-modal-item");
            item.type = "button";
            item.textContent = obterNomeConversa(grupo);

            item.addEventListener("click", async () => {
                await enviarConviteGrupo(grupo);
                modal.remove();
            });

            lista.appendChild(item);
        });

    } catch (error) {
        console.error("Erro ao carregar grupos:", error);
        lista.textContent = "Não foi possível carregar os grupos.";
    }
}

// ==========================================
// ENVIAR CONVITE DE GRUPO
// ==========================================

async function enviarConviteGrupo(grupo) {
    if (!currentUser || !conversaAtual || !grupo) return;

    try {
        const nomeGrupo = obterNomeConversa(grupo);

        await addDoc(
            collection(
                db,
                "conversations",
                conversaAtual.id,
                "messages"
            ),
            {
                senderId: currentUser.uid,
                senderName: currentProfile?.displayName || "Usuário",
                senderUsername: currentProfile?.username || "",
                text: `Convite para o grupo ${nomeGrupo}`,
                type: "group-invite",
                groupId: grupo.id,
                groupName: nomeGrupo,
                createdAt: serverTimestamp(),
                readBy: [currentUser.uid],
                edited: false
            }
        );

        const atualizacoes = {
            lastMessage: {
                text: `Convite para o grupo ${nomeGrupo}`,
                senderId: currentUser.uid,
                type: "group-invite",
                createdAt: serverTimestamp()
            },
            updatedAt: serverTimestamp(),
            [`unreadCount.${currentUser.uid}`]: 0,
            hiddenFor: []
        };

        for (const uid of conversaAtual.participants || []) {
            if (uid !== currentUser.uid) {
                atualizacoes[`unreadCount.${uid}`] = increment(1);
            }
        }

        await updateDoc(
            doc(db, "conversations", conversaAtual.id),
            atualizacoes
        );

        notificarConversa(conversaAtual.id, `Convite para o grupo ${nomeGrupo}`);

        mostrarAviso("Convite enviado.");

    } catch (error) {
        console.error("Erro ao enviar convite:", error);
        mostrarAviso("Não foi possível enviar o convite.");
    }
}
// ==========================================
// MERU CHAT — PARTE 6/8
// CONVERSAS PRIVADAS E GRUPOS
// ==========================================

// ==========================================
// OBTER PERFIL PÚBLICO DE UM USUÁRIO
// ==========================================

async function buscarUsuarioPublico(uid) {
    if (!uid) return null;

    const referencia = doc(db, "publicUsers", uid);
    const resultado = await getDoc(referencia);

    if (!resultado.exists()) {
        return null;
    }

    return {
        uid,
        ...resultado.data()
    };
}

// ==========================================
// ABRIR OU CRIAR CONVERSA PRIVADA
// ==========================================

async function abrirOuCriarDM(uid) {
    if (!currentUser || !uid) return;

    if (uid === currentUser.uid) {
        mostrarAviso("Você não pode conversar consigo mesmo.");
        return;
    }

    try {
        const outroUsuario = await buscarUsuarioPublico(uid);

        if (!outroUsuario) {
            mostrarAviso("Usuário não encontrado.");
            return;
        }

        const participantes = [
            currentUser.uid,
            outroUsuario.uid
        ].sort();

        // O mesmo par de usuários sempre terá o mesmo ID.
        const conversaId = `dm_${participantes.join("_")}`;

        const referencia = doc(
            db,
            "conversations",
            conversaId
        );

        await runTransaction(db, async transaction => {
            const resultado = await transaction.get(referencia);

            if (resultado.exists()) {
                return;
            }

            const perfilAtual = {
                uid: currentUser.uid,
                displayName: currentProfile.displayName || "Usuário",
                username: currentProfile.username || "",
                photoURL: currentProfile.photoURL || null
            };

            const perfilOutro = {
                uid: outroUsuario.uid,
                displayName: outroUsuario.displayName || "Usuário",
                username: outroUsuario.username || "",
                photoURL: outroUsuario.photoURL || null
            };

            transaction.set(referencia, {
                type: "dm",
                participants: participantes,
                participantsData: {
                    [currentUser.uid]: perfilAtual,
                    [outroUsuario.uid]: perfilOutro
                },
                createdBy: currentUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastMessage: null,
                unreadCount: {
                    [currentUser.uid]: 0,
                    [outroUsuario.uid]: 0
                },
                hiddenFor: [],
                blockedUsers: []
            });
        });

        // Reabre a DM caso ela tenha sido excluída da lista
        const atual = await getDoc(referencia);
        if (atual.data()?.hiddenFor?.includes(currentUser.uid)) {
            await updateDoc(referencia, { hiddenFor: arrayRemove(currentUser.uid) });
        }

        await abrirConversa(conversaId);

    } catch (error) {
        console.error("Erro ao abrir conversa privada:", error);
        mostrarAviso("Não foi possível abrir a conversa.");
    }
}

// Permite que outras páginas do Meru abram o chat de um perfil.
window.meruAbrirChatComUsuario = abrirOuCriarDM;

// ==========================================
// MODAL DE CRIAÇÃO DE GRUPOS
// ==========================================

async function abrirCriacaoGrupo() {
    if (!currentUser) return;

    const modalAntigo = document.getElementById("createGroupModal");

    if (modalAntigo) {
        modalAntigo.remove();
    }

    const modal = criarElemento("div", "chat-modal-overlay");
    modal.id = "createGroupModal";

    const caixa = criarElemento("div", "chat-modal");

    const cabecalho = criarElemento("div", "chat-modal-header");

    const titulo = criarElemento("h2");
    titulo.textContent = "Criar grupo";

    const fechar = criarElemento("button", "chat-modal-close");
    fechar.type = "button";
    fechar.textContent = "×";
    fechar.addEventListener("click", () => modal.remove());

    cabecalho.append(titulo, fechar);

    const nomeInput = document.createElement("input");
    nomeInput.type = "text";
    nomeInput.placeholder = "Nome do grupo";
    nomeInput.maxLength = 40;
    nomeInput.className = "chat-modal-input";

    const subtitulo = criarElemento("p");
    subtitulo.textContent = "Adicione pessoas ao grupo.";

    const lista = criarElemento("div", "chat-modal-list");
    lista.textContent = "Carregando usuários...";

    const criarBotao = criarElemento("button", "chat-modal-confirm");
    criarBotao.type = "button";
    criarBotao.textContent = "Criar grupo";

    caixa.append(
        cabecalho,
        nomeInput,
        subtitulo,
        lista,
        criarBotao
    );

    modal.appendChild(caixa);
    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            modal.remove();
        }
    });

    try {
        const resultado = await getDocs(
            query(
                collection(db, "publicUsers"),
                limit(100)
            )
        );

        const usuarios = resultado.docs
            .map(documento => ({
                uid: documento.id,
                ...documento.data()
            }))
            .filter(usuario => usuario.uid !== currentUser.uid);

        lista.replaceChildren();

        if (usuarios.length === 0) {
            lista.textContent = "Nenhum usuário encontrado.";
            criarBotao.disabled = true;
            return;
        }

        usuarios.forEach(usuario => {
            const item = criarElemento("label", "chat-user-option");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = usuario.uid;
            checkbox.className = "group-user-checkbox";

            const informacoes = criarElemento("span");
            informacoes.textContent =
                `${usuario.displayName || "Usuário"} (@${usuario.username || "sem_username"})`;

            item.append(checkbox, informacoes);
            lista.appendChild(item);
        });

        criarBotao.addEventListener("click", async () => {
            const nome = nomeInput.value.trim();

            const selecionados = [
                ...lista.querySelectorAll(
                    ".group-user-checkbox:checked"
                )
            ].map(checkbox => checkbox.value);

            if (!nome) {
                mostrarAviso("Digite um nome para o grupo.");
                return;
            }

            if (selecionados.length === 0) {
                mostrarAviso("Selecione pelo menos uma pessoa.");
                return;
            }

            criarBotao.disabled = true;
            criarBotao.textContent = "Criando...";

            try {
                await criarGrupo(nome, selecionados);
                modal.remove();
            } catch (error) {
                console.error("Erro ao criar grupo:", error);
                mostrarAviso("Não foi possível criar o grupo.");
                criarBotao.disabled = false;
                criarBotao.textContent = "Criar grupo";
            }
        });

    } catch (error) {
        console.error("Erro ao carregar usuários:", error);
        lista.textContent = "Não foi possível carregar os usuários.";
        criarBotao.disabled = true;
    }
}

// ==========================================
// CRIAR GRUPO NO FIRESTORE
// ==========================================

async function criarGrupo(nome, usuariosSelecionados) {
    if (!currentUser || !currentProfile) {
        throw new Error("Usuário não autenticado.");
    }

    const participantes = [
        ...new Set([
            currentUser.uid,
            ...usuariosSelecionados
        ])
    ];

    if (participantes.length < 2) {
        throw new Error("O grupo precisa de pelo menos duas pessoas.");
    }

    const participantesData = {};

    participantesData[currentUser.uid] = {
        uid: currentUser.uid,
        displayName: currentProfile.displayName || "Usuário",
        username: currentProfile.username || ""
    };

    for (const uid of participantes) {
        if (uid === currentUser.uid) continue;

        const usuario = await buscarUsuarioPublico(uid);

        if (!usuario) {
            throw new Error(`Usuário não encontrado: ${uid}`);
        }

        participantesData[uid] = {
            uid,
            displayName: usuario.displayName || "Usuário",
            username: usuario.username || ""
        };
    }

    const unreadCount = {};

    participantes.forEach(uid => {
        unreadCount[uid] = 0;
    });

    const referencia = doc(
        collection(db, "conversations")
    );

    await setDoc(referencia, {
        type: "group",
        name: nome,
        participants: participantes,
        participantsData,
        admins: [currentUser.uid],
        createdBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessage: null,
        unreadCount,
        hiddenFor: [],
        blockedUsers: []
    });

    mostrarAviso("Grupo criado.");

    await carregarConversas();
    await abrirConversa(referencia.id);
}

// ==========================================
// BOTÃO DE CRIAR GRUPO
// ==========================================

if (createGroupButton) {
    createGroupButton.addEventListener("click", () => {
        abrirCriacaoGrupo();
    });
}
// ==========================================
// MERU CHAT — PARTE 7/8
// MENUS E GERENCIAMENTO
// ==========================================

// ==========================================
// MENU DE CONVERSA
// ==========================================

function configurarPressaoConversa(elemento, conversa) {
    let temporizador = null;
    let pressionado = false;

    elemento.addEventListener("contextmenu", event => {
        event.preventDefault();
        abrirMenuConversa(conversa);
    });

    elemento.addEventListener("touchstart", () => {
        pressionado = false;

        temporizador = setTimeout(() => {
            pressionado = true;
            abrirMenuConversa(conversa);
        }, 600);
    }, { passive: true });

    elemento.addEventListener("touchend", () => {
        clearTimeout(temporizador);
    });

    elemento.addEventListener("touchmove", () => {
        clearTimeout(temporizador);
    });

    elemento.addEventListener("click", event => {
        if (pressionado) {
            event.preventDefault();
            event.stopPropagation();
            pressionado = false;
        }
    });
}

function abrirMenuConversa(conversa, noTopo = false) {
    if (conversa.type === "group") return;

    document.getElementById("chatContextMenu")?.remove();

    const menu = criarElemento("div", "chat-context-menu");
    menu.id = "chatContextMenu";

    const bloquear = criarElemento("button");
    bloquear.type = "button";
    bloquear.textContent = "Bloquear usuário";

    bloquear.addEventListener("click", async () => {
        menu.remove();

        const uid = obterOutraPessoa(conversa)?.uid;

        if (uid) {
            await bloquearUsuario(uid, conversa);
        }
    });

    const excluir = criarElemento("button");
    excluir.type = "button";
    excluir.textContent = "Excluir conversa";

    excluir.addEventListener("click", async () => {
        menu.remove();
        await excluirConversa(conversa);
    });

    menu.append(botaoTema(conversa), bloquear, excluir);
    abrirFlutuante(menu, noTopo);
}

// ==========================================
// BLOQUEAR USUÁRIO
// ==========================================

async function bloquearUsuario(uid, conversa) {
    if (!uid || !currentUser) return;

    const confirmar = await dialogo({
        titulo: "Tem certeza que deseja bloquear este usuário?",
        botao: "Bloquear",
        perigo: true
    });

    if (!confirmar) return;

    try {
        await updateDoc(
            doc(db, "users", currentUser.uid),
            {
                blockedUsers: arrayUnion(uid)
            }
        );

        await updateDoc(
            doc(db, "conversations", conversa.id),
            {
                blockedUsers: arrayUnion(currentUser.uid)
            }
        );

        if (conversaAtual?.id === conversa.id) {
            voltarParaConversas();
        }

        mostrarAviso("Usuário bloqueado.");

    } catch (error) {
        console.error("Erro ao bloquear usuário:", error);
        mostrarAviso("Não foi possível bloquear o usuário.");
    }
}

// ==========================================
// EXCLUIR CONVERSA DA LISTA
// ==========================================

async function excluirConversa(conversa) {
    if (!currentUser || !conversa) return;

    const confirmar = await dialogo({
        titulo: "Deseja excluir esta conversa da sua lista?",
        botao: "Excluir",
        perigo: true
    });

    if (!confirmar) return;

    try {
        await updateDoc(
            doc(db, "conversations", conversa.id),
            {
                hiddenFor: arrayUnion(currentUser.uid)
            }
        );

        if (conversaAtual?.id === conversa.id) {
            voltarParaConversas();
        }

        mostrarAviso("Conversa excluída da sua lista.");

    } catch (error) {
        console.error("Erro ao excluir conversa:", error);
        mostrarAviso("Não foi possível excluir a conversa.");
    }
}

// ==========================================
// MENU DE MENSAGEM
// ==========================================

function abrirMenuMensagem(mensagem, elemento) {
    document.getElementById("messageContextMenu")?.remove();

    const menu = criarElemento("div", "chat-context-menu");
    menu.id = "messageContextMenu";

    const responder = criarElemento("button");
    responder.type = "button";
    responder.textContent = "Responder";

    responder.addEventListener("click", () => {
        menu.remove();
        responderMensagem(mensagem);
    });

    menu.appendChild(responder);
    menu.prepend(criarBarraReacoes(mensagem));

    if (mensagem.senderId === currentUser.uid) {
        const editar = criarElemento("button");
        editar.type = "button";
        editar.textContent = "Editar";

        editar.addEventListener("click", () => {
            menu.remove();
            editarMensagem(mensagem);
        });

        const excluir = criarElemento("button");
        excluir.type = "button";
        excluir.textContent = "Excluir";

        excluir.addEventListener("click", () => {
            menu.remove();
            excluirMensagem(mensagem);
        });

        menu.append(editar, excluir);
    }

    abrirFlutuante(menu);
}

// ==========================================
// MENU DE OPÇÕES DO GRUPO
// ==========================================

function abrirMenuGrupo() {
    if (!conversaAtual || conversaAtual.type !== "group") {
        return;
    }

    document.getElementById("groupOptionsMenu")?.remove();

    const menu = criarElemento("div", "chat-context-menu");
    menu.id = "groupOptionsMenu";

    const participantes = criarElemento("button");
    participantes.type = "button";
    participantes.textContent = "Ver participantes";

    participantes.addEventListener("click", () => {
        menu.remove();
        mostrarParticipantesGrupo();
    });

    const sair = criarElemento("button");
    sair.type = "button";
    sair.textContent = "Sair do grupo";

    sair.addEventListener("click", async () => {
        menu.remove();
        await sairDoGrupo();
    });

    const uid = currentUser.uid;

    const silenciar = criarElemento("button");
    silenciar.type = "button";
    silenciar.textContent = conversaAtual.mutedBy?.includes(uid)
        ? "Reativar notificações"
        : "Silenciar";

    silenciar.addEventListener("click", async () => {
        menu.remove();
        const conversa = conversaAtual;
        const mudo = conversa.mutedBy?.includes(uid);
        try {
            await updateDoc(doc(db, "conversations", conversa.id), {
                mutedBy: mudo ? arrayRemove(uid) : arrayUnion(uid)
            });
            conversa.mutedBy = mudo
                ? conversa.mutedBy.filter(u => u !== uid)
                : [...(conversa.mutedBy || []), uid];
            mostrarAviso(mudo ? "Notificações reativadas." : "Grupo silenciado.");
        } catch (error) {
            console.error("Erro ao silenciar:", error);
            mostrarAviso("Não foi possível alterar.");
        }
    });

    menu.append(participantes, silenciar);
    const administradores = conversaAtual.admins || [];

    if (administradores.includes(uid)) {
        const remover = criarElemento("button");
        remover.type = "button";
        remover.textContent = "Gerenciar participantes";

        remover.addEventListener("click", () => {
            menu.remove();
            gerenciarParticipantesGrupo();
        });

        menu.appendChild(remover);
    }

    menu.append(botaoTema(conversaAtual), sair);
    abrirFlutuante(menu, true);
}

// ==========================================
// VER PARTICIPANTES
// ==========================================

function mostrarParticipantesGrupo() {
    if (!conversaAtual) return;

    document.getElementById("groupMembersModal")?.remove();

    const modal = criarElemento("div", "chat-modal-overlay");
    modal.id = "groupMembersModal";

    const caixa = criarElemento("div", "chat-modal");

    const titulo = criarElemento("h2");
    titulo.textContent = "Participantes";

    const fechar = criarElemento("button");
    fechar.type = "button";
    fechar.textContent = "×";
    fechar.className = "chat-modal-close";
    fechar.addEventListener("click", () => modal.remove());

    const cabecalho = criarElemento("div", "chat-modal-header");
    cabecalho.append(titulo, fechar);

    const lista = criarElemento("div", "chat-modal-list");

    for (const uid of conversaAtual.participants || []) {
        const dados = conversaAtual.participantsData?.[uid] || {};

        const item = criarElemento("div", "chat-modal-item");

        const nome = dados.displayName || "Usuário";
        const username = dados.username
            ? `@${dados.username}`
            : "";

        const admin = (conversaAtual.admins || []).includes(uid)
            ? " · Administrador"
            : "";

        item.textContent = `${nome} ${username}${admin}`;

        lista.appendChild(item);
    }

    caixa.append(cabecalho, lista);
    modal.appendChild(caixa);
    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });
}

// ==========================================
// REMOVER PARTICIPANTES
// ==========================================

function gerenciarParticipantesGrupo() {
    if (!conversaAtual || !currentUser) return;

    document.getElementById("manageMembersModal")?.remove();

    const modal = criarElemento("div", "chat-modal-overlay");
    modal.id = "manageMembersModal";

    const caixa = criarElemento("div", "chat-modal");

    const titulo = criarElemento("h2");
    titulo.textContent = "Gerenciar participantes";

    const fechar = criarElemento("button");
    fechar.type = "button";
    fechar.textContent = "×";
    fechar.className = "chat-modal-close";
    fechar.addEventListener("click", () => modal.remove());

    const cabecalho = criarElemento("div", "chat-modal-header");
    cabecalho.append(titulo, fechar);

    const lista = criarElemento("div", "chat-modal-list");

    const outros = (conversaAtual.participants || [])
        .filter(uid => uid !== currentUser.uid);

    if (outros.length === 0) {
        lista.textContent = "Não há outros participantes.";
    }

    outros.forEach(uid => {
        const dados = conversaAtual.participantsData?.[uid] || {};

        const item = criarElemento("div", "chat-modal-item");

        const nome = criarElemento("span");
        nome.textContent = dados.displayName || "Usuário";

        const remover = criarElemento("button");
        remover.type = "button";
        remover.textContent = "Remover";

        remover.addEventListener("click", async () => {
            await removerParticipanteGrupo(uid);
            modal.remove();
        });

        item.append(nome, remover);
        lista.appendChild(item);
    });

    caixa.append(cabecalho, lista);
    modal.appendChild(caixa);
    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal) modal.remove();
    });
}

async function removerParticipanteGrupo(uid) {
    if (!conversaAtual || !currentUser) return;

    if (!(conversaAtual.admins || []).includes(currentUser.uid)) {
        mostrarAviso("Você não é administrador.");
        return;
    }

    if (uid === currentUser.uid) return;

    const confirmar = await dialogo({
        titulo: "Deseja remover esta pessoa do grupo?",
        botao: "Remover",
        perigo: true
    });

    if (!confirmar) return;

    try {
        const novosParticipantes =
            (conversaAtual.participants || [])
                .filter(id => id !== uid);

        const novosDados = {
            ...(conversaAtual.participantsData || {})
        };

        delete novosDados[uid];

        const novosAdmins =
            (conversaAtual.admins || [])
                .filter(id => id !== uid);

        const novoUnread = {
            ...(conversaAtual.unreadCount || {})
        };

        delete novoUnread[uid];

        await updateDoc(
            doc(db, "conversations", conversaAtual.id),
            {
                participants: novosParticipantes,
                participantsData: novosDados,
                admins: novosAdmins,
                unreadCount: novoUnread,
                updatedAt: serverTimestamp()
            }
        );

        mostrarAviso("Participante removido.");

    } catch (error) {
        console.error("Erro ao remover participante:", error);
        mostrarAviso("Não foi possível remover o participante.");
    }
}

// ==========================================
// SAIR DO GRUPO
// ==========================================

async function sairDoGrupo() {
    if (!conversaAtual || !currentUser) return;

    const confirmar = await dialogo({
        titulo: "Tem certeza que deseja sair deste grupo?",
        botao: "Sair",
        perigo: true
    });

    if (!confirmar) return;

    try {
        const uid = currentUser.uid;

        const novosParticipantes =
            (conversaAtual.participants || [])
                .filter(id => id !== uid);

        const novosDados = {
            ...(conversaAtual.participantsData || {})
        };

        delete novosDados[uid];

        const novosAdmins =
            (conversaAtual.admins || [])
                .filter(id => id !== uid);

        const novoUnread = {
            ...(conversaAtual.unreadCount || {})
        };

        delete novoUnread[uid];

        await updateDoc(
            doc(db, "conversations", conversaAtual.id),
            {
                participants: novosParticipantes,
                participantsData: novosDados,
                admins: novosAdmins,
                unreadCount: novoUnread,
                hiddenFor: arrayUnion(uid),
                updatedAt: serverTimestamp()
            }
        );

        voltarParaConversas();
        mostrarAviso("Você saiu do grupo.");

    } catch (error) {
        console.error("Erro ao sair do grupo:", error);
        mostrarAviso("Não foi possível sair do grupo.");
    }
}
// ==========================================
// JANELAS E MENUS
// ==========================================

function fecharSuave(camada) {
    camada.removeAttribute("id");
    camada.classList.add("saindo");
    setTimeout(() => camada.remove(), 180);
}

function criarCamada(id, classe) {
    document.getElementById(id)?.remove();

    const camada = criarElemento("div", classe);
    camada.id = id;

    // Só fecha se o toque começou fora da janela
    let comecouFora = false;
    camada.addEventListener("pointerdown", event => {
        comecouFora = event.target === camada;
    });
    camada.addEventListener("click", event => {
        if (comecouFora && event.target === camada) {
            camada.fechar();
        }
    });
    camada.fechar = () => fecharSuave(camada);

    document.body.appendChild(camada);
    return camada;
}

function abrirFlutuante(menu, noTopo = false) {
    const camada = criarCamada(
        "menuCamada",
        noTopo ? "menu-camada no-topo" : "menu-camada"
    );

    menu.addEventListener("click", event => {
        if (event.target.closest("button")) camada.fechar();
    });

    // Os botões antigos chamam menu.remove()
    menu.remove = () => {};

    camada.appendChild(menu);
}

function dialogo({ titulo, valor, botao, perigo = false }) {
    return new Promise(resolver => {
        const camada = criarCamada("dialogoCamada", "chat-modal-overlay");
        const caixa = criarElemento("div", "chat-modal");
        const h2 = criarElemento("h2");
        h2.textContent = titulo;
        caixa.appendChild(h2);

        let campo = null;
        if (valor !== undefined) {
            campo = criarElemento("textarea", "dialogo-campo");
            campo.rows = 3;
            campo.value = valor;
            caixa.appendChild(campo);
        }

        const acoes = criarElemento("div", "dialogo-acoes");
        const cancelar = criarElemento("button");
        cancelar.type = "button";
        cancelar.textContent = "Cancelar";
        const ok = criarElemento("button", perigo ? "perigo" : "principal");
        ok.type = "button";
        ok.textContent = botao;

        const terminar = resposta => {
            fecharSuave(camada);
            resolver(resposta);
        };

        camada.fechar = () => terminar(null);
        cancelar.addEventListener("click", () => terminar(null));
        ok.addEventListener("click", () =>
            terminar(campo ? campo.value : true)
        );

        acoes.append(cancelar, ok);
        caixa.appendChild(acoes);
        camada.appendChild(caixa);
        campo?.focus();
    });
}

// ==========================================
// REAÇÕES
// ==========================================

async function reagir(mensagem, emoji) {
    if (!conversaAtual || !currentUser) return;

    const atual = mensagem.reactions?.[currentUser.uid];

    try {
        await updateDoc(
            doc(db, "conversations", conversaAtual.id, "messages", mensagem.id),
            {
                [`reactions.${currentUser.uid}`]:
                    atual === emoji ? deleteField() : emoji
            }
        );
    } catch (error) {
        console.error("Erro ao reagir:", error);
        mostrarAviso("Não foi possível reagir.");
    }
}

function primeiroEmoji(texto) {
    const partes = new Intl.Segmenter().segment(texto.trim());

    for (const { segment } of partes) {
        if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)) {
            return segment;
        }
    }

    return null;
}

function criarBarraReacoes(mensagem) {
    const barra = criarElemento("div", "barra-reacoes");

    const escolher = emoji => {
        document.getElementById("menuCamada")?.fechar();
        reagir(mensagem, emoji);
    };

    ["❤️", "😂", "😮", "😢", "😡", "👍"].forEach(emoji => {
        const botao = criarElemento("button");
        botao.type = "button";
        botao.textContent = emoji;
        botao.addEventListener("click", () => escolher(emoji));
        barra.appendChild(botao);
    });

    // Qualquer emoji, pelo teclado do celular
    const outro = criarElemento("input", "outro-emoji");
    outro.placeholder = "＋";
    outro.setAttribute("aria-label", "Outro emoji");
    outro.addEventListener("input", () => {
        const emoji = primeiroEmoji(outro.value);
        if (emoji) escolher(emoji);
        else outro.value = "";
    });
    barra.appendChild(outro);

    return barra;
}

function adicionarReacoes(bolha, mensagem) {
    const emojis = Object.values(mensagem.reactions || {});

    if (!emojis.length) return;

    const resumo = criarElemento("button", "reacoes");
    resumo.type = "button";
    resumo.textContent =
        [...new Set(emojis)].slice(0, 3).join("") +
        (emojis.length > 1 ? ` ${emojis.length}` : "");

    resumo.addEventListener("touchstart", event => event.stopPropagation(), { passive: true });
    resumo.addEventListener("click", event => {
        event.stopPropagation();
        abrirReacoes(mensagem);
    });

    bolha.classList.add("com-reacao");
    bolha.appendChild(resumo);
}

function abrirReacoes(mensagem) {
    const camada = criarCamada("reacoesCamada", "chat-modal-overlay embaixo");
    const caixa = criarElemento("div", "chat-modal");
    const titulo = criarElemento("h2");
    titulo.textContent = "Reações";

    const lista = criarElemento("div", "chat-modal-list");
    const pessoas = Object.values(conversaAtual?.participantsData || {});

    for (const [uid, emoji] of Object.entries(mensagem.reactions || {})) {
        const propria = uid === currentUser.uid;
        const item = criarElemento("button", "chat-modal-item");
        item.type = "button";

        const nome = criarElemento("span");
        nome.textContent = propria
            ? "Você · toque para remover"
            : pessoas.find(p => p.uid === uid)?.displayName || "Usuário";

        const simbolo = criarElemento("span", "reacao-grande");
        simbolo.textContent = emoji;
        item.append(nome, simbolo);

        if (propria) {
            item.addEventListener("click", () => {
                camada.fechar();
                reagir(mensagem, emoji);
            });
        }

        lista.appendChild(item);
    }

    caixa.append(titulo, lista);
    camada.appendChild(caixa);
}

// ==========================================
// MERU CHAT — PARTE 8/8
// INICIALIZAÇÃO E FINALIZAÇÃO
// ==========================================

// ==========================================
// LIMPAR ESTADO DO CHAT
// ==========================================

function limparEstadoChat() {
    limparListenerConversas();
    limparListenerMensagens();

    clearTimeout(digitandoTimeout);

    currentProfile = null;
    conversas = [];
    conversaAtual = null;
    mensagensAtuais = [];

    carregandoConversas = true;
    enviandoMensagem = false;
    mensagemRespondida = null;
    pesquisaAtual = "";

    if (messageInput) {
        messageInput.value = "";
    }

    if (typingIndicator) {
        typingIndicator.hidden = true;
    }

    document.getElementById("chatScreen")?.remove();

    const pagina = document.querySelector(".chat-page");

    if (pagina) {
        pagina.hidden = false;
    }
}

// ==========================================
// EVENTOS DA TELA DE CONVERSA
// ==========================================

// Usa delegação de eventos porque a tela de conversa
// é criada dinamicamente.

document.addEventListener("click", event => {
    const alvo = event.target;

    // Enviar mensagem
    if (
        alvo.closest(
            "#sendMessageButton, #sendButton, .send-message-button, [data-send-message]"
        ) ||
        (sendMessageButton && alvo === sendMessageButton)
    ) {
        event.preventDefault();
        enviarMensagem();
        return;
    }

    // Abrir menu de opções do grupo
    if (
        alvo.closest(
            "#groupOptionsButton, .group-options-button, [data-group-options]"
        )
    ) {
        event.preventDefault();
        abrirMenuGrupo();
        return;
    }

    // Botão voltar
    if (
        alvo.closest(
            "#chatBackButton, .chat-back-button, [data-chat-back]"
        )
    ) {
        event.preventDefault();
        voltarParaConversas();
        return;
    }
});

// ==========================================
// EVENTOS DO CAMPO DE MENSAGEM
// ==========================================

document.addEventListener("input", event => {
    if (messageInput && event.target === messageInput) {
        ajustarAlturaInput();

        if (messageInput.value.trim()) {
            atualizarDigitacao();
        }
    }
});

document.addEventListener("keydown", event => {
    if (!messageInput || event.target !== messageInput) {
        return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        enviarMensagem();
    }
});

// ==========================================
// BOTÃO DE VOLTAR PARA A PÁGINA PRINCIPAL
// ==========================================

if (backButton) {
    backButton.addEventListener("click", () => {
        window.location.href = "Meru.html";
    });
}

// ==========================================
// LIMPEZA AO SAIR DA PÁGINA
// ==========================================

window.addEventListener("beforeunload", () => {
    limparListenerConversas();
    limparListenerMensagens();

    clearTimeout(digitandoTimeout);
});

// ==========================================
// ENTRAR NO GRUPO PELO CONVITE
// ==========================================

async function entrarNoGrupo(grupoId, botao) {
    botao.disabled = true;

    try {
        if (!conversas.some(c => c.id === grupoId)) {
            const uid = currentUser.uid;

            // quem ainda não participa não precisa ler o grupo antes
            await updateDoc(doc(db, "conversations", grupoId), {
                participants: arrayUnion(uid),
                [`participantsData.${uid}`]: {
                    uid,
                    displayName: currentProfile?.displayName || "Usuário",
                    username: currentProfile?.username || "",
                    photoURL: currentProfile?.photoURL || null
                },
                [`unreadCount.${uid}`]: 0,
                hiddenFor: arrayRemove(uid)
            });
        }

        await abrirConversa(grupoId);

    } catch (error) {
        console.error("Erro ao entrar no grupo:", error);
        mostrarAviso(
            error.code === "not-found"
                ? "Esse grupo não existe mais."
                : "Não foi possível entrar no grupo."
        );
    } finally {
        botao.disabled = false;
    }
}

// ==========================================
// DM ABERTA PELO PERFIL (chat.html?uid=...)
// ==========================================

const uidDoPerfil = new URLSearchParams(location.search).get("uid");

// Nesse caso, o voltar da conversa retorna ao perfil
if (uidDoPerfil) {
    document.addEventListener("click", event => {
        if (!event.target.closest(".chat-back-button")) return;
        event.stopPropagation();
        history.back();
    }, true);
}

// ==========================================
// INICIALIZAÇÃO DO FIREBASE AUTH
// ==========================================

onAuthStateChanged(auth, async user => {

    // Usuário desconectado
    if (!user) {
        limparEstadoChat();
        window.location.href = "index.html";
        return;
    }

    // Evita inicializar duas vezes a mesma sessão
    if (
        chatInicializado &&
        currentUser?.uid === user.uid
    ) {
        return;
    }

    limparEstadoChat();

    currentUser = user;
    chatInicializado = true;

    try {
        // Carrega o perfil privado do usuário
        await carregarPerfilAtual(user);

        if (!currentProfile) {
            throw new Error("Perfil não encontrado.");
        }

        // Carrega e acompanha as conversas
        await carregarConversas();

        // Veio do botão "Mensagens" de um perfil
        if (uidDoPerfil) await abrirOuCriarDM(uidDoPerfil);

        // Veio do botão "Entrar no grupo" do feed
        const grupoDoFeed = new URLSearchParams(location.search).get("grupo");
        if (grupoDoFeed) {
            try {
                // só participante consegue ler o grupo
                await getDoc(doc(db, "conversations", grupoDoFeed));
                await abrirConversa(grupoDoFeed);
            } catch {
                await entrarNoGrupo(grupoDoFeed, {});
            }
        }

    } catch (error) {
        console.error(
            "Erro ao inicializar o chat:",
            error
        );

        carregandoConversas = false;

        if (chatLoading) {
            chatLoading.hidden = true;
        }

        if (conversationsList) {
            conversationsList.replaceChildren();

            const erro = criarElemento(
                "div",
                "chat-error"
            );

            erro.textContent =
                "Não foi possível carregar suas conversas. Verifique sua conexão e tente novamente.";

            conversationsList.appendChild(erro);
        }

        mostrarAviso(
            "Erro ao carregar o chat."
        );
    }
});
// ==========================================
// ÁUDIO: segurar grava, arrastar pra cima trava
// (o preventDefault também mantém o teclado aberto)
// ==========================================
function configurarAudio(botao, input, anexo) {
    let gravacao = null, travado = false, segurando = false;
    let inicioY = 0, ignorarClique = false;
    const textoOriginal = input.placeholder;

    const atualizar = () => {
        botao.innerHTML = icone(travado || input.value.trim() ? "enviar" : "mic");
    };
    atualizar();
    input.addEventListener("input", atualizar);
    botao.style.touchAction = "none";
    botao.style.userSelect = "none";
    botao.addEventListener("contextmenu", e => e.preventDefault());

    function parar(enviarAudio) {
        if (!gravacao) return;
        const g = gravacao;
        gravacao = null;
        travado = false;
        clearInterval(g.relogio);
        g.enviar = enviarAudio && Date.now() - g.inicio > 700;
        g.gravador.stop();
        input.placeholder = textoOriginal;
        input.readOnly = false;
        anexo.textContent = "+";
        atualizar();
    }

    async function comecar() {
        const conversa = conversaAtual;
        let som;
        try {
            som = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (erro) {
            mostrarAviso("Permita o uso do microfone.");
            return;
        }
        // soltou antes do microfone abrir
        if (!segurando || gravacao) {
            som.getTracks().forEach(t => t.stop());
            return;
        }
        const gravador = new MediaRecorder(som);
        const partes = [];
        const g = { gravador, inicio: Date.now(), enviar: false };
        gravador.ondataavailable = e => partes.push(e.data);
        gravador.onstop = () => {
            som.getTracks().forEach(t => t.stop());
            if (g.enviar) enviarAudioGravado(new Blob(partes, { type: gravador.mimeType }), conversa);
        };
        gravador.start();
        input.readOnly = true;
        g.relogio = setInterval(() => {
            if (!input.isConnected) return parar(false);
            const seg = Math.floor((Date.now() - g.inicio) / 1000);
            input.placeholder = `● ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}  ${travado ? "travado" : "arraste ↑ pra travar"}`;
        }, 300);
        gravacao = g;
    }

    botao.addEventListener("pointerdown", e => {
        e.preventDefault();
        ignorarClique = false;
        if (travado || input.value.trim()) return;
        segurando = true;
        inicioY = e.clientY;
        botao.setPointerCapture(e.pointerId);
        comecar();
    });
    botao.addEventListener("pointermove", e => {
        if (gravacao && segurando && !travado && inicioY - e.clientY > 60) {
            travado = true;
            ignorarClique = true;
            anexo.textContent = "✕";
            atualizar();
        }
    });
    botao.addEventListener("pointerup", () => {
        segurando = false;
        if (!travado) parar(true);
    });
    botao.addEventListener("pointercancel", () => {
        segurando = false;
        if (!travado) parar(false);
    });
    botao.addEventListener("click", () => {
        if (ignorarClique) { ignorarClique = false; return; }
        if (travado) parar(true);
    });
    // enquanto travado, o "+" vira ✕ para cancelar
    anexo.addEventListener("click", e => {
        if (!travado) return;
        e.stopImmediatePropagation();
        parar(false);
    }, true);
}

async function enviarAudioGravado(blob, conversa) {
    mostrarAviso("Enviando áudio...");
    try {
        const dados = new FormData();
        dados.append("file", blob, "audio.webm");
        dados.append("upload_preset", "merusocial");
        dados.append("folder", "meru");
        const resposta = await fetch("https://api.cloudinary.com/v1_1/jvyomask/video/upload", { method: "POST", body: dados });
        const resultado = await resposta.json();
        if (!resultado.secure_url) throw new Error(resultado.error?.message || "Falha no upload.");

        await addDoc(collection(db, "conversations", conversa.id, "messages"), {
            senderId: currentUser.uid,
            senderName: currentProfile?.displayName || "Usuário",
            senderUsername: currentProfile?.username || "",
            text: "🎤 Áudio",
            type: "audio",
            audioURL: resultado.secure_url,
            createdAt: serverTimestamp(),
            readBy: [currentUser.uid],
            edited: false
        });

        const atualizacoes = {
            lastMessage: { text: "🎤 Áudio", senderId: currentUser.uid, type: "audio", createdAt: serverTimestamp() },
            updatedAt: serverTimestamp(),
            [`unreadCount.${currentUser.uid}`]: 0,
            hiddenFor: []
        };
        for (const uid of conversa.participants || []) {
            if (uid !== currentUser.uid) atualizacoes[`unreadCount.${uid}`] = increment(1);
        }
        await updateDoc(doc(db, "conversations", conversa.id), atualizacoes);
        notificarConversa(conversa.id, "🎤 Áudio");
    } catch (error) {
        console.error("Erro ao enviar áudio:", error);
        mostrarAviso("Não foi possível enviar o áudio.");
    }
}

function botaoTema(conversa) {
    const botao = criarElemento("button");
    botao.type = "button";
    botao.textContent = "Tema";
    botao.addEventListener("click", () => abrirTema(conversa.id));
    return botao;
}

async function enviarFigurinha(f, conversa) {
    try {
        // vai como "image" para as regras atuais aceitarem
        await addDoc(collection(db, "conversations", conversa.id, "messages"), {
            senderId: currentUser.uid,
            senderName: currentProfile?.displayName || "Usuário",
            text: "Figurinha",
            type: "image",
            sticker: true,
            imageURL: f.url,
            creatorId: f.criador,
            createdAt: serverTimestamp(),
            readBy: [currentUser.uid],
            edited: false
        });
        const atualizacoes = {
            lastMessage: { text: "Figurinha", senderId: currentUser.uid, type: "text", createdAt: serverTimestamp() },
            updatedAt: serverTimestamp(),
            [`unreadCount.${currentUser.uid}`]: 0,
            hiddenFor: []
        };
        for (const uid of conversa.participants || []) {
            if (uid !== currentUser.uid) atualizacoes[`unreadCount.${uid}`] = increment(1);
        }
        await updateDoc(doc(db, "conversations", conversa.id), atualizacoes);
        notificarConversa(conversa.id, "Figurinha");
    } catch (error) {
        console.error("Erro ao enviar figurinha:", error);
        mostrarAviso("Não foi possível enviar a figurinha.");
    }
}

function arrastarParaResponder(linha, mensagem) {
    let x = null, y = 0, dx = 0;
    const soltar = responder => {
        linha.style.transform = "";
        if (responder && dx > 32) responderMensagem(mensagem);
        linha.style.transition = "transform .34s cubic-bezier(.22,1,.36,1)";
        x = null;
        dx = 0;
    };
    linha.addEventListener("pointerdown", e => { x = e.clientX; y = e.clientY; dx = 0; });
    linha.addEventListener("pointermove", e => {
        if (x === null) return;
        const d = e.clientX - x;
        if (d < 10 || Math.abs(e.clientY - y) > d) return;
        dx = Math.min((d - 10) * 0.48, 54);
        linha.style.transition = "transform .07s linear";
        linha.style.willChange = "transform";
        linha.style.transform = `translateX(${dx}px)`;
    });
    linha.addEventListener("pointerup", () => soltar(true));
    linha.addEventListener("pointercancel", () => soltar(false));
}

function icone(nome) {
    const d = {
        mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3M5 11a7 7 0 0 0 14 0M12 18v3",
        enviar: "M4 4l17 8-17 8 3-8zM7 12h14",
        figura: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8.5 10h.01M15.5 10h.01M8.5 14c1 2 6 2 7 0"
    }[nome];
    return `<svg class="icone" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
}


function formatarDuracaoAudio(segundos) {
    if (!Number.isFinite(segundos)) return "0:00";
    const total = Math.floor(segundos);
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function cartaoDoPost(m) {
    const el = (tag, css, txt = "") => { const e = document.createElement(tag); e.style.cssText = css; e.textContent = txt; return e; };
    const cartao = el("div", "width:230px;max-width:100%;border-radius:18px;overflow:hidden;background:#1c1c1c;color:#f2f1f7;border:1px solid #2a2a2a;margin-bottom:6px;cursor:pointer;text-align:left");
    const topo = el("div", "display:flex;align-items:center;gap:8px;padding:10px");
    const foto = el("span", "width:30px;height:30px;flex:none;border-radius:50%;overflow:hidden;background:#8b5cf6;display:grid;place-items:center", (m.postAutor || "?")[0].toUpperCase());
    if (m.postFoto) {
        const img = el("img", "width:100%;height:100%;object-fit:cover");
        img.src = m.postFoto;
        foto.replaceChildren(img);
    }
    topo.append(foto, el("b", "font-size:13px", m.postAutor));
    cartao.append(topo);
    if (m.videoURL || m.postImagem) {
        const midia = el(m.videoURL ? "video" : "img", "display:block;width:100%;height:260px;object-fit:cover;background:#000;pointer-events:none");
        if (m.videoURL) { midia.muted = true; midia.preload = "metadata"; midia.playsInline = true; }
        midia.src = m.videoURL ? m.videoURL + "#t=0.1" : m.postImagem;
        cartao.append(midia);
    }
    if (m.postTexto) cartao.append(el("p", "margin:0;padding:10px;font-size:13px;max-height:60px;overflow:hidden", m.postTexto));
    cartao.addEventListener("click", () => location.href = "Meru.html#post-" + m.postId);
    return cartao;
}

function botaoRecentes(lista) {
    const base = document.createElement("div");
    base.style.cssText = "position:relative;height:0;flex:none;z-index:5";
    const botao = document.createElement("button");
    botao.type = "button";
    botao.hidden = true;
    botao.setAttribute("aria-label", "Ir para as mensagens recentes");
    botao.style.cssText = "position:absolute;right:14px;bottom:10px;width:44px;height:44px;padding:10px;border-radius:50%;border:1px solid #ffffff26;background:#1c1c1c;color:#fff;box-shadow:0 4px 14px #0007";
    botao.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
    botao.onclick = () => lista.scrollTo({ top: lista.scrollHeight, behavior: "smooth" });
    // só aparece depois de subir bastante (mais ou menos uma tela)
    lista.addEventListener("scroll", () => {
        botao.hidden = lista.scrollHeight - lista.scrollTop - lista.clientHeight < Math.max(500, lista.clientHeight);
    }, { passive: true });
    base.append(botao);
    lista.after(base);
}
