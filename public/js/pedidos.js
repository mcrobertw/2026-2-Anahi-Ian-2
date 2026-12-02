import { auth, db } from "./firebase-config.js";
import { seleccionarFormaPago } from "./pagos.js";
import { puntoEnUleam } from "./ubicacion-pedido.js";

import {
    collection,
    doc,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

function crearReferenciaPedido() {
    return doc(collection(db, "pedidos"));
}

function validarDatosCliente(datosCliente) {
    const nombre = datosCliente.nombre.trim();
    const telefono = datosCliente.telefono.trim();
    const observaciones = datosCliente.observaciones.trim();
    const { tipoEntrega = "retiro", puntoEncuentro = null } = datosCliente;

    if (!["retiro", "entrega"].includes(tipoEntrega)) {
        throw new Error("Selecciona una modalidad de entrega válida.");
    }

    if ((tipoEntrega === "entrega" || puntoEncuentro !== null) && !puntoEnUleam(puntoEncuentro)) {
        throw new Error("Elige un punto de encuentro dentro de la zona ULEAM.");
    }

    if (nombre.length < 2 || nombre.length > 100) {
        throw new Error("Escribe un nombre de entre 2 y 100 caracteres.");
    }

    if (!/^[0-9+() -]{7,20}$/.test(telefono)) {
        throw new Error("Revisa el teléfono de contacto.");
    }

    if (observaciones.length > 300) {
        throw new Error("Las observaciones admiten hasta 300 caracteres.");
    }

    const pago = seleccionarFormaPago(datosCliente.metodo);

    if (pago.nombre === "transferencia" && !datosCliente.comprobante) {
        throw new Error("Adjunta el comprobante de transferencia.");
    }

    return { nombre, telefono, observaciones, tipoEntrega, puntoEncuentro, pago };
}

function prepararSeleccion(items) {
    if (items.length === 0) {
        throw new Error("Agrega productos al carrito.");
    }

    if (items.length > 5) {
        throw new Error(
            "Cada pedido admite hasta 5 productos diferentes. " +
            "Puedes incluir varias unidades de cada uno."
        );
    }

    const seleccion = items.map(function (item) {
        if (!Number.isSafeInteger(item.cantidad) || item.cantidad < 1) {
            throw new Error("Revisa las cantidades del carrito.");
        }

        return {
            id: item.producto.id,
            cantidad: item.cantidad,
            precioCentavos: Math.round(item.producto.precio * 100)
        };
    });

    const ids = seleccion.map(function (item) {
        return item.id;
    });

    if (new Set(ids).size !== ids.length) {
        throw new Error("Hay productos repetidos en el pedido.");
    }

    return { seleccion, ids, emprendimientoId: items[0].producto.emprendimiento };
}

async function leerDetallePedido(transaccion, seleccion, emprendimientoId) {
    const detalles = {};
    const cambios = [];
    let totalCentavos = 0;

    for (const item of seleccion) {
        const referenciaProducto = doc(db, "productos", item.id);
        const documento = await transaccion.get(referenciaProducto);

        if (!documento.exists()) {
            throw new Error("Un producto ya no está disponible.");
        }

        const producto = documento.data();
        if ((producto.visibilidad ?? "activo") !== "activo" || producto.moderado === true) {
            throw new Error("Este producto ya no está disponible: " + producto.nombre + ".");
        }

        if (
            producto.emprendimiento !== emprendimientoId ||
            producto.propietarioId !== emprendimientoId
        ) {
            throw new Error(
                "Todos los productos deben pertenecer al mismo " +
                "emprendimiento aprobado."
            );
        }

        if (
            !Number.isSafeInteger(producto.stock) ||
            producto.stock < item.cantidad
        ) {
            throw new Error(
                "No hay suficientes unidades de " + producto.nombre + ". Vuelve al carrito para ajustar la cantidad."
            );
        }

        if (
            !Number.isFinite(producto.precio) ||
            producto.precio <= 0 ||
            producto.precio > 100000
        ) {
            throw new Error("El producto tiene un precio inválido.");
        }

        const precioCentavos = Math.round(producto.precio * 100);

        if (precioCentavos !== item.precioCentavos) {
            throw new Error("Cambió el precio de " + producto.nombre + ". Vuelve al carrito para revisar el total actualizado.");
        }

        detalles[item.id] = {
            nombre: producto.nombre,
            cantidad: item.cantidad,
            precioCentavos: precioCentavos
        };

        totalCentavos += precioCentavos * item.cantidad;

        cambios.push({
            referencia: referenciaProducto,
            stock: producto.stock - item.cantidad
        });
    }

    return { detalles, cambios, totalCentavos };
}

async function guardarPedido(referencia, items, datosCliente) {
    const usuario = auth.currentUser;
    if (!usuario) {
        throw new Error("Inicia sesión para confirmar tu pedido.");
    }

    const { seleccion, ids, emprendimientoId } = prepararSeleccion(items);
    const { nombre, telefono, observaciones, tipoEntrega, puntoEncuentro, pago } =
        validarDatosCliente(datosCliente);

    return runTransaction(db, async function (transaccion) {
        const anterior = await transaccion.get(referencia);

        if (anterior.exists()) {
            if (anterior.data().compradorId !== usuario.uid) {
                throw new Error("No puedes consultar este pedido.");
            }

            return {
                id: referencia.id,
                totalCentavos: anterior.data().totalCentavos,
                instrucciones: pago.obtenerInstrucciones()
            };
        }

        const negocio = await transaccion.get(
            doc(db, "emprendimientos", emprendimientoId)
        );

        if (
            !negocio.exists() ||
            negocio.data().estado !== "aprobado" ||
            negocio.data().propietarioId !== emprendimientoId
        ) {
            throw new Error(
                "Este emprendimiento no está habilitado para recibir pedidos."
            );
        }

        const { detalles, cambios, totalCentavos } =
            await leerDetallePedido(transaccion, seleccion, emprendimientoId);

        if (auth.currentUser?.uid !== usuario.uid) {
            throw new Error("La sesión cambió. Inicia sesión nuevamente.");
        }

        transaccion.set(referencia, {
            compradorId: usuario.uid,
            emprendimiento: emprendimientoId,
            nombreCliente: nombre,
            telefono: telefono,
            observaciones: observaciones,
            tipoEntrega: tipoEntrega,
            puntoEncuentro: puntoEncuentro === null ? null : {
                lat: puntoEncuentro.lat,
                lng: puntoEncuentro.lng
            },
            metodoPago: pago.nombre,
            estadoPago: pago.obtenerEstadoInicial(),
            estado: "pendiente",
            productoIds: ids,
            detalles: detalles,
            totalCentavos: totalCentavos,
            creadoEn: serverTimestamp()
        });

        cambios.forEach(function (cambio) {
            transaccion.update(cambio.referencia, {
                stock: cambio.stock,
                ultimoPedidoId: referencia.id
            });
        });

        if (pago.nombre === "transferencia") {
            const referenciaComprobante = doc(db, "comprobantes", referencia.id);

            transaccion.set(referenciaComprobante, {
                imagen: datosCliente.comprobante,
                actualizadoEn: serverTimestamp()
            });
        }

        return {
            id: referencia.id,
            totalCentavos: totalCentavos,
            instrucciones: pago.obtenerInstrucciones()
        };
    });
}


async function devolverStock(transaccion, pedido, pedidoId) {
    const cambios = [];
    for (const id of pedido.productoIds) {
        const referencia = doc(db, "productos", id);
        const documento = await transaccion.get(referencia);
        const producto = documento.data();
        const cantidad = pedido.detalles[id].cantidad;
        const negocio = pedido.emprendimiento;

        if (producto?.propietarioId !== negocio || producto.emprendimiento !== negocio ||
            !Number.isSafeInteger(producto.stock) || producto.stock < 0 ||
            !Number.isSafeInteger(cantidad) || cantidad < 1) {
            throw new Error("No se pudo comprobar el stock de todos los productos del pedido.");
        }
        const stock = producto.stock + cantidad;
        if (stock > 100000) {
            throw new Error("La devolución de unidades superaría el límite permitido de stock.");
        }
        cambios.push({ referencia, stock });
    }

    cambios.forEach(cambio => transaccion.update(cambio.referencia, {
        stock: cambio.stock,
        ultimaCancelacionId: pedidoId
    }));
}

export { crearReferenciaPedido, guardarPedido, devolverStock };
