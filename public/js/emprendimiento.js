import { auth, db } from "./firebase-config.js";
import { subirImagen } from "./cloudinary.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    setDoc,
    updateDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const formulario = document.getElementById("formulario-emprendimiento");
const campoNombre = document.getElementById("nombre");
const campoDescripcion = document.getElementById("descripcion");
const campoCategoria = document.getElementById("categoria");
const boton = document.getElementById("enviar-solicitud");
const mensaje = document.getElementById("mensaje-emprendimiento");
const enlaceLogin = document.getElementById("enlace-login");
const panelDatos = document.getElementById("datos-emprendimiento");
const facultad = document.getElementById("facultad-negocio");
const entrega = document.getElementById("entrega-negocio");
const logo = document.getElementById("logo-negocio");

function mostrarEmprendimiento(datos) {
    formulario.hidden = true;
    panelDatos.hidden = false;

    document.getElementById("nombre-guardado").textContent = datos.nombre;

    document.getElementById("descripcion-guardada").textContent =
        datos.descripcion;

    document.getElementById("categoria-guardada").textContent =
        "Categoría: " + datos.categoria;

    document.getElementById("estado-guardado").textContent =
        "Estado: " + datos.estado;
    document.getElementById("datos-publicos-negocio").textContent = datos.facultad || "";
    document.getElementById("motivo-revision").textContent =
        datos.estado !== "aprobado" ? datos.motivoRevision || "" : "";
    if (datos.estado === "observado") {
        campoNombre.value = datos.nombre;
        campoDescripcion.value = datos.descripcion;
        campoCategoria.value = datos.categoria;
        facultad.value = datos.facultad || "";
        entrega.value = datos.modalidad || "";
        formulario.hidden = false;
    }

    mensaje.textContent = datos.estado === "pendiente"
        ? "Tu solicitud está pendiente de revisión."
        : "Este es el estado actual de tu emprendimiento.";
}

onAuthStateChanged(auth, async function (usuario) {
    formulario.hidden = true;
    panelDatos.hidden = true;
    enlaceLogin.hidden = Boolean(usuario);

    if (!usuario) {
        mensaje.textContent = "Inicia sesión para registrar tu emprendimiento.";
        return;
    }

    mensaje.textContent = "Consultando tu emprendimiento...";

    try {
        const referencia = doc(db, "emprendimientos", usuario.uid);
        const documento = await getDocFromServer(referencia);

        if (auth.currentUser?.uid !== usuario.uid) {
            return;
        }

        if (documento.exists()) {
            mostrarEmprendimiento(documento.data());
        } else {
            mensaje.textContent = "Completa los datos de tu emprendimiento.";
            formulario.hidden = false;
        }
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            mensaje.textContent =
                "No pudimos consultar tu solicitud. " +
                "Revisa la conexión y actualiza la página.";
        }

        console.error("Error al consultar emprendimiento:", error.code);
    }
});

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    const usuario = auth.currentUser;

    if (!usuario) {
        mensaje.textContent = "Debes iniciar sesión.";
        return;
    }

    const nombre = campoNombre.value.trim();
    const descripcion = campoDescripcion.value.trim();
    const categoria = campoCategoria.value;

    if (nombre.length < 3 || descripcion.length < 10) {
        mensaje.textContent =
            "Escribe un nombre de al menos 3 caracteres " +
            "y una descripción de al menos 10.";
        return;
    }

    boton.disabled = true;
    mensaje.textContent = "Enviando solicitud...";

    try {
        const referencia = doc(db, "emprendimientos", usuario.uid);

        const existente = await getDocFromServer(referencia);

        const anterior = existente.data();
        if (existente.exists() && anterior.estado !== "observado") {
            if (auth.currentUser?.uid === usuario.uid) {
                mostrarEmprendimiento(existente.data());
            }
            return;
        }

        const datos = {
            nombre: nombre,
            descripcion: descripcion,
            categoria: categoria,
            propietarioId: usuario.uid,
            estado: "pendiente",
            facultad: facultad.value.trim(),
            modalidad: entrega.value,
            logoUrl: logo.files[0] ? await subirImagen(logo.files[0]) : anterior?.logoUrl || ""
        };

        if (auth.currentUser?.uid !== usuario.uid) return;
        if (anterior) {
            await updateDoc(referencia, datos);
        } else {
            await setDoc(referencia, { ...datos, creadoEn: serverTimestamp() });
        }

        if (auth.currentUser?.uid === usuario.uid) {
            mostrarEmprendimiento(datos);
        }
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            mensaje.textContent =
                "No pudimos confirmar el envío. Revisa la conexión " +
                "y vuelve a intentarlo. Si el problema continúa, " +
                "revisaremos las reglas de Firestore.";
        }

        console.error("Error al guardar emprendimiento:", error.code);
    } finally {
        boton.disabled = false;
    }
});
