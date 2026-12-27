import {shooterMapasApi} from "./shooter-mapas-api.js";

(() => {
    const id = new URLSearchParams(location.search).get("mapa");
    const canvas = document.getElementById("mapa");
    const ctx = canvas.getContext("2d");
    const estado = document.getElementById("estado");
    const controles = [...document.querySelectorAll("[data-dx]")];
    let mapa;
    let moviendo = false;
    const vecinos = new Map();

    function enlazar(a, b) {
        if (!vecinos.has(a)) vecinos.set(a, new Set());
        vecinos.get(a).add(b);
    }

    function destino(dx, dy) {
        if (!mapa || mapa.posicion === mapa.salida) return null;
        const x = mapa.posicion % mapa.lado + dx;
        const y = Math.floor(mapa.posicion / mapa.lado) + dy;
        if (x < 0 || y < 0 || x >= mapa.lado || y >= mapa.lado) return null;
        const celda = y * mapa.lado + x;
        return vecinos.get(mapa.posicion)?.has(celda) ? celda : null;
    }

    function dibujar() {
        const unidad = 24;
        canvas.width = canvas.height = mapa.lado * unidad;
        const centro = celda => [celda % mapa.lado * unidad + unidad / 2,
            Math.floor(celda / mapa.lado) * unidad + unidad / 2];
        ctx.strokeStyle = "#3a7481";
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (const [a, b] of mapa.pasajes) {
            ctx.moveTo(...centro(a));
            ctx.lineTo(...centro(b));
        }
        ctx.stroke();
        for (const [celda, color, radio] of [
            [mapa.entrada, "#27c46b", 9], [mapa.salida, "#ef4545", 9], [mapa.posicion, "#ffe08a", 5],
        ]) {
            ctx.beginPath();
            ctx.fillStyle = color;
            ctx.arc(...centro(celda), radio, 0, Math.PI * 2);
            ctx.fill();
        }
        estado.textContent = mapa.posicion === mapa.salida ? "Llegaste a la salida."
            : `Columna ${mapa.posicion % mapa.lado + 1}, fila ${Math.floor(mapa.posicion / mapa.lado) + 1}`;
        actualizarControles();
    }

    function actualizarControles() {
        for (const boton of controles) boton.disabled = moviendo || destino(+boton.dataset.dx, +boton.dataset.dy) === null;
    }

    async function mover(dx, dy) {
        const celda = destino(dx, dy);
        if (moviendo || celda === null) return;
        moviendo = true;
        actualizarControles();
        try {
            const progreso = await shooterMapasApi(`/mapas/${id}/movimientos`, {destino: celda, version: mapa.version});
            Object.assign(mapa, progreso);
            dibujar();
        } catch (error) {
            if (error.status === 409) await cargar();
            else estado.textContent = error.message;
        } finally {
            moviendo = false;
            actualizarControles();
        }
    }

    async function cargar() {
        try {
            if (!id || !/^[a-f0-9]{32}$/.test(id)) throw new Error("Generá una instancia desde el apartado Mapas.");
            mapa = await shooterMapasApi(`/mapas/${id}`);
            document.getElementById("titulo").textContent = `Exploración · ${mapa.nombre}`;
            vecinos.clear();
            for (const [a, b] of mapa.pasajes) {
                enlazar(a, b);
                enlazar(b, a);
            }
            dibujar();
        } catch (error) {
            estado.textContent = error.message;
        }
    }

    for (const boton of controles) boton.onclick = () => mover(+boton.dataset.dx, +boton.dataset.dy);
    const flechas = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]};
    document.addEventListener("keydown", evento => {
        if (!mapa || !Object.hasOwn(flechas, evento.key) || evento.altKey || evento.ctrlKey || evento.metaKey) return;
        evento.preventDefault();
        mover(...flechas[evento.key]);
    });
    cargar();
})();
