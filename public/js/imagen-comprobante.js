export async function prepararImagen(archivo) {
    const formatos = ["image/jpeg", "image/png", "image/webp"];

    if (!archivo || !formatos.includes(archivo.type)) {
        throw new Error("Selecciona una imagen JPG, PNG o WEBP.");
    }

    if (archivo.size > 2 * 1024 * 1024) {
        throw new Error("La imagen debe pesar como máximo 2 MB.");
    }

    const direccion = URL.createObjectURL(archivo);

    try {
        const imagen = new Image();
        imagen.src = direccion;

        try {
            await imagen.decode();
        } catch {
            throw new Error("No se pudo abrir la imagen. Elige otro archivo.");
        }

        if (imagen.naturalWidth * imagen.naturalHeight > 25000000) {
            throw new Error("Usa una imagen de menor resolución.");
        }

        const ladoMayor = Math.max(imagen.naturalWidth, imagen.naturalHeight);
        const escala = Math.min(1, 1400 / ladoMayor);

        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
        lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));

        const pincel = lienzo.getContext("2d");
        pincel.fillStyle = "white";
        pincel.fillRect(0, 0, lienzo.width, lienzo.height);
        pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);

        for (const calidad of [0.85, 0.7, 0.55]) {
            const resultado = lienzo.toDataURL("image/jpeg", calidad);

            if (resultado.length <= 250000) {
                return resultado;
            }
        }

        throw new Error(
            "La imagen sigue siendo demasiado grande. Recórtala dejando visibles los datos de la transferencia."
        );
    } finally {
        URL.revokeObjectURL(direccion);
    }
}