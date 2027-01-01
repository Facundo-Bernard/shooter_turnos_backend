import assert from 'node:assert/strict';
import test from 'node:test';
import {ErrorSolicitud, erroresPorCampo, request} from './api.js';

test('el cliente deja que fetch genere el límite del formulario de imagen', async t => {
    const datos = new globalThis.FormData();
    datos.append('file', new Blob(['imagen'], {type: 'image/png'}), 'arma.png');
    t.mock.method(globalThis, 'fetch', async (url, opciones) => {
        const solicitud = new globalThis.Request('https://shooter.local' + url, opciones);
        assert.equal(solicitud.method, 'POST');
        assert.match(solicitud.headers.get('Content-Type'), /^multipart\/form-data; boundary=/);
        assert.equal((await solicitud.formData()).get('file').name, 'arma.png');
        return globalThis.Response.json({url: '/imagenes/arma.webp'});
    });
    assert.deepEqual(await request('/armas/upload-imagen', datos), {url: '/imagenes/arma.webp'});
});

test('los errores de validación y conflicto conservan el código HTTP y el detalle', async t => {
    const detalle = [{loc: ['body', 'dano_base'], msg: 'Debe ser mayor a cero.'}];
    t.mock.method(globalThis, 'fetch', async (_url, opciones) => {
        const datos = JSON.parse(opciones.body);
        return datos.dano_base === 0
            ? globalThis.Response.json({detail: detalle}, {status: 422})
            : globalThis.Response.json({detail: 'El arma cambió.'}, {status: 409});
    });
    await assert.rejects(request('/armas/a', {dano_base: 0, version: 1}, 'PUT'), error => {
        assert.ok(error instanceof ErrorSolicitud);
        assert.equal(error.status, 422);
        assert.deepEqual(erroresPorCampo(error), {dano_base: 'Debe ser mayor a cero.'});
        return true;
    });
    await assert.rejects(request('/armas/a', {dano_base: 2, version: 1}, 'PUT'), {
        status: 409,
        message: 'El arma cambió.',
    });
});
