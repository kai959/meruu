import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = initializeApp({
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53"
});
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const avisar = texto => $("aviso").textContent = texto;

// O ID é criado antes, para o link já aparecer
const grupo = doc(collection(db, "conversations"));
$("link").value = new URL("entrar-grupo.html?id=" + grupo.id, location.href).href;

let usuario = null;

onAuthStateChanged(auth, user => {
    if (!user) return location.href = "index.html";
    usuario = user;
    $("criar").disabled = false;
});

$("imagem").addEventListener("change", () => {
    const arquivo = $("imagem").files[0];
    if (!arquivo) return;

    if (!arquivo.type.startsWith("image/")) {
        $("imagem").value = "";
        return avisar("Escolha apenas imagens.");
    }

    $("foto").style.backgroundImage = `url(${URL.createObjectURL(arquivo)})`;
    $("fotoTexto").hidden = true;
    avisar("");
});

async function enviarFoto(arquivo) {
    const dados = new FormData();
    dados.append("file", arquivo);
    dados.append("upload_preset", "merusocial");

    const resposta = await fetch("https://api.cloudinary.com/v1_1/jvyomask/image/upload", {
        method: "POST",
        body: dados
    });
    if (!resposta.ok) throw new Error("Falha ao enviar a imagem.");

    return (await resposta.json()).secure_url;
}

$("criar").addEventListener("click", async () => {
    const nome = $("nome").value.trim();
    if (!nome) return avisar("Digite o nome do grupo.");

    $("criar").disabled = true;
    avisar("Criando...");

    try {
        const arquivo = $("imagem").files[0];
        const photoURL = arquivo ? await enviarFoto(arquivo) : null;
        const uid = usuario.uid;
        const perfil = (await getDoc(doc(db, "users", uid))).data() || {};

        await setDoc(grupo, {
            type: "group",
            name: nome,
            description: $("descricao").value.trim(),
            photoURL,
            inviteLink: $("link").value,
            participants: [uid],
            participantsData: {
                [uid]: {
                    uid,
                    displayName: perfil.displayName || "Usuário",
                    username: perfil.username || ""
                }
            },
            admins: [uid],
            createdBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            lastMessage: null,
            unreadCount: { [uid]: 0 },
            hiddenFor: [],
            blockedUsers: []
        });

        location.href = "chat.html";
    } catch (erro) {
        console.error(erro);
        avisar("Erro: " + (erro.code || erro.message));
        $("criar").disabled = false;
    }
});

