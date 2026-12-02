import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import {
    addDoc, collection, doc, getDocs, getDocFromServer, limit, orderBy, query, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const avisos = collection(db, "avisos");
const lista = document.getElementById("lista-avisos");
const panel = document.getElementById("avisos-admin");

if (lista) {
    getDocs(query(avisos, orderBy("publicadoEn", "desc"), limit(5))).then(resultado => {
        resultado.forEach(documento => {
            const aviso = documento.data();
            const item = document.createElement("li");
            const titulo = document.createElement("h3");
            const texto = document.createElement("p");
            titulo.textContent = aviso.titulo;
            texto.textContent = aviso.texto;
            item.append(titulo, texto);
            lista.append(item);
        });
        lista.closest("section").hidden = resultado.empty;
    }).catch(error => console.error("No se pudieron consultar los avisos:", error.code));
}

if (panel) {
    const formulario = document.getElementById("formulario-aviso");
    const campoTitulo = document.getElementById("titulo-aviso");
    const campoTexto = document.getElementById("texto-aviso");
    const publicar = document.getElementById("publicar-aviso");
    const estado = document.getElementById("estado-aviso");
    let administrador = null;

    onAuthStateChanged(auth, async usuario => {
        panel.hidden = true;
        administrador = null;
        if (!usuario) return;
        try {
            const perfil = await getDocFromServer(doc(db, "usuarios", usuario.uid));
            if (auth.currentUser?.uid === usuario.uid && perfil.data()?.rol === "administrador") {
                administrador = usuario.uid;
                panel.hidden = false;
            }
        } catch (error) {
            console.error("No se pudo verificar el permiso para publicar avisos:", error.code);
        }
    });

    formulario.addEventListener("submit", async evento => {
        evento.preventDefault();
        const uid = administrador;
        if (!uid || auth.currentUser?.uid !== uid || publicar.disabled) return;
        const titulo = campoTitulo.value.trim();
        const texto = campoTexto.value.trim();
        if (titulo.length < 3 || texto.length < 5) {
            estado.textContent = "Escribe un título y un mensaje para el aviso.";
            return;
        }
        publicar.disabled = true;
        try {
            await addDoc(avisos, { titulo, texto, autorId: uid, publicadoEn: serverTimestamp() });
            if (administrador !== uid) return;
            formulario.reset();
            estado.textContent = "Aviso publicado en Inicio.";
        } catch {
            if (administrador === uid) estado.textContent = "No pudimos publicar el aviso.";
        } finally {
            publicar.disabled = false;
        }
    });
}
