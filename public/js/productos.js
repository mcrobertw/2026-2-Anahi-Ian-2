import { auth, db } from "./firebase-config.js";
import { Carrito } from "./carrito.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";

import {
    collection,
    onSnapshot,
    query,
    where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

class Producto {
    constructor(
        id, emprendimiento, nombre,
        descripcion, precio, stock, imagenUrl = ""
    ) {
        this.id = id;
        this.emprendimiento = emprendimiento;
        this.nombre = nombre;
        this.descripcion = descripcion;
        this.precio = precio;
        this.stock = stock;
        this.imagenUrl = imagenUrl;
    }

    obtenerPrecioFormateado() {
        return "$" + this.precio.toFixed(2);
    }
}

const productos = [];
const carrito = new Carrito();

const selector = document.getElementById("emprendimiento");
const categoria = document.getElementById("categoria-productos");
const facultadCatalogo = document.getElementById("facultad-productos");
const tipoCatalogo = document.getElementById("tipo-catalogo");
const modalidadCatalogo = document.getElementById("modalidad-productos");
const filtroPrecio = document.getElementById("precio-productos");
const orden = document.getElementById("orden-productos");
const soloFavoritos = document.getElementById("solo-favoritos");
const buscador = document.getElementById("buscar-catalogo");
const limpiarFiltros = document.getElementById("limpiar-filtros");
const cantidadProductos = document.getElementById("cantidad-productos");
const lista = document.getElementById("lista-productos");
const contadorCarrito = document.getElementById("contador-carrito");
const avisoCatalogo = document.getElementById("estado-catalogo");
const fichaTienda = document.getElementById("ficha-tienda-catalogo");
let negociosCatalogo = new Map();

let cuentaLista = false;
let catalogoListo = false;
let detenerEscuchas = [];

const parametros = new URLSearchParams(window.location.search);
const productoElegido = parametros.get("producto");
buscador.value = parametros.get("buscar") || "";
soloFavoritos.checked = parametros.get("favoritos") === "1";
filtroPrecio.value = parametros.get("precio") || "";
orden.value = parametros.get("orden") || "";
modalidadCatalogo.value = parametros.get("modalidad") || "";
tipoCatalogo.value = parametros.get("tipo") || "";
let favoritos = [];
let claveFavoritos = "";

if (productoElegido) {
    const volver = document.getElementById("volver-catalogo");
    const consulta = new URLSearchParams(parametros);
    consulta.delete("producto");
    volver.href = "productos.html" + (consulta.size ? "?" + consulta : "");
    volver.hidden = false;
    document.getElementById("filtros-catalogo").hidden = true;
    document.getElementById("controles-vitrina").hidden = true;
    document.getElementById("titulo-catalogo").textContent = "Detalle del producto";
    document.querySelector(".distribucion-catalogo").classList.add("distribucion-detalle");
    lista.classList.add("detalle-vitrina");
}

function actualizarControles() {
    selector.disabled = !catalogoListo;
    categoria.disabled = selector.disabled;
    facultadCatalogo.disabled = selector.disabled;
    tipoCatalogo.disabled = selector.disabled;
    modalidadCatalogo.disabled = selector.disabled;
    filtroPrecio.disabled = selector.disabled;
    orden.disabled = selector.disabled;
    soloFavoritos.disabled = !cuentaLista || selector.disabled;
    limpiarFiltros.disabled = selector.disabled;

    lista.querySelectorAll("[data-agotado]").forEach(function (boton) {
        boton.disabled = !cuentaLista || boton.dataset.agotado === "si";
    });
}

function agregarOpcion(valor, nombre) {
    const opcion = document.createElement("option");
    opcion.value = valor;
    opcion.textContent = nombre;
    selector.append(opcion);
}

function prepararSelector(emprendimientos, elegido) {
    selector.replaceChildren();
    agregarOpcion("todos", "Todos los emprendimientos");

    emprendimientos.forEach(function (documento) {
        agregarOpcion(documento.id, documento.data().nombre);
    });

    const existe = Array.from(selector.options).some(function (opcion) {
        return opcion.value === elegido;
    });

    selector.value = existe ? elegido : "todos";
}

function normalizarBusqueda(texto) {
    return texto.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function prepararCategorias(elegida) {
    categoria.replaceChildren(new Option("Todas las categorías", ""));
    const categorias = new Map(
        ["Repostería", "Artesanías", "Plantas", "Otros"].map(function (nombre) {
            return [normalizarBusqueda(nombre), nombre];
        })
    );
    for (const producto of productos) {
        const clave = normalizarBusqueda(producto.categoria);
        if (clave && !categorias.has(clave)) categorias.set(clave, producto.categoria);
    }
    for (const [clave, nombre] of categorias) {
        categoria.append(new Option(nombre, clave));
    }
    const claveElegida = normalizarBusqueda(elegida || "");
    if (categorias.has(claveElegida)) categoria.value = claveElegida;
}

function cargarFavoritos(uid) {
    claveFavoritos = "feriaviva-favoritos-" + (uid || "visitante");
    try {
        const guardados = JSON.parse(localStorage.getItem(claveFavoritos));
        favoritos = Array.isArray(guardados) ? guardados : [];
    } catch {
        favoritos = [];
    }
}

function crearFavorito(producto, aviso) {
    const boton = document.createElement("button");
    boton.className = "boton-favorito";
    boton.type = "button";

    function mostrarFavorito() {
        const guardado = favoritos.includes(producto.id);
        boton.textContent = guardado ? "♥" : "♡";
        boton.setAttribute("aria-pressed", String(guardado));
        boton.setAttribute("aria-label", "Marcar " + producto.nombre + " como favorito");
    }

    mostrarFavorito();
    boton.addEventListener("click", function () {
        if (!cuentaLista) return;

        const nuevos = favoritos.includes(producto.id)
            ? favoritos.filter(id => id !== producto.id)
            : [...favoritos, producto.id];

        try {
            localStorage.setItem(claveFavoritos, JSON.stringify(nuevos));
            favoritos = nuevos;
            mostrarFavorito();
            if (soloFavoritos.checked) mostrarProductos();
        } catch {
            aviso.textContent = "El navegador no pudo guardar el favorito.";
            aviso.dataset.tipo = "error";
        }
    });

    return boton;
}

function crearSelectorCantidad(producto) {
    const grupo = document.createElement("div");
    grupo.className = "cantidad-compra";

    const etiqueta = document.createElement("label");
    etiqueta.htmlFor = "cantidad-detalle";
    etiqueta.textContent = "Unidades a agregar";

    const controles = document.createElement("div");
    const campo = document.createElement("input");
    campo.id = etiqueta.htmlFor;
    campo.type = "number";
    campo.min = "1";
    campo.max = String(Math.max(1, producto.stock));
    campo.value = "1";
    campo.disabled = producto.stock === 0;

    for (const paso of [-1, 1]) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "boton-secundario";
        boton.textContent = paso === 1 ? "+" : "−";
        boton.setAttribute("aria-label", paso === 1 ? "Aumentar cantidad" : "Disminuir cantidad");
        boton.disabled = campo.disabled;

        boton.addEventListener("click", function () {
            campo.value = String(Math.min(Number(campo.max), Math.max(1, (campo.valueAsNumber || 1) + paso)));
            campo.dispatchEvent(new Event("input"));
        });

        controles.append(boton);
        if (paso === -1) controles.append(campo);
    }

    grupo.append(etiqueta, controles);
    return { grupo, campo };
}

function mostrarProductos() {
    lista.replaceChildren();
    const tienda = negociosCatalogo.get(selector.value);
    fichaTienda.hidden = !tienda || Boolean(productoElegido);
    if (!fichaTienda.hidden) {
        const modalidades = { retiro: "Retiro en feria", campus: "Entrega en la ULEAM", ambas: "Entrega o retiro" };
        document.getElementById("nombre-tienda-catalogo").textContent = tienda.nombre;
        document.getElementById("datos-tienda-catalogo").textContent =
            [tienda.categoria, tienda.facultad, modalidades[tienda.modalidad]].filter(Boolean).join(" · ");
        document.getElementById("descripcion-tienda-catalogo").textContent = tienda.descripcion;
    }

    const busqueda = normalizarBusqueda(buscador.value);
    const visibles = productos.filter(function (producto) {
        if (productoElegido) {
            return producto.id === productoElegido;
        }

        const texto = normalizarBusqueda(producto.nombre + " " + producto.nombreEmprendimiento);
        const rango = producto.precio <= 5 ? "bajo" : producto.precio <= 15 ? "medio" : "alto";
        return (selector.value === "todos" || selector.value === producto.emprendimiento) &&
            (!categoria.value || categoria.value === normalizarBusqueda(producto.categoria)) &&
            (!tipoCatalogo.value || producto.tipo === tipoCatalogo.value) &&
            (!facultadCatalogo.value || facultadCatalogo.value === normalizarBusqueda(producto.facultad)) &&
            (!modalidadCatalogo.value || producto.modalidad === "ambas" || producto.modalidad === modalidadCatalogo.value) &&
            (!filtroPrecio.value || filtroPrecio.value === rango) &&
            (!soloFavoritos.checked || favoritos.includes(producto.id)) &&
            texto.includes(busqueda);
    });

    if (orden.value === "asc") visibles.sort((a, b) => a.precio - b.precio);
    if (orden.value === "desc") visibles.sort((a, b) => b.precio - a.precio);

    if (!productoElegido) {
        cantidadProductos.textContent = visibles.length === 1
            ? "1 producto"
            : visibles.length + " productos";
    }

    if (visibles.length === 0) {
        const sinProductosEnCategoria = categoria.value && !productos.some(function (producto) {
            return normalizarBusqueda(producto.categoria) === categoria.value;
        });
        lista.textContent = productoElegido
            ? "Este producto ya no está disponible en el catálogo."
            : sinProductosEnCategoria ? "Todavía no hay productos en esta categoría."
            : productos.length === 0 ? "Todavía no hay productos en el catálogo."
            : "No hay productos que coincidan con estos filtros. Prueba con otra selección o pulsa Limpiar filtros.";
        return;
    }

    visibles.forEach(function (producto) {
        const tarjeta = document.createElement("article");
        tarjeta.className = productoElegido ? "tarjeta ficha-producto" : "tarjeta tarjeta-producto";

        const visual = document.createElement("div");
        visual.className = "visual-producto";
        const sinImagen = document.createElement("span");
        sinImagen.textContent = "Sin fotografía";
        sinImagen.hidden = Boolean(producto.imagenUrl);
        visual.append(sinImagen);

        if (producto.imagenUrl) {
            const imagen = document.createElement("img");
            imagen.src = producto.imagenUrl;
            imagen.alt = producto.nombre;
            imagen.className = "imagen-producto";
            imagen.loading = "lazy";

            imagen.addEventListener("error", function () {
                imagen.hidden = true;
                sinImagen.hidden = false;
            });

            visual.append(imagen);
        }

        const informacion = document.createElement("div");
        informacion.className = "informacion-producto";

        const nombre = document.createElement(productoElegido ? "h2" : "h3");
        let enlaceDetalle = null;
        if (productoElegido) {
            nombre.textContent = producto.nombre;
            document.title = producto.nombre + " | FeriaViva";
        } else {
            const enlace = document.createElement("a");
            const consulta = new URLSearchParams();
            consulta.set("producto", producto.id);
            if (selector.value !== "todos") consulta.set("emprendimiento", selector.value);
            if (categoria.value) consulta.set("categoria", categoria.value);
            if (facultadCatalogo.value) consulta.set("facultad", facultadCatalogo.value);
            if (tipoCatalogo.value) consulta.set("tipo", tipoCatalogo.value);
            if (modalidadCatalogo.value) consulta.set("modalidad", modalidadCatalogo.value);
            if (filtroPrecio.value) consulta.set("precio", filtroPrecio.value);
            if (orden.value) consulta.set("orden", orden.value);
            if (soloFavoritos.checked) consulta.set("favoritos", "1");
            if (buscador.value.trim()) consulta.set("buscar", buscador.value.trim());
            enlace.href = "productos.html?" + consulta;
            enlace.textContent = producto.nombre;
            nombre.append(enlace);

            enlaceDetalle = enlace.cloneNode();
            enlaceDetalle.className = "enlace-detalle-producto";
            enlaceDetalle.textContent = "Ver detalle →";
            enlaceDetalle.setAttribute("aria-label", "Ver detalle de " + producto.nombre);
        }

        const negocio = document.createElement("p");
        negocio.className = "categoria";
        negocio.textContent = [producto.nombreEmprendimiento, producto.facultad,
            producto.tipo === "servicio" ? "Servicio" : ""].filter(Boolean).join(" · ");

        const descripcion = document.createElement("p");
        descripcion.className = "descripcion-producto";
        descripcion.textContent = producto.descripcion;

        const precio = document.createElement("p");
        precio.className = "precio";
        precio.textContent = producto.obtenerPrecioFormateado();

        const existencias = document.createElement("p");
        existencias.className = "estado-insignia";
        existencias.dataset.estado = producto.stock > 0 ? "disponible" : "pendiente";
        existencias.textContent = (producto.tipo === "servicio" ? "Cupos: " : "Disponibles: ") + producto.stock;

        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent =
            producto.stock > 0 ? "Agregar al carrito" : "Sin stock disponible";
        boton.dataset.agotado = producto.stock <= 0 ? "si" : "no";

        const aviso = document.createElement("p");
        aviso.className = "aviso-compra";
        aviso.setAttribute("role", "status");

        function mensajeCantidadEnCarrito() {
            const total = carrito.cantidadDeProducto(producto.id);
            if (total === 0) return "";

            const medida = total === 1 ? " unidad de " : " unidades de ";
            return "Tienes " + total + medida + producto.nombre + " en tu carrito.";
        }

        aviso.textContent = mensajeCantidadEnCarrito();
        const cantidad = productoElegido ? crearSelectorCantidad(producto) : null;

        if (cantidad) {
            cantidad.campo.addEventListener("input", function () {
                const guardadas = carrito.cantidadDeProducto(producto.id);
                const elegidas = cantidad.campo.valueAsNumber;
                const total = guardadas + elegidas;

                aviso.textContent = mensajeCantidadEnCarrito();
                delete aviso.dataset.tipo;

                if (!Number.isInteger(elegidas) || elegidas < 1) return;

                if (total > producto.stock) {
                    aviso.textContent += (guardadas ? " " : "") + "La cantidad supera el stock disponible.";
                    aviso.dataset.tipo = "error";
                    return;
                }

                const unidad = total === 1 ? " unidad." : " unidades.";
                aviso.textContent += (guardadas ? " " : "") +
                    "Si presionas Agregar al carrito, tendrás " + total + unidad;
            });
        }

        function agregarAlCarrito(comprarAhora) {
            if (!cuentaLista) {
                return;
            }

            if (comprarAhora && !cantidad && carrito.cantidadDeProducto(producto.id) > 0) {
                window.location.href = "confirmar-pedido.html";
                return;
            }

            try {
                const unidades = cantidad ? cantidad.campo.valueAsNumber : 1;
                carrito.agregar(producto, unidades);
                if (cantidad) cantidad.campo.value = "1";

                aviso.textContent = mensajeCantidadEnCarrito();
                aviso.dataset.tipo = "exito";
                actualizarContadorCarrito();

                if (comprarAhora) window.location.href = "confirmar-pedido.html";
            } catch (error) {
                aviso.textContent = [error.message, mensajeCantidadEnCarrito()].filter(Boolean).join(" ");
                aviso.dataset.tipo = "error";
            }
        }

        boton.addEventListener("click", function () {
            agregarAlCarrito(false);
        });

        visual.append(crearFavorito(producto, aviso));
        informacion.append(negocio, nombre, precio, descripcion, existencias);
        if (cantidad) informacion.append(cantidad.grupo);
        informacion.append(boton);
        if (producto.stock > 0) {
            const comprar = document.createElement("button");
            comprar.type = "button";
            comprar.className = "boton-secundario comprar-ahora";
            comprar.dataset.agotado = boton.dataset.agotado;
            comprar.textContent = "Comprar ahora";
            comprar.addEventListener("click", function () {
                agregarAlCarrito(true);
            });
            informacion.append(comprar);
        }
        if (enlaceDetalle) informacion.append(enlaceDetalle);
        informacion.append(aviso);
        if (productoElegido) {
            const reportar = document.createElement("a");
            reportar.href = "administrar-comunidad.html?producto=" + encodeURIComponent(producto.id);
            reportar.textContent = "Reportar publicación";
            informacion.append(reportar);
        }

        if (productoElegido) {
            const galeria = document.createElement("div");
            galeria.className = "galeria-producto";
            galeria.append(visual);

            const original = visual.querySelector("img");
            if (original) {
                const ampliar = document.createElement("button");
                ampliar.type = "button";
                ampliar.className = "boton-secundario ampliar-producto";
                ampliar.textContent = "Ampliar foto";

                const miniatura = original.cloneNode();
                miniatura.alt = "";
                miniatura.removeAttribute("class");
                ampliar.prepend(miniatura);

                ampliar.addEventListener("click", function () {
                    const visor = document.getElementById("visor-producto");
                    const foto = visor.querySelector("img");
                    foto.src = original.src;
                    foto.alt = original.alt;
                    visor.showModal();
                });

                original.addEventListener("error", function () {
                    ampliar.hidden = true;
                });

                galeria.append(ampliar);
            }

            tarjeta.append(galeria, informacion);
        } else {
            tarjeta.append(visual, informacion);
        }

        lista.append(tarjeta);
    });

    actualizarControles();
}

function actualizarContadorCarrito() {
    contadorCarrito.textContent = carrito.contarUnidades();
}

function actualizarProductosEnCarrito() {
    if (!cuentaLista || !catalogoListo) {
        return;
    }

    carrito.items.forEach(function (item) {
        const vigente = productos.find(function (producto) {
            return producto.id === item.producto.id &&
                producto.emprendimiento === item.producto.emprendimiento;
        });

        if (vigente) {
            item.producto = vigente;
        }
    });

    carrito.guardar();
}

function actualizarCatalogo(resultado, emprendimientos) {
    const elegido = catalogoListo ? selector.value : parametros.get("emprendimiento");
    const categoriaElegida = catalogoListo ? categoria.value : parametros.get("categoria");
    const facultadElegida = catalogoListo ? facultadCatalogo.value : parametros.get("facultad");

    const negocios = new Map();
    emprendimientos.forEach(function (documento) {
        negocios.set(documento.id, documento.data());
    });
    negociosCatalogo = negocios;

    const encontrados = [];

    resultado.forEach(function (documento) {
        const datos = documento.data();
        if ((datos.visibilidad ?? "activo") !== "activo" || datos.moderado === true) return;

        if (!negocios.has(datos.emprendimiento) || datos.propietarioId !== datos.emprendimiento) {
            return;
        }

        const valido =
            typeof datos.nombre === "string" &&
            typeof datos.descripcion === "string" &&
            typeof datos.emprendimiento === "string" &&
            Number.isFinite(datos.precio) &&
            datos.precio > 0 &&
            Number.isSafeInteger(datos.stock) &&
            datos.stock >= 0;

        if (!valido) {
            return;
        }

        let imagenUrl = "";

        if (
            typeof datos.imagenUrl === "string" &&
            datos.imagenUrl.startsWith(
                "https://res.cloudinary.com/iltxqhgq/image/upload/"
            )
        ) {
            imagenUrl = datos.imagenUrl;
        }

        const producto = new Producto(
            documento.id,
            datos.emprendimiento,
            datos.nombre,
            datos.descripcion,
            datos.precio,
            datos.stock,
            imagenUrl
        );

        const negocio = negocios.get(producto.emprendimiento);
        producto.nombreEmprendimiento = negocio.nombre;
        producto.categoria = (typeof datos.categoria === "string" ? datos.categoria.trim() : "") ||
            (typeof negocio.categoria === "string" ? negocio.categoria.trim() : "");
        producto.tipo = datos.tipo === "servicio" ? "servicio" : "producto";
        producto.facultad = typeof negocio.facultad === "string" ? negocio.facultad.trim() : "";
        producto.modalidad = negocio.modalidad || "";
        encontrados.push(producto);
    });

    productos.length = 0;
    productos.push(...encontrados);

    catalogoListo = true;
    actualizarProductosEnCarrito();
    actualizarContadorCarrito();
    prepararSelector(emprendimientos, elegido);
    prepararCategorias(categoriaElegida);
    const facultades = new Map(productos.filter(p => p.facultad)
        .map(p => [normalizarBusqueda(p.facultad), p.facultad]));
    facultadCatalogo.replaceChildren(new Option("Todas", ""));
    for (const [clave, nombre] of facultades) facultadCatalogo.append(new Option(nombre, clave));
    if (facultades.has(facultadElegida)) facultadCatalogo.value = facultadElegida;
    avisoCatalogo.textContent = "";
    mostrarProductos();
}

function detenerCatalogo() {
    detenerEscuchas.forEach(detener => detener());
    detenerEscuchas = [];
}

function escucharCatalogo() {
    if (detenerEscuchas.length) return;

    if (!catalogoListo) avisoCatalogo.textContent = "Cargando productos…";
    actualizarControles();

    let productosRecibidos;
    let negociosRecibidos;

    function actualizarConAmbasListas() {
        if (productosRecibidos && negociosRecibidos) {
            actualizarCatalogo(productosRecibidos, negociosRecibidos);
        }
    }

    function avisarError(error) {
        console.error("Error al actualizar el catálogo:", error);
        detenerCatalogo();
        avisoCatalogo.textContent = catalogoListo
            ? "La actualización del catálogo se interrumpió. Recarga la página para volver a conectarte."
            : "No pudimos cargar el catálogo. Revisa tu conexión y recarga la página.";
    }

    const negociosAprobados = query(
        collection(db, "emprendimientos"), where("estado", "==", "aprobado")
    );
    detenerEscuchas = [
        onSnapshot(collection(db, "productos"), function (resultado) {
            productosRecibidos = resultado;
            actualizarConAmbasListas();
        }, avisarError),
        onSnapshot(negociosAprobados, function (resultado) {
            negociosRecibidos = resultado;
            actualizarConAmbasListas();
        }, avisarError)
    ];
}

selector.addEventListener("change", mostrarProductos);
categoria.addEventListener("change", mostrarProductos);
facultadCatalogo.addEventListener("change", mostrarProductos);
tipoCatalogo.addEventListener("change", mostrarProductos);
modalidadCatalogo.addEventListener("change", mostrarProductos);
filtroPrecio.addEventListener("change", mostrarProductos);
orden.addEventListener("change", mostrarProductos);
soloFavoritos.addEventListener("change", mostrarProductos);
buscador.addEventListener("input", function () {
    if (catalogoListo && !productoElegido) mostrarProductos();
});
buscador.form.addEventListener("submit", function (evento) {
    if (productoElegido || !catalogoListo) return;
    evento.preventDefault();
    mostrarProductos();
});
limpiarFiltros.addEventListener("click", function () {
    selector.value = "todos";
    categoria.value = "";
    facultadCatalogo.value = "";
    tipoCatalogo.value = "";
    modalidadCatalogo.value = "";
    filtroPrecio.value = "";
    orden.value = "";
    soloFavoritos.checked = false;
    buscador.value = "";
    mostrarProductos();
});

onAuthStateChanged(auth, function (usuario) {
    cuentaLista = true;
    cargarFavoritos(usuario?.uid);
    carrito.cargar(usuario?.uid || null);
    actualizarProductosEnCarrito();
    actualizarContadorCarrito();
    if (catalogoListo) mostrarProductos();
});

window.addEventListener("pagehide", detenerCatalogo);

window.addEventListener("pageshow", function (evento) {
    if (!evento.persisted) return;
    if (cuentaLista) {
        cargarFavoritos(auth.currentUser?.uid);
        carrito.cargar(auth.currentUser?.uid || null);
        actualizarContadorCarrito();
    }
    escucharCatalogo();
});

actualizarContadorCarrito();
escucharCatalogo();
