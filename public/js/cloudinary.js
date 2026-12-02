const nombreNube = "iltxqhgq";
const preset = "feriaviva_productos";

async function subirImagen(archivo) {
    if (!archivo) {
        throw new Error("Selecciona una imagen.");
    }

    const formatos = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!formatos.includes(archivo.type)) {
        throw new Error("La imagen debe ser JPG, PNG o WEBP.");
    }

    const limite = 2 * 1024 * 1024;

    if (archivo.size > limite) {
        throw new Error("La imagen debe pesar como máximo 2 MB.");
    }

    const datos = new FormData();
    datos.append("file", archivo);
    datos.append("upload_preset", preset);

    const direccion =
        "https://api.cloudinary.com/v1_1/" +
        nombreNube +
        "/image/upload";

    const respuesta = await fetch(direccion, {
        method: "POST",
        body: datos
    });

    if (!respuesta.ok) {
        throw new Error(
            "No se pudo subir la imagen. Revisa la conexión " +
            "y la configuración de Cloudinary."
        );
    }

    const resultado = await respuesta.json();

    if (!resultado.secure_url) {
        throw new Error("No recibimos la dirección de la imagen.");
    }

    return resultado.secure_url;
}

export { subirImagen };