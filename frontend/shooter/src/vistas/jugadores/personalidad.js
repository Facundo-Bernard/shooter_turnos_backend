export const categorias = ['ofensiva', 'defensiva', 'utilidad'];
export const enfoques = {
    balanceado: ['Balanceado', 'Busca la misma cantidad de ataques, defensas y buffs, en lo posible.'],
    defensivo: ['Defensivo', 'Busca 1 ataque, 2 buffs y 3 escudos para priorizar la defensa.'],
    ofensivo: ['Ofensivo', 'Busca 3 ataques y 3 buffs para priorizar el daño.'],
};
export const bloques = [
    ['defender_ultimo_ataque', 'Si al jugador solo le queda una carta de ataque, jugar una defensa'],
    ['vida_critica', 'Si tengo 20 % de vida o menos, priorizar hacer daño'],
    ['rival_con_buffs', 'Si el jugador tiene más de 2 buffs, defenderme de inmediato'],
    ['vida_baja', 'Si tengo menos del 50 % de vida, priorizar curarme o defenderme'],
    ['buff_inicial', 'En el primer turno, jugar un buff primero'],
    ['buff_antes_ataque', 'Si me quedan un buff y un ataque, jugar el buff primero'],
];
export const enfoqueDe = estrategia => estrategia?.enfoque ?? (
    ({defensiva: 'defensivo', agresiva: 'ofensivo'})[estrategia?.tendencia] ?? 'balanceado'
);

export const tiposBasicos = [['buff', 'Buff'], ['ataque', 'Ataque'], ['defensa', 'Defensa']];
const pesosBasicosPredeterminados = {
    buff: 70, ataque: 20, defensa: 10,
    descuento_buff: 20, descuento_ataque: 10, descuento_defensa: 10,
};
export const pesoBasicoValido = peso => /^\d+$/.test(String(peso)) && Number(peso) <= 100;

export const nueva = () => ({nombre: '', estrategia: {enfoque: 'balanceado', bloques: []}, sortear_al_inicio: true, reglas: [], pesos: []});
export const selectorInicial = () => ({tipo: 'categoria', valor: 'ofensiva'});

