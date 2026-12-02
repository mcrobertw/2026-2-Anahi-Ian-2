const claveCarrito = "feriaviva-carrito";

class Carrito {
    constructor() {
        this.items = [];
        this.uid = null;
    }

    cargar(uid) {
        this.uid = uid;
        this.items = [];

        try {
            const guardado = JSON.parse(sessionStorage.getItem(claveCarrito));
            if (Array.isArray(guardado?.items) && (guardado.uid === null || guardado.uid === uid)) {
                this.items = guardado.items;
                this.guardar();
            } else if (guardado) {
                this.vaciar();
            }
        } catch {
            this.vaciar();
        }
    }

    guardar() {
        if (this.items.length === 0) {
            sessionStorage.removeItem(claveCarrito);
            return;
        }

        sessionStorage.setItem(claveCarrito, JSON.stringify({
            uid: this.uid,
            items: this.items
        }));
    }

    agregar(producto, cantidad = 1) {
        const primero = this.items[0];
        if (primero && primero.producto.emprendimiento !== producto.emprendimiento) {
            throw new Error("Finaliza tu pedido actual o vacía el carrito para comprar en otro emprendimiento.");
        }

        if (producto.stock <= 0) {
            throw new Error("Sin stock disponible.");
        }

        const item = this.items.find(function (item) {
            return item.producto.id === producto.id;
        });

        if (!Number.isSafeInteger(cantidad) || cantidad < 1) {
            throw new Error("Elige una cantidad válida.");
        }

        if ((item?.cantidad || 0) + cantidad > producto.stock) {
            throw new Error("Has alcanzado el límite de unidades disponibles.");
        }

        if (!item && this.items.length >= 5) {
            throw new Error("Cada pedido admite hasta 5 productos diferentes.");
        }

        if (item) {
            item.cantidad += cantidad;
            item.producto = producto;
        } else {
            this.items.push({ producto: producto, cantidad: cantidad });
        }

        this.guardar();
    }

    quitarUnaUnidad(id) {
        const item = this.items.find(function (item) {
            return item.producto.id === id;
        });

        if (item) {
            if (item.cantidad === 1) {
                this.eliminarProducto(id);
            } else {
                item.cantidad--;
                this.guardar();
            }
        }
    }

    eliminarProducto(id) {
        this.items = this.items.filter(function (item) {
            return item.producto.id !== id;
        });
        this.guardar();
    }

    vaciar() {
        this.items = [];
        this.guardar();
    }

    contarUnidades() {
        return this.items.reduce(function (total, item) {
            return total + item.cantidad;
        }, 0);
    }

    cantidadDeProducto(id) {
        const item = this.items.find(elemento => elemento.producto.id === id);
        return item?.cantidad || 0;
    }

    calcularTotal() {
        let centavos = 0;
        this.items.forEach(function (item) {
            centavos += Math.round(item.producto.precio * 100) * item.cantidad;
        });
        return centavos / 100;
    }
}

export { Carrito };
