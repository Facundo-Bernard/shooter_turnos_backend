import assert from 'node:assert/strict';
import test from 'node:test';
import {codificarGlosario, formatearDescripcion, glosario, segmentosGlosario} from './glosario.js';

test('reconoce primero la frase completa y conserva unidades, acentos y saltos', () => {
    const texto = 'Temporal. Dispara 1 vez menos el turno siguiente.\nDispara 2 veces gratis con el daño base.';
    const segmentos = segmentosGlosario(texto);
    assert.deepEqual(segmentos.filter(s => s.id).map(({id, texto}) => [id, texto]), [
        ['temporal', 'Temporal'], ['disparos-menos', 'Dispara 1 vez menos'], ['turno-siguiente', 'turno siguiente'],
        ['gratuito', 'Dispara 2 veces gratis'], ['dano-base', 'daño base'],
    ]);
    assert.equal(segmentos.map(s => s.texto).join(''), texto);
});

test('los códigos explícitos preservan el texto y tienen prioridad sobre el reconocimiento automático', () => {
    assert.deepEqual(segmentosGlosario('[[gratuito|Sin munición]] · [[stackeable]]'), [
        {id:'gratuito', texto:'Sin munición'}, {texto:' · '}, {id:'stackeable', texto:'Stackeable'},
    ]);
    assert.equal(codificarGlosario('[[turno-siguiente|el turno siguiente]]'), '[[turno-siguiente|el turno siguiente]]');
    assert.deepEqual(segmentosGlosario('[[desconocido|gratis]]'), [{texto:'[[desconocido|gratis]]'}]);
});

test('distingue daño, capacidad y recarga sin colorear fragmentos de otras palabras', () => {
    const texto = 'Llena el cargador hasta su capacidad efectiva. Aplica daño final por impacto y luego registra daño causado. Atemporal.';
    assert.deepEqual(segmentosGlosario(texto).filter(s => s.id).map(s => [s.id, s.texto]), [
        ['recargar', 'Llena el cargador'], ['capacidad', 'capacidad efectiva'],
        ['dano-impacto', 'daño final por impacto'], ['dano-causado', 'daño causado'],
    ]);
    assert.deepEqual(segmentosGlosario('Reduce a la mitad. Disparos gratuitos.').filter(s => s.id).map(s => s.id),
        ['mitigacion', 'gratuito']);
});

test('cada término tiene su propio color legible en el fondo del panel y del tooltip', () => {
    function luminancia(hex) {
        const rgb = hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255);
        const lineal = rgb.map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
        return lineal[0] * .2126 + lineal[1] * .7152 + lineal[2] * .0722;
    }
    const registros = Object.values(glosario);
    assert.equal(new Set(registros.map(t => t.color)).size, registros.length);
    for (const termino of registros) {
        assert.ok(termino.significado);
        for (const fondo of ['#192838', '#354153']) {
            assert.ok((luminancia(termino.color) + .05) / (luminancia(fondo) + .05) >= 4.5, termino.etiqueta);
        }
    }
});

test('la visibilidad del resaltado se configura por término', () => {
    for (const termino of Object.values(glosario)) assert.equal(typeof termino.mostrar, 'boolean');
});

test('separa oraciones y conserva los saltos existentes y escapados', () => {
    assert.equal(formatearDescripcion('Primera acción. Segunda acción.\\nTercera acción.'),
        'Primera acción.\nSegunda acción.\nTercera acción.');
    assert.equal(formatearDescripcion('Si ocurre, aplica.\nContinúa.'), 'Si ocurre, aplica.\nContinúa.');
});
