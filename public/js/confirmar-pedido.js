import { auth } from "./firebase-config.js";
import { prepararImagen } from "./imagen-comprobante.js";

import {
    crearReferenciaPedido,
    guardarPedido
} from "./pedidos.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import { Carrito } from "./carrito.js";

const carrito = new Carrito();
const seccionPedido = document.getElementById("confirmar-pedido");
const negocioPedido = document.getElementById("emprendimiento-pedido");
const detallePedido = document.getElementById("detalle-pedido");
const totalPedido = document.getElementById("total-pedido");
const contadorCarrito = document.getElementById("contador-carrito");
const estadoPedido = document.getElementById("estado-pedido");
const volverCarrito = document.getElementById("volver-carrito");
const iniciarSesion = document.getElementById("iniciar-para-pedido");
const verPedido = document.getElementById("ver-pedido");
const datosResumen = document.getElementById("datos-resumen-pedido");
const resumenModalidad = document.getElementById("resumen-modalidad");
const resumenPago = document.getElementById("resumen-pago");
const tipoEntrega = document.getElementById("tipo-entrega");

const formularioPedido = document.getElementById("formulario-pedido");
const botonPedido = document.getElementById("guardar-pedido");
const mensajePedido = document.getElementById("mensaje-pedido");

const nombreCliente = document.getElementById("nombre-cliente");
const telefonoCliente = document.getElementById("telefono-cliente");
const metodoPago = document.getElementById("metodo-pago");
const datosTransferencia = document.getElementById("datos-transferencia");
const imagenComprobante = document.getElementById("imagen-comprobante");
const observacionesPedido = document.getElementById("observaciones-pedido");

const etiquetaReferencia = document.getElementById("etiqueta-referencia-pedido");

function actualizarReferencia() {
    const esEntrega = tipoEntrega.value === "entrega";
    observacionesPedido.required = esEntrega;
    etiquetaReferencia.textContent = esEntrega
        ? "Referencia de entrega (obligatoria)"
        : "Referencia (opcional)";
    observacionesPedido.placeholder = esEntrega
        ? "Ej. Bloque B16, entrada principal, junto a las escaleras"
        : "Ej. Puesto junto a la entrada de la feria";
}

let enviandoPedido = false;
let intentoPedido = null;
let cuentaPedido = null;

function mostrarResumen() {
    detallePedido.replaceChildren();

    const primero = carrito.items[0];
    negocioPedido.textContent = primero
        ? primero.producto.nombreEmprendimiento || primero.producto.emprendimiento
        : "";

    carrito.items.forEach(function (item) {
        const fila = document.createElement("li");
        const subtotal = Math.round(item.producto.precio * 100) * item.cantidad / 100;
        const producto = document.createElement("span");
        producto.textContent = item.producto.nombre + " × " + item.cantidad;
        const importe = document.createElement("strong");
        importe.textContent = "$" + subtotal.toFixed(2);
        fila.append(producto, importe);
        detallePedido.append(fila);
    });

    totalPedido.textContent = "$" + carrito.calcularTotal().toFixed(2);
    contadorCarrito.textContent = carrito.contarUnidades();
}

function mostrarModalidadYPago() {
    resumenModalidad.textContent = tipoEntrega.selectedOptions[0].textContent.trim();
    resumenPago.textContent = metodoPago.selectedOptions[0].textContent.trim();
}

function actualizarControles() {
    const bloqueado = enviandoPedido || intentoPedido !== null;
    const esTransferencia = metodoPago.value === "transferencia";

    volverCarrito.hidden = bloqueado || !verPedido.hidden;
    nombreCliente.disabled = bloqueado;
    telefonoCliente.disabled = bloqueado;
    metodoPago.disabled = bloqueado;
    observacionesPedido.disabled = bloqueado;
    tipoEntrega.disabled = bloqueado;
    datosTransferencia.hidden = !esTransferencia;
    imagenComprobante.disabled = bloqueado || !esTransferencia;
    imagenComprobante.required = esTransferencia;
    botonPedido.disabled = enviandoPedido || !auth.currentUser || carrito.items.length === 0;

    botonPedido.textContent = "Confirmar pedido";
    if (enviandoPedido) {
        botonPedido.textContent = "Guardando pedido…";
    } else if (intentoPedido) {
        botonPedido.textContent = "Reintentar confirmar pedido";
    }
}

metodoPago.addEventListener("change", function () {
    if (metodoPago.value !== "transferencia") {
        imagenComprobante.value = "";
    }
    actualizarControles();
    mostrarModalidadYPago();
});
tipoEntrega.addEventListener("change", function () {
    actualizarReferencia();
    mostrarModalidadYPago();
});

onAuthStateChanged(auth, function (usuario) {
    const uid = usuario?.uid || null;

    if (cuentaPedido !== uid) {
        intentoPedido = null;
        formularioPedido.reset();
        actualizarReferencia();
    }

    cuentaPedido = uid;
    carrito.cargar(uid);
    mostrarResumen();

    const tieneProductos = carrito.items.length > 0;
    seccionPedido.hidden = !usuario || !tieneProductos;
    datosResumen.hidden = seccionPedido.hidden;
    mostrarModalidadYPago();
    iniciarSesion.hidden = Boolean(usuario) || !tieneProductos;

    if (!tieneProductos) {
        estadoPedido.textContent = "Tu carrito está vacío. Vuelve al catálogo para elegir productos.";
    } else if (!usuario) {
        estadoPedido.textContent = "Inicia sesión para continuar. Conservaremos tu carrito en esta pestaña.";
    } else {
        estadoPedido.textContent = "";
        mensajePedido.textContent = "";
    }

    actualizarControles();
});

window.addEventListener("pageshow", function (evento) {
    if (evento.persisted) {
        window.location.reload();
    }
});

formularioPedido.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    if (enviandoPedido) {
        return;
    }

    const usuario = auth.currentUser;

    if (!usuario) {
        mensajePedido.textContent = "Inicia sesión para continuar.";
        return;
    }

    if (!intentoPedido) {
        if (carrito.items.length === 0) {
            mensajePedido.textContent = "Agrega un producto al carrito.";
            return;
        }

        if (!formularioPedido.reportValidity()) {
            return;
        }

        const observaciones = observacionesPedido.value.trim();
        if (tipoEntrega.value === "entrega" && !observaciones) {
            mensajePedido.dataset.tipo = "error";
            mensajePedido.textContent = "Escribe el bloque y una referencia dentro de la ULEAM.";
            observacionesPedido.focus();
            return;
        }

        intentoPedido = {
            uid: usuario.uid,
            referencia: crearReferenciaPedido(),
            items: carrito.items.map(function (item) {
                return {
                    producto: { ...item.producto },
                    cantidad: item.cantidad
                };
            }),
            datos: {
                nombre: nombreCliente.value,
                telefono: telefonoCliente.value,
                metodo: metodoPago.value,
                observaciones: observaciones,
                tipoEntrega: tipoEntrega.value
            },
            archivo: imagenComprobante.files[0]
        };
    }

    const intento = intentoPedido;

    if (intento.uid !== usuario.uid) {
        mensajePedido.textContent =
            "El pedido pertenece a otra sesión. Recarga la página.";
        return;
    }

    enviandoPedido = true;
    mensajePedido.dataset.tipo = "progreso";
    actualizarControles();

    try {
        if (
            intento.datos.metodo === "transferencia" &&
            !intento.datos.comprobante
        ) {
            mensajePedido.textContent = "Preparando comprobante...";
            intento.datos.comprobante = await prepararImagen(intento.archivo);
        }

        if (auth.currentUser?.uid !== intento.uid) {
            return;
        }

        mensajePedido.textContent =
            "Comprobando existencias y guardando...";

        const resultado = await guardarPedido(
            intento.referencia,
            intento.items,
            intento.datos
        );

        if (auth.currentUser?.uid !== intento.uid) {
            return;
        }

        intentoPedido = null;
        carrito.vaciar();
        formularioPedido.reset();
        actualizarReferencia();
        contadorCarrito.textContent = "0";
        totalPedido.textContent = "$" + (resultado.totalCentavos / 100).toFixed(2);
        seccionPedido.hidden = true;
        verPedido.hidden = false;
        verPedido.href = "mis-pedidos.html?pedido=" + encodeURIComponent(resultado.id);
        verPedido.textContent = "Seguir este pedido";
        volverCarrito.hidden = true;

        estadoPedido.textContent =
            "¡Pedido registrado! Código: " + resultado.id + ". " + resultado.instrucciones;


    } catch (error) {
        console.error("Error al confirmar pedido:", error);

        if (auth.currentUser?.uid === intento.uid) {
            mensajePedido.dataset.tipo = "error";
            if (error.code === "permission-denied") {
                mensajePedido.textContent =
                    "No pudimos guardar el pedido. Vuelve a intentarlo. Si el aviso continúa, contacta al equipo de FeriaViva.";
            } else {
                mensajePedido.textContent =
                    error.message +
                    " El pedido todavía no está confirmado en esta pantalla.";
            }

            if (!error.code) {
                intentoPedido = null;
            }
        }
    } finally {
        enviandoPedido = false;
        actualizarControles();
    }
});

