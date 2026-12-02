import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import {
    addDoc, collection, doc, getDocFromServer, getDocs, limit, query, runTransaction,
    serverTimestamp, startAfter, updateDoc, where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const productoId = new URLSearchParams(location.search).get("producto");
const formulario = document.getElementById("formulario-reporte");
const estado = document.getElementById("estado-comunidad");
const panel = document.getElementById("panel-comunidad");
const reportes = document.getElementById("reportes-pendientes");
const usuarios = document.getElementById("lista-usuarios");
const masUsuarios = document.getElementById("mas-usuarios");
const volverProducto = document.getElementById("volver-producto");
const TAMANO = 20;
let paginaFinal;
let turno = 0;

function elemento(etiqueta, texto) {
    const nodo = document.createElement(etiqueta);
    nodo.textContent = texto;
    return nodo;
}

async function cargarUsuarios(actual) {
    masUsuarios.disabled = true;
    try {
        const pagina = paginaFinal ? [startAfter(paginaFinal), limit(TAMANO)] : [limit(TAMANO)];
        const resultado = await getDocs(query(collection(db, "usuarios"), ...pagina));
        if (actual !== turno) return;
        for (const referencia of resultado.docs) {
            const datos = referencia.data();
            const item = elemento("li", datos.nombre + " · " + datos.rol);
            if (datos.rol === "comprador") {
                const habilitar = elemento("button", "Habilitar como emprendedor");
                habilitar.className = "boton-secundario";
                habilitar.type = "button";
                habilitar.addEventListener("click", async () => {
                    habilitar.disabled = true;
                    try {
                        const negocio = await getDocFromServer(doc(db, "emprendimientos", referencia.id));
                        if (actual !== turno) return;
                        if (negocio.data()?.estado !== "aprobado") {
                            estado.textContent = "Primero aprueba la solicitud del emprendimiento.";
                            return;
                        }
                        await updateDoc(referencia.ref, { rol: "emprendedor" });
                        if (actual === turno) {
                            item.textContent = datos.nombre + " · emprendedor";
                            estado.textContent = "Rol actualizado.";
                        }
                    } catch {
                        if (actual === turno) estado.textContent = "No pudimos cambiar el rol.";
                    } finally {
                        habilitar.disabled = false;
                    }
                });
                item.append(" ", habilitar);
            }
            usuarios.append(item);
        }
        paginaFinal = resultado.docs.at(-1) ?? paginaFinal;
        masUsuarios.hidden = resultado.size < TAMANO;
    } catch {
        if (actual === turno) estado.textContent = "No pudimos consultar los usuarios.";
    } finally {
        if (actual === turno) masUsuarios.disabled = false;
    }
}

async function cargarReportes(actual) {
    try {
        const resultado = await getDocs(query(collection(db, "reportes"), where("estado", "==", "pendiente"), limit(TAMANO)));
        if (actual !== turno) return;
        reportes.replaceChildren();
        if (resultado.empty) reportes.append(elemento("p", "No hay reportes pendientes."));
        for (const reporte of resultado.docs) {
            const datos = reporte.data();
            const ficha = elemento("article", "");
            ficha.className = "tarjeta";
            const producto = elemento("a", "Ver producto");
            producto.href = "productos.html?producto=" + encodeURIComponent(datos.productoId);
            const acciones = elemento("div", "");
            acciones.className = "acciones-admin";
            for (const ocultar of [false, true]) {
                const boton = elemento("button", ocultar ? "Ocultar del catálogo" : "Cerrar reporte");
                boton.type = "button";
                boton.addEventListener("click", async () => {
                    const uid = auth.currentUser?.uid;
                    if (!uid || actual !== turno) return;
                    for (const control of acciones.children) control.disabled = true;
                    try {
                        await runTransaction(db, async transaccion => {
                            const vigente = await transaccion.get(reporte.ref);
                            if (vigente.data()?.estado !== "pendiente") return;
                            if (auth.currentUser?.uid !== uid) return;
                            if (ocultar) transaccion.update(doc(db, "productos", datos.productoId), { moderado: true });
                            transaccion.update(reporte.ref, {
                                estado: ocultar ? "ocultado" : "resuelto",
                                revisadoPor: uid, revisadoEn: serverTimestamp()
                            });
                        });
                        if (actual !== turno) return;
                        estado.textContent = "Reporte revisado.";
                        await cargarReportes(actual);
                    } catch {
                        if (actual === turno) estado.textContent = "No pudimos guardar la revisión.";
                    } finally {
                        for (const control of acciones.children) control.disabled = false;
                    }
                });
                acciones.append(boton);
            }
            ficha.append(producto, elemento("p", datos.motivo), acciones);
            reportes.append(ficha);
        }
    } catch {
        if (actual === turno) estado.textContent = "No pudimos consultar los reportes.";
    }
}

onAuthStateChanged(auth, async usuario => {
    const actual = ++turno;
    formulario.reset();
    formulario.hidden = true;
    panel.hidden = true;
    usuarios.replaceChildren();
    reportes.replaceChildren();
    masUsuarios.hidden = true;
    volverProducto.hidden = true;
    paginaFinal = null;
    estado.textContent = "Comprobando sesión…";
    if (!usuario) {
        estado.textContent = "Inicia sesión desde Mi cuenta para continuar.";
        return;
    }
    if (productoId && !productoId.includes("/")) {
        document.getElementById("titulo-comunidad").textContent = "Reportar publicación";
        volverProducto.href = "productos.html?producto=" + encodeURIComponent(productoId);
        volverProducto.hidden = false;
        formulario.hidden = false;
        estado.textContent = "";
        return;
    }
    try {
        const perfil = await getDocFromServer(doc(db, "usuarios", usuario.uid));
        if (actual !== turno) return;
        if (perfil.data()?.rol !== "administrador") {
            estado.textContent = "Esta vista está disponible para el administrador.";
            return;
        }
        panel.hidden = false;
        estado.textContent = "";
        await Promise.all([cargarUsuarios(actual), cargarReportes(actual)]);
    } catch {
        if (actual === turno) estado.textContent = "No pudimos comprobar tus permisos.";
    }
});

masUsuarios.addEventListener("click", () => cargarUsuarios(turno));
formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    const uid = auth.currentUser?.uid;
    const actual = turno;
    const boton = formulario.querySelector("button");
    const motivo = document.getElementById("motivo-reporte").value.trim();
    if (!uid || formulario.hidden || boton.disabled) return;
    if (motivo.length < 5) {
        estado.textContent = "Describe el problema con al menos 5 caracteres.";
        return;
    }
    boton.disabled = true;
    try {
        await addDoc(collection(db, "reportes"), {
            productoId, autorId: uid, motivo, estado: "pendiente", creadoEn: serverTimestamp()
        });
        if (actual !== turno) return;
        formulario.reset();
        formulario.hidden = true;
        estado.textContent = "Reporte enviado.";
    } catch {
        if (actual === turno) estado.textContent = "No pudimos enviar tu reporte.";
    } finally {
        boton.disabled = false;
    }
});
