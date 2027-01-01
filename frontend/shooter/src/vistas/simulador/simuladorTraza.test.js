import assert from 'node:assert/strict';
import test from 'node:test';
import {acotarTraza, cambiosVariable, manosTraza, resumenTraza, variables} from './simuladorTraza.js';

const estado = vida => ({jugador: {vida}});
const inicial = estado(100);
const pasos = [
    {grafo: 'mano', turno: 0, estado: inicial},
    {turno: 1, estado: estado(93)},
    {turno: 1, estado: estado(93)},
    {mano: 2, grafo: 'mano', turno: 0, estado: estado(93)},
    {mano: 2, turno: 2, estado: estado(88)},
    {mano: 2, turno: 3, estado: estado(85)},
];

test('la traza conserva la mano original y vuelve a la mano entera si cambia de turno', () => {
    assert.deepEqual(manosTraza(pasos), [1, 2]);
    assert.deepEqual(manosTraza([]), [1]);
    assert.deepEqual(acotarTraza(pasos, 1, '1'), {turnos: [1], first: 1, last: 2});
    assert.deepEqual(acotarTraza(pasos, 2, '1'), {turnos: [2, 3], first: 3, last: 5});
});

test('el historial empieza en el estado anterior y conserva solo cambios sucesivos', () => {
    const [, vida] = variables[0];
    assert.deepEqual(cambiosVariable({inicial, pasos}, 1, 2, 'jugador', vida), [
        {indice: 0, texto: '100'}, {indice: 1, texto: '93'},
    ]);
    assert.deepEqual(cambiosVariable({inicial, pasos}, 4, 5, 'jugador', vida), [
        {indice: 3, texto: '93'}, {indice: 4, texto: '88'}, {indice: 5, texto: '85'},
    ]);
});

test('el resumen conserva la semilla y omite el turno pendiente', () => {
    assert.deepEqual(resumenTraza({resultado: 'esperando_jugadas', numero_mano: 2, turnos: 3, semilla: 10, pasos}), {
        titulo: 'Esperando las jugadas del turno', descripcion: 'Mano 2 · 2 turnos · Semilla 10 · 6 pasos.',
    });
});
