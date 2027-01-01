import {request} from '../../compartido/datos/api';

export const rutaItems = '/items';
export const gruposAcciones = [
    ['atributos_efectivos', 'Atributos efectivos'],
    ['reglas_por_evento', 'Reglas por evento'],
];

export function cargarAccionesItems(signal) {
    return request(rutaItems + '/acciones', undefined, 'GET', signal);
}

export function indexarAccionesItems(acciones) {
    return new Map(gruposAcciones.flatMap(([grupo]) => (acciones?.[grupo] || []).map(accion => [accion.id, accion])));
}

export function guardarItem(form, item, acciones, signal) {
    const body = {...form, nombre: form.nombre.trim(), descripcion: form.descripcion.trim(), rareza: form.rareza.trim()};
    body.parametros = {};
    for (const id of form.idacciones) {
        for (const [clave, campo] of Object.entries(acciones.get(id)?.parametros || {})) {
            body.parametros[id] ??= {};
            body.parametros[id][clave] = Number(form.parametros[id]?.[clave] ?? campo.valor);
        }
    }
    if (item) body.version = item.version;
    const ruta = item ? `${rutaItems}/${encodeURIComponent(item.id)}` : rutaItems;
    return request(ruta, body, item ? 'PUT' : 'POST', signal);
}
