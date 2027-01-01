export const variables = [
    ['Vida', s => s.vida], ['Vida máxima', s => s.vida_maxima],
    ['Arma equipada', s => s.arma_mostrada === false ? 'Sin arma' : s.arma_nombre],
    ['Daño base', s => s.arma_mostrada === false ? null : s.arma_activa?.dano_base],
    ['Daño pendiente', s => s.dano_pendiente], ['Daño diferido', s => s.dano_diferido],
    ['Munición', s => s.arma_mostrada === false ? null : s.municion],
    ['Capacidad', s => s.arma_mostrada === false ? null : s.capacidad], ['Munición por arma', s => s.municion_por_arma],
    ['Precisión', s => s.precision], ['Penetración', s => s.penetracion],
    ['Resistencia', s => s.resistencia], ['Mitigación', s => s.mitigacion],
    ['Cartas en mano', s => s.mano.map(carta => carta.nombre)],
    ['Carta seleccionada', s => s.seleccionada?.nombre],
    ['Descarte', s => s.descarte.map(carta => carta.nombre)],
    ['Buffs pendientes y activos', s => s.buffs ?? s.modificadores ?? s.estados],
];

const etiquetas = {
    esperando_item: 'Esperando elección de ítem',
    esperando_mano: 'Esperando selección de mano',
    esperando_jugadas: 'Esperando las jugadas del turno',
    victoria: 'Victoria del jugador',
    derrota: 'Victoria del rival',
    empate: 'Empate',
    mano_finalizada: 'Mano completada',
    sin_jugadas: 'Sin jugadas disponibles',
};

const manoPaso = paso => paso.mano ?? 1;

export function manosTraza(pasos) {
    const manos = [...new Set(pasos.map(manoPaso))];
    return manos.length ? manos : [1];
}

export function acotarTraza(pasos, mano, turno) {
    const enMano = paso => manoPaso(paso) === mano;
    const turnos = [...new Set(pasos.filter(paso => enMano(paso) && paso.turno > 0 && paso.grafo !== 'mano')
        .map(paso => paso.turno))];
    const seleccionado = turnos.find(numero => String(numero) === turno);
    const incluido = paso => enMano(paso) && (!seleccionado || paso.turno === seleccionado);
    return {turnos, first: Math.max(0, pasos.findIndex(incluido)), last: pasos.findLastIndex(incluido)};
}

export function estadoPaso({pasos, inicial}, indice) {
    return pasos[indice]?.estado || inicial;
}

export function cambiosVariable(simulacion, inicio, fin, lado, leer) {
    const cambios = [];
    for (let indice = inicio - 1; indice <= fin; indice++) {
        const valor = leer(estadoPaso(simulacion, indice)[lado]);
        const texto = typeof valor === 'object' && valor !== null
            ? JSON.stringify(valor, null, 2) : String(valor ?? '—');
        if (texto !== cambios.at(-1)?.texto) cambios.push({indice, texto});
    }
    return cambios;
}

export function resumenTraza(resultado) {
    const cantidad = resultado.turnos_resueltos ?? (resultado.turnos - Number(resultado.resultado === 'esperando_jugadas'));
    const mano = resultado.numero_mano ? `Mano ${resultado.numero_mano} · ` : '';
    return {
        titulo: etiquetas[resultado.resultado] || resultado.resultado,
        descripcion: `${mano}${cantidad} turnos · Semilla ${resultado.semilla} · ${resultado.pasos.length} pasos.`,
    };
}
