import { auth, db } from "./firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    collection,
    doc,
    getDocFromServer,
    getDocs,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const acceso = document.getElementById("acceso-ferias");
const panel = document.getElementById("panel-ferias");
const seccionLista = document.getElementById("seccion-ferias-publicadas");

const formulario = document.getElementById("formulario-feria");
const nombre = document.getElementById("nombre-feria");
const fecha = document.getElementById("fecha-feria");
const lugar = document.getElementById("lugar-feria");
const descripcion = document.getElementById("descripcion-feria");

const boton = document.getElementById("guardar-feria");
const actualizar = document.getElementById("actualizar-ferias");
const mensaje = document.getElementById("mensaje-feria");
const lista = document.getElementById("ferias-publicadas");

let administradorId = null;
let guardando = false;
let pendiente = null;
let numeroConsulta = 0;

function mismaCuenta(uid) {
    return auth.currentUser?.uid === uid &&
        administradorId === uid;
}

function actualizarControles() {
    const bloquear = guardando || pendiente !== null;

    nombre.disabled = bloquear;
    fecha.disabled = bloquear;
    lugar.disabled = bloquear;
    descripcion.disabled = bloquear;

    boton.disabled = guardando || !administradorId;
    actualizar.disabled = guardando || !administradorId;

    boton.textContent = guardando
        ? "Publicando..."
        : pendiente
            ? "Reintentar publicación"
            : "Publicar feria";
}

function agregarTexto(contenedor, texto) {
    const parrafo = document.createElement("p");
    parrafo.textContent = texto;
    contenedor.append(parrafo);
}

function formatearFecha(valor) {
    const partes = valor.split("-");
    return partes[2] + "/" + partes[1] + "/" + partes[0];
}

async function cargarFerias(uid) {
    const consulta = ++numeroConsulta;
    const resultado = await getDocs(collection(db, "ferias"));

    if (!mismaCuenta(uid) || consulta !== numeroConsulta) {
        return;
    }

    lista.replaceChildren();

    const documentos = resultado.docs.slice();

    documentos.sort(function (a, b) {
        return a.data().fecha.localeCompare(b.data().fecha);
    });

    if (documentos.length === 0) {
        lista.textContent = "Todavía no hay ferias publicadas.";
        return;
    }

    documentos.forEach(function (documento) {
        const feria = documento.data();

        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta";
        tarjeta.style.marginTop = "20px";

        const titulo = document.createElement("h3");
        titulo.textContent = feria.nombre;
        tarjeta.append(titulo);

        agregarTexto(tarjeta, "Fecha: " + formatearFecha(feria.fecha));
        agregarTexto(tarjeta, "Lugar: " + feria.lugar);
        agregarTexto(tarjeta, feria.descripcion);

        lista.append(tarjeta);
    });
}

onAuthStateChanged(auth, async function (usuario) {
    numeroConsulta++;
    administradorId = null;
    pendiente = null;
    panel.hidden = true;
    seccionLista.hidden = true;
    lista.replaceChildren();
    formulario.reset();
    mensaje.textContent = "";
    actualizarControles();

    if (!usuario) {
        acceso.textContent =
            "Inicia sesión con una cuenta de administrador.";
        return;
    }

    const uid = usuario.uid;
    acceso.textContent = "Comprobando permisos...";

    try {
        const perfil = await getDocFromServer(
            doc(db, "usuarios", uid)
        );

        if (auth.currentUser?.uid !== uid) {
            return;
        }

        if (
            !perfil.exists() ||
            perfil.data().rol !== "administrador"
        ) {
            acceso.textContent =
                "Solo el administrador puede publicar ferias.";
            return;
        }

        administradorId = uid;
        acceso.textContent = "";
        panel.hidden = false;
        seccionLista.hidden = false;
        actualizarControles();

        await cargarFerias(uid);
    } catch (error) {
        if (auth.currentUser?.uid === uid) {
            acceso.textContent =
                "No pudimos cargar la información. " +
                "Revisa la conexión y las reglas de Firebase.";
        }
    }
});

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    if (guardando || !administradorId) {
        return;
    }

    const uid = administradorId;

    if (!pendiente) {
        const datos = {
            nombre: nombre.value.trim(),
            fecha: fecha.value,
            lugar: lugar.value.trim(),
            descripcion: descripcion.value.trim(),
            creadoPor: uid
        };

        if (
            datos.nombre.length < 3 ||
            datos.nombre.length > 100 ||
            !fecha.validity.valid ||
            !datos.fecha ||
            datos.lugar.length < 3 ||
            datos.lugar.length > 150 ||
            datos.descripcion.length < 10 ||
            datos.descripcion.length > 500
        ) {
            mensaje.textContent = "Revisa los datos de la feria.";
            return;
        }

        pendiente = {
            referencia: doc(collection(db, "ferias")),
            datos: datos
        };
    }

    const intento = pendiente;
    guardando = true;
    actualizarControles();
    mensaje.textContent = "Publicando feria...";

    let publicada = false;

    try {
        const existente = await getDocFromServer(intento.referencia);

        if (!mismaCuenta(uid)) {
            return;
        }

        if (!existente.exists()) {
            await setDoc(intento.referencia, {
                ...intento.datos,
                creadoEn: serverTimestamp()
            });
        }

        if (!mismaCuenta(uid)) {
            return;
        }

        publicada = true;
        pendiente = null;
        formulario.reset();
        mensaje.textContent = "¡Feria publicada correctamente!";
    } catch (error) {
        console.error("Error al publicar feria:", error);

        if (mismaCuenta(uid)) {
            mensaje.textContent = error.code === "permission-denied"
                ? "Firebase rechazó la publicación. Revisa las reglas."
                : "No pudimos confirmar la publicación. " +
                  "Conserva esta página abierta y pulsa Reintentar publicación.";
        }
    } finally {
        guardando = false;
        actualizarControles();
    }

    if (publicada && mismaCuenta(uid)) {
        try {
            await cargarFerias(uid);
        } catch (error) {
            if (mismaCuenta(uid)) {
                mensaje.textContent =
                    "La feria se publicó. Pulsa Actualizar lista para verla.";
            }
        }
    }
});

actualizar.addEventListener("click", async function () {
    if (!administradorId || guardando) {
        return;
    }

    const uid = administradorId;
    actualizar.disabled = true;

    try {
        await cargarFerias(uid);
    } catch (error) {
        if (mismaCuenta(uid)) {
            mensaje.textContent =
                "No pudimos actualizar la lista. Revisa la conexión.";
        }
    } finally {
        actualizarControles();
    }
});