import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFirestore,
    doc,
    getDoc,
    collection,
    addDoc,
    query as consulta,
    where as onde,
    getDocs as buscarDocs,
    serverTimestamp,
    query,
    orderBy,
    startAt,
    endAt,
    limit,
    getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

/* FIREBASE + CLOUDINARY */

const firebaseConfig = {
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    storageBucket: "meru-app1709.firebasestorage.app",
    messagingSenderId: "777526580522",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53",
    measurementId: "G-KY0KXZL5PC"
};

const CLOUDINARY_CLOUD_NAME = "jvyomask";
const CLOUDINARY_UPLOAD_PRESET = "merusocial";
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGES = 10;

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

const elements = {
    back: $("back-button"),
    scrolls: $("scrolls-screen"),
    post: $("post-screen"),
    group: $("group-screen"),
    camera: $("camera-video"),
    cameraMessage: $("camera-message"),
    record: $("record-button"),
    pause: $("pause-button"),
    gallery: $("gallery-button"),
    videoInput: $("video-input"),
    recordingIndicator: $("recording-indicator"),
    recordingStatus: $("recording-status"),
    postText: $("post-text"),
    mentionSuggestions: $("mention-suggestions"),
    imageInput: $("image-input"),
    imagePreview: $("image-preview"),
    imageCount: $("image-count"),
    publishPost: $("publish-post"),
    groupName: $("group-name"),
    groupLink: $("group-link"),
    groupMessage: $("group-message"),
    shareGroup: $("share-group"),
    toast: $("toast")
};

let currentUser = null;
let currentProfile = null;
let selectedImages = [];
let activeMode = "scrolls";
let toastTimeout = null;
let cameraStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let isPaused = false;
let mentionSearchToken = 0;

/* AVISOS */

function showToast(message, duration = 3200) {
    if (!elements.toast) return;

    elements.toast.textContent = message;
    elements.toast.hidden = false;

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        elements.toast.hidden = true;
    }, duration);
}

/* NAVEGAÇÃO */

function changeMode(mode) {
    if (!["post", "scrolls", "group"].includes(mode)) return;

    activeMode = mode;

    elements.scrolls.hidden = mode !== "scrolls";
    elements.post.hidden = mode !== "post";
    elements.group.hidden = mode !== "group";

    document.querySelectorAll(".mode-button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.mode === mode
        );
    });

    if (mode === "scrolls") {
        startCamera();
    } else {
        stopCamera();
    }
}

document.querySelectorAll(".mode-button").forEach(button => {
    button.addEventListener("click", () => {
        changeMode(button.dataset.mode);
    });
});

elements.back?.addEventListener("click", () => {
    if (history.length > 1) {
        history.back();
    } else {
        window.location.href = "Meru.html";
    }
});

/* AUTENTICAÇÃO E PERFIL */

async function loadProfile(user) {
    const privateRef = doc(db, "users", user.uid);
    const privateSnap = await getDoc(privateRef);

    if (privateSnap.exists()) {
        const data = privateSnap.data();

        return {
            displayName:
                data.displayName ||
                data.name ||
                user.displayName ||
                "Pessoa",

            username: data.username || ""
        };
    }

    const publicRef = doc(db, "publicUsers", user.uid);
    const publicSnap = await getDoc(publicRef);

    if (publicSnap.exists()) {
        const data = publicSnap.data();

        return {
            displayName:
                data.displayName ||
                data.name ||
                user.displayName ||
                "Pessoa",

            username: data.username || ""
        };
    }

    throw new Error(
        "Não encontrei teu perfil no Meru. Sai e entra na conta novamente."
    );
}

const authReady = new Promise(resolve => {
    onAuthStateChanged(auth, async user => {
        currentUser = user || null;

        if (!user) {
            currentProfile = null;

            showToast("Faça login para publicar.");

            setTimeout(() => {
                window.location.href = "index.html";
            }, 1100);

            resolve(false);
            return;
        }

        try {
            currentProfile = await loadProfile(user);
            resolve(true);
        } catch (error) {
            console.error("Erro ao carregar perfil:", error);

            showToast(
                error.message ||
                "Não foi possível carregar teu perfil."
            );

            resolve(false);
        }
    });
});

