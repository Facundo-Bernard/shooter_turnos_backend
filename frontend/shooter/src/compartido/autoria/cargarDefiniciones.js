import {request} from '../datos/api';

export async function cargarDefiniciones(signal, incluirEfectos = true) {
    const rutas = ['/catalogo', '/momentos', '/variables', ...(incluirEfectos ? ['/efectos'] : [])];
    const [catalogo, momentos, variables, efectos] = await Promise.all(
        rutas.map(ruta => request(ruta, undefined, 'GET', signal)));
    return {...catalogo, momentos: momentos.definiciones, variables: variables.definiciones, ...(incluirEfectos && {efectos})};
}
