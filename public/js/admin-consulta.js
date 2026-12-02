import { auth, db } from "./firebase-config.js";
import { Pedido } from "./estados-pedido.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { collection, doc, getDocs, getDocFromServer, getCountFromServer, query, where } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const mensaje = document.getElementById("estado-admin-consulta");
const panel = document.getElementById("contenido-admin-consulta");
const tabla = document.getElementById("tabla-pedidos-admin");
const ordenes = [];
let consultaActual = 0;

function fechaPedido(pedido) {
    return pedido.creadoEn?.toDate?.() || null;
}

function monto(centavos) {
    return "$" + (centavos / 100).toFixed(2);
}

function etiquetaEstado(pedido) {
    try {
        return new Pedido(pedido).estado.etiqueta;
    } catch {
        return pedido.estado || "Sin estado";
    }
}

function elemento(etiqueta, texto) {
    const nodo = document.createElement(etiqueta);
    nodo.textContent = texto;
    return nodo;
}

function dibujarVentas(meses) {
    const lienzo = document.getElementById("linea-ventas");
    const dibujo = lienzo.getContext("2d");
    if (!dibujo) return;
    const margen = 25;
    const altura = lienzo.height - margen * 2;
    const lateral = 12;
    const ancho = lienzo.width - lateral * 2;
    const maximo = Math.max(1, ...meses.map(mes => mes.total));
    const puntos = meses.map(function (mes, i) {
        return [lateral + (i + 0.5) * ancho / meses.length, margen + altura * (1 - mes.total / maximo)];
    });
    dibujo.clearRect(0, 0, lienzo.width, lienzo.height);
    dibujo.strokeStyle = "#dce5dd";
    dibujo.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = margen + altura * i / 4;
        dibujo.beginPath();
        dibujo.moveTo(lateral, y);
        dibujo.lineTo(lateral + ancho, y);
        dibujo.stroke();
    }
    dibujo.beginPath();
    dibujo.moveTo(...puntos[0]);
    puntos.slice(1).forEach(punto => dibujo.lineTo(...punto));
    dibujo.strokeStyle = "#245c45";
    dibujo.lineWidth = 3;
    dibujo.stroke();
    dibujo.fillStyle = "#245c45";
    puntos.forEach(function ([x, y]) {
        dibujo.beginPath();
        dibujo.arc(x, y, 4, 0, Math.PI * 2);
        dibujo.fill();
    });
}

function mostrarResumen() {
    const pagados = ordenes.filter(pedido => pedido.estadoPago === "pagado");
    const compradores = new Set(ordenes.map(pedido => pedido.compradorId).filter(Boolean));
    document.getElementById("total-compradores").textContent = compradores.size;
    document.getElementById("total-pedidos").textContent = ordenes.length;
    document.getElementById("total-ventas").textContent =
        monto(pagados.reduce((total, pedido) => total + pedido.totalCentavos, 0));

    const grafico = document.getElementById("grafico-ventas");
    grafico.replaceChildren();
    const pagosSinFecha = document.getElementById("pagos-sin-fecha");
    const conFecha = pagados.filter(pedido => pedido.pagadoEn?.toDate);
    pagosSinFecha.hidden = conFecha.length === pagados.length;
    pagosSinFecha.textContent = pagosSinFecha.hidden
        ? ""
        : "El total incluye pagos antiguos sin fecha de confirmación. El gráfico muestra los pagos con fecha.";
    const fechaActual = new Date();
    const mesLocal = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "America/Guayaquil", year: "numeric", month: "2-digit"
    });
    const [anio, mes] = mesLocal.format(fechaActual).split("-").map(Number);
    const meses = [];
    for (let i = 5; i >= 0; i--) {
        const fecha = new Date(Date.UTC(anio, mes - 1 - i, 15));
        const clave = mesLocal.format(fecha);
        const total = conFecha.reduce(function (suma, pedido) {
            return mesLocal.format(pedido.pagadoEn.toDate()) === clave
                ? suma + pedido.totalCentavos
                : suma;
        }, 0);
        meses.push({ etiqueta: fecha.toLocaleDateString("es-EC", { month: "short" }), total });
    }

    dibujarVentas(meses);
    meses.forEach(function (mes) {
        const grupo = document.createElement("li");
        grupo.append(elemento("strong", monto(mes.total)), elemento("span", mes.etiqueta));
        grafico.append(grupo);
    });
}

async function cargarIndicadores(actual) {
    const estado = document.getElementById("estado-indicadores");
    estado.textContent = "";
    const campos = [["total-negocios", "aprobado"], ["total-solicitudes", "pendiente"]];
    try {
        const cantidades = await Promise.all(campos.map(([, valor]) => getCountFromServer(query(
            collection(db, "emprendimientos"), where("estado", "==", valor)
        ))));
        if (actual !== consultaActual) return;
        campos.forEach(([id], i) => { document.getElementById(id).textContent = cantidades[i].data().count; });
    } catch {
        if (actual === consultaActual) estado.textContent = "No pudimos consultar los indicadores de emprendimientos.";
    }
}

