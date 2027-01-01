import test from 'node:test';
import assert from 'node:assert/strict';
import {crearMesa} from './sesionMesa.js';
import {crearHistorial} from '../historialSimulacion.js';

test('Redux reemplaza la oferta provisional, conserva el historial y libera la sesión', () => {
    const store = crearMesa();
    store.dispatch({type: 'mesa/iniciar', historial: crearHistorial('combate'),
        config: {jugadas: [], selecciones_mano: []},
        delta: {sesion: 'abc', version: 0, desde: 0, inicial: {}, firma_catalogo: 'firma', pasos: [{estado: {vida: 100}}, {nodo: 2}]}});
    const mano = {type: 'mesa/avanzar', campo: 'mano', valor: {jugador: ['a']},
        delta: {sesion: 'abc', version: 1, desde: 1, pasos: [{estado: {vida: 80}}, {nodo: 4}]}};
    store.dispatch(mano);
    store.dispatch(mano);
    store.dispatch({type: 'mesa/avanzar', campo: 'jugada', valor: {jugador: 'a'},
        delta: {sesion: null, version: 2, desde: 3, pasos: [{estado: {vida: 0}}], resultado: 'victoria'}});
    const {resultado, historial, sesion} = store.getState();
    assert.equal(sesion, null);
    assert.deepEqual(resultado.pasos.map(p => p.estado.vida), [100, 80, 80, 0]);
    assert.equal(historial.ultimo_resultado, resultado);
    assert.equal(historial.operaciones.length, 3);
    assert.deepEqual(historial.ultima_solicitud_resuelta, {jugadas: [{jugador: 'a'}],
        selecciones_mano: [mano.valor], firma_catalogo: 'firma'});
    store.dispatch({type: 'mesa/liberar'});
    assert.equal(store.getState().historial, null);
});
