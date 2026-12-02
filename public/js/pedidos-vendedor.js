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
    getDocFromServer,
    getDocs,
    query,
    where,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const lista = document.getElementById("lista-pedidos");
const pedidoElegido = new URLSearchParams(window.location.search).get("pedido");
const mensaje = document.getElementById("mensaje-vendedor");
const actualizar = document.getElementById("actualizar-pedidos");

let vendedorId = null;
let ocupado = false;
let numeroConsulta = 0;

function mismaCuenta(uid) {
    return auth.currentUser?.uid === uid && vendedorId === uid;
}

function agregarTexto(contenedor, texto) {
    const parrafo = document.createElement("p");
    parrafo.textContent = texto;
    contenedor.append(parrafo);
}

function actualizarControles() {
    actualizar.disabled = ocupado || !vendedorId;

    lista.querySelectorAll("button").forEach(function (boton) {
        boton.disabled = ocupado || !vendedorId;
    });
}

function crearBoton(tarjeta, texto, accion, secundario = false) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = texto;
    if (secundario) boton.className = "boton-secundario";
    boton.addEventListener("click", accion);
    tarjeta.append(boton);
}

function mostrarPedido(documento) {
    const datos = documento.data();
    const pedido = new Pedido(datos);

    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta tarjeta-pedido";
    tarjeta.id = "pedido-" + documento.id;

    const titulo = document.createElement("h3");
    titulo.textContent = "Pedido: " + documento.id;
    const estado = document.createElement("span");
    estado.className = "estado-insignia";
    estado.dataset.estado = datos.estado;
    estado.textContent = pedido.estado.etiqueta;
    const cabecera = document.createElement("div");
    cabecera.className = "cabecera-pedido";
    cabecera.append(titulo, estado);
    tarjeta.append(cabecera);
    const seguimiento = crearSeguimiento(datos.estado);
    if (seguimiento) tarjeta.append(seguimiento);
    const acciones = document.createElement("div");
    acciones.className = "acciones-vendedor";

    agregarTexto(tarjeta, "Cliente: " + datos.nombreCliente);
    agregarTexto(tarjeta, "Teléfono: " + datos.telefono);

    const fecha = datos.creadoEn?.toDate();

    if (fecha) {
        agregarTexto(
            tarjeta,
            "Fecha: " + fecha.toLocaleString("es-EC")
        );
    }

    datos.productoIds.forEach(function (id) {
        const detalle = datos.detalles[id];

        const subtotal =
            detalle.precioCentavos * detalle.cantidad / 100;

        agregarTexto(
            tarjeta,
            detalle.nombre + " × " + detalle.cantidad +
            " — $" + subtotal.toFixed(2)
        );
    });

    agregarTexto(
        tarjeta,
        "Total: $" + (datos.totalCentavos / 100).toFixed(2)
    );

    if (datos.metodoPago === "transferencia" && datos.estado !== "cancelado") {
        const enlace = document.createElement("a");
        enlace.href = "comprobantes.html";
        enlace.textContent = "Revisar comprobantes de transferencia";
        tarjeta.append(enlace);
        agregarTexto(tarjeta, "Revisa el comprobante y verifica el ingreso bancario antes de confirmar el pago.");
    }

    agregarTexto(tarjeta, "Forma de pago: " + datos.metodoPago);
    agregarTexto(tarjeta, "Pago: " + datos.estadoPago);

    mostrarLugarPedido(tarjeta, datos);
    if (datos.observaciones) {
        agregarTexto(
            tarjeta,
            (datos.tipoEntrega ? "Referencia: " : "Observaciones: ") + datos.observaciones
        );
    }

    if (datos.estado === "cancelado") {
        agregarTexto(tarjeta, "Motivo de cancelación: " + datos.motivoCancelacion);
    }

    if (
        datos.estadoPago === "pendiente" &&
        !["entregado", "recibido", "cancelado"].includes(datos.estado)
    ) {
        crearBoton(acciones, "Confirmar pago recibido", function () {
            if (ocupado) {
                return;
            }

            const confirmado = window.confirm(
                "¿Ya recibiste el efectivo o verificaste " +
                "el ingreso de la transferencia?"
            );

            if (confirmado) {
                cambiarPedido(documento.id, "pago");
            }
        }, true);
    }

    const siguiente = pedido.obtenerAccion();

    if (siguiente) {
        crearBoton(acciones, siguiente.texto, function () {
            if (ocupado) {
                return;
            }

            if (siguiente.estado === "entregado") {
                const confirmado = window.confirm(
                    "¿Ya entregaste los productos? El comprador podrá confirmar que los recibió."
                );

                if (!confirmado) {
                    return;
                }
            }

            cambiarPedido(documento.id, "estado", datos.estado);
        });
    } else if (
        datos.estado === "listo" &&
        datos.estadoPago !== "pagado"
    ) {
        agregarTexto(
            tarjeta,
            "Confirma el pago recibido antes de registrar la entrega."
        );
    }

    if (pedido.puedeCancelar()) {
        crearBoton(acciones, "Cancelar pedido", function () {
            if (ocupado) return;
            const entrada = window.prompt(
                "Confirma que aún no recibiste el pago. Escribe el motivo para cancelar el pedido y devolver las unidades al stock."
            );

            if (entrada === null) return;
            const motivo = entrada.trim();

            if (motivo.length < 3 || motivo.length > 160) {
                mensaje.textContent = "Escribe un motivo entre 3 y 160 caracteres.";
                return;
            }

            cambiarPedido(documento.id, "cancelar", datos.estado, motivo);
        }, true);
    }

    tarjeta.append(acciones);
    lista.append(tarjeta);
}

async function cargarPedidos(uid) {
    const numero = ++numeroConsulta;

    const consulta = query(
        collection(db, "pedidos"),
        where("emprendimiento", "==", uid)
    );

    const resultado = await getDocs(consulta);

    if (!mismaCuenta(uid) || numero !== numeroConsulta) {
        return;
    }

    lista.replaceChildren();

    if (resultado.empty) {
        lista.textContent = "Todavía no tienes pedidos.";
        return;
    }

    const documentos = resultado.docs.slice();

    documentos.sort(function (a, b) {
        const fechaA = a.data().creadoEn?.toMillis() || 0;
        const fechaB = b.data().creadoEn?.toMillis() || 0;
        return fechaB - fechaA;
    });

    documentos.forEach(mostrarPedido);
    actualizarControles();

    if (pedidoElegido) {
        document.getElementById("pedido-" + pedidoElegido)
            ?.scrollIntoView({ block: "start" });
    }
}

async function cambiarPedido(id, accion, estadoEsperado = null, motivo = "") {
    if (ocupado || !vendedorId) {
        return;
    }

    const uid = vendedorId;
    ocupado = true;
    actualizarControles();
    mensaje.textContent = "Guardando cambio...";

    try {
        const referencia = doc(db, "pedidos", id);

        await runTransaction(db, async function (transaccion) {
            const documento = await transaccion.get(referencia);

            if (!documento.exists()) {
                throw new Error("El pedido ya no existe.");
            }

            const datos = documento.data();

            if (
                !mismaCuenta(uid) ||
                datos.emprendimiento !== uid
            ) {
                throw new Error("No puedes modificar este pedido.");
            }

            if (accion === "pago") {
                if (datos.estadoPago === "pagado") {
                    return;
                }

                if (["entregado", "recibido", "cancelado"].includes(datos.estado)) {
                    throw new Error("Este pedido ya no admite cambios en el pago.");
                }

                if (datos.metodoPago === "transferencia") {
                    const comprobante = await transaccion.get(
                        doc(db, "comprobantes", id)
                    );

                    if (!comprobante.exists()) {
                        throw new Error(
                            "El comprador debe adjuntar el comprobante antes de confirmar la transferencia."
                        );
                    }
                }

                transaccion.update(referencia, {
                    estadoPago: "pagado",
                    pagadoEn: serverTimestamp()
                });

            } else if (accion === "cancelar") {
                if (datos.estado === "cancelado") return;

                if (datos.estado !== estadoEsperado || !new Pedido(datos).puedeCancelar()) {
                    throw new Error("Cambió el estado o el pago del pedido. Actualiza la lista antes de continuar.");
                }

                await devolverStock(transaccion, datos, referencia.id);

                transaccion.update(referencia, {
                    estado: "cancelado",
                    motivoCancelacion: motivo,
                    estadoActualizadoEn: serverTimestamp(),
                    estadoActualizadoPor: uid
                });

            } else if (accion === "estado") {
                if (datos.estado !== estadoEsperado) {
                    throw new Error(
                        "El estado cambió desde que abriste la lista. " +
                        "Pulsa Actualizar pedidos antes de continuar."
                    );
                }

                const pedido = new Pedido(datos);
                const nuevoEstado = pedido.avanzar();

                transaccion.update(referencia, {
                    estado: nuevoEstado,
                    estadoActualizadoEn: serverTimestamp(),
                    estadoActualizadoPor: uid
                });

            } else {
                throw new Error("La acción no es válida.");
            }
        });

        if (mismaCuenta(uid)) {
            mensaje.textContent = accion === "cancelar"
                ? "Pedido cancelado. Las unidades volvieron al stock."
                : "Cambio guardado correctamente.";

            try {
                await cargarPedidos(uid);
            } catch (error) {
                if (mismaCuenta(uid)) {
                    mensaje.textContent =
                        "El cambio se guardó. Pulsa Actualizar pedidos " +
                        "para consultar la lista.";
                }
            }
        }

    } catch (error) {
        console.error("Error al actualizar pedido:", error);

        if (mismaCuenta(uid)) {
            mensaje.textContent = error.code === "permission-denied"
                ? "Firebase rechazó el cambio. Revisa las reglas y tu rol."
                : error.message;
        }
    } finally {
        ocupado = false;
        actualizarControles();
    }
}

actualizar.addEventListener("click", async function () {
    if (ocupado || !vendedorId) {
        return;
    }

    const uid = vendedorId;
    ocupado = true;
    actualizarControles();

    try {
        await cargarPedidos(uid);

        if (mismaCuenta(uid)) {
            mensaje.textContent = "Lista actualizada.";
        }
    } catch (error) {
        if (mismaCuenta(uid)) {
            mensaje.textContent =
                "No pudimos cargar los pedidos. Revisa la conexión.";
        }
    } finally {
        ocupado = false;
        actualizarControles();
    }
});

onAuthStateChanged(auth, async function (usuario) {
    numeroConsulta++;
    document.getElementById("perfil-tienda").textContent = "Mi tienda";
    vendedorId = null;
    lista.replaceChildren();
    actualizarControles();

    if (!usuario) {
        mensaje.textContent =
            "Inicia sesión con tu cuenta de emprendedor.";
        return;
    }

    const uid = usuario.uid;
    mensaje.textContent = "Comprobando tu cuenta...";

    try {
        const perfil = await getDocFromServer(
            doc(db, "usuarios", uid)
        );

        const negocio = await getDocFromServer(
            doc(db, "emprendimientos", uid)
        );

        if (auth.currentUser?.uid !== uid) {
            return;
        }

        if (
            !perfil.exists() ||
            perfil.data().rol !== "emprendedor" ||
            !negocio.exists() ||
            negocio.data().estado !== "aprobado" ||
            negocio.data().propietarioId !== uid
        ) {
            mensaje.textContent =
                "Esta pantalla requiere un emprendimiento aprobado.";
            return;
        }

        vendedorId = uid;
        document.getElementById("perfil-tienda").textContent = negocio.data().nombre;
        await cargarPedidos(uid);

        if (mismaCuenta(uid)) {
            mensaje.textContent = "Consulta y administra tus pedidos.";
        }
    } catch (error) {
        console.error("Error al cargar pedidos:", error);

        if (auth.currentUser?.uid === uid) {
            mensaje.textContent =
                "No pudimos cargar la información. " +
                "Revisa la conexión y los archivos del proyecto.";
        }
    } finally {
        actualizarControles();
    }
});