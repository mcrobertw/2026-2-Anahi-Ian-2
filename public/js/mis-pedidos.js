import { auth, db } from "./firebase-config.js";
import { mostrarLugarPedido } from "./ubicacion-pedido.js";
import { Pedido, crearSeguimiento } from "./estados-pedido.js";
import { devolverStock } from "./pedidos.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    runTransaction,
    query,
    where,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const lista = document.getElementById("mis-pedidos");
const mensaje = document.getElementById("mensaje-mis-pedidos");
const boton = document.getElementById("actualizar-mis-pedidos");
const nombreComprador = document.getElementById("nombre-comprador");
const pedidoElegido = new URLSearchParams(window.location.search).get("pedido");

if (pedidoElegido) {
    document.getElementById("titulo-mis-pedidos").textContent = "Estado de tu pedido";
    document.getElementById("volver-mis-pedidos").hidden = false;
}

let consultaActual = 0;
const fotosProductos = new Map();

function miniaturaPedido(id, nombre) {
    const marco = document.createElement("div");
    marco.className = "miniatura-pedido";
    marco.title = nombre;
    const icono = document.createElement("span");
    icono.className = "icono icono-pedido";
    icono.setAttribute("aria-hidden", "true");
    marco.append(icono);

    if (!fotosProductos.has(id)) {
        const foto = getDoc(doc(db, "productos", id)).then(function (producto) {
            const url = producto.data()?.imagenUrl;
            return typeof url === "string" && url.startsWith("https://res.cloudinary.com/") ? url : "";
        }).catch(function () { return ""; });
        fotosProductos.set(id, foto);
    }

    fotosProductos.get(id).then(function (url) {
        if (!url || !marco.isConnected) return;
        const imagen = document.createElement("img");
        imagen.alt = nombre;
        imagen.hidden = true;
        imagen.addEventListener("load", function () {
            icono.hidden = true;
            imagen.hidden = false;
        });
        imagen.src = url;
        marco.append(imagen);
    });

    return marco;
}

async function confirmarRecepcion(id, control) {
    const usuario = auth.currentUser;
    if (!usuario || !window.confirm("¿Ya recibiste los productos de este pedido?")) {
        return;
    }

    control.disabled = true;
    mensaje.textContent = "Confirmando recepción…";

    try {
        const referencia = doc(db, "pedidos", id);
        await runTransaction(db, async function (transaccion) {
            const documento = await transaccion.get(referencia);
            const pedido = documento.data();

            if (auth.currentUser?.uid !== usuario.uid || pedido?.compradorId !== usuario.uid) {
                throw new Error("Este pedido pertenece a otra cuenta.");
            }

            if (pedido.estado === "recibido") {
                return;
            }

            if (pedido.estado !== "entregado" || pedido.estadoPago !== "pagado") {
                throw new Error("El emprendimiento debe registrar la entrega primero.");
            }

            transaccion.update(referencia, {
                estado: "recibido",
                estadoActualizadoEn: serverTimestamp(),
                estadoActualizadoPor: usuario.uid
            });
        });

        if (auth.currentUser?.uid === usuario.uid) {
            await cargarMisPedidos("Confirmaste la recepción del pedido.");
        }
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            mensaje.textContent = error.code
                ? "No pudimos confirmar la recepción. Intenta nuevamente."
                : error.message;
            control.disabled = false;
        }
    }
}

function puedeCancelarCompra(pedido) {
    return pedido.estado === "pendiente" &&
        pedido.estadoPago === "pendiente" && pedido.metodoPago === "efectivo";
}

async function cancelarCompra(id, control) {
    const usuario = auth.currentUser;
    if (!usuario || control.disabled) return;
    if (!window.confirm("¿Quieres cancelar este pedido? Las unidades volverán al stock.")) return;

    control.disabled = true;
    mensaje.textContent = "Cancelando pedido...";

    try {
        const referencia = doc(db, "pedidos", id);
        await runTransaction(db, async function (transaccion) {
            const documento = await transaccion.get(referencia);
            const pedido = documento.data();

            if (auth.currentUser?.uid !== usuario.uid || pedido?.compradorId !== usuario.uid) {
                throw new Error("Este pedido pertenece a otra cuenta.");
            }

            if (!puedeCancelarCompra(pedido)) {
                throw new Error("El pedido ya no admite cancelación desde tu cuenta. Actualiza tus pedidos.");
            }

            await devolverStock(transaccion, pedido, id);
            transaccion.update(referencia, {
                estado: "cancelado",
                motivoCancelacion: "Cancelado por el comprador.",
                estadoActualizadoEn: serverTimestamp(),
                estadoActualizadoPor: usuario.uid
            });
        });

        if (auth.currentUser?.uid === usuario.uid) {
            await cargarMisPedidos("Cancelaste el pedido. Las unidades volvieron al stock.");
        }
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            console.error("Error al cancelar el pedido:", error);
            mensaje.textContent = error.code === "permission-denied"
                ? "Firestore rechazó la cancelación (permission-denied)."
                : "No se guardó la cancelación. " + (error.code || error.message);
            mensaje.scrollIntoView({ block: "center" });
            control.disabled = false;
        }
    }
}