function mostrarDetalle(pedido) {
    const detalle = document.getElementById("detalle-pedido-admin");
    detalle.replaceChildren(
        elemento("h2", "Pedido " + pedido.id),
        elemento("p", "Cliente: " + (pedido.nombreCliente || "Sin nombre")),
        elemento("p", "Estado: " + etiquetaEstado(pedido)),
        elemento("p", "Pago: " + (pedido.estadoPago === "pagado" ? "Pagado" : "Pendiente"))
    );
    const lista = document.createElement("ul");
    if (pedido.estadoActualizadoEn?.toDate) {
        const fecha = pedido.estadoActualizadoEn.toDate().toLocaleString("es-EC", {
            timeZone: "America/Guayaquil"
        });
        detalle.append(elemento("p", "Último cambio de estado: " + fecha));
    }
    if (pedido.pagadoEn?.toDate) {
        const fechaPago = pedido.pagadoEn.toDate().toLocaleString("es-EC", {
            timeZone: "America/Guayaquil"
        });
        detalle.append(elemento("p", "Pago confirmado el " + fechaPago));
    }
    if (pedido.estado === "cancelado" && pedido.motivoCancelacion) {
        detalle.append(elemento("p", "Motivo de cancelación: " + pedido.motivoCancelacion));
    }
    for (const id of pedido.productoIds || []) {
        const producto = pedido.detalles[id];
        lista.append(elemento("li", producto.nombre + " × " + producto.cantidad));
    }
    detalle.append(lista, elemento("p", "Total: " + monto(pedido.totalCentavos)));
    detalle.hidden = false;
    detalle.focus();
}

function mostrarTabla() {
    const buscar = document.getElementById("buscar-pedido-admin").value.trim().toLowerCase();
    const estado = document.getElementById("estado-pedido-admin").value;
    const resultado = document.getElementById("resultado-pedidos-admin");
    const detalle = document.getElementById("detalle-pedido-admin");
    detalle.hidden = true;
    detalle.replaceChildren();
    tabla.replaceChildren();
    const visibles = ordenes.filter(function (pedido) {
        const texto = (pedido.id + " " + (pedido.nombreCliente || "")).toLowerCase();
        return texto.includes(buscar) && (!estado || estado === pedido.estado);
    });

    resultado.textContent = visibles.length
        ? visibles.length + (visibles.length === 1 ? " pedido" : " pedidos")
        : "No encontramos pedidos para esta búsqueda.";
    visibles.forEach(function (pedido) {
        const fila = document.createElement("tr");
        const fecha = fechaPedido(pedido);
        const campoEstado = document.createElement("td");
        const insignia = elemento("span", etiquetaEstado(pedido));
        insignia.className = "estado-insignia";
        insignia.dataset.estado = pedido.estado;
        campoEstado.append(insignia);
        const acciones = document.createElement("td");
        const ver = elemento("button", "Ver detalle");
        ver.type = "button";
        ver.className = "boton-secundario";
        ver.setAttribute("aria-label", "Ver detalle del pedido " + pedido.id);
        ver.addEventListener("click", function () {
            mostrarDetalle(pedido);
        });
        acciones.append(ver);
        fila.append(
            elemento("td", "#" + pedido.id),
            elemento("td", pedido.nombreCliente || "Sin nombre"),
            elemento("td", fecha ? fecha.toLocaleDateString("es-EC") : "Sin fecha"),
            campoEstado,
            acciones
        );
        tabla.append(fila);
    });
}

if (tabla) {
    document.getElementById("buscar-pedido-admin").addEventListener("input", mostrarTabla);
    document.getElementById("estado-pedido-admin").addEventListener("change", mostrarTabla);
}

function prepararEstados() {
    const selector = document.getElementById("estado-pedido-admin");
    selector.length = 1;
    const estados = new Set();
    ordenes.forEach(function (pedido) {
        if (pedido.estado && !estados.has(pedido.estado)) {
            estados.add(pedido.estado);
            selector.add(new Option(etiquetaEstado(pedido), pedido.estado));
        }
    });
}

onAuthStateChanged(auth, async function (usuario) {
    const actual = ++consultaActual;
    panel.hidden = true;
    ordenes.length = 0;
    if (tabla) mostrarTabla();

    if (!usuario) {
        mensaje.textContent = "Inicia sesión con tu cuenta de administrador.";
        return;
    }
    mensaje.textContent = "Comprobando permisos…";

    try {
        const perfil = await getDocFromServer(doc(db, "usuarios", usuario.uid));
        if (actual !== consultaActual || auth.currentUser?.uid !== usuario.uid) return;
        if (!perfil.exists() || perfil.data().rol !== "administrador") {
            mensaje.textContent = "Esta pantalla está disponible para administradores.";
            return;
        }
        mensaje.textContent = "Cargando pedidos…";

        const pedidos = await getDocs(collection(db, "pedidos"));
        if (actual !== consultaActual || auth.currentUser?.uid !== usuario.uid) return;
        pedidos.forEach(documento => ordenes.push({ ...documento.data(), id: documento.id }));
        ordenes.sort((a, b) => (fechaPedido(b)?.getTime() || 0) - (fechaPedido(a)?.getTime() || 0));
        if (tabla) {
            prepararEstados();
            mostrarTabla();
        } else {
            mostrarResumen();
            cargarIndicadores(actual);
        }
        panel.hidden = false;
        mensaje.textContent = "";
    } catch (error) {
        if (actual === consultaActual) mensaje.textContent = "No pudimos consultar los pedidos. Actualiza la página para reintentar.";
        console.error(error);
    }
});