/* MENÇÕES */

function getMentionAtCaret() {
    const editor = elements.postText;
    const selection = window.getSelection();

    if (
        !editor ||
        !selection ||
        selection.rangeCount === 0
    ) {
        return null;
    }

    const range = selection.getRangeAt(0);

    if (
        !range.collapsed ||
        !editor.contains(range.startContainer)
    ) {
        return null;
    }

    const before = range.cloneRange();

    before.selectNodeContents(editor);
    before.setEnd(
        range.startContainer,
        range.startOffset
    );

    const textBeforeCaret = before.toString();

    const match = textBeforeCaret.match(
        /(^|\s)@([a-zA-Z0-9_.]*)$/
    );

    if (!match) return null;

    return {
        query: match[2],
        startLength: match[0].length,
        range,
        before
    };
}

function hideMentionSuggestions() {
    elements.mentionSuggestions.hidden = true;
    elements.mentionSuggestions.innerHTML = "";
}

function renderMentionSuggestions(users, searchedUsername) {
    const box = elements.mentionSuggestions;

    box.innerHTML = "";

    if (!users.length) {
        const empty = document.createElement("div");

        empty.className = "mention-empty";

        empty.textContent = searchedUsername
            ? "Nenhuma conta encontrada."
            : "Digite um nome de usuário.";

        box.appendChild(empty);
        box.hidden = false;

        return;
    }

    users.forEach(user => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "mention-option";

        const avatar = document.createElement("span");

        avatar.className = "mention-avatar";

        avatar.textContent = (
            user.displayName ||
            user.username ||
            "?"
        ).slice(0, 1).toUpperCase();

        const info = document.createElement("span");

        info.className = "mention-information";

        const display = document.createElement("span");

        display.className = "mention-display-name";
        display.textContent = user.displayName || "Pessoa";

        const username = document.createElement("span");

        username.className = "mention-username";
        username.textContent = "@" + user.username;

        info.append(display, username);
        button.append(avatar, info);

        button.addEventListener("mousedown", event => {
            event.preventDefault();
        });

        button.addEventListener("click", () => {
            insertMention(user);
        });

        box.appendChild(button);
    });

    box.hidden = false;
}

async function searchMentionUsers(username) {
    const token = ++mentionSearchToken;

    if (!username) {
        hideMentionSuggestions();
        return;
    }

    try {
        const usersQuery = query(
            collection(db, "publicUsers"),
            orderBy("username"),
            startAt(username),
            endAt(username + "\uf8ff"),
            limit(8)
        );

        const snapshot = await getDocs(usersQuery);

        if (token !== mentionSearchToken) return;

        const users = snapshot.docs
            .map(item => item.data())
            .filter(data =>
                data.uid !== currentUser?.uid &&
                data.username
            )
            .map(data => ({
                uid: data.uid,
                username: data.username,
                displayName:
                    data.displayName ||
                    data.name ||
                    "Pessoa"
            }));

        renderMentionSuggestions(users, username);

    } catch (error) {
        console.error("Erro ao buscar menções:", error);

        if (token === mentionSearchToken) {
            renderMentionSuggestions([], username);

            const empty =
                elements.mentionSuggestions.querySelector(
                    ".mention-empty"
                );

            if (empty) {
                empty.textContent =
                    "Não foi possível buscar contas.";
            }
        }
    }
}

function insertMention(user) {
    const editor = elements.postText;
    const info = getMentionAtCaret();

    if (!info) {
        hideMentionSuggestions();
        return;
    }

    const selection = window.getSelection();
    const range = info.range.cloneRange();

    const remaining = info.startLength;
    const node = range.startContainer;
    const offset = range.startOffset;

    if (node.nodeType !== Node.TEXT_NODE) {
        hideMentionSuggestions();
        return;
    }

    const start = Math.max(0, offset - remaining);

    range.setStart(node, start);
    range.setEnd(node, offset);
    range.deleteContents();

    const mention = document.createElement("span");

    mention.className = "mention";
    mention.dataset.uid = user.uid;
    mention.dataset.username = user.username;
    mention.contentEditable = "false";
    mention.textContent = "@" + user.username;

    const space = document.createTextNode("\u00A0");

    range.insertNode(space);
    range.insertNode(mention);

    const cursor = document.createRange();

    cursor.setStartAfter(space);
    cursor.collapse(true);

    selection.removeAllRanges();
    selection.addRange(cursor);

    hideMentionSuggestions();
    editor.focus();
}
/* EDITOR DE MENÇÕES */

elements.postText?.addEventListener("input", event => {
    if (event.isComposing) return;

    elements.postText.querySelectorAll(".mention").forEach(node => {
        if (!node.dataset.uid || !node.dataset.username) {
            node.replaceWith(
                document.createTextNode(node.textContent || "")
            );
        }
    });

    const info = getMentionAtCaret();

    if (info) {
        searchMentionUsers(info.query);
    } else {
        mentionSearchToken++;
        hideMentionSuggestions();
    }
});

elements.postText?.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        hideMentionSuggestions();
    }

    if (event.key === "Backspace") {
        const selection = window.getSelection();

        if (selection?.rangeCount && selection.isCollapsed) {
            const range = selection.getRangeAt(0);
            const node = range.startContainer;
            const offset = range.startOffset;

            if (
                node.nodeType === Node.TEXT_NODE &&
                offset === 0
            ) {
                const previous = node.previousSibling;

                if (previous?.classList?.contains("mention")) {
                    event.preventDefault();
                    previous.remove();
                }
            }
        }
    }
});

elements.postText?.addEventListener("blur", () => {
    setTimeout(hideMentionSuggestions, 180);
});

function getPostContent() {
    const editor = elements.postText;
    const mentions = [];
    let text = "";

    function walk(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            text += node.nodeValue || "";
            return;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) return;

        if (node.classList.contains("mention")) {
            const username = node.dataset.username;
            const uid = node.dataset.uid;

            text += "@" + username;
            mentions.push({ uid, username });
            return;
        }

        if (node.tagName === "BR") {
            text += "\n";
            return;
        }

        node.childNodes.forEach(walk);

        if (node.tagName === "DIV" || node.tagName === "P") {
            text += "\n";
        }
    }

    editor.childNodes.forEach(walk);

    return {
        text: text
            .replace(/\u00A0/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim(),

        mentions
    };
}

/* IMAGENS: MINIATURAS E REMOÇÃO */

function updateImageCount() {
    const count = selectedImages.length;

    elements.imageCount.textContent =
        `${count} ${count === 1 ? "imagem" : "imagens"}`;
}

function renderImagePreviews() {
    elements.imagePreview.innerHTML = "";

    selectedImages.forEach((file, index) => {
        const wrapper = document.createElement("div");
        wrapper.className = "preview-item";

        const image = document.createElement("img");
        image.alt = `Imagem ${index + 1}`;
        image.src = URL.createObjectURL(file);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-image";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remover imagem");

        remove.addEventListener("click", () => {
            selectedImages.splice(index, 1);
            renderImagePreviews();
        });

        wrapper.append(image, remove);
        elements.imagePreview.appendChild(wrapper);
    });

    updateImageCount();
}