function agregarTexto(contenedor, texto) {
    const parrafo = document.createElement("p");
    parrafo.textContent = texto;
    contenedor.append(parrafo);
}

function mostrarPedido(documento) {
    const pedido = documento.data();

    const tarjeta = document.createElement("article");
    tarjeta.className = pedidoElegido ? "tarjeta tarjeta-pedido seguimiento-detalle" : "tarjeta tarjeta-pedido resumen-comprador";

    const titulo = document.createElement("h3");
    titulo.textContent = "Pedido: " + documento.id;
    const estado = document.createElement("span");
    estado.className = "estado-insignia";
    estado.dataset.estado = pedido.estado;
    estado.textContent = new Pedido(pedido).estado.etiqueta;
    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-pedido";
    const ficha = document.createElement("div");
    ficha.append(titulo);
    const fecha = pedido.creadoEn?.toDate();

    if (fecha) {
        agregarTexto(ficha, "Realizado el " + fecha.toLocaleDateString("es-EC"));
    }

    const insignia = document.createElement("span");
    insignia.className = "insignia-paquete";
    insignia.setAttribute("aria-hidden", "true");
    const caja = document.createElement("span");
    caja.className = "icono icono-pedido";
    insignia.append(caja);
    cabecera.append(insignia, ficha, estado);
    tarjeta.append(cabecera);

    if (!pedidoElegido) {
        const resumen = document.createElement("div");
        resumen.className = "resumen-productos-pedido";
        const miniaturas = document.createElement("div");
        miniaturas.className = "miniaturas-pedido";

        pedido.productoIds.slice(0, 3).forEach(function (id) {
            miniaturas.append(miniaturaPedido(id, pedido.detalles[id].nombre));
        });

        const importe = document.createElement("strong");
        importe.textContent = "$" + (pedido.totalCentavos / 100).toFixed(2);
        const enlace = document.createElement("a");
        enlace.className = "boton-enlace boton-secundario";
        enlace.href = "mis-pedidos.html?pedido=" + encodeURIComponent(documento.id);
        enlace.textContent = "Ver detalle →";
        resumen.append(miniaturas, importe, enlace);
        tarjeta.append(resumen);
        lista.append(tarjeta);
        return;
    }

    agregarTexto(tarjeta, (pedido.tipoEntrega === "entrega" ? "Recibe: " : "Retira: ") + pedido.nombreCliente);

    pedido.productoIds.forEach(function (id) {
        const detalle = pedido.detalles[id];
        const subtotal = detalle.precioCentavos * detalle.cantidad / 100;

        agregarTexto(
            tarjeta,
            detalle.nombre + " × " + detalle.cantidad +
            " — $" + subtotal.toFixed(2)
        );
    });

    agregarTexto(
        tarjeta,
        "Total: $" + (pedido.totalCentavos / 100).toFixed(2)
    );

    agregarTexto(
        tarjeta,
        "Forma de pago: " +
        (
            pedido.metodoPago === "efectivo"
                ? "Efectivo al recibir el pedido"
                : "Transferencia bancaria"
        )
    );

    agregarTexto(
        tarjeta,
        "Pago: " +
        (pedido.estado === "cancelado" ? "Sin confirmar" : pedido.estadoPago === "pagado" ? "Pagado" : "Pendiente")
    );

    const explicaciones = {
        pendiente: ["Tu pedido fue registrado", "El emprendimiento debe aceptarlo para comenzar."],
        aceptado: ["El emprendimiento aceptó tu pedido", "Podrás ver cuándo empiece la preparación."],
        preparando: ["Tu pedido está en preparación", "El emprendimiento está preparando tus productos."],
        listo: pedido.tipoEntrega === "entrega"
            ? ["Tu pedido está listo para entregar", "Coordina la entrega con el emprendimiento."]
            : ["Tu pedido está listo para retirar", "Coordina el retiro con el emprendimiento."],
        entregado: ["El emprendimiento marcó el pedido como entregado", "Si ya tienes tus productos, confirma la recepción."],
        recibido: ["Confirmaste que recibiste tu pedido", "Puedes consultar los detalles del pedido desde tu cuenta."],
        cancelado: [
            pedido.estadoActualizadoPor === pedido.compradorId
                ? "Cancelaste este pedido"
                : "El emprendimiento canceló tu pedido",
            "Motivo: " + (pedido.motivoCancelacion || "Sin motivo registrado.")
        ]
    };

    const seguimiento = crearSeguimiento(pedido.estado);
    const bloque = document.createElement("div");
    bloque.className = "mensaje-seguimiento";
    const ilustracion = document.createElement("img");
    ilustracion.src = "img/retiro-feria.jpg";
    ilustracion.alt = "";
    const texto = document.createElement("div");
    const [tituloEstado, descripcion] = explicaciones[pedido.estado];
    const tituloSeguimiento = document.createElement("h2");
    tituloSeguimiento.textContent = tituloEstado;
    texto.append(tituloSeguimiento);
    agregarTexto(texto, descripcion);

    if (pedido.estado === "cancelado") {
        bloque.classList.add("mensaje-cancelado");
    } else {
        bloque.append(ilustracion);
    }

    bloque.append(texto);
    tarjeta.prepend(bloque);
    if (seguimiento) tarjeta.prepend(seguimiento);

    mostrarLugarPedido(tarjeta, pedido);
    if (pedido.observaciones) {
        agregarTexto(
            tarjeta,
            (pedido.tipoEntrega ? "Referencia: " : "Observaciones: ") + pedido.observaciones
        );
    }

    if (
        pedido.estado !== "cancelado" &&
        pedido.metodoPago === "transferencia" &&
        pedido.estadoPago !== "pagado"
    ) {
        agregarTexto(
            tarjeta,
            "El emprendimiento debe verificar la transferencia " +
            "antes de confirmar el pago."
        );
    }

    if (puedeCancelarCompra(pedido)) {
        const cancelar = document.createElement("button");
        cancelar.type = "button";
        cancelar.className = "boton-secundario";
        cancelar.textContent = "Cancelar pedido";
        cancelar.addEventListener("click", function () {
            cancelarCompra(documento.id, cancelar);
        });
        tarjeta.append(cancelar);
    } else if (pedido.estado === "pendiente" && pedido.metodoPago === "transferencia") {
        agregarTexto(tarjeta, "Si necesitas cancelar un pedido por transferencia, comunícate con el emprendimiento.");
    }

    if (pedido.estado === "entregado" && pedido.estadoPago === "pagado") {
        const confirmar = document.createElement("button");
        confirmar.type = "button";
        confirmar.textContent = "Confirmar que recibí el pedido";
        confirmar.addEventListener("click", function () {
            confirmarRecepcion(documento.id, confirmar);
        });
        tarjeta.append(confirmar);
    }

    lista.append(tarjeta);
}

