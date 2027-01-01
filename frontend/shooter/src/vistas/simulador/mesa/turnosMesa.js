export function resumirTurnos(grafo, resultado) {
    const operaciones = new Map(grafo?.nodos.map(n => [n.id, n.operacion || n.id]));
    const turnosJugados = new Map();
    const pasos = resultado?.pasos ?? [];
    for (const [indice, paso] of pasos.entries()) {
        if (paso.grafo === 'mano') continue;
        const mano = paso.mano ?? 1;
        const clave = `${mano}-${paso.turno}`;
        const operacion = operaciones.get(paso.nodo);
        if (!turnosJugados.has(clave)) {
            turnosJugados.set(clave, {mano, turno:paso.turno, turnoEnMano:paso.turno_en_mano ?? paso.turno, rafagas:[], dano:{jugador:0, enemigo:0},
                inicial: pasos[indice - 1]?.estado ?? resultado.inicial});
        }
        const jugado = turnosJugados.get(clave);
        if (operacion === 'revelar') {
            jugado.revelado = true;
            jugado.jugador = paso.estado.jugador.seleccionada;
            jugado.enemigo = paso.estado.enemigo.seleccionada;
            jugado.motivoEnemigo = paso.motivo_enemigo;
        }
        if (operacion === 'finalizar_mano') {
            jugado.antesDelCierre = pasos[indice - 1]?.estado;
            jugado.estado = paso.estado;
        }
        if (jugado.cerrado) continue;
        jugado.estado = paso.estado;
        if (operacion === 'es_jugador' && paso.rama === 'Victoria inmediata') jugado.rivalInterrumpido = true;
        if (paso.rafagas) jugado.rafagas.push(...paso.rafagas);
        for (const lado of ['jugador', 'enemigo']) jugado.dano[lado] += paso.dano_infligido?.[lado] ?? 0;
        if (['limpiar', 'finalizar_mano', 'resultado'].includes(operacion)) jugado.cerrado = true;
    }
    for (const [clave, jugado] of turnosJugados) {
        if (!jugado.revelado) turnosJugados.delete(clave);
    }
    return turnosJugados;
}
