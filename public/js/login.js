import { auth, db } from "./firebase-config.js";
import { Carrito } from "./carrito.js";
import { prepararImagen } from "./imagen-comprobante.js";

import {
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    updateDoc
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const formulario = document.getElementById("formulario-login");
const correo = document.getElementById("correo");
const clave = document.getElementById("clave");
const botonLogin = document.getElementById("boton-login");

const panelSesion = document.getElementById("sesion-activa");
const datosUsuario = document.getElementById("datos-usuario");
const mensaje = document.getElementById("mensaje-login");

const botonSalir = document.getElementById("cerrar-sesion");
const botonActualizar = document.getElementById("actualizar-perfil");
const perfilCuenta = document.getElementById("perfil-cuenta");
const formularioPerfil = document.getElementById("formulario-perfil");
const nombrePerfil = document.getElementById("perfil-nombre");
const facultadPerfil = document.getElementById("perfil-facultad");
const contactoPerfil = document.getElementById("perfil-contacto");
const fotoPerfil = document.getElementById("perfil-foto");
const fotoActual = document.getElementById("perfil-foto-actual");
const guardarPerfil = document.getElementById("guardar-perfil");

const accesos = document.getElementById("accesos-cuenta");
const accesosComprador = document.getElementById("accesos-comprador");
const accesosEmprendedor = document.getElementById("accesos-emprendedor");
const accesosAdministrador = document.getElementById("accesos-administrador");

const retornoAlPedido = new URLSearchParams(window.location.search).get("pedido") === "1";
const regresarPedido = document.getElementById("regresar-pedido");

if (retornoAlPedido) {
    document.getElementById("enlace-registro").href = "registro.html?pedido=1";
}

let numeroConsulta = 0;

function ocultarAccesos() {
    perfilCuenta.hidden = true;
    accesos.hidden = true;
    accesosComprador.hidden = true;
    accesosEmprendedor.hidden = true;
    accesosAdministrador.hidden = true;
}

async function cargarPerfil(usuario) {
    const consulta = ++numeroConsulta;

    ocultarAccesos();
    datosUsuario.textContent = "";
    botonActualizar.hidden = true;
    botonActualizar.disabled = true;
    mensaje.textContent = "Consultando tu perfil...";

    try {
        const referencia = doc(db, "usuarios", usuario.uid);
        const documento = await getDocFromServer(referencia);

        if (
            consulta !== numeroConsulta ||
            auth.currentUser?.uid !== usuario.uid
        ) {
            return;
        }

        if (!documento.exists()) {
            mensaje.textContent =
                "Tu cuenta existe, pero falta completar el perfil.";
            return;
        }

        const perfil = documento.data();

        const roles = {
            comprador: "comprador",
            emprendedor: "emprendedor",
            administrador: "administrador"
        };

        if (!Object.hasOwn(roles, perfil.rol)) {
            mensaje.textContent =
                "Tu perfil tiene un rol que no reconocemos. " +
                "Consulta al administrador.";
            return;
        }

        datosUsuario.textContent = "Hola, " + perfil.nombre + ".";
        formularioPerfil.reset();
        nombrePerfil.value = perfil.nombre;
        facultadPerfil.value = perfil.facultad || "";
        contactoPerfil.value = perfil.telefono || "";
        fotoActual.hidden = !perfil.fotoPerfil?.startsWith("data:image/jpeg;base64,");
        if (fotoActual.hidden) fotoActual.removeAttribute("src");
        else fotoActual.src = perfil.fotoPerfil;
        perfilCuenta.hidden = false;

        if (perfil.rol === "administrador") {
            datosUsuario.textContent += " Tu rol es: administrador.";
        }

        regresarPedido.hidden = !retornoAlPedido;
        accesos.hidden = false;
        accesosComprador.hidden = perfil.rol !== "comprador";
        accesosEmprendedor.hidden = perfil.rol !== "emprendedor";
        accesosAdministrador.hidden = perfil.rol !== "administrador";

        mensaje.textContent = "";
    } catch (error) {
        console.error("Error al consultar perfil:", error);

        if (
            consulta === numeroConsulta &&
            auth.currentUser?.uid === usuario.uid
        ) {
            mensaje.textContent =
                "Tu sesión está activa, pero no pudimos consultar " +
                "el perfil. Revisa tu conexión y vuelve a intentarlo.";
            botonActualizar.hidden = false;
        }
    } finally {
        if (
            consulta === numeroConsulta &&
            auth.currentUser?.uid === usuario.uid
        ) {
            botonActualizar.disabled = false;
        }
    }
}

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    if (botonLogin.disabled) {
        return;
    }

    botonLogin.disabled = true;
    mensaje.textContent = "Iniciando sesión...";

    try {
        await signInWithEmailAndPassword(
            auth,
            correo.value.trim(),
            clave.value
        );

        clave.value = "";
    } catch (error) {
        const errores = {
            "auth/invalid-credential":
                "Correo o contraseña incorrectos.",
            "auth/user-not-found":
                "Correo o contraseña incorrectos.",
            "auth/wrong-password":
                "Correo o contraseña incorrectos.",
            "auth/invalid-email":
                "Revisa el formato del correo.",
            "auth/user-disabled":
                "Esta cuenta está deshabilitada.",
            "auth/too-many-requests":
                "Espera un momento antes de intentar otra vez.",
            "auth/network-request-failed":
                "Revisa tu conexión a internet."
        };

        mensaje.textContent =
            errores[error.code] || "No se pudo iniciar sesión.";
    } finally {
        botonLogin.disabled = false;
    }
});

onAuthStateChanged(auth, function (usuario) {
    numeroConsulta++;

    formulario.hidden = Boolean(usuario);
    panelSesion.hidden = !usuario;
    regresarPedido.hidden = true;
    datosUsuario.textContent = "";
    clave.value = "";
    ocultarAccesos();

    if (!usuario) {
        mensaje.textContent = "Ingresa con tu cuenta de FeriaViva.";
        return;
    }

    cargarPerfil(usuario);
});

botonActualizar.addEventListener("click", function () {
    const usuario = auth.currentUser;

    if (usuario && !botonActualizar.disabled) {
        cargarPerfil(usuario);
    }
});

formularioPerfil.addEventListener("submit", async function (evento) {
    evento.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!uid || guardarPerfil.disabled) return;
    const nombre = nombrePerfil.value.trim();
    const telefono = contactoPerfil.value.trim();
    if (nombre.length < 2 || (telefono && !/^[0-9+() -]{7,20}$/.test(telefono))) {
        mensaje.textContent = "Revisa el nombre y el número de contacto.";
        return;
    }
    guardarPerfil.disabled = true;
    try {
        const cambios = { nombre, facultad: facultadPerfil.value.trim(), telefono };
        if (fotoPerfil.files[0]) cambios.fotoPerfil = await prepararImagen(fotoPerfil.files[0]);
        if (auth.currentUser?.uid !== uid) return;
        await updateDoc(doc(db, "usuarios", uid), cambios);
        if (auth.currentUser?.uid !== uid) return;
        datosUsuario.textContent = "Hola, " + nombre + ".";
        if (cambios.fotoPerfil) {
            fotoActual.src = cambios.fotoPerfil;
            fotoActual.hidden = false;
            fotoPerfil.value = "";
        }
        mensaje.textContent = "Perfil actualizado.";
    } catch (error) {
        if (auth.currentUser?.uid === uid) mensaje.textContent = error.code
            ? "No pudimos actualizar tu perfil. Intenta nuevamente."
            : error.message;
    } finally {
        guardarPerfil.disabled = false;
    }
});

botonSalir.addEventListener("click", async function () {
    if (botonSalir.disabled) {
        return;
    }

    botonSalir.disabled = true;

    try {
        await signOut(auth);
        new Carrito().vaciar();
    } catch (error) {
        mensaje.textContent =
            "No se pudo cerrar sesión. Intenta nuevamente.";
    } finally {
        botonSalir.disabled = false;
    }
});
