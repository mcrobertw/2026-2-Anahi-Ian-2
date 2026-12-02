import { auth, db } from "./firebase-config.js";
import { Carrito } from "./carrito.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const carrito = new Carrito();
const detalleCarrito = document.getElementById("detalle-carrito");
const mensajeCarrito = document.getElementById("mensaje-carrito");
const totalCarrito = document.getElementById("total-carrito");
const continuarPedido = document.getElementById("continuar-pedido");
const contadorCarrito = document.getElementById("contador-carrito");
const disponibilidad = new Map();
let cuentaLista = false;
let revisandoStock = false;
let revision = 0;

function mostrarCarrito() {
    detalleCarrito.replaceChildren();
    contadorCarrito.textContent = carrito.contarUnidades();

    if (carrito.items.length === 0) {
        const mensaje = document.createElement("p");
        mensaje.textContent = "Todavía no agregas productos.";
        detalleCarrito.append(mensaje);
    }

    carrito.items.forEach(function (item) {
        const fila = document.createElement("div");
        fila.className = "fila-carrito";

        const texto = document.createElement("p");
        const subtotal =
            Math.round(item.producto.precio * 100) * item.cantidad / 100;

        const vigente = disponibilidad.get(item.producto.id);
        const stock = item.producto.stock;

        if (!revisandoStock && (vigente === false || item.cantidad >= stock)) {
            const aviso = document.createElement("p");
            aviso.className = "aviso-compra";
            aviso.dataset.tipo = "error";

            if (vigente === false || stock === 0) {
                aviso.textContent = "Sin stock disponible.";
            } else if (item.cantidad > stock) {
                aviso.textContent = "Ajusta la cantidad. Disponibles: " + stock + ".";
            } else {
                aviso.textContent =
                    "Alcanzaste el límite de unidades disponibles (" + stock + ").";
            }

            fila.append(aviso);
        }

        texto.textContent =
            item.producto.nombre + " · $" + item.producto.precio.toFixed(2) + " por unidad";

        const quitar = document.createElement("button");
        quitar.type = "button";
        quitar.className = "boton-secundario";
        quitar.id = "quitar-" + item.producto.id;
        quitar.textContent = item.cantidad === 1 ? "Quitar" : "-";
        quitar.disabled = !cuentaLista;

        quitar.setAttribute(
            "aria-label",
            (item.cantidad === 1 ? "Quitar " : "Quitar 1 unidad de ") + item.producto.nombre
        );

        quitar.addEventListener("click", function () {
            if (!cuentaLista) {
                return;
            }

            const ultima = item.cantidad === 1;
            carrito.quitarUnaUnidad(item.producto.id);
            mensajeCarrito.textContent = ultima ? "Producto retirado del carrito." : "";
            mostrarCarrito();
            document.getElementById(ultima ? "seguir-en-catalogo" : quitar.id)?.focus();
        });

        const agregar = document.createElement("button");
        agregar.type = "button";
        agregar.className = "boton-secundario";
        agregar.id = "agregar-" + item.producto.id;
        agregar.textContent = "+";
        agregar.disabled = !cuentaLista || revisandoStock ||
            vigente === false || item.cantidad >= stock;

        agregar.setAttribute("aria-label", "Agregar 1 unidad de " + item.producto.nombre);

        agregar.addEventListener("click", function () {
            try {
                carrito.agregar(item.producto);
                mensajeCarrito.textContent = "";
            } catch (error) {
                mensajeCarrito.textContent = error.message;
            }

            mostrarCarrito();
            const siguiente = document.getElementById(agregar.id);
            (siguiente.disabled ? document.getElementById(quitar.id) : siguiente).focus();
        });

        const acciones = document.createElement("div");
        acciones.className = "cantidad-carrito";
        acciones.setAttribute("role", "group");
        acciones.setAttribute("aria-label", "Cantidad de " + item.producto.nombre);

        const cantidad = document.createElement("span");
        cantidad.textContent = item.cantidad;
        acciones.append(quitar, cantidad, agregar);

        const importe = document.createElement("strong");
        importe.textContent = "$" + subtotal.toFixed(2);
        fila.append(texto, acciones, importe);
        detalleCarrito.append(fila);
    });

    totalCarrito.textContent = "$" + carrito.calcularTotal().toFixed(2);

    continuarPedido.hidden = !cuentaLista || revisandoStock || carrito.items.length === 0 ||
        carrito.items.some(item =>
            disponibilidad.get(item.producto.id) === false || item.cantidad > item.producto.stock
        );
}

async function cargarCarrito(usuario) {
    const numero = ++revision;
    carrito.cargar(usuario?.uid || null);
    cuentaLista = true;
    revisandoStock = carrito.items.length > 0;
    disponibilidad.clear();
    mostrarCarrito();
    if (!carrito.items.length) return;

    const tienda = carrito.items[0].producto.emprendimiento;
    const items = [...carrito.items];

    try {
        const [negocio, ...productos] = await Promise.all([
            getDoc(doc(db, "emprendimientos", tienda)),
            ...items.map(item => getDoc(doc(db, "productos", item.producto.id)))
        ]);

        if (numero !== revision) return;

        const emprendimiento = negocio.data();

        productos.forEach(function (documento) {
            const datos = documento.data();
            const item = carrito.items.find(elemento => elemento.producto.id === documento.id);
            if (!item) return;

            const vigente = emprendimiento?.estado === "aprobado" &&
                datos?.propietarioId === tienda && datos.emprendimiento === tienda &&
                (datos.visibilidad ?? "activo") === "activo" && datos.moderado !== true &&
                Number.isFinite(datos.precio) && datos.precio > 0 &&
                Number.isSafeInteger(datos.stock) && datos.stock >= 0;

            disponibilidad.set(documento.id, vigente);

            if (vigente) {
                item.producto.nombre = datos.nombre;
                item.producto.precio = datos.precio;
                item.producto.stock = datos.stock;
            }
        });

        carrito.guardar();
    } catch {
        if (numero === revision) {
            mensajeCarrito.textContent = "El stock se volverá a comprobar al confirmar el pedido.";
        }
    } finally {
        if (numero === revision) {
            revisandoStock = false;
            mostrarCarrito();
        }
    }
}

onAuthStateChanged(auth, cargarCarrito);

window.addEventListener("pageshow", function (evento) {
    if (evento.persisted && cuentaLista) {
        cargarCarrito(auth.currentUser);
    }
});