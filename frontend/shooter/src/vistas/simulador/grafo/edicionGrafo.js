import {habilitado, requerido} from '../../../compartido/autoria/definicion.js';

export function completarParametros(accion, anteriores, incluirCondicionales = true) {
    const parametros = {...anteriores};
    for (const campo of accion.campos) {
        if (!habilitado(campo, parametros)) delete parametros[campo.id];
        else if (!(campo.id in parametros) && (incluirCondicionales ? requerido(campo, parametros) : campo.requerido)) {
            const iniciales = {valor: {tipo: 'fijo', valor: 1}, booleano: false, entero: 1};
            parametros[campo.id] = iniciales[campo.tipo] ?? campo.opciones?.[0] ?? '';
        }
    }
    return parametros;
}

export function accionInicial(accion) {
    return {accion_id: accion.id, disparador: 'AL_EJECUTAR_CARTA', duracion: 'instantanea',
        recurrente: false, parametros: completarParametros(accion, {}, false)};
}

export function grafoNuevo() {
    return {
        inicio: 'inicio',
        nodos: [
            {id: 'inicio', operacion: 'paso', tipo: 'proceso', etiqueta: 'Inicio', parametros: {}},
            {id: 'fin', operacion: 'mano_finalizada', tipo: 'fin', etiqueta: 'Fin de la mano', parametros: {}},
        ],
        aristas: [{desde: 'inicio', hasta: 'fin', rama: null}],
    };
}

export function editarNodo(grafo, id, cambios) {
    return {...grafo, nodos: grafo.nodos.map(nodo => nodo.id === id ? {...nodo, ...cambios} : nodo)};
}

export function renombrarNodo(grafo, id, nuevoId) {
    if (!nuevoId.trim() || grafo.nodos.some(nodo => nodo.id === nuevoId && nodo.id !== id)) {
        throw Error('Usá un identificador único y no vacío.');
    }
    const actualizarId = anterior => anterior === id ? nuevoId : anterior;
    return {
        ...editarNodo(grafo, id, {id: nuevoId}),
        inicio: actualizarId(grafo.inicio),
        aristas: grafo.aristas.map(({desde, hasta, ...arista}) =>
            ({...arista, desde: actualizarId(desde), hasta: actualizarId(hasta)})),
    };
}

export function eliminarNodo(grafo, id) {
    if (id === grafo.inicio || grafo.nodos.length === 1) return grafo;
    return {...grafo, nodos: grafo.nodos.filter(nodo => nodo.id !== id),
        aristas: grafo.aristas.filter(({desde, hasta}) => desde !== id && hasta !== id)};
}

export function conectarNodos(grafo, desde, rama, hasta) {
    const aristas = grafo.aristas.filter(arista => arista.desde !== desde || arista.rama !== rama);
    if (hasta) aristas.push({desde, hasta, rama});
    return {...grafo, aristas};
}

function parametrosOperacion(op, catalogo) {
    if (op === 'condicion') return {actor: 'jugador', condicion: {variable: 'propio.vida_actual', comparador: 'mayor', valor: 0}};
    if (op === 'accion') return {actor: 'jugador', accion: accionInicial(catalogo.acciones.find(a => a.id === 'AFECTAR_VIDA'))};
    if (op === 'evento') return {actor: 'ambos', momento: 'AL_FINALIZAR_TURNO'};
    return {};
}

export function asignarOperacion(grafo, id, operacion, catalogo) {
    const {tipo, salidas, id: codigo, etiqueta} = operacion;
    const cambios = {operacion: codigo, tipo, parametros: parametrosOperacion(codigo, catalogo)};
    const seleccionado = id || siguienteNodo(grafo);
    const editado = id ? editarNodo(grafo, id, cambios) :
        {...grafo, nodos: [...grafo.nodos, {...cambios, id: seleccionado, etiqueta}]};
    const hasta = grafo.nodos.find(nodo => nodo.tipo === 'fin')?.id ?? grafo.inicio;
    const aristas = grafo.aristas.filter(arista => arista.desde !== seleccionado);
    aristas.push(...salidas.map(rama => ({desde: seleccionado, hasta, rama})));
    return {grafo: {...editado, aristas}, seleccionado};
}

function siguienteNodo(grafo) {
    const ids = new Set(grafo.nodos.map(nodo => nodo.id));
    let indice = 1;
    while (ids.has(`nodo_${indice}`)) indice++;
    return `nodo_${indice}`;
}
