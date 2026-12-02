class FormaPago {
    constructor(nombre) {
        this.nombre = nombre;
    }

    obtenerEstadoInicial() {
        throw new Error("Debes definir el estado del pago.");
    }

    obtenerInstrucciones() {
        throw new Error("Debes definir las instrucciones del pago.");
    }
}

class PagoEfectivo extends FormaPago {
    constructor() {
        super("efectivo");
    }

    obtenerEstadoInicial() {
        return "pendiente";
    }

    obtenerInstrucciones() {
        return "Paga en efectivo al recibir tu pedido.";
    }
}

class PagoTransferencia extends FormaPago {
    constructor() {
        super("transferencia");
    }

    obtenerEstadoInicial() {
        return "pendiente";
    }

    obtenerInstrucciones() {
        return (
            "Comprobante adjunto. El vendedor revisará la transferencia " +
            "antes de confirmar el pago."
        );
    }
}

function seleccionarFormaPago(metodo) {
    if (metodo === "efectivo") {
        return new PagoEfectivo();
    }

    if (metodo === "transferencia") {
        return new PagoTransferencia();
    }

    throw new Error("Selecciona una forma de pago válida.");
}

export { seleccionarFormaPago };
