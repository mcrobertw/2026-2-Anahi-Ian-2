import { auth, db } from "./firebase-config.js";


import {
    createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const formulario = document.getElementById("formulario-registro");
const campoNombre = document.getElementById("nombre");
const campoCorreo = document.getElementById("correo");
const campoClave = document.getElementById("clave");
const campoConfirmar = document.getElementById("confirmar-clave");
const boton = document.getElementById("boton-registro");
const mensaje = document.getElementById("mensaje-registro");
const continuar = document.getElementById("continuar-registro");

if (new URLSearchParams(window.location.search).get("pedido") === "1") {
    continuar.href = "confirmar-pedido.html";
    continuar.textContent = "Continuar con mi pedido";
}

let cuentaPendiente = null;

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    const nombre = campoNombre.value.trim();
    const correo = campoCorreo.value.trim();
    const clave = campoClave.value;

    if (nombre.length < 2) {
        mensaje.textContent = "Escribe un nombre de al menos dos caracteres.";
        return;
    }

    if (!cuentaPendiente && clave !== campoConfirmar.value) {
        mensaje.textContent = "Las contraseñas no coinciden.";
        return;
    }

    boton.disabled = true;
    mensaje.textContent = "Guardando tu registro...";

    try {
        if (!cuentaPendiente) {
            const resultado = await createUserWithEmailAndPassword(
                auth, correo, clave
            );

            cuentaPendiente = resultado.user;

            campoCorreo.disabled = true;
            campoClave.disabled = true;
            campoConfirmar.disabled = true;
            campoClave.value = "";
            campoConfirmar.value = "";
        }

        const referencia = doc(db, "usuarios", cuentaPendiente.uid);
        const perfil = await getDocFromServer(referencia);

        if (!perfil.exists()) {
            await setDoc(referencia, {
                nombre: nombre,
                correo: cuentaPendiente.email,
                rol: "comprador",
                creadoEn: serverTimestamp()
            });
        }

        mensaje.textContent = "¡Tu cuenta y tu perfil se crearon correctamente!";
        formulario.hidden = true;
        continuar.hidden = false;

    } catch (error) {
        console.error("Error de registro:", error.code);

        if (cuentaPendiente) {
            mensaje.textContent =
                "La cuenta se creó, pero no pudimos confirmar el perfil. " +
                "No recargues la página. Revisa tu conexión y pulsa " +
                "Reintentar guardar perfil.";
            boton.textContent = "Reintentar guardar perfil";
        } else {
            const errores = {
                "auth/email-already-in-use": "Ese correo ya tiene una cuenta.",
                "auth/invalid-email": "El correo no tiene un formato válido.",
                "auth/weak-password": "La contraseña no cumple los requisitos de Firebase.",
                "auth/password-does-not-meet-requirements":
                    "La contraseña no cumple los requisitos de Firebase.",
                "auth/network-request-failed": "Revisa tu conexión a internet.",
                "auth/operation-not-allowed":
                    "Habilita Correo electrónico/contraseña en Firebase.",
                "auth/too-many-requests":
                    "Hubo demasiados intentos. Espera un momento."
            };

            mensaje.textContent =
                errores[error.code] || "No se pudo crear la cuenta. Intenta nuevamente.";
        }
    } finally {
        boton.disabled = false;
    }
});