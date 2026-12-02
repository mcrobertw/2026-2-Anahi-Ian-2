const destacados = [
    {
        titulo: "Talento universitario, hecho a mano.",
        texto: "Descubre sabores, creaciones y productos de nuestra comunidad. Haz tu pedido directamente con el emprendimiento que elijas.",
        accion: "Explorar catálogo",
        enlace: "productos.html",
        imagen: "img/ULEAM_E1.webp",
        descripcionImagen: "Emprendedoras en un puesto de feria"
    },
    {
        titulo: "Sabores hechos en la ULEAM.",
        texto: "Encuentra repostería de los emprendimientos universitarios y coordina el retiro de tu pedido.",
        accion: "Ver repostería",
        enlace: "productos.html?categoria=Reposter%C3%ADa",
        imagen: "img/ULEAM_E2.webp",
        descripcionImagen: "Afiche de la Feria de Emprendimiento EP-ULEAM"
    },
    {
        titulo: "Conoce a quienes emprenden.",
        texto: "Explora los negocios de la comunidad universitaria y descubre lo que cada uno tiene para ofrecer.",
        accion: "Ver emprendimientos",
        enlace: "#emprendimientos",
        imagen: "img/ULEAM_E3.jpeg",
        descripcionImagen: "Afiche Mujeres que Emprenden de la ULEAM, El Carmen"
    }
];

let destacado = 0;
const portada = document.getElementById("inicio");
const titulo = document.getElementById("titulo-portada");
const texto = document.getElementById("texto-portada");
const accion = document.getElementById("accion-portada");
const enlace = document.getElementById("enlace-portada");
const posicion = document.getElementById("posicion-portada");
const foto = portada.querySelector(".foto-portada");

function cambiarDestacado(paso) {
    destacado = (destacado + paso + destacados.length) % destacados.length;
    const contenido = destacados[destacado];

    titulo.textContent = contenido.titulo;
    texto.textContent = contenido.texto;
    accion.textContent = contenido.accion;
    enlace.href = contenido.enlace;
    foto.src = contenido.imagen;
    foto.alt = contenido.descripcionImagen;
    portada.dataset.destacado = destacado;
    posicion.textContent = (destacado + 1) + " de " + destacados.length;
}

document.getElementById("portada-anterior").addEventListener("click", function () {
    cambiarDestacado(-1);
});

document.getElementById("portada-siguiente").addEventListener("click", function () {
    cambiarDestacado(1);
});

function destacarSeccion() {
    const seccion = ["#emprendimientos", "#ferias"].includes(window.location.hash)
        ? window.location.hash
        : "index.html";

    document.querySelectorAll(".nav-principal a").forEach(function (enlace) {
        if (enlace.getAttribute("href") === seccion) {
            enlace.setAttribute("aria-current", seccion === "index.html" ? "page" : "location");
        } else {
            enlace.removeAttribute("aria-current");
        }
    });
}

window.addEventListener("hashchange", destacarSeccion);
destacarSeccion();