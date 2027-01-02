import {colores, tonos} from './mapasModelo.js';

function dibujarHabitacion(ctx, x, y, color, lado) {
    ctx.fillStyle = color;
    ctx.fillRect(x - lado / 2, y - lado / 2, lado, lado);
    ctx.strokeStyle = '#15202b';
    ctx.strokeRect(x - lado / 2, y - lado / 2, lado, lado);
}

function dibujarCuarto(ctx, habitacion, size, unidad, color) {
    const celdas = habitacion.celdas;
    const base = celdas ? Math.min(...celdas) : habitacion.celda;
    const centro = celdas ? 1 : .5;
    dibujarHabitacion(ctx, (base % size + centro) * unidad, (Math.floor(base / size) + centro) * unidad,
        color, unidad * (celdas ? 1.75 : .75));
}

export function dibujarHeatmap(canvas, {size, mask, entry, exit, grid, links, habitaciones, tipos_habitacion, ensanches}, visible) {
    const ctx = canvas.getContext('2d');
    const unidad = 32;
    if (canvas.width !== size * unidad || canvas.height !== size * unidad)
        canvas.width = canvas.height = size * unidad;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        ctx.fillStyle = tonos[mask[y * size + x]];
        ctx.fillRect(x * unidad, y * unidad, unidad, unidad);
        ctx.strokeStyle = 'rgba(112,120,130,.32)';
        ctx.strokeRect(x * unidad + .5, y * unidad + .5, unidad - 1, unidad - 1);
        const tipo = visible && grid[y][x];
        if (!tipo || tipo === 'empty') continue;
        const ancho = tipo === 'gray' ? 14 : 22;
        const cx = x * unidad + 16, cy = y * unidad + 16;
        ctx.fillStyle = colores[tipo];
        ctx.fillRect(cx - ancho / 2, cy - ancho / 2, ancho, ancho);
        for (const q of links[y * size + x]) {
            const dx = q.x - x, dy = q.y - y;
            ctx.fillRect(cx + (dx < 0 ? -16 : dx ? 0 : -ancho / 2),
                cy + (dy < 0 ? -16 : dy ? 0 : -ancho / 2), dx ? 16 : ancho, dy ? 16 : ancho);
        }
    }
    if (visible) {
        for (const ensanche of ensanches ?? []) {
            const tipo = grid[Math.floor(ensanche.celda / size)][ensanche.celda % size];
            dibujarCuarto(ctx, ensanche, size, unidad, colores[tipo]);
        }
        for (const habitacion of habitaciones ?? []) {
            dibujarCuarto(ctx, habitacion, size, unidad, tipos_habitacion[habitacion.tipo].color);
        }
    }
    for (const p of [entry, exit]) {
        ctx.beginPath();
        ctx.arc(p.x * unidad + 16, p.y * unidad + 16, 10, 0, Math.PI * 2);
        ctx.fillStyle = p === entry ? colores.start : colores.end;
        ctx.fill();
        ctx.strokeStyle = '#15202b';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
    }
}

export function dibujarRecorrido(canvas, mapa) {
    const contexto = canvas.getContext('2d');
    const unidad = 24;
    canvas.width = canvas.height = mapa.lado * unidad;
    const centro = celda => [celda % mapa.lado * unidad + unidad / 2,
        Math.floor(celda / mapa.lado) * unidad + unidad / 2];
    contexto.lineWidth = 10;
    contexto.lineCap = 'round';
    const camino = new Set(mapa.camino_principal ?? []);
    for (const [principal, color] of [[false, mapa.camino_principal ? colores.gray : '#3a7481'], [true, colores.white]]) {
        contexto.strokeStyle = color;
        contexto.beginPath();
        for (const [a, b] of mapa.pasajes) {
            if ((camino.has(a) && camino.has(b)) !== principal) continue;
            contexto.moveTo(...centro(a));
            contexto.lineTo(...centro(b));
        }
        contexto.stroke();
    }
    for (const ensanche of mapa.ensanches ?? []) {
        dibujarCuarto(contexto, ensanche, mapa.lado, unidad, camino.has(ensanche.celda) ? colores.white : colores.gray);
    }
    for (const habitacion of mapa.habitaciones ?? []) {
        dibujarCuarto(contexto, habitacion, mapa.lado, unidad, habitacion.color);
    }
    for (const [celda, color, radio] of [
        [mapa.entrada, colores.start, 9], [mapa.salida, colores.end, 9], [mapa.posicion, '#ffe08a', 5],
    ]) {
        contexto.beginPath();
        contexto.fillStyle = color;
        contexto.arc(...centro(celda), radio, 0, Math.PI * 2);
        contexto.fill();
    }
}
