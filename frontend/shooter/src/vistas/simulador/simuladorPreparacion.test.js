import assert from 'node:assert/strict';
import test from 'node:test';
import {capacidadItems, manoConDecisiones, preparacionInicial, serializarPreparacion} from './simuladorPreparacion.js';

test('la preparación conserva pases y duplicados en el orden, y serializa solo referencias disponibles', () => {
    const datos = preparacionInicial();
    datos.semilla = '37';
    datos.participantes.jugador.mano = manoConDecisiones(['a', 'b', 'a'], ['a', null, 'a']);
    datos.participantes.jugador.items = ['faltante', 'extra'];
    datos.participantes.jugador.pasivas = ['faltante', 'activa'];
    datos.participantes.enemigo.personalidad = 'rival';
    datos.catalogos = {items: [{id: 'extra'}], pasivas: [{id: 'activa'}]};
    const config = serializarPreparacion(datos);
    assert.equal(config.semilla, 37);
    assert.deepEqual(config.decisiones, ['a', null, 'a', 'b']);
    assert.deepEqual(config.jugador.cartas, ['a', 'a', 'b']);
    assert.deepEqual(config.jugador.items, ['extra']);
    assert.deepEqual(config.jugador.pasivas, ['activa']);
    assert.equal(config.enemigo.personalidad_id, 'rival');
});

test('los espacios extra cuentan solo cuando su ítem está equipado', () => {
    const items = [
        {id: 'extra', idacciones: ['ESPACIOS_EXTRA'], parametros: {ESPACIOS_EXTRA: {cantidad: 3}}},
        {id: 'estandar', idacciones: []},
    ];
    assert.equal(capacidadItems(items, ['estandar']), 4);
    assert.equal(capacidadItems(items, ['estandar', 'extra']), 7);
});
