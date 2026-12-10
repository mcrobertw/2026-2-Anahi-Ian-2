export function mostrarLugarPedido(contenedor, pedido) {
    if (!pedido.tipoEntrega) return;

    const modalidad = document.createElement("p");
    modalidad.textContent = pedido.tipoEntrega === "entrega"
        ? "Entrega en la ULEAM"
        : "Retiro en feria";
    contenedor.append(modalidad);
}
