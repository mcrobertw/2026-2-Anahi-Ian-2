import { auth, db } from "./firebase-config.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    collection,
    doc,
    getDocFromServer,
    getDocs,
    query,
    where,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const mensaje = document.getElementById("mensaje-admin");
const panel = document.getElementById("panel-admin");
const lista = document.getElementById("lista-solicitudes");
const enlaceAcceso = document.getElementById("acceso-admin");
const botonActualizar = document.getElementById("actualizar-solicitudes");

let administradorId = null;

function crearTexto(etiqueta, texto) {
    const elemento = document.createElement(etiqueta);
    elemento.textContent = texto;
    return elemento;
}

async function resolverSolicitud(id, nuevoEstado, motivo) {
    const uid = administradorId;
    if (
        !uid ||
        auth.currentUser?.uid !== uid
    ) {
        throw new Error("Debes iniciar sesión como administrador.");
    }

    if (!["aprobado", "rechazado", "observado"].includes(nuevoEstado)) {
        throw new Error("Estado no válido.");
    }

    await runTransaction(db, async function (transaccion) {
        const referencia = doc(db, "emprendimientos", id);
        const documento = await transaccion.get(referencia);

        if (!documento.exists()) {
            throw new Error("La solicitud ya no existe.");
        }

        const solicitud = documento.data();

        if (solicitud.estado !== "pendiente") {
            throw new Error("Esta solicitud ya fue revisada. Actualiza la lista.");
        }

        if (solicitud.propietarioId !== id) {
            throw new Error("El propietario no coincide con la solicitud.");
        }

        if (nuevoEstado === "aprobado") {
            const referenciaUsuario = doc(db, "usuarios", id);
            const documentoUsuario = await transaccion.get(referenciaUsuario);

            if (!documentoUsuario.exists()) {
                throw new Error("No se encontró el perfil del propietario.");
            }

            const rol = documentoUsuario.data().rol;

            if (!["comprador", "emprendedor"].includes(rol)) {
                throw new Error("El propietario no tiene un rol compatible.");
            }

            if (rol === "comprador") {
                transaccion.update(referenciaUsuario, {
                    rol: "emprendedor"
                });
            }
        }

        transaccion.update(referencia, {
            estado: nuevoEstado,
            motivoRevision: motivo,
            revisadoEn: serverTimestamp(),
            revisadoPor: uid
        });
    });
}

function mostrarSolicitud(id, datos) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta";

    tarjeta.append(
        crearTexto("h3", datos.nombre),
        crearTexto("p", datos.descripcion),
        crearTexto("p", "Categoría: " + datos.categoria)
    );

    const acciones = document.createElement("div");
    acciones.className = "acciones-admin";
    if (datos.facultad) tarjeta.append(crearTexto("p", datos.facultad));
    const etiqueta = crearTexto("label", "Motivo si solicitas cambios o rechazas");
    const motivo = document.createElement("textarea");
    motivo.id = "motivo-" + id;
    motivo.rows = 2;
    motivo.maxLength = 300;
    etiqueta.htmlFor = motivo.id;
    tarjeta.append(etiqueta, motivo);

    const aprobar = document.createElement("button");
    aprobar.type = "button";
    aprobar.textContent = "Aprobar";

    const rechazar = document.createElement("button");
    rechazar.type = "button";
    rechazar.textContent = "Rechazar";
    const observar = document.createElement("button");
    observar.type = "button";
    observar.className = "boton-secundario";
    observar.textContent = "Pedir correcciones";

    async function responder(estado) {
        const nota = estado === "aprobado" ? "" : motivo.value.trim();
        if (estado !== "aprobado" && nota.length < 5) {
            mensaje.textContent = "Escribe un motivo de al menos 5 caracteres.";
            motivo.focus();
            return;
        }
        aprobar.disabled = true;
        rechazar.disabled = true;
        observar.disabled = true;
        mensaje.textContent = "Guardando decisión...";

        try {
            await resolverSolicitud(id, estado, nota);

            tarjeta.remove();

            mensaje.textContent = estado === "aprobado"
                ? "Emprendimiento aprobado y propietario habilitado como emprendedor."
                : estado === "observado" ? "Se enviaron las observaciones." : "Solicitud rechazada.";

            if (lista.children.length === 0) {
                lista.textContent = "No quedan solicitudes en esta lista.";
            }
        } catch (error) {
            mensaje.textContent = error.code === "permission-denied"
                ? "No tienes permiso. Comprueba tu cuenta y las reglas publicadas."
                : error.message;

            aprobar.disabled = false;
            rechazar.disabled = false;
            observar.disabled = false;
        }
    }

    aprobar.addEventListener("click", function () {
        responder("aprobado");
    });

    rechazar.addEventListener("click", function () {
        responder("rechazado");
    });

    observar.addEventListener("click", () => responder("observado"));
    acciones.append(aprobar, observar, rechazar);
    tarjeta.append(acciones);
    lista.append(tarjeta);
}

async function cargarSolicitudes() {
    const usuarioId = administradorId;

    if (!usuarioId || auth.currentUser?.uid !== usuarioId) {
        return;
    }

    botonActualizar.disabled = true;
    lista.replaceChildren();
    mensaje.textContent = "Consultando solicitudes pendientes...";

    try {
        const consulta = query(
            collection(db, "emprendimientos"),
            where("estado", "==", "pendiente")
        );

        const resultado = await getDocs(consulta);

        if (
            administradorId !== usuarioId ||
            auth.currentUser?.uid !== usuarioId
        ) {
            return;
        }

        resultado.forEach(function (documento) {
            mostrarSolicitud(documento.id, documento.data());
        });

        mensaje.textContent = resultado.empty
            ? "No hay solicitudes pendientes."
            : "Revisa cada solicitud antes de tomar una decisión.";
    } catch (error) {
        if (administradorId === usuarioId) {
            mensaje.textContent =
                "No pudimos cargar las solicitudes. " +
                "Revisa tu conexión y las reglas publicadas.";
        }

        console.error("Error al consultar solicitudes:", error.code);
    } finally {
        botonActualizar.disabled = false;
    }
}

onAuthStateChanged(auth, async function (usuario) {
    administradorId = null;
    panel.hidden = true;
    enlaceAcceso.hidden = true;
    lista.replaceChildren();

    if (!usuario) {
        mensaje.textContent = "Inicia sesión con tu cuenta de administrador.";
        enlaceAcceso.hidden = false;
        return;
    }

    mensaje.textContent = "Comprobando permisos...";

    try {
        const perfil = await getDocFromServer(
            doc(db, "usuarios", usuario.uid)
        );

        if (auth.currentUser?.uid !== usuario.uid) {
            return;
        }

        if (!perfil.exists() || perfil.data().rol !== "administrador") {
            mensaje.textContent = "Esta sección requiere una cuenta de administrador.";
            enlaceAcceso.hidden = false;
            return;
        }

        administradorId = usuario.uid;
        panel.hidden = false;
        await cargarSolicitudes();
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            mensaje.textContent =
                "No pudimos comprobar tus permisos. Actualiza la página.";
        }
    }
});

botonActualizar.addEventListener("click", cargarSolicitudes);
