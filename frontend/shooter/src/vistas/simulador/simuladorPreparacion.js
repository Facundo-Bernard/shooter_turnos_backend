export const lados = ['jugador', 'enemigo'];

export const atributos = [
    ['vida', 'Vida actual', 100, .01, 1000000, 'any'],
    ['vida_maxima', 'Vida máxima', 100, .01, 1000000, 'any'],
    ['precision', 'Precisión (0–1)', 1, 0, 1, .01],
    ['penetracion', 'Penetración (0–1)', 0, 0, 1, .01],
    ['resistencia', 'Resistencia (0–1)', 0, 0, 1, .01],
];

export const catalogoVacio = {cartas: [], armas: [], pasivas: [], items: []};

export function prepararParticipante(config = {}, items = config.items ?? []) {
    const valores = Object.fromEntries(atributos.map(([campo, , inicial]) => [
        campo, config[campo] ?? (campo === 'vida' ? config.vida_maxima ?? inicial : inicial),
    ]));
    return {
        valores, items, pasivas: config.pasivas ?? [], mano: config.cartas ?? [],
        mazo: config.mazo ?? null, armaPreferida: config.arma_preferida ?? null,
        personalidad: config.personalidad_id ?? null, perfil: '', carta: '',
    };
}

export function manoConDecisiones(cartas, decisiones) {
    if (!decisiones?.length) return cartas;
    const restantes = [...cartas];
    for (const id of decisiones) {
        const indice = restantes.indexOf(id);
        if (indice >= 0) restantes.splice(indice, 1);
    }
    return [...decisiones, ...restantes];
}

export function espaciosExtra(item) {
    return item.idacciones?.includes('ESPACIOS_EXTRA') ? item.parametros?.ESPACIOS_EXTRA?.cantidad ?? 2 : 0;
}

export function capacidadItems(catalogo, equipados) {
    return catalogo.reduce((total, item) => total + (equipados.includes(item.id) ? Number(espaciosExtra(item)) : 0), 4);
}

export function serializarPreparacion({grafo, semilla, ejemplo, participantes, catalogos}) {
    const config = {grafo, semilla: Number(semilla), ejemplo, cambio_arma_automatico: true};
    for (const lado of lados) {
        const {armaPreferida, mano, pasivas, items, mazo, valores} = participantes[lado];
        const seleccionados = catalogos.items.filter(item => items.includes(item.id)).map(item => item.id);
        config[lado] = {
            arma_preferida: armaPreferida, arma_id: null, cartas: mano.filter(Boolean),
            pasivas: catalogos.pasivas.filter(pasiva => pasivas.includes(pasiva.id)).map(pasiva => pasiva.id),
            ...Object.fromEntries(Object.entries(valores).map(([campo, valor]) => [campo, Number(valor)])),
        };
        if (seleccionados.length) config[lado].items = seleccionados;
        if (mazo) config[lado].mazo = mazo;
    }
    if (participantes.enemigo.personalidad) config.enemigo.personalidad_id = participantes.enemigo.personalidad;
    config.decisiones = [...participantes.jugador.mano];
    return config;
}

export function preparacionInicial() {
    return {
        semilla: 42, ejemplo: false, catalogos: catalogoVacio, perfiles: [],
        participantes: {jugador: prepararParticipante(), enemigo: prepararParticipante()},
        estadoCatalogo: 'Cargando cartas, armas y grafo…', estadoPerfil: '', estadoSimulacion: '',
        ocupado: false, grafoListo: false, modo: 'mano', historialAutomatico: false,
    };
}