async function cargarMisPedidos(aviso = "") {
    const numeroConsulta = ++consultaActual;
    const usuario = auth.currentUser;

    lista.replaceChildren();
    boton.disabled = true;

    if (!usuario) {
        mensaje.textContent =
            "Inicia sesión desde Mi cuenta para consultar tus pedidos.";
        return;
    }

    mensaje.textContent = "Cargando tus pedidos...";

    try {
        const consulta = query(
            collection(db, "pedidos"),
            where("compradorId", "==", usuario.uid)
        );

        const resultado = await getDocs(consulta);

        if (
            numeroConsulta !== consultaActual ||
            auth.currentUser?.uid !== usuario.uid
        ) {
            return;
        }

        const documentos = resultado.docs.filter(documento =>
            !pedidoElegido || documento.id === pedidoElegido
        );

        documentos.sort(function (a, b) {
            const fechaA = a.data().creadoEn?.toMillis() || 0;
            const fechaB = b.data().creadoEn?.toMillis() || 0;
            return fechaB - fechaA;
        });

        if (documentos.length === 0) {
            mensaje.textContent = pedidoElegido
                ? "No encontramos ese pedido en tu cuenta."
                : "Todavía no has realizado pedidos.";
        } else {
            documentos.forEach(mostrarPedido);
            mensaje.textContent =
                aviso || "Pulsa Actualizar pedidos para consultar cambios.";
        }
    } catch (error) {
        console.error("Error al consultar mis pedidos:", error);

        if (
            numeroConsulta === consultaActual &&
            auth.currentUser?.uid === usuario.uid
        ) {
            lista.replaceChildren();
            mensaje.textContent =
                "No pudimos cargar tus pedidos. " +
                "Revisa la conexión y vuelve a intentarlo.";
        }
    } finally {
        if (numeroConsulta === consultaActual) {
            boton.disabled = !auth.currentUser;
        }
    }
}

boton.addEventListener("click", function () {
    cargarMisPedidos();
});

onAuthStateChanged(auth, function () {
    nombreComprador.textContent = "Mi cuenta";
    fotosProductos.clear();
    const usuario = auth.currentUser;

    if (usuario) {
        getDoc(doc(db, "usuarios", usuario.uid)).then(function (perfil) {
            if (auth.currentUser?.uid === usuario.uid && perfil.exists()) {
                nombreComprador.textContent = perfil.data().nombre;
            }
        }).catch(function () {});
    }

    cargarMisPedidos();
});