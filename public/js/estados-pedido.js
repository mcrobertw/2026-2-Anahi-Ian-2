class EstadoPedido {
    constructor(nombre, etiqueta) {
        this.nombre = nombre;
        this.etiqueta = etiqueta;
    }

    obtenerAccion() {
        return null;
    }

    avanzar() {
        throw new Error("El pedido no puede avanzar desde este estado.");
    }
}

class Pendiente extends EstadoPedido {
    constructor() {
        super("pendiente", "Pendiente de aceptación");
    }

    obtenerAccion() {
        return { estado: "aceptado", texto: "Aceptar pedido" };
    }

    avanzar() {
        return new Aceptado();
    }
}

class Aceptado extends EstadoPedido {
    constructor() {
        super("aceptado", "Aceptado");
    }

    obtenerAccion() {
        return {
            estado: "preparando",
            texto: "Comenzar preparación"
        };
    }

    avanzar() {
        return new Preparando();
    }
}

class Preparando extends EstadoPedido {
    constructor() {
        super("preparando", "En preparación");
    }

    obtenerAccion() {
        return {
            estado: "listo",
            texto: "Marcar pedido como listo"
        };
    }

    avanzar() {
        return new Listo();
    }
}

class Listo extends EstadoPedido {
    constructor() {
        super("listo", "Pedido listo");
    }

    obtenerAccion(pedido) {
        if (pedido.estadoPago !== "pagado") {
            return null;
        }

        return {
            estado: "entregado",
            texto: "Marcar como entregado"
        };
    }

    avanzar(pedido) {
        if (pedido.estadoPago !== "pagado") {
            throw new Error("Primero confirma el pago recibido.");
        }

        return new Entregado();
    }
}

class Entregado extends EstadoPedido {
    constructor() {
        super("entregado", "Entregado · por confirmar");
    }
}

class Recibido extends EstadoPedido {
    constructor() {
        super("recibido", "Pedido recibido");
    }
}

class Cancelado extends EstadoPedido {
    constructor() {
        super("cancelado", "Pedido cancelado");
    }
}

class Pedido {
    constructor(datos) {
        this.estadoPago = datos.estadoPago;

        const estados = {
            pendiente: Pendiente,
            aceptado: Aceptado,
            preparando: Preparando,
            listo: Listo,
            entregado: Entregado,
            recibido: Recibido,
            cancelado: Cancelado
        };

        if (!Object.hasOwn(estados, datos.estado)) {
            throw new Error("El pedido tiene un estado desconocido.");
        }

        const ClaseEstado = estados[datos.estado];
        this.estado = new ClaseEstado();
    }

    obtenerAccion() {
        return this.estado.obtenerAccion(this);
    }

    puedeCancelar() {
        return this.estadoPago === "pendiente" &&
            ["pendiente", "aceptado", "preparando", "listo"].includes(this.estado.nombre);
    }

    avanzar() {
        this.estado = this.estado.avanzar(this);
        return this.estado.nombre;
    }
}

function crearSeguimiento(estado) {
    const pasos = [
        ["pendiente", "Pendiente"],
        ["aceptado", "Aceptado"],
        ["preparando", "En preparación"],
        ["listo", "Listo"],
        ["entregado", "Entregado"],
        ["recibido", "Recibido"]
    ];
    const actual = pasos.findIndex(paso => paso[0] === estado);
    if (actual === -1) return null;

    const lista = document.createElement("ol");
    lista.className = "seguimiento-pedido";
    lista.setAttribute("aria-label", "Progreso del pedido");
    pasos.forEach(function ([codigo, etiqueta], posicion) {
        const paso = document.createElement("li");
        const punto = document.createElement("span");
        punto.className = "punto-seguimiento";
        punto.setAttribute("aria-hidden", "true");
        punto.textContent = posicion < actual ? "✓" : String(posicion + 1);
        paso.append(punto, etiqueta);
        if (posicion <= actual) paso.classList.add("paso-cumplido");
        if (codigo === estado) paso.setAttribute("aria-current", "step");
        lista.append(paso);
    });
    return lista;
}

export { Pedido, crearSeguimiento };