elements.imageInput?.addEventListener("change", event => {
    const incoming = Array.from(event.target.files || []);
    let added = 0;

    for (const file of incoming) {
        if (!file.type.startsWith("image/")) {
            showToast("Escolha somente arquivos de imagem.");
            continue;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            showToast(`${file.name} ultrapassa o limite de 10 MB.`);
            continue;
        }

        if (selectedImages.length >= MAX_IMAGES) {
            showToast(`O limite é de ${MAX_IMAGES} imagens por post.`);
            break;
        }

        selectedImages.push(file);
        added++;
    }

    renderImagePreviews();
    event.target.value = "";

    if (added) {
        showToast(
            added === 1
                ? "Imagem adicionada."
                : `${added} imagens adicionadas.`
        );
    }
});

/* ENVIO PARA O CLOUDINARY */

async function uploadImageToCloudinary(file) {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    formData.append("folder", "meru");

    const endpoint =
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

    const response = await fetch(endpoint, {
        method: "POST",
        body: formData
    });

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
        console.error("Resposta Cloudinary:", result);

        throw new Error(
            result.error?.message ||
            "Falha ao enviar uma imagem."
        );
    }

    return {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width || null,
        height: result.height || null,
        format: result.format || null,
        bytes: result.bytes || file.size
    };
}

/* PUBLICAR POST */

async function publishPost() {
    const ready = await authReady;

    if (!ready || !currentUser || !currentProfile) {
        showToast(
            "Não foi possível confirmar tua conta. Faça login novamente."
        );
        return;
    }

    const content = getPostContent();

    if (!content.text && selectedImages.length === 0) {
        showToast("Escreva algo ou adicione uma imagem.");
        return;
    }

    elements.publishPost.disabled = true;
    elements.publishPost.textContent = "Enviando...";

    try {
        const imageData = [];

        for (let index = 0; index < selectedImages.length; index++) {
            showToast(
                `Enviando imagem ${index + 1} de ${selectedImages.length}...`,
                5000
            );

            imageData.push(
                await uploadImageToCloudinary(selectedImages[index])
            );
        }

        await addDoc(collection(db, "posts"), {
            type: "post",
            text: content.text,
            mentions: content.mentions,
            imageUrls: imageData.map(image => image.url),
            images: imageData,
            uid: currentUser.uid,
            displayName: currentProfile.displayName,
            username: currentProfile.username,
            createdAt: serverTimestamp()
        });

        for (const id of new Set(content.mentions.map(m => m.uid))) {
            if (id !== currentUser.uid) await avisarMencao(id, currentProfile.displayName);
        }

        elements.postText.innerHTML = "";
        selectedImages = [];

        renderImagePreviews();
        hideMentionSuggestions();

        showToast("Publicação enviada!");

        setTimeout(() => {
            window.location.href = "Meru.html";
        }, 900);

    } catch (error) {
        console.error("Erro ao publicar post:", error);

        showToast(
            error.message ||
            "Não foi possível publicar. Tente novamente.",
            5000
        );

    } finally {
        elements.publishPost.disabled = false;

        elements.publishPost.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none"
                stroke="white" stroke-width="1.8"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="m22 2-7 20-4-9-9-4Z"/>
                <path d="M22 2 11 13"/>
            </svg>
            Publicar
        `;
    }
}

elements.publishPost?.addEventListener("click", publishPost);
/* PUBLICAR DIVULGAÇÃO DE GRUPO */

function normalizeGroupLink(value) {
    const trimmed = value.trim();

    if (!trimmed) return "";

    const candidate = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;

    const url = new URL(candidate);

    if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Link inválido.");
    }

    return url.href;
}

async function publishGroup() {
    const ready = await authReady;

    if (!ready || !currentUser || !currentProfile) {
        showToast("Não foi possível confirmar tua conta. Faça login novamente.");
        return;
    }

    const groupName = elements.groupName.value.trim();
    const text = elements.groupMessage.value.trim();

    if (!groupName) {
        showToast("Digite o nome do grupo.");
        elements.groupName.focus();
        return;
    }

    if (!text) {
        showToast("Escreva uma divulgação.");
        elements.groupMessage.focus();
        return;
    }

    const groupId = seletorGrupo.value;

    if (!groupId) {
        showToast("Escolha um grupo. Se não tiver, crie um no chat.");
        return;
    }

    elements.shareGroup.disabled = true;
    elements.shareGroup.textContent = "Publicando...";

    try {
        await addDoc(collection(db, "posts"), {
            type: "group",
            groupName,
            groupId,
            text,
            uid: currentUser.uid,
            displayName: currentProfile.displayName,
            username: currentProfile.username,
            createdAt: serverTimestamp()
        });

        showToast("Divulgação publicada!");

        setTimeout(() => {
            window.location.href = "Meru.html";
        }, 900);

    } catch (error) {
        console.error("Erro ao publicar divulgação:", error);

        showToast(
            error.message ||
            "Não foi possível publicar. Tente novamente.",
            5000
        );

    } finally {
        elements.shareGroup.disabled = false;

        elements.shareGroup.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none"
                stroke="white" stroke-width="1.8"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="m22 2-7 20-4-9-9-4Z"/>
                <path d="M22 2 11 13"/>
            </svg>
            Publicar divulgação
        `;
    }
}

elements.shareGroup?.addEventListener("click", publishGroup);

/* GRUPOS DO USUÁRIO (entra no lugar do campo de link) */
const seletorGrupo = document.createElement("select");
seletorGrupo.id = "group-select";
seletorGrupo.style.cssText = "width:100%;padding:12px;border-radius:11px;background:#1c1c1c;color:#f2f1f7;border:1px solid #2a2a2a;font:inherit";
seletorGrupo.add(new Option("Escolha um grupo", ""));
elements.groupLink.before(seletorGrupo);
elements.groupLink.hidden = true;
elements.groupLink.style.display = "none";

const rotuloLink = document.querySelector('label[for="group-link"]');
if (rotuloLink) {
    rotuloLink.textContent = "Grupo do Meru";
    rotuloLink.htmlFor = "group-select";
}

// ao escolher, preenche o nome do grupo
seletorGrupo.addEventListener("change", () => {
    if (seletorGrupo.value) {
        elements.groupName.value = seletorGrupo.selectedOptions[0].text.slice(0, 50);
    }
});

authReady.then(async () => {
    if (!currentUser) return;

    const resultado = await buscarDocs(consulta(
        collection(db, "conversations"),
        onde("participants", "array-contains", currentUser.uid)
    ));

    resultado.forEach(item => {
        const grupo = item.data();
        if (grupo.type !== "group") return;
        seletorGrupo.add(new Option(grupo.name || grupo.groupName || "Grupo", item.id));
    });
}).catch(error => console.error("Erro ao carregar grupos:", error));

/* CÂMERA E GRAVAÇÃO DE SCROLLS */

async function startCamera() {
    if (activeMode !== "scrolls") return;

    if (!navigator.mediaDevices?.getUserMedia) {
        elements.cameraMessage.hidden = false;

        elements.cameraMessage.querySelector("h2").textContent =
            "Câmera indisponível";

        elements.cameraMessage.querySelector("p").textContent =
            "Abra o Meru por HTTPS ou localhost para usar a câmera.";

        return;
    }

    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: true
        });

        elements.camera.onplaying = () => elements.camera.classList.add("pronta");
        elements.camera.srcObject = cameraStream;
        elements.cameraMessage.hidden = true;

    } catch (error) {
        console.error("Erro ao abrir câmera:", error);

        elements.cameraMessage.hidden = false;

        elements.cameraMessage.querySelector("h2").textContent =
            "Não foi possível abrir a câmera";

        elements.cameraMessage.querySelector("p").textContent =
            "Confira as permissões e abra o site em uma conexão HTTPS.";
    }
}

function stopCamera() {
    if (
        mediaRecorder?.state === "recording" ||
        mediaRecorder?.state === "paused"
    ) {
        mediaRecorder.stop();
    }

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    if (elements.camera) {
        elements.camera.srcObject = null;
        elements.camera.classList.remove("pronta");
    }

    isPaused = false;
    elements.pause.disabled = true;
    elements.record.classList.remove("recording");
    elements.recordingIndicator.hidden = true;
}

function getSupportedVideoType() {
    const types = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4"
    ];

    return types.find(type =>
        window.MediaRecorder?.isTypeSupported?.(type)
    ) || "";
}

function beginRecording() {
    if (!cameraStream) {
        showToast("A câmera ainda não está pronta.");
        return;
    }

    if (!window.MediaRecorder) {
        showToast("Gravação não é compatível com este navegador.");
        return;
    }

    try {
        recordedChunks = [];

        const mimeType = getSupportedVideoType();

        mediaRecorder = new MediaRecorder(
            cameraStream,
            mimeType ? { mimeType } : undefined
        );

        mediaRecorder.addEventListener("dataavailable", event => {
            if (event.data?.size) {
                recordedChunks.push(event.data);
            }
        });

        mediaRecorder.addEventListener("stop", () => {
            if (!recordedChunks.length) {
                showToast("A gravação ficou vazia.");
                return;
            }

            const blob = new Blob(recordedChunks, {
                type: mediaRecorder.mimeType || "video/webm"
            });

            const videoFile = new File(
                [blob],
                `meru-scroll-${Date.now()}.webm`,
                { type: blob.type }
            );

            openVideoEditor(videoFile);
        }, { once: true });

        mediaRecorder.start();

        elements.record.classList.add("recording");
        elements.recordingIndicator.hidden = false;
        elements.recordingStatus.textContent = "Gravando";
        elements.pause.disabled = false;

        isPaused = false;

    } catch (error) {
        console.error("Erro ao iniciar gravação:", error);
        showToast("Não foi possível iniciar a gravação.");
    }
}

function toggleRecording() {
    if (!mediaRecorder || mediaRecorder.state === "inactive") {
        beginRecording();
        return;
    }

    if (mediaRecorder.state === "recording") {
        mediaRecorder.stop();

        elements.record.classList.remove("recording");
        elements.pause.disabled = true;
        elements.recordingIndicator.hidden = true;
    }
}

function togglePause() {
    if (!mediaRecorder) return;

    if (mediaRecorder.state === "recording") {
        mediaRecorder.pause();

        isPaused = true;

        elements.recordingIndicator.classList.add("paused");
        elements.recordingStatus.textContent = "Pausado";

    } else if (mediaRecorder.state === "paused") {
        mediaRecorder.resume();

        isPaused = false;

        elements.recordingIndicator.classList.remove("paused");
        elements.recordingStatus.textContent = "Gravando";
    }
}

function openVideoEditor(file) {
    const request = indexedDB.open("MeruMedia", 1);

    request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains("videos")) {
            database.createObjectStore("videos");
        }
    };

    request.onsuccess = () => {
        const database = request.result;

        const transaction = database.transaction(
            "videos",
            "readwrite"
        );

        transaction
            .objectStore("videos")
            .put(file, "pending-scroll");

        transaction.oncomplete = () => {
            database.close();
            window.location.href = "editar-scroll.html";
        };

        transaction.onerror = () => {
            database.close();
            showToast("Não foi possível preparar o vídeo.");
        };
    };

    request.onerror = () => {
        showToast("O armazenamento local não está disponível.");
    };
}

elements.record?.addEventListener("click", toggleRecording);
elements.pause?.addEventListener("click", togglePause);

elements.gallery?.addEventListener("click", () => {
    elements.videoInput.click();
});

elements.videoInput?.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("video/")) {
        showToast("Escolha um vídeo.");
        event.target.value = "";
        return;
    }

    openVideoEditor(file);
    event.target.value = "";
});

/* INICIALIZAÇÃO */

async function initializePage() {
    changeMode("scrolls");
    await authReady;
}

initializePage();

/* FILTROS DA CÂMERA (o editor já abre com o escolhido) */
window.montarFiltros($("camera-filtros"), elements.camera);
