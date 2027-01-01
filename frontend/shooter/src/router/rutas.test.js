import assert from 'node:assert/strict';
import test from 'node:test';
import {leerRuta, registrarVisita, rutaShooter} from './rutas.js';

test('abre un vínculo directo de mapa y usa Cartas para una pestaña desconocida', () => {
    const url = new URL(rutaShooter('mapas', 'mapa / prueba'), 'http://localhost');
    assert.equal(url.pathname, '/admin/juegos');
    assert.equal(url.searchParams.get('seccion'), 'shooter');
    assert.equal(leerRuta(url.search).seccion.vista, 'mapas');
    assert.equal(leerRuta(url.search).mapa, 'mapa / prueba');
    assert.equal(leerRuta('?tab=desconocida&mapa=123').seccion.id, 'cartas');
    assert.equal(leerRuta('?tab=armas&mapa=123').mapa, null);
});

test('recuerda las vistas visitadas y el último catálogo aunque se abra otra pestaña', () => {
    const efectos = registrarVisita(null, leerRuta('?tab=efectos'));
    const simulador = registrarVisita(efectos, leerRuta('?tab=simulador'));
    const cartas = registrarVisita(simulador, leerRuta('?tab=cartas'));
    assert.deepEqual([...efectos.visitadas], ['efectos']);
    assert.equal(simulador.catalogoActivo, 'efectos');
    assert.equal(cartas.catalogoActivo, 'cartas');
    assert.deepEqual([...cartas.visitadas], ['efectos', 'simulador', 'cartas']);
});
