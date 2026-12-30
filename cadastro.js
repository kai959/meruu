
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
    getFirestore,
    doc,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// FIREBASE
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
const db = getFirestore(app);

auth.languageCode = "pt-BR";

// ELEMENTOS
const form = document.getElementById("signup-form");
const steps = [...document.querySelectorAll(".step")];

const nextButton = document.getElementById("next-button");
const backButton = document.getElementById("back-button");
const finishButton = document.getElementById("finish-button");

const progressFill = document.getElementById("progress-fill");
const stepNumber = document.getElementById("step-number");
const stepPercent = document.getElementById("step-percent");
const message = document.getElementById("message");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const confirmPasswordInput = document.getElementById("confirm-password");
const displayNameInput = document.getElementById("display-name");
const usernameInput = document.getElementById("username");
const birthdateInput = document.getElementById("birthdate");

let currentStep = 1;
let submitting = false;

const persistenceReady = setPersistence(
    auth,
    browserLocalPersistence
);

// DATA MÁXIMA: HOJE
const today = new Date();

const localToday = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().slice(0, 10);

birthdateInput.max = localToday;

// MENSAGENS
function showMessage(text, type = "error") {
    message.textContent = text;
    message.className = `message ${type}`;
}

function clearMessage() {
    message.textContent = "";
    message.className = "message";
}

// ETAPAS
function showStep(step) {
    currentStep = step;

    steps.forEach((element) => {
        element.classList.toggle(
            "active",
            Number(element.dataset.step) === step
        );
    });

    const percent = step * 25;

    progressFill.style.width = `${percent}%`;
    stepNumber.textContent = `ETAPA ${step} DE 4`;
    stepPercent.textContent = `${percent}%`;

    backButton.hidden = step === 1;
    nextButton.hidden = step === 4;
    finishButton.hidden = step !== 4;

    clearMessage();
}

// VALIDAÇÕES
function validEmail() {
    const email = emailInput.value.trim();

    if (!email || !emailInput.checkValidity()) {
        showMessage("Digite um endereço de e-mail válido.");
        return false;
    }

    return true;
}

function validPassword() {
    const password = passwordInput.value;
    const confirmation = confirmPasswordInput.value;

    if (password.length < 6) {
        showMessage("A senha precisa ter pelo menos 6 caracteres.");
        return false;
    }

    if (password !== confirmation) {
        showMessage("As senhas não são iguais.");
        return false;
    }

    return true;
}

function validIdentity() {
    const displayName = displayNameInput.value.trim();
    const username = usernameInput.value;

    if (!displayName) {
        showMessage("Digite seu nome de usuário.");
        return false;
    }

    if (displayName.length > 30) {
        showMessage("O nome de usuário pode ter até 30 caracteres.");
        return false;
    }

    if (!/^[A-Za-z0-9._]{3,20}$/.test(username)) {
        showMessage(
            "O @ precisa ter de 3 a 20 caracteres: letras, números, ponto ou underline."
        );
        return false;
    }

    return true;
}

function validBirthdate() {
    const value = birthdateInput.value;

    if (!value) {
        showMessage("Informe sua data de nascimento.");
        return false;
    }

    if (value > localToday) {
        showMessage("A data de nascimento não pode ser no futuro.");
        return false;
    }

    return true;
}

// AVANÇAR
nextButton.addEventListener("click", () => {
    clearMessage();

    let valid = false;

    if (currentStep === 1) valid = validEmail();
    if (currentStep === 2) valid = validPassword();
    if (currentStep === 3) valid = validIdentity();

    if (valid) {
        showStep(currentStep + 1);
    }
});

// VOLTAR
backButton.addEventListener("click", () => {
    if (currentStep > 1 && !submitting) {
        showStep(currentStep - 1);
    }
});