export function grafoDePersonalidad({reglas, sortear_al_inicio, estrategia}) {
    const conEnfoque = Boolean(estrategia?.enfoque);
    const decisiones = reglas.map((_, i) => ({id: `decision-${i}`, etiqueta: `Decisión ${i + 1}`, tipo: 'decision'}));
    const sorteo = conEnfoque ? {id: 'jugada-basica', etiqueta: 'Jugada básica', tipo: 'proceso'} :
        {id: 'sorteo', etiqueta: sortear_al_inicio ? 'Sortear por peso' : 'Sorteo de respaldo', tipo: 'proceso'};
    const revision = {id: 'revision', etiqueta: '¿La carta es jugable?', tipo: 'decision'};
    const cierre = estrategia && !estrategia.enfoque && estrategia.cierre_ataque_ultimo ? 'cierre' : revision.id;
    const siguiente = sortear_al_inicio ? cierre : sorteo.id;
    const aristas = decisiones.flatMap(({id}, i) => [
        {desde: id, rama: 'Sí', hasta: cierre},
        {desde: id, rama: 'No', hasta: decisiones[i + 1]?.id ?? siguiente},
    ]);
    aristas.push(
        {desde: sorteo.id, hasta: (sortear_al_inicio && decisiones[0]?.id) || cierre},
        {desde: revision.id, rama: 'Sí', hasta: 'jugar'},
        {desde: revision.id, rama: 'No', hasta: 'pasar'},
    );
    const inicioTurno = sortear_al_inicio ? sorteo.id : decisiones[0]?.id ?? sorteo.id;
    const nodosEstrategia = [];
    if (conEnfoque) {
        nodosEstrategia.push({id: 'estrategia', etiqueta: `Enfoque ${enfoqueDe(estrategia)}`, tipo: 'proceso'});
        const bloquesActivos = bloques.filter(([id]) => estrategia.bloques?.includes(id));
        const inicioBloques = bloquesActivos[0]?.[0] ?? inicioTurno;
        if (estrategia.mejor_estrategia) {
            nodosEstrategia.push({id: 'seleccion-mano', etiqueta: 'Elegir la mejor combinación del reparto', tipo: 'proceso'});
            aristas.push({desde: 'estrategia', hasta: 'seleccion-mano'},
                {desde: 'seleccion-mano', hasta: inicioBloques});
        } else {
            aristas.push({desde: 'estrategia', hasta: inicioBloques});
        }
        if (bloquesActivos.length) {
            nodosEstrategia.push({id: 'prioridad', etiqueta: 'Elegir una carta del bloque', tipo: 'proceso'});
            aristas.push({desde: 'prioridad', hasta: revision.id});
        }
        for (const [i, [id, etiqueta]] of bloquesActivos.entries()) {
            nodosEstrategia.push({id, etiqueta, tipo: 'decision'});
            aristas.push({desde: id, hasta: 'prioridad', rama: 'Sí'});
            aristas.push({desde: id, hasta: bloquesActivos[i + 1]?.[0] ?? inicioTurno, rama: 'No'});
        }
    } else if (estrategia) {
        nodosEstrategia.push({id: 'estrategia', etiqueta: `Enfoque ${enfoqueDe(estrategia)}`, tipo: 'proceso'});
        aristas.push({desde: 'estrategia', hasta: inicioTurno});
    }
    if (cierre === 'cierre') {
        nodosEstrategia.push(
            {id: 'cierre', etiqueta: '¿Quedan un ataque y una preparación?', tipo: 'decision'},
            {id: 'preparar', etiqueta: 'Jugar utilidad o defensa primero', tipo: 'proceso'},
        );
        aristas.push({desde: 'cierre', rama: 'Sí', hasta: 'preparar'},
            {desde: 'cierre', rama: 'No', hasta: revision.id},
            {desde: 'preparar', hasta: revision.id});
    }
    return {
        inicio: estrategia ? 'estrategia' : inicioTurno,
        nodos: [...nodosEstrategia, sorteo, ...decisiones, revision,
            {id: 'jugar', etiqueta: 'Jugar carta', tipo: 'fin'},
            {id: 'pasar', etiqueta: 'Pasar', tipo: 'fin'}],
        aristas,
    };
}

export function validarPersonalidad(borrador, cartas) {
    const conEnfoque = Boolean(borrador.estrategia?.enfoque);
    const pesosBasicos = {...pesosBasicosPredeterminados, ...borrador.estrategia?.pesos_basicos};
    const validoSelector = selector => selector?.tipo === 'categoria' ? categorias.includes(selector.valor) :
        selector?.tipo === 'carta' && cartas.some(carta => carta.id === selector.valor);
    const totalBasico = tiposBasicos.reduce((total, [tipo]) => total + (Number(pesosBasicos[tipo]) || 0), 0);
    const rangosValidos = Object.keys(pesosBasicosPredeterminados).every(campo => pesoBasicoValido(pesosBasicos[campo]));
    const validoBasico = !conEnfoque || (rangosValidos && totalBasico === 100);
    const validoLegado = borrador.reglas.every(regla => regla.requiere_categorias.length && validoSelector(regla.elegir)) &&
        (conEnfoque || borrador.pesos.every(peso => validoSelector(peso.selector) && String(peso.peso).trim() !== '' &&
            Number.isFinite(Number(peso.peso)) && Number(peso.peso) >= 0 && Number(peso.peso) <= 100));
    const valido = Boolean(borrador.nombre.trim()) && validoLegado && validoBasico;

    return {conEnfoque, pesosBasicos, totalBasico, rangosValidos, validoLegado, valido};
}

export function cuerpoPersonalidad({id, version, nombre, reglas, pesos, sortear_al_inicio, estrategia}, pesosBasicos) {
    return {
        nombre: nombre.trim(), reglas, sortear_al_inicio,
        estrategia: estrategia?.enfoque ? {...estrategia, pesos_basicos: Object.fromEntries(
            Object.keys(pesosBasicosPredeterminados).map(campo => [campo, Number(pesosBasicos[campo])]),
        )} : estrategia ?? null,
        pesos: pesos.map(peso => ({...peso, peso: Number(peso.peso)})),
        ...(id ? {version} : {}),
    };
}
