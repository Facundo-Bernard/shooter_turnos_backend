import assert from 'node:assert/strict';
import test from 'node:test';
import {cambiosArma, cargarArma, guardarArma} from './armasApi.js';

const original = {id: 'rifle/a', version: 1, nombre: 'Rifle', dano_base: 10, balas_base: 5, imagen: '/original.webp'};

test('aplica solo los cambios locales y conserva la imagen subida después de otra carrera', async t => {
    const borrador = {...original, nombre: 'Rifle mejorado', dano_base: '10.0', imagen: '/subida.webp'};
    const vigente = {...original, version: 3, dano_base: 12, balas_base: 8, imagen: '/remota.webp'};
    const fetch = t.mock.method(globalThis, 'fetch', async () => globalThis.Response.json(vigente));
    const actual = await cargarArma(original.id);
    assert.equal(fetch.mock.calls[0].arguments[0], '/api/admin/shooter/armas/rifle%2Fa');
    assert.equal(fetch.mock.calls[0].arguments[1].method, 'GET');
    const cambios = cambiosArma(borrador, original);
    assert.deepEqual(cambios, {nombre: 'Rifle mejorado', imagen: '/subida.webp'});
    await guardarArma({...actual, ...cambios}, actual);
    const [ruta, opciones] = fetch.mock.calls[1].arguments;
    assert.equal(ruta, '/api/admin/shooter/armas/rifle%2Fa');
    assert.equal(opciones.method, 'PUT');
    assert.deepEqual(JSON.parse(opciones.body), {
        version: 3, nombre: 'Rifle mejorado', dano_base: 12, balas_base: 8, imagen: '/subida.webp',
    });
});

test('reconoce los valores originales del formulario aunque cambie su representación', () => {
    assert.deepEqual(cambiosArma({...original, nombre: ' Rifle ', dano_base: '10.00', balas_base: '05'}, original), {});
});