// TRATAMENTO DOS ERROS
function getSignupError(error) {
    if (error.message === "USERNAME_ALREADY_TAKEN") {
        return "Esse @ já está sendo utilizado. Escolha outro.";
    }

    const errors = {
        "auth/email-already-in-use":
            "Esse e-mail já possui uma conta.",

        "auth/invalid-email":
            "O endereço de e-mail não é válido.",

        "auth/weak-password":
            "A senha precisa ter pelo menos 6 caracteres.",

        "auth/network-request-failed":
            "Falha na conexão. Verifique sua internet.",

        "permission-denied":
            "O Firestore negou a gravação. Verifique as regras.",

        "unavailable":
            "O Firestore está temporariamente indisponível."
    };

    return errors[error.code] ||
        `Erro: ${error.code || error.message || "desconhecido"}`;
}

// FINALIZAR CADASTRO
form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (submitting) return;

    clearMessage();

    if (currentStep !== 4 || !validBirthdate()) return;

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const displayName = displayNameInput.value.trim();
    const username = usernameInput.value;
    const birthdate = birthdateInput.value;

    submitting = true;

    finishButton.disabled = true;
    backButton.disabled = true;
    finishButton.textContent = "Criando sua conta...";

    let newUser = null;

    try {
        await persistenceReady;

        // CRIAR CONTA
        const credential = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        newUser = credential.user;

        // REFERÊNCIAS
        const usernameRef = doc(db, "usernames", username);
        const profileRef = doc(db, "users", newUser.uid);
        const publicProfileRef = doc(db, "publicUsers", newUser.uid);

        // RESERVAR @ E CRIAR PERFIS
        await runTransaction(db, async (transaction) => {
            const existingUsername = await transaction.get(usernameRef);

            if (existingUsername.exists()) {
                throw new Error("USERNAME_ALREADY_TAKEN");
            }

            // RESERVA DO @
            transaction.set(usernameRef, {
                uid: newUser.uid,
                username: username,
                createdAt: serverTimestamp()
            });

            // PERFIL PRIVADO
            transaction.set(profileRef, {
                uid: newUser.uid,
                email: email,
                displayName: displayName,
                username: username,
                birthdate: birthdate,
                createdAt: serverTimestamp()
            });

            // PERFIL PÚBLICO
            transaction.set(publicProfileRef, {
                uid: newUser.uid,
                displayName: displayName,
                username: username,
                createdAt: serverTimestamp()
            });
        });

        showMessage(
            "Conta criada com sucesso! Abrindo o Meru...",
            "success"
        );

        window.location.replace("Meru.html");

    } catch (error) {
        console.error("ERRO NO CADASTRO:", error);
        console.error("CÓDIGO:", error.code);
        console.error("MENSAGEM:", error.message);

        const errorText = getSignupError(error);

        if (error.message === "USERNAME_ALREADY_TAKEN") {
            showStep(3);
        } else if (
            error.code === "auth/email-already-in-use" ||
            error.code === "auth/invalid-email"
        ) {
            showStep(1);
        } else if (error.code === "auth/weak-password") {
            showStep(2);
        }

        showMessage(errorText);

        if (newUser) {
            console.warn(
                "A conta foi criada no Authentication, mas a gravação dos perfis pode ter falhado. UID:",
                newUser.uid
            );
        }

    } finally {
        submitting = false;

        finishButton.disabled = false;
        backButton.disabled = false;
        finishButton.textContent = "Criar minha conta";
    }
});

showStep(1);

/* ANIMAÇÃO DE ENTRADA */

function animarEntrada() {
    const elementos = [
        { seletor: ".brand", atraso: 100 },
        { seletor: ".card", atraso: 260 },
        { seletor: "footer", atraso: 430 }
    ];

    elementos.forEach(({ seletor, atraso }) => {
        const elemento = document.querySelector(seletor);

        if (!elemento) return;

        elemento.animate(
            [
                {
                    opacity: 0,
                    transform: "translateY(38px)"
                },
                {
                    opacity: 1,
                    transform: "translateY(0)"
                }
            ],
            {
                duration: 900,
                delay: atraso,
                easing: "cubic-bezier(.16, 1, .3, 1)",
                fill: "both"
            }
        );
    });

    document.documentElement.classList.remove("meru-loading");
}

animarEntrada();
