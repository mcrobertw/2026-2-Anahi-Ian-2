import { auth, db } from "./firebase-config.js";
import { prepararImagen } from "./imagen-comprobante.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import {
    collection, query, where, getDocs, doc, getDocFromServer,
    setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const lista = document.getElementById("lista-comprobantes");
const mensaje = document.getElementById("mensaje-comprobantes");
const actualizar = document.getElementById("actualizar-comprobantes");
let version = 0;
let ocupado = false;

function sesionVigente(uid, turno) {
    return auth.currentUser?.uid === uid && version === turno;
}

function controles() {
    actualizar.disabled = ocupado || !auth.currentUser;
    lista.querySelectorAll("button, input").forEach(function (control) {
        control.disabled = ocupado;
    });
}

function texto(contenedor, contenido) {
    const p = document.createElement("p");
    p.textContent = contenido;
    contenedor.append(p);
}

function mostrarPedido(documento, uid, turno) {
    const pedido = documento.data();
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta";
    tarjeta.style.marginTop = "20px";

    const titulo = document.createElement("h3");
    titulo.textContent = "Pedido: " + documento.id;
    tarjeta.append(titulo);
    texto(tarjeta, "Total: $" + (pedido.totalCentavos / 100).toFixed(2));
    texto(tarjeta, "Pago: " + pedido.estadoPago + " · Estado: " + pedido.estado);
    texto(tarjeta, pedido.compradorId === uid ? "Este pedido es una compra tuya." : "Pedido recibido de: " + pedido.nombreCliente);

    const estado = document.createElement("p");
    estado.setAttribute("role", "status");

    const imagen = document.createElement("img");
    imagen.alt = "Comprobante de transferencia del pedido " + documento.id;
    imagen.hidden = true;
    imagen.style.cssText = "display:block;max-width:100%;max-height:700px;object-fit:contain;margin:20px auto";

    const ver = document.createElement("button");
    ver.type = "button";
    ver.textContent = "Ver comprobante guardado";
    const referencia = doc(db, "comprobantes", documento.id);

    ver.addEventListener("click", async function () {
        if (ocupado || !sesionVigente(uid, turno)) return;

        ocupado = true;
        controles();
        estado.textContent = "Consultando comprobante...";
        imagen.hidden = true;
        imagen.removeAttribute("src");

        try {
            const comprobante = await getDocFromServer(referencia);
            if (!sesionVigente(uid, turno)) return;

            if (!comprobante.exists()) {
                estado.textContent = "El comprador todavía no ha adjuntado un comprobante.";
                return;
            }

            const datos = comprobante.data();
            if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(datos.imagen) || datos.imagen.length > 250000) {
                throw new Error("El comprobante guardado no tiene un formato válido.");
            }

            imagen.src = datos.imagen;
            imagen.hidden = false;
            estado.textContent = "Revisa que la imagen sea legible. Guardado: " +
                (datos.actualizadoEn?.toDate().toLocaleString("es-EC") || "fecha no disponible");
        } catch (error) {
            if (sesionVigente(uid, turno)) estado.textContent = error.code
                ? "No se pudo consultar el comprobante. Revisa la conexión y los permisos."
                : error.message;
        } finally {
            if (sesionVigente(uid, turno)) { ocupado = false; controles(); }
        }
    });

    const volver = document.createElement("a");
    volver.className = "boton-enlace boton-secundario";
    volver.style.marginInlineStart = "12px";

    const paginaPedido = pedido.compradorId === uid
        ? "mis-pedidos.html"
        : "pedidos-vendedor.html";

    volver.href = paginaPedido + "?pedido=" + encodeURIComponent(documento.id);
    volver.textContent = "Volver al pedido";
    tarjeta.append(ver, volver);

    if (pedido.compradorId === uid && pedido.estadoPago === "pendiente" && pedido.estado !== "entregado") {
        const formulario = document.createElement("form");
        const etiqueta = document.createElement("label");
        const archivo = document.createElement("input");
        archivo.id = "imagen-" + documento.id;
        archivo.type = "file";
        archivo.accept = "image/jpeg,image/png,image/webp";
        archivo.required = true;
        etiqueta.htmlFor = archivo.id;
        etiqueta.textContent = "Selecciona el comprobante para adjuntar o reemplazar:";

        const guardar = document.createElement("button");
        guardar.type = "submit";
        guardar.textContent = "Guardar comprobante";
        formulario.append(etiqueta, archivo, guardar);

        formulario.addEventListener("submit", async function (evento) {
            evento.preventDefault();
            if (ocupado || !sesionVigente(uid, turno)) return;

            ocupado = true;
            controles();
            estado.textContent = "Preparando imagen...";

            try {
                const foto = await prepararImagen(archivo.files[0]);
                if (!sesionVigente(uid, turno)) return;

                estado.textContent = "Guardando comprobante...";
                await setDoc(referencia, { imagen: foto, actualizadoEn: serverTimestamp() });
                if (!sesionVigente(uid, turno)) return;

                imagen.src = foto;
                imagen.hidden = false;
                formulario.reset();
                estado.textContent = "Comprobante guardado. Comprueba que sea legible. El pago sigue pendiente hasta que el vendedor verifique el ingreso.";
            } catch (error) {
                if (sesionVigente(uid, turno)) estado.textContent = error.code
                    ? "No pudimos confirmar el guardado. Pulsa Ver comprobante guardado para comprobarlo. Si no aparece, revisa la conexión; el pedido también puede haber sido marcado como pagado."
                    : error.message;
            } finally {
                if (sesionVigente(uid, turno)) { ocupado = false; controles(); }
            }
        });

        tarjeta.append(formulario);
    }

    tarjeta.append(estado, imagen);
    lista.append(tarjeta);
}

async function cargarPedidos() {
    const uid = auth.currentUser?.uid;
    if (!uid || ocupado) return;

    const turno = ++version;
    ocupado = true;
    lista.replaceChildren();
    controles();
    mensaje.textContent = "Consultando tus pedidos por transferencia...";

    try {
        const resultados = await Promise.all([
            getDocs(query(collection(db, "pedidos"), where("compradorId", "==", uid))),
            getDocs(query(collection(db, "pedidos"), where("emprendimiento", "==", uid)))
        ]);

        if (!sesionVigente(uid, turno)) return;

        const pedidos = new Map();
        resultados.forEach(function (resultado) {
            resultado.docs.forEach(function (documento) {
                if (documento.data().metodoPago === "transferencia") pedidos.set(documento.id, documento);
            });
        });

        const documentos = Array.from(pedidos.values()).sort(function (a, b) {
            return (b.data().creadoEn?.toMillis() || 0) - (a.data().creadoEn?.toMillis() || 0);
        });
        documentos.forEach(function (documento) { mostrarPedido(documento, uid, turno); });
        mensaje.textContent = documentos.length ? "Selecciona el pedido correspondiente." : "Todavía no tienes pedidos por transferencia.";
    } catch (error) {
        if (sesionVigente(uid, turno)) mensaje.textContent = "No pudimos consultar los pedidos. Revisa tu conexión y pulsa Actualizar pedidos.";
    } finally {
        if (sesionVigente(uid, turno)) { ocupado = false; controles(); }
    }
}

actualizar.addEventListener("click", cargarPedidos);

onAuthStateChanged(auth, function (usuario) {
    version++;
    ocupado = false;
    lista.replaceChildren();
    controles();

    if (usuario) cargarPedidos();
    else mensaje.textContent = "Inicia sesión desde Mi cuenta para adjuntar o consultar tus comprobantes.";
});