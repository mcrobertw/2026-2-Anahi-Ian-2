import { db } from "./firebase-config.js";

import {
    collection,
    getDocs,
    query,
    where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const buscador = document.getElementById("buscar");
const lista = document.getElementById("lista-emprendimientos");
const mensaje = document.getElementById("sin-resultados");
const estado = document.getElementById("estado-emprendimientos");
const categoriaVitrina = document.getElementById("categoria-vitrina");
const facultadVitrina = document.getElementById("facultad-vitrina");

const emprendimientos = [];

function normalizar(texto) {
    return texto
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function mostrarEmprendimientos() {
    lista.replaceChildren();

    const texto = normalizar(buscador.value.trim());

    const encontrados = emprendimientos.filter(function (negocio) {
        const contenido = normalizar(
            negocio.nombre + " " +
            negocio.categoria + " " +
            negocio.descripcion
        );

        return contenido.includes(texto) &&
            (!categoriaVitrina.value || negocio.categoria === categoriaVitrina.value) &&
            (!facultadVitrina.value || negocio.facultad === facultadVitrina.value);
    });

    mensaje.hidden =
        emprendimientos.length === 0 || encontrados.length > 0;

    encontrados.forEach(function (negocio) {
        const tarjeta = document.createElement("article");
        tarjeta.className = "tarjeta";

        const nombre = document.createElement("h3");
        nombre.textContent = negocio.nombre;
        if (negocio.logoUrl?.startsWith("https://res.cloudinary.com/iltxqhgq/image/upload/")) {
            const imagen = document.createElement("img");
            imagen.src = negocio.logoUrl;
            imagen.alt = "Logo de " + negocio.nombre;
            imagen.className = "logo-vitrina";
            imagen.loading = "lazy";
            tarjeta.append(imagen);
        }

        const categoria = document.createElement("p");
        categoria.className = "categoria";
        categoria.textContent = [negocio.categoria, negocio.facultad].filter(Boolean).join(" · ");

        const descripcion = document.createElement("p");
        descripcion.textContent = negocio.descripcion;

        const enlace = document.createElement("a");
        enlace.className = "enlace-productos";
        enlace.textContent = "Ver productos";

        enlace.href =
            "productos.html?emprendimiento=" +
            encodeURIComponent(negocio.id);

        tarjeta.append(nombre, categoria, descripcion, enlace);
        lista.append(tarjeta);
    });
}

async function cargarEmprendimientos() {
    buscador.disabled = true;
    mensaje.hidden = true;
    estado.textContent = "Cargando emprendimientos...";

    try {
        const consulta = query(
            collection(db, "emprendimientos"),
            where("estado", "==", "aprobado")
        );

        const resultado = await getDocs(consulta);
        const encontrados = [];

        resultado.forEach(function (documento) {
            const datos = documento.data();

            if (
                typeof datos.nombre !== "string" ||
                typeof datos.descripcion !== "string" ||
                typeof datos.categoria !== "string"
            ) {
                return;
            }

            encontrados.push({
                id: documento.id,
                nombre: datos.nombre,
                descripcion: datos.descripcion,
                categoria: datos.categoria,
                facultad: typeof datos.facultad === "string" ? datos.facultad : "",
                logoUrl: typeof datos.logoUrl === "string" ? datos.logoUrl : ""
            });
        });

        encontrados.sort(function (a, b) {
            return a.nombre.localeCompare(b.nombre, "es");
        });

        emprendimientos.length = 0;
        emprendimientos.push(...encontrados);
        for (const [select, campo] of [[categoriaVitrina, "categoria"], [facultadVitrina, "facultad"]]) {
            const valores = new Set(encontrados.map(negocio => negocio[campo]).filter(Boolean));
            for (const valor of [...valores].sort((a, b) => a.localeCompare(b, "es"))) {
                select.append(new Option(valor, valor));
            }
        }

        estado.textContent = emprendimientos.length === 0
            ? "Todavía no hay emprendimientos aprobados."
            : "";

        buscador.disabled = emprendimientos.length === 0;
        mostrarEmprendimientos();

    } catch (error) {
        console.error("Error al cargar emprendimientos:", error);

        lista.replaceChildren();
        mensaje.hidden = true;

        estado.textContent =
            "No pudimos cargar los emprendimientos. " +
            "Revisa la conexión y actualiza la página.";
    }
}

buscador.addEventListener("input", mostrarEmprendimientos);

cargarEmprendimientos();
const listaFerias = document.getElementById("lista-ferias");
const estadoFerias = document.getElementById("estado-ferias");

function fechaActualEcuador() {
    const partes = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Guayaquil",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const valores = {};

    partes.forEach(function (parte) {
        valores[parte.type] = parte.value;
    });

    return valores.year + "-" + valores.month + "-" + valores.day;
}

function agregarTextoFeria(tarjeta, texto) {
    const parrafo = document.createElement("p");
    parrafo.textContent = texto;
    tarjeta.append(parrafo);
}

async function cargarFeriasInicio() {
    estadoFerias.textContent = "Cargando ferias...";
    listaFerias.replaceChildren();

    try {
        const resultado = await getDocs(collection(db, "ferias"));

        const ferias = resultado.docs.map(function (documento) {
            return documento.data();
        });

        const hoy = fechaActualEcuador();

        ferias.sort(function (a, b) {
            const anteriorA = a.fecha < hoy;
            const anteriorB = b.fecha < hoy;

            if (anteriorA !== anteriorB) {
                return anteriorA ? 1 : -1;
            }

            return anteriorA
                ? b.fecha.localeCompare(a.fecha)
                : a.fecha.localeCompare(b.fecha);
        });

        if (ferias.length === 0) {
            estadoFerias.textContent =
                "Todavía no hay ferias publicadas.";
            return;
        }

        ferias.forEach(function (feria) {
            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta";

            const titulo = document.createElement("h3");
            titulo.textContent = feria.nombre;
            tarjeta.append(titulo);

            const partes = feria.fecha.split("-");
            const fechaVisible =
                partes[2] + "/" + partes[1] + "/" + partes[0];

            agregarTextoFeria(tarjeta, "Fecha: " + fechaVisible);
            agregarTextoFeria(tarjeta, "Lugar: " + feria.lugar);
            agregarTextoFeria(tarjeta, feria.descripcion);

            const estado = feria.fecha < hoy
                ? "Fecha pasada"
                : feria.fecha === hoy
                    ? "Programada para hoy"
                    : "Próxima feria";

            agregarTextoFeria(tarjeta, estado);
            listaFerias.append(tarjeta);
        });

        estadoFerias.textContent = "";
    } catch (error) {
        console.error("Error al cargar ferias:", error);
        listaFerias.replaceChildren();

        estadoFerias.textContent =
            "No pudimos cargar las ferias. " +
            "Revisa la conexión y actualiza la página.";
    }
}

cargarFeriasInicio();
categoriaVitrina.addEventListener("change", mostrarEmprendimientos);
facultadVitrina.addEventListener("change", mostrarEmprendimientos);
