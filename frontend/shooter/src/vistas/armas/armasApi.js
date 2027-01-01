import {request} from '../../compartido/datos/api.js';

export const rutaArmas = '/armas';

export const camposArma = {
    nombre: 'Nombre',
    dano_base: 'Daño base',
    balas_base: 'Balas base',
    imagen: 'Imagen',
};

function rutaArma(id) {
    return `${rutaArmas}/${encodeURIComponent(id)}`;
}

export function cargarArma(id, signal) {
    return request(rutaArma(id), undefined, 'GET', signal);
}

export function subirImagenArma(archivo, signal) {
    const datos = new globalThis.FormData();
    datos.append('file', archivo);
    return request(rutaArmas + '/upload-imagen', datos, 'POST', signal);
}

export function guardarArma(borrador, arma, signal) {
    const datos = valoresArma(borrador);
    if (arma) datos.version = arma.version;
    const ruta = arma ? rutaArma(arma.id) : rutaArmas;
    return request(ruta, datos, arma ? 'PUT' : 'POST', signal);
}

function valoresArma(arma) {
    return {
        nombre: arma.nombre.trim(),
        dano_base: Number(arma.dano_base),
        balas_base: Number(arma.balas_base),
        imagen: arma.imagen ?? '',
    };
}

export function cambiosArma(borrador, original) {
    const valores = valoresArma(borrador);
    const base = valoresArma(original);
    return Object.fromEntries(Object.entries(valores).filter(([campo, valor]) => valor !== base[campo]));
}
