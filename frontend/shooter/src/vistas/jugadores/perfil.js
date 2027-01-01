import {omitirReferencias} from '../../compartido/autoria/edicion';

export const camposCombatiente = [
    ['vida', 'Vida actual', 100, Number.MIN_VALUE, 'any'],
    ['vida_maxima', 'Vida máxima', 100, Number.MIN_VALUE, 'any'],
    ['precision', 'Precisión (0–1)', 1, 0, 'any', 1],
    ['penetracion', 'Penetración (0–1)', 0, 0, 'any', 1],
    ['resistencia', 'Resistencia (0–1)', 0, 0, 'any', 1],
];

export const ayudaAtributos = {
    precision: 'Probabilidad de acertar con cada disparo. 0,75 equivale al 75 %.',
    penetracion: 'Resta resistencia al enemigo. 0,25 resta 25 puntos porcentuales antes de calcular el daño.',
    resistencia: 'Reduce el daño recibido después de descontar la penetración enemiga.',
};

export function perfilNuevo() {
    return {nombre: '', tipo: 'enemigo', configuracion: {
        ...Object.fromEntries(camposCombatiente.map(([campo, , valor]) => [campo, valor])),
        arma_preferida: null, cartas: [], mazo: [], pasivas: [],
    }};
}

export function editarPerfil(item, cartasCatalogo) {
    const ids = new Set(cartasCatalogo.map(carta => carta.id));
    const config = item.configuracion;
    const mano = omitirReferencias(config.cartas, ids);
    const mazo = config.mazo && omitirReferencias(config.mazo, ids);
    return {
        perfil: {...item, configuracion: {...config, cartas: mano.vigentes, mazo: mazo?.vigentes ?? null}},
        omitidas: mano.omitidas + (mazo?.omitidas ?? 0),
    };
}

export function cuerpoPerfil({tipo, configuracion: config, ...datos}) {
    return {...datos, tipo, configuracion: {
        ...config, arma_id: null, municion: null, mazo: config.mazo?.length ? config.mazo : null,
        personalidad_id: tipo === 'enemigo' ? config.personalidad_id ?? null : null,
    }};
}
