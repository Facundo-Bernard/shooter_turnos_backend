import {configureStore} from '@reduxjs/toolkit';

const vacia = {sesion: null, version: 0, resultado: null, historial: null};
const listas = {mano: 'selecciones_mano', item: 'selecciones_items', jugada: 'jugadas'};

function reducir(estado = vacia, accion) {
    if (accion.type === 'mesa/liberar') return vacia;
    if (accion.type === 'mesa/rival') {
        if (accion.sesion !== estado.sesion || accion.version !== estado.version) return estado;
        return {...estado, rival: accion.rival};
    }
    if (accion.type !== 'mesa/iniciar' && accion.type !== 'mesa/avanzar') return estado;
    const {sesion, version, desde, pasos, ...datos} = accion.delta;
    const inicio = accion.type === 'mesa/iniciar';
    if (!inicio && (!estado.sesion || version !== estado.version + 1)) return estado;
    const previo = inicio ? null : estado.resultado;
    const recorrido = inicio ? [] : previo.pasos.slice(0, desde);
    for (const paso of pasos) {
        recorrido.push(paso.estado ? paso : {...paso, estado: recorrido.at(-1).estado});
    }
    const resultado = {...previo, ...datos, pasos: recorrido};
    const historial = inicio ? accion.historial : estado.historial;
    let solicitud = accion.config;
    if (!inicio) {
        const anterior = historial.ultima_solicitud_resuelta;
        const campo = listas[accion.campo];
        solicitud = {...anterior, firma_catalogo: resultado.firma_catalogo,
            [campo]: [...anterior[campo], accion.valor]};
    }
    const entrada = {operacion: accion.operacion, ruta: accion.ruta, fecha: accion.fecha,
        resultado: datos.resultado, mano: datos.numero_mano, turnos: datos.turnos_resueltos ?? datos.turnos,
        ofertas: datos.ofertas, oferta_items: datos.oferta_items};
    return {sesion, version, resultado, historial: {...historial,
        operaciones: [...historial.operaciones, entrada],
        ultima_solicitud_resuelta: solicitud, ultimo_resultado: resultado}};
}

export function crearMesa() {
    return configureStore({reducer: reducir});
}
