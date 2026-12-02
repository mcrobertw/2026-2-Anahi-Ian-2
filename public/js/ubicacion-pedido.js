export const zonaUleam = [[-0.956, -80.749], [-0.949, -80.742]];

const lugaresCampus = [
    { id: "agro-market", nombre: "Agro Market ULEAM", lat: -0.95225, lng: -80.74510 },
    { id: "cine", nombre: "Cine ULEAM", lat: -0.95285, lng: -80.74425 },
    { id: "plaza", nombre: "Plaza Cultural Centenario", lat: -0.95452, lng: -80.74545 }
];

export function puntoEnUleam(punto) {
    if (!punto || !Number.isFinite(punto.lat) || !Number.isFinite(punto.lng)) {
        return false;
    }
    const [[sur, oeste], [norte, este]] = zonaUleam;
    return punto.lat >= sur && punto.lat <= norte &&
        punto.lng >= oeste && punto.lng <= este;
}

export function rutaAPie(punto) {
    const url = new URL("https://www.google.com/maps/dir/");
    url.search = new URLSearchParams({
        api: "1",
        destination: punto.lat + "," + punto.lng,
        travelmode: "walking"
    });
    return url.href;
}

export function mostrarLugarPedido(contenedor, pedido) {
    if (!pedido.tipoEntrega) return;

    const modalidad = document.createElement("p");
    const nombreModalidad = pedido.tipoEntrega === "entrega"
        ? "Entrega en la ULEAM"
        : "Retiro en feria";
    const punto = pedido.puntoEncuentro;
    const lugar = lugaresCampus.find(referencia =>
        referencia.lat === punto?.lat && referencia.lng === punto?.lng
    );
    modalidad.textContent = lugar ? nombreModalidad + " · " + lugar.nombre : nombreModalidad;
    contenedor.append(modalidad);

    if (pedido.estado === "cancelado" || !puntoEnUleam(punto)) {
        return;
    }

    const enlace = document.createElement("a");
    enlace.href = rutaAPie(punto);
    enlace.textContent = "Cómo llegar a pie";
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    contenedor.append(enlace);
}
