import assert from 'node:assert/strict';
import test from 'node:test';
import {generarHabitaciones} from './mapasGenerador.js';

test('clasifica las salidas abiertas y mide la profundidad por pasillos', () => {
    const size = 5;
    const celda = 12;
    const regla = {probabilidad: 100, maximo: 1, profundidad_minima: 2};
    for (const [forma, adyacentes] of [
        ['callejon', [7]], ['recta', [7, 17]], ['recta', [11, 13]],
        ['esquina', [7, 13]], ['t', [7, 11, 13]], ['cruce', [7, 11, 13, 17]],
    ]) {
        const grid = Array.from({length: size}, () => Array(size).fill('empty'));
        const links = Array.from({length: size ** 2}, () => []);
        const punto = i => ({x: i % size, y: Math.floor(i / size)});
        const marcar = (i, color) => { grid[Math.floor(i / size)][i % size] = color; };
        const conectar = (a, b) => {
            links[a].push(punto(b));
            links[b].push(punto(a));
        };
        const primerPaso = adyacentes[0];
        const inicio = primerPaso + (primerPaso - celda);
        marcar(inicio, 'start');
        marcar(celda, 'gray');
        marcar(6, 'white'); // Diagonal cercana sin pasaje.
        conectar(inicio, primerPaso);
        for (const otra of adyacentes) {
            marcar(otra, 'gray');
            conectar(celda, otra);
        }
        const mapa = {size, grid, links};
        const generar = (...tipos_habitacion) => generarHabitaciones({...mapa, tipos_habitacion}, () => 0);
        assert.deepEqual(generar({...regla, vecinos: [forma]}), [{celda, tipo: 0, profundidad: 2}]);
        assert.deepEqual(generar({...regla, vecinos: [forma === 't' ? 'esquina' : 't']}), []);
    }
});

test('respeta la orientación, las diagonales y los vecinos indiferentes del dibujo', () => {
    const size = 4;
    const grid = Array.from({length: size}, () => Array(size).fill('empty'));
    grid[2][0] = 'start';
    grid[2][1] = 'gray';
    const links = Array.from({length: size ** 2}, () => []);
    links[8].push({x: 1, y: 2}, {x: 0, y: 1});
    links[9].push({x: 0, y: 2});
    links[4].push({x: 0, y: 2});
    const generar = patron_vecinos => generarHabitaciones({size, grid, links, tipos_habitacion: [{
        probabilidad: 100, maximo: 1, profundidad_minima: 1, patron_vecinos, vecinos: ['t'],
    }]}, () => 0);
    assert.deepEqual(generar([[true, false, null], [true, true, false], [null, null, null]]),
        [{celda: 9, tipo: 0, profundidad: 1}]);
    assert.deepEqual(generar([[false, null, null], [true, true, null], [null, null, null]]), []);
    assert.deepEqual(generar([[null, null, null], [false, true, true], [null, null, null]]), []);
});

test('une un bloque conectado una sola vez y respeta el dibujo original', () => {
    const size = 4;
    const grid = [
        ['start', 'white', 'white', 'end'],
        ['empty', 'gray', 'gray', 'empty'],
        ['empty', 'empty', 'empty', 'empty'],
        ['empty', 'empty', 'empty', 'empty'],
    ];
    const links = Array.from({length: size ** 2}, () => []);
    const punto = i => ({x: i % size, y: Math.floor(i / size)});
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [1, 5], [5, 6]]) {
        links[a].push(punto(b));
        links[b].push(punto(a));
    }
    const regla = {unir_2x2: true, profundidad_minima: 0, probabilidad: 100, maximo: 4,
        patron_vecinos: [[null, null, null], [null, true, true], [null, true, true]]};
    const generar = () => generarHabitaciones({grid, links, size, tipos_habitacion: [regla]}, () => 0);
    assert.deepEqual(generar(), [{celda: 1, tipo: 0, profundidad: 0, celdas: [1, 2, 5, 6]}]);
    assert.deepEqual(links[2], [punto(1), punto(3)]);
    links[5].pop();
    links[6].pop();
    assert.deepEqual(generar(), []);
});
