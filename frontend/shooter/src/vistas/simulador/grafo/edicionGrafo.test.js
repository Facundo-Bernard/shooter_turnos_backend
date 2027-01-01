import assert from 'node:assert/strict';
import test from 'node:test';
import {accionInicial, asignarOperacion, completarParametros, conectarNodos, eliminarNodo, grafoNuevo, renombrarNodo} from './edicionGrafo.js';

test('el editor conserva las conexiones al renombrar y limpia las de un nodo eliminado', () => {
    const base = grafoNuevo();
    const {grafo, seleccionado} = asignarOperacion(base, null, {id: 'paso', tipo: 'proceso', etiqueta: 'Paso', salidas: [null]});
    const conectado = conectarNodos(grafo, 'inicio', null, seleccionado);
    const nuevo = renombrarNodo(conectado, seleccionado, 'intermedio');
    assert.deepEqual(nuevo.aristas, [
        {desde: 'intermedio', hasta: 'fin', rama: null},
        {desde: 'inicio', hasta: 'intermedio', rama: null},
    ]);
    assert.throws(() => renombrarNodo(nuevo, 'intermedio', 'fin'), /único/);
    assert.equal(eliminarNodo(nuevo, 'inicio'), nuevo);
    assert.equal(eliminarNodo(nuevo, 'intermedio').aristas.length, 0);
    assert.deepEqual(base.aristas, [{desde: 'inicio', hasta: 'fin', rama: null}]);
});

test('el inspector conserva los valores iniciales del grafo y aplica requisitos condicionales al editar', () => {
    const definicion = {id: 'prueba', campos: [
        {id: 'modo', tipo: 'seleccion', requerido: true, opciones: ['por_turnos', 'fijo']},
        {id: 'turnos', tipo: 'entero', depende_de: [{modo: ['por_turnos']}], requerido_en: [{modo: 'por_turnos'}]},
    ]};
    assert.deepEqual(accionInicial(definicion).parametros, {modo: 'por_turnos'});
    assert.deepEqual(completarParametros(definicion, {modo: 'por_turnos'}), {modo: 'por_turnos', turnos: 1});
    assert.deepEqual(completarParametros(definicion, {modo: 'fijo', turnos: 3}), {modo: 'fijo'});
});
