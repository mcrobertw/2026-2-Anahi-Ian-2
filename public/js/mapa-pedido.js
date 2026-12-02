import { zonaUleam, puntoEnUleam } from "./ubicacion-pedido.js";

const tipo = document.getElementById("tipo-entrega");
const contenedor = document.getElementById("mapa-uleam");
const ayuda = document.getElementById("ayuda-ubicacion");
const verUbicacion = document.getElementById("ver-ubicacion");
const estadoPunto = document.getElementById("estado-punto");
const estadoGps = document.getElementById("estado-gps");

let mapa;
let marcador;
let punto = null;
let puntoGps;
let seguimiento = null;
let bloqueado = false;

function actualizarAyuda() {
    ayuda.textContent = tipo.value === "entrega"
        ? "Toca el mapa para marcar el bloque o lugar donde recibirás el pedido."
        : "Si ya sabes dónde retirarás el pedido, toca el mapa para marcarlo.";
}

function mostrar() {
    actualizarAyuda();
    if (!window.L) {
        contenedor.hidden = true;
        estadoPunto.textContent = "El mapa no está disponible. Recarga para volver a intentarlo.";
        verUbicacion.disabled = true;
        return;
    }

    if (!mapa) {
        mapa = window.L.map(contenedor, {
            minZoom: 15,
            maxZoom: 19,
            zoomSnap: 0.25,
            maxBounds: zonaUleam,
            maxBoundsViscosity: 1
        });
        mapa.fitBounds(zonaUleam);
        window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            bounds: zonaUleam,
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(mapa);

        const contorno = window.L.latLngBounds(zonaUleam);
        window.L.polygon([
            [[-5, -85], [-5, -75], [5, -75], [5, -85]],
            [contorno.getSouthWest(), contorno.getSouthEast(),
                contorno.getNorthEast(), contorno.getNorthWest()]
        ], {
            stroke: false,
            fillColor: "#edf3ef",
            fillOpacity: 1,
            interactive: false
        }).addTo(mapa);

        mapa.on("click", function (evento) {
            seleccionarPunto(evento.latlng);
        });
        contenedor.setAttribute("aria-keyshortcuts", "Enter");
        contenedor.addEventListener("keydown", function (evento) {
            if (evento.key === "Enter" && evento.target === contenedor) {
                evento.preventDefault();
                seleccionarPunto(mapa.getCenter());
            }
        });
    }
    mapa.invalidateSize({ pan: false });
}

function seleccionarPunto(ubicacion) {
    if (bloqueado) return;

    if (!puntoEnUleam(ubicacion)) {
        estadoPunto.textContent = "Elige un punto dentro del campus.";
        return;
    }

    punto = { lat: ubicacion.lat, lng: ubicacion.lng };
    if (!marcador) {
        marcador = window.L.marker(punto, { alt: "Punto de encuentro" }).addTo(mapa);
    }
    marcador.setLatLng(punto);
    estadoPunto.textContent = "Punto marcado. Toca otro lugar para cambiarlo.";
}

function limpiarPunto() {
    marcador?.remove();
    marcador = undefined;
    punto = null;
    estadoPunto.textContent = "";
}

function detenerGps() {
    if (seguimiento !== null) {
        navigator.geolocation.clearWatch(seguimiento);
        seguimiento = null;
    }
    puntoGps?.remove();
    puntoGps = undefined;
    verUbicacion.textContent = "Ver mi ubicación";
    estadoGps.textContent = "";
}

function bloquear(valor) {
    bloqueado = valor;
    tipo.disabled = valor;
    verUbicacion.disabled = valor || !mapa;
    if (valor) detenerGps();
}

function reiniciar() {
    limpiarPunto();
    detenerGps();
    mapa?.fitBounds(zonaUleam);
}

tipo.addEventListener("change", actualizarAyuda);
verUbicacion.addEventListener("click", function () {
    if (seguimiento !== null) {
        detenerGps();
        return;
    }
    if (!window.isSecureContext || !navigator.geolocation) {
        estadoGps.textContent = "Para usar el GPS, abre FeriaViva por HTTPS desde tu celular.";
        return;
    }

    verUbicacion.textContent = "Ocultar mi ubicación";
    estadoGps.textContent = "Buscando tu ubicación…";
    seguimiento = navigator.geolocation.watchPosition(function (posicion) {
        if (seguimiento === null) return;

        const ubicacion = { lat: posicion.coords.latitude, lng: posicion.coords.longitude };
        if (!puntoEnUleam(ubicacion)) {
            puntoGps?.remove();
            puntoGps = undefined;
            estadoGps.textContent = "Tu ubicación está fuera del mapa del campus.";
            return;
        }
        if (!puntoGps) {
            puntoGps = window.L.circleMarker(ubicacion, {
                radius: 8, color: "#1769e0", fillOpacity: 0.9, interactive: false
            }).addTo(mapa);
            mapa.panInside(ubicacion, { padding: [15, 15] });
        }
        puntoGps.setLatLng(ubicacion);
        estadoGps.textContent = "El punto azul muestra tu ubicación en vivo.";
    }, function (error) {
        if (seguimiento === null) return;
        if (error.code === 1) detenerGps();
        estadoGps.textContent = "No se pudo obtener tu ubicación. Puedes usar el mapa manualmente.";
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});

window.addEventListener("pagehide", detenerGps);

export const mapaPedido = {
    mostrar,
    bloquear,
    reiniciar,
    obtenerDatos() {
        return { tipoEntrega: tipo.value, puntoEncuentro: punto };
    }
};
