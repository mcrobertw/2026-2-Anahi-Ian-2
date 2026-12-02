import { auth, db } from "./firebase-config.js";
import { subirImagen } from "./cloudinary.js";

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
    setDoc,
    updateDoc,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const formulario = document.getElementById("formulario-producto");
const panel = document.getElementById("panel-productos");
const seccionLista = document.getElementById("seccion-mis-productos");
const nuevoProducto = document.getElementById("nuevo-producto");
const lista = document.getElementById("mis-productos");
const acceso = document.getElementById("mensaje-acceso");
const mensaje = document.getElementById("mensaje-producto");

const boton = document.getElementById("guardar-producto");
const cancelar = document.getElementById("cancelar-edicion");
const actualizar = document.getElementById("actualizar-productos");
const titulo = document.getElementById("titulo-formulario");
const ayudaImagen = document.getElementById("ayuda-imagen");
const imagenActual = document.getElementById("imagen-actual");

const campoNombre = document.getElementById("nombre");
const campoDescripcion = document.getElementById("descripcion");
const campoPrecio = document.getElementById("precio");
const campoStock = document.getElementById("stock");
const campoImagen = document.getElementById("imagen");
const tipoItem = document.getElementById("tipo-item");
const categoriaItem = document.getElementById("categoria-item");

let usuarioActual = null;
let guardando = false;
let pendiente = null;
let edicion = null;
let numeroLista = 0;
const estadoInventario = document.getElementById("estado-inventario");
const estadoMetricas = document.getElementById("estado-metricas");
const camposMetricas = ["ventas-tienda", "mes-tienda", "pedidos-tienda", "destacado-tienda"];

async function cargarMetricas(uid) {
    try {
        const pedidos = await getDocs(query(collection(db, "pedidos"), where("emprendimiento", "==", uid)));
        if (!mismaCuenta(uid)) return;
        const mes = new Intl.DateTimeFormat("es-EC", {
            timeZone: "America/Guayaquil", year: "numeric", month: "2-digit"
        });
        const mesActual = mes.format(new Date());
        const unidades = new Map();
        let ventas = 0;
        let ingresosMes = 0;
        pedidos.forEach(function (documento) {
            const pedido = documento.data();
            if (pedido.estado === "cancelado") return;
            if (pedido.estadoPago === "pagado") {
                ventas += pedido.totalCentavos;
                if (pedido.pagadoEn?.toDate && mes.format(pedido.pagadoEn.toDate()) === mesActual) {
                    ingresosMes += pedido.totalCentavos;
                }
            }
            for (const [id, detalle] of Object.entries(pedido.detalles || {})) {
                const anterior = unidades.get(id);
                unidades.set(id, { nombre: detalle.nombre, cantidad: (anterior?.cantidad || 0) + detalle.cantidad });
            }
        });
        const destacado = [...unidades.values()].sort((a, b) => b.cantidad - a.cantidad)[0];
        const valores = ["$" + (ventas / 100).toFixed(2), "$" + (ingresosMes / 100).toFixed(2),
            pedidos.size, destacado?.nombre || "Sin pedidos"];
        camposMetricas.forEach((id, i) => { document.getElementById(id).textContent = valores[i]; });
        estadoMetricas.textContent = "";
    } catch {
        if (mismaCuenta(uid)) estadoMetricas.textContent = "No pudimos consultar las ventas.";
    }
}

function mismaCuenta(uid) {
    return auth.currentUser?.uid === uid &&
        usuarioActual?.uid === uid;
}

function actualizarControles() {
    const bloqueado = guardando || pendiente !== null;

    [
        campoNombre,
        campoDescripcion,
        campoPrecio,
        campoStock,
        campoImagen,
        tipoItem,
        categoriaItem
    ].forEach(function (campo) {
        campo.disabled = bloqueado;
    });

    boton.disabled = guardando || !usuarioActual;
    cancelar.disabled = bloqueado;
    actualizar.disabled = bloqueado || !usuarioActual;
    nuevoProducto.disabled = bloqueado || !usuarioActual;

    lista.querySelectorAll("button").forEach(function (botonEditar) {
        botonEditar.disabled = bloqueado;
    });

    boton.textContent = guardando
        ? "Guardando..."
        : pendiente
            ? "Reintentar guardado"
            : edicion
                ? "Guardar cambios"
                : "Guardar producto";
}

function limpiarFormulario() {
    formulario.reset();
    edicion = null;
    pendiente = null;

    titulo.textContent = "Registrar un producto";
    campoImagen.required = true;
    ayudaImagen.textContent =
        "Selecciona una imagen JPG, PNG o WEBP de máximo 2 MB.";

    imagenActual.hidden = true;
    imagenActual.removeAttribute("src");
    cancelar.textContent = "Cerrar formulario";
    actualizarControles();
}

async function comprobarEmprendedor(uid) {
    const perfil = await getDocFromServer(
        doc(db, "usuarios", uid)
    );

    const negocio = await getDocFromServer(
        doc(db, "emprendimientos", uid)
    );

    if (
        !perfil.exists() ||
        perfil.data().rol !== "emprendedor" ||
        !negocio.exists() ||
        negocio.data().estado !== "aprobado" ||
        negocio.data().propietarioId !== uid
    ) {
        throw new Error(
            "Necesitas un emprendimiento aprobado para administrar productos."
        );
    }

    return negocio.data();
}

async function cargarMisProductos(uid) {
    const numero = ++numeroLista;

    const consulta = query(
        collection(db, "productos"),
        where("propietarioId", "==", uid)
    );

    const resultado = await getDocs(consulta);

    if (!mismaCuenta(uid) || numero !== numeroLista) {
        return;
    }

    lista.replaceChildren();

    document.getElementById("inventario-vacio").hidden = !resultado.empty;
    if (resultado.empty) {
        return;
    }

    resultado.forEach(function (documento) {
        const producto = documento.data();

        const fila = document.createElement("tr");
        const visual = document.createElement("div");
        visual.className = "miniatura-inventario";

        if (producto.imagenUrl) {
            const imagen = document.createElement("img");
            imagen.src = producto.imagenUrl;
            imagen.alt = producto.nombre;
            imagen.className = "imagen-producto";
            imagen.loading = "lazy";
            visual.append(imagen);
        }

        const nombre = document.createElement("h3");
        nombre.textContent = producto.nombre;

        const descripcion = document.createElement("p");
        descripcion.textContent = producto.tipo === "servicio" ? "Servicio · " + producto.descripcion : producto.descripcion;

        const precio = document.createElement("p");
        precio.className = "precio";
        precio.textContent = "$" + Number(producto.precio).toFixed(2);

        const stock = document.createElement("p");
        stock.textContent = producto.stock;
        const estado = document.createElement("span");
        const visibilidad = producto.visibilidad ?? "activo";
        estado.className = "estado-insignia";
        estado.dataset.estado = producto.stock > 3 && visibilidad === "activo" && !producto.moderado ? "disponible" : "pendiente";
        estado.textContent = producto.moderado ? "Ocultado por administración" : visibilidad === "archivado" ? "Archivado" :
            visibilidad === "pausado" ? "Pausado" : producto.stock === 0 ? "Agotado" :
            producto.stock <= 3 ? "Stock bajo" : "Disponible";

        const editar = document.createElement("button");
        editar.type = "button";
        editar.className = "boton-secundario";
        editar.textContent = "Editar";

        editar.addEventListener("click", function () {
            abrirEdicion(documento.id);
        });

        const acciones = document.createElement("div");
        acciones.className = "acciones-carrito";
        acciones.append(editar);
        const cambiar = document.createElement("button");
        cambiar.type = "button";
        cambiar.className = "boton-secundario";
        cambiar.textContent = visibilidad === "activo" ? "Pausar" : "Publicar";
        cambiar.addEventListener("click", () =>
            cambiarVisibilidad(uid, documento.id, visibilidad === "activo" ? "pausado" : "activo"));
        acciones.append(cambiar);
        if (visibilidad !== "archivado") {
            const archivar = document.createElement("button");
            archivar.type = "button";
            archivar.className = "boton-secundario";
            archivar.textContent = "Archivar";
            archivar.addEventListener("click", () => cambiarVisibilidad(uid, documento.id, "archivado"));
            acciones.append(archivar);
        }

        const datos = document.createElement("div");
        datos.append(nombre, descripcion);
        [visual, datos, precio, stock, estado, acciones].forEach(function (contenido) {
            const celda = document.createElement("td");
            celda.append(contenido);
            fila.append(celda);
        });
        lista.append(fila);
    });

    actualizarControles();
}

async function cambiarVisibilidad(uid, id, visibilidad) {
    if (!mismaCuenta(uid) || guardando || pendiente) return;
    guardando = true;
    actualizarControles();
    try {
        await updateDoc(doc(db, "productos", id), { visibilidad });
        if (!mismaCuenta(uid)) return;
        await cargarMisProductos(uid);
        estadoInventario.textContent = "Visibilidad del producto actualizada.";
    } catch {
        if (mismaCuenta(uid)) estadoInventario.textContent = "No pudimos actualizar el inventario. Revisa la lista.";
    } finally {
        guardando = false;
        actualizarControles();
    }
}
async function abrirEdicion(id) {
    if (guardando || pendiente || !usuarioActual) {
        return;
    }

    const uid = usuarioActual.uid;
    guardando = true;
    actualizarControles();
    panel.hidden = false;
    nuevoProducto.setAttribute("aria-expanded", "true");
    mensaje.textContent = "Consultando el producto...";

    try {
        const documento = await getDocFromServer(
            doc(db, "productos", id)
        );

        if (!mismaCuenta(uid)) {
            return;
        }

        if (
            !documento.exists() ||
            documento.data().propietarioId !== uid ||
            documento.data().emprendimiento !== uid
        ) {
            throw new Error("No puedes editar este producto.");
        }

        const producto = documento.data();

        edicion = {
            id: id,
            stock: producto.stock,
            imagenUrl: producto.imagenUrl
        };

        campoNombre.value = producto.nombre;
        campoDescripcion.value = producto.descripcion;
        campoPrecio.value = producto.precio;
        campoStock.value = producto.stock;
        tipoItem.value = producto.tipo || "producto";
        categoriaItem.value = producto.categoria || "";
        campoImagen.value = "";
        campoImagen.required = false;

        titulo.textContent = "Editar producto";
        ayudaImagen.textContent =
            "Si no seleccionas otra imagen, se conserva la actual.";

        imagenActual.src = producto.imagenUrl;
        imagenActual.hidden = false;
        cancelar.textContent = "Cancelar edición";

        mensaje.textContent = "Modifica los datos y pulsa Guardar cambios.";
        panel.scrollIntoView({ behavior: "smooth" });
    } catch (error) {
        if (mismaCuenta(uid)) {
            mensaje.textContent = error.message;
        }
    } finally {
        guardando = false;
        actualizarControles();
    }
}

async function guardarEdicion(intento, uid) {
    await runTransaction(db, async function (transaccion) {
        const documento = await transaccion.get(intento.referencia);

        if (!documento.exists()) {
            throw new Error("El producto ya no existe.");
        }

        const actual = documento.data();

        if (
            !mismaCuenta(uid) ||
            actual.propietarioId !== uid ||
            actual.emprendimiento !== uid
        ) {
            throw new Error("No puedes modificar este producto.");
        }

        const cambios = {
            nombre: intento.datos.nombre,
            descripcion: intento.datos.descripcion,
            precio: intento.datos.precio,
            tipo: intento.datos.tipo,
            categoria: intento.datos.categoria
        };

        if (intento.archivo) {
            cambios.imagenUrl = intento.imagenUrl;
        }

        if (intento.datos.stock !== intento.base.stock) {
            if (actual.stock !== intento.base.stock) {
                const error = new Error(
                    "Las existencias cambiaron mientras editabas. " +
                    "Actualiza la lista y vuelve a abrir Editar " +
                    "antes de cambiar las unidades."
                );

                error.code = "producto/stock-modificado";
                throw error;
            }

            cambios.stock = intento.datos.stock;
        }

        transaccion.update(intento.referencia, cambios);
    });
}

formulario.addEventListener("submit", async function (evento) {
    evento.preventDefault();

    if (guardando || !usuarioActual) {
        return;
    }

    const uid = usuarioActual.uid;

    if (!pendiente) {
        const datos = {
            nombre: campoNombre.value.trim(),
            descripcion: campoDescripcion.value.trim(),
            precio: Number(campoPrecio.value),
            stock: Number(campoStock.value),
            tipo: tipoItem.value,
            categoria: categoriaItem.value.trim()
        };

        if (
            datos.nombre.length < 3 ||
            datos.nombre.length > 100 ||
            datos.descripcion.length < 5 ||
            datos.descripcion.length > 500 ||
            !Number.isFinite(datos.precio) ||
            datos.precio <= 0 ||
            datos.precio > 100000 ||
            !Number.isSafeInteger(datos.stock) ||
            datos.stock < 0 ||
            datos.stock > 100000
        ) {
            mensaje.textContent =
                "Revisa el nombre, descripción, precio y unidades.";
            return;
        }

        const archivo = campoImagen.files[0];

        if (!edicion && !archivo) {
            mensaje.textContent = "Selecciona una fotografía.";
            return;
        }

        pendiente = {
            referencia: edicion
                ? doc(db, "productos", edicion.id)
                : doc(collection(db, "productos")),
            base: edicion ? { ...edicion } : null,
            datos: datos,
            archivo: archivo,
            imagenUrl: null
        };
    }

    const intento = pendiente;
    guardando = true;
    actualizarControles();
    mensaje.textContent = "Comprobando permisos...";

    let guardado = false;

    try {
        await comprobarEmprendedor(uid);

        if (!mismaCuenta(uid)) {
            return;
        }

        let yaExiste = false;

        if (!intento.base) {
            const documento = await getDocFromServer(intento.referencia);

            if (!mismaCuenta(uid)) {
                return;
            }

            yaExiste = documento.exists();
        }

        if (!yaExiste) {
            if (intento.archivo && !intento.imagenUrl) {
                mensaje.textContent = "Subiendo fotografía...";
                intento.imagenUrl = await subirImagen(intento.archivo);
            }

            if (!mismaCuenta(uid)) {
                return;
            }

            mensaje.textContent = "Guardando producto...";

            if (intento.base) {
                await guardarEdicion(intento, uid);
            } else {
                await setDoc(intento.referencia, {
                    ...intento.datos,
                    emprendimiento: uid,
                    propietarioId: uid,
                    imagenUrl: intento.imagenUrl,
                    creadoEn: serverTimestamp()
                });
            }
        }

        if (mismaCuenta(uid)) {
            guardado = true;
            limpiarFormulario();
            mensaje.textContent = intento.base
                ? "¡Cambios guardados correctamente!"
                : "¡Producto guardado correctamente!";
        }
    } catch (error) {
        console.error("Error al guardar producto:", error);

        if (mismaCuenta(uid)) {
            if (!error.code || error.code === "producto/stock-modificado") {
                pendiente = null;
                mensaje.textContent = error.message;
            } else {
                mensaje.textContent =
                    error.code === "permission-denied"
                        ? "Firebase rechazó el cambio. Revisa las reglas y tu rol."
                        : "No pudimos confirmar el guardado. Conserva esta " +
                          "página abierta y pulsa Reintentar guardado.";
            }
        }
    } finally {
        guardando = false;
        actualizarControles();
    }

    if (guardado && mismaCuenta(uid)) {
        try {
            await cargarMisProductos(uid);
        } catch (error) {
            if (mismaCuenta(uid)) {
                mensaje.textContent =
                    "El producto se guardó. Pulsa Actualizar lista para verlo.";
            }
        }
    }
});

nuevoProducto.addEventListener("click", function () {
    if (!usuarioActual || guardando || pendiente) return;
    limpiarFormulario();
    mensaje.textContent = "";
    panel.hidden = false;
    nuevoProducto.setAttribute("aria-expanded", "true");
    campoNombre.focus();
});

cancelar.addEventListener("click", function () {
    if (guardando || pendiente) {
        return;
    }

    limpiarFormulario();
    mensaje.textContent = "";
    panel.hidden = true;
    nuevoProducto.setAttribute("aria-expanded", "false");
    nuevoProducto.focus();
});

actualizar.addEventListener("click", async function () {
    if (guardando || pendiente || !usuarioActual) {
        return;
    }

    const uid = usuarioActual.uid;
    guardando = true;
    actualizarControles();

    try {
        await Promise.all([cargarMisProductos(uid), cargarMetricas(uid)]);
    } catch (error) {
        if (mismaCuenta(uid)) {
            acceso.textContent =
                "No pudimos actualizar la lista. Revisa la conexión.";
        }
    } finally {
        guardando = false;
        actualizarControles();
    }
});

onAuthStateChanged(auth, async function (usuario) {
    numeroLista++;
    document.getElementById("perfil-tienda").textContent = "Mi tienda";
    usuarioActual = null;
    panel.hidden = true;
    nuevoProducto.setAttribute("aria-expanded", "false");
    seccionLista.hidden = true;
    lista.replaceChildren();
    estadoInventario.textContent = "";
    estadoMetricas.textContent = "";
    camposMetricas.forEach(id => { document.getElementById(id).textContent = "—"; });
    limpiarFormulario();
    mensaje.textContent = "";

    if (!usuario) {
        acceso.textContent = "Inicia sesión desde Mi cuenta para continuar.";
        return;
    }

    acceso.textContent = "Comprobando tu emprendimiento...";

    try {
        const negocio = await comprobarEmprendedor(usuario.uid);

        if (auth.currentUser?.uid !== usuario.uid) {
            return;
        }

        usuarioActual = usuario;

        document.getElementById("nombre-emprendimiento")
            .textContent = negocio.nombre;
        document.getElementById("perfil-tienda").textContent = negocio.nombre;

        acceso.textContent = "";
        seccionLista.hidden = false;
        actualizarControles();

        await Promise.all([cargarMisProductos(usuario.uid), cargarMetricas(usuario.uid)]);
    } catch (error) {
        if (auth.currentUser?.uid === usuario.uid) {
            acceso.textContent =
                "No pudimos cargar el panel. " + error.message;
        }
    }
});
