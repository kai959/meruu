
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence,
    sendPasswordResetEmail,
    GoogleAuthProvider,
    signInWithPopup
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

/* ANIMAÇÃO DE ENTRADA */

function animarEntrada() {
    const elementos = [
        { seletor: ".brand", atraso: 0 },
        { seletor: ".login-card", atraso: 160 },
        { seletor: "footer", atraso: 320 }
    ];

    elementos.forEach(({ seletor, atraso }) => {
        const elemento = document.querySelector(seletor);

        if (!elemento) return;

        elemento.animate(
            [
                { opacity: 0, transform: "translateY(32px)" },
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

/* Executa assim que o documento estiver pronto */

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", animarEntrada, { once: true });
} else {
    animarEntrada();
}

/* FIREBASE */

const firebaseConfig = {
    apiKey: "AIzaSyB1agWvZyirc-akCIGbsjy1fpa1RP-3HOc",
    authDomain: "meru-app1709.firebaseapp.com",
    projectId: "meru-app1709",
    storageBucket: "meru-app1709.firebasestorage.app",
    messagingSenderId: "777526580522",
    appId: "1:777526580522:web:d3875d8f83cab055d1fa53",
    measurementId: "G-KY0KXZL5PC"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const message = document.getElementById("auth-message");
const loginButton = document.getElementById("login-button");

let autenticacaoPronta = false;

function mostrarMensagem(texto, erro = true) {
    message.textContent = texto;
    message.style.color = erro ? "#ff5555" : "#7fffd4";
    message.classList.toggle("error", erro);
    message.classList.toggle("success", !erro);
}

/* SESSÃO */

async function iniciarAutenticacao() {
    try {
        await setPersistence(auth, browserLocalPersistence);

        onAuthStateChanged(auth, (user) => {
            autenticacaoPronta = true;

            if (user) {
                window.location.replace("Meru.html");
            }
        });
    } catch (error) {
        console.error("Erro na autenticação:", error);
        autenticacaoPronta = true;
        mostrarMensagem("Não foi possível verificar sua sessão.");
    }
}

iniciarAutenticacao();

/* LOGIN */

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!autenticacaoPronta) {
        mostrarMensagem("Aguarde a verificação da sessão.", false);
        return;
    }

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    loginButton.disabled = true;
    mostrarMensagem("Entrando...", false);

    try {
        await signInWithEmailAndPassword(auth, email, password);
        window.location.replace("Meru.html");
    } catch (error) {
        console.error(error);

        const mensagens = {
            "auth/invalid-credential": "E-mail ou senha incorretos.",
            "auth/user-not-found": "Conta não encontrada.",
            "auth/wrong-password": "Senha incorreta.",
            "auth/invalid-email": "E-mail inválido.",
            "auth/too-many-requests": "Muitas tentativas. Tente novamente mais tarde."
        };

        mostrarMensagem(mensagens[error.code] || "Não foi possível entrar.");
    } finally {
        loginButton.disabled = false;
    }
});

/* MOSTRAR OU ESCONDER SENHA */

document.getElementById("toggle-password").addEventListener("click", () => {
    const mostrando = passwordInput.type === "text";

    passwordInput.type = mostrando ? "password" : "text";

    document.getElementById("toggle-password").setAttribute(
        "aria-label",
        mostrando ? "Mostrar senha" : "Ocultar senha"
    );

    document.getElementById("toggle-password").classList.toggle(
        "showing",
        !mostrando
    );
});

/* RECUPERAR SENHA */

document.getElementById("forgot-password").addEventListener("click", async () => {
    const email = emailInput.value.trim();

    if (!email) {
        mostrarMensagem("Digite seu e-mail primeiro.");
        emailInput.focus();
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);
        mostrarMensagem("E-mail de recuperação enviado!", false);
    } catch (error) {
        console.error(error);
        mostrarMensagem("Não foi possível enviar o e-mail.");
    }
});

/* CADASTRO */

document.getElementById("signup-button").addEventListener("click", () => {
    window.location.href = "cadastro.html";
});

/* GOOGLE */

document.getElementById("google-login").addEventListener("click", async () => {
    try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        await signInWithPopup(auth, provider);
        window.location.replace("Meru.html");
    } catch (error) {
        console.error(error);
        mostrarMensagem("Não foi possível entrar com Google.");
    }
});
