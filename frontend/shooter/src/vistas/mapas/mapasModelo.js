import {caminoPrincipal, coordenadas, indice} from './mapasGenerador.js';

export const tonos = {0: '#000', 5: '#555', 20: '#aaa', 100: '#fff'};
export const colores = {white: '#008acb', gray: '#ff953d', start: '#27c46b', end: '#ef4545'};
export const parametrosIniciales = {
    whitePaths: 3, separation: 2, gap: 1, spread: 50, turns: 40, variation: 55,
    branches: 35, branchLength: 8, reconnect: 25, intersecciones2x2: 0, autoPoints: false, relocate: true,
};

export const limpios = size => new Uint8Array(size * size).fill(100);
export const esquinas = size => ({entry: {x: 0, y: 0}, exit: {x: size - 1, y: size - 1}, pinnedSize: null});

export function redimensionar(mask, anterior, size) {
    if (size === anterior) return mask;
    const origen = n => Math.floor((n + .5) * anterior / size);
    return Uint8Array.from({length: size * size}, (_, i) =>
        mask[origen(Math.floor(i / size)) * anterior + origen(i % size)]);
}

export function pintar(mask, size, desde, hasta, radio, halo, tono) {
    const pintura = mask.slice();
    const dx = hasta.x - desde.x, dy = hasta.y - desde.y;
    const pasos = Math.max(1, Math.abs(dx), Math.abs(dy));
    const alcance = radio + halo;
    for (let k = 1; k <= pasos; k++) {
        const a = Math.round(desde.x + dx * k / pasos), b = Math.round(desde.y + dy * k / pasos);
        for (let y = Math.max(0, b - alcance); y <= Math.min(size - 1, b + alcance); y++) {
            for (let x = Math.max(0, a - alcance); x <= Math.min(size - 1, a + alcance); x++) {
                const distancia = Math.hypot(x - a, y - b) - radio;
                const i = y * size + x;
                if (distancia <= 0) pintura[i] = tono;
                else if (distancia <= halo)
                    pintura[i] = Math.min(pintura[i], tono === 0 && distancia <= Math.ceil(halo / 2) ? 5 : 20);
            }
        }
    }
    return pintura;
}

export function serializarHeatmap({size, mask, chance, parametros, entry, exit, pinnedSize, tipos_habitacion = []}, nombre) {
    return {
        nombre, lado: size, tonos: Array.from(mask), gris_oscuro: chance[5], gris_claro: chance[20], parametros,
        extremos: pinnedSize === size && !parametros.autoPoints ? [indice(entry, size), indice(exit, size)] : null,
        tipos_habitacion: tipos_habitacion.map(tipo => ({...tipo, nombre: tipo.nombre.trim()})),
    };
}

export function leerHeatmap({lado: size, tonos, gris_oscuro, gris_claro, parametros, extremos, tipos_habitacion = []}) {
    const puntos = extremos
        ? {entry: coordenadas(extremos[0], size), exit: coordenadas(extremos[1], size), pinnedSize: size}
        : esquinas(size);
    return {
        size, mask: Uint8Array.from(tonos), chance: {0: 0, 5: gris_oscuro, 20: gris_claro, 100: 100},
        parametros: {...parametrosIniciales, ...parametros}, tipos_habitacion, ...puntos,
    };
}

export function serializarMapa(heatmap_id, {size, links, entry, exit, grid, tipos_habitacion = [], habitaciones = [], ensanches = []}) {
    return {
        heatmap_id, entrada: indice(entry, size), salida: indice(exit, size),
        pasajes: links.flatMap((vecinos, a) => vecinos.map(p => indice(p, size)).filter(b => b > a).map(b => [a, b])),
        ...((tipos_habitacion.length || ensanches.length) && {camino_principal: caminoPrincipal(grid),
            habitaciones: habitaciones.map(({celda, tipo, celdas}) => ({celda, tipo, ...(celdas && {celdas})}))}),
        ...(ensanches.length && {ensanches}),
    };
}
