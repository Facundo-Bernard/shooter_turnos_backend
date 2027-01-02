import {useCarga} from '../datos/useCarga';

const vacia = [];
export function useListaEditable(cargar) {
    const {datos, setDatos, cargando, error: errorCarga, recargar} = useCarga(cargar);
    const incorporar = item => setDatos(actual => incorporarPorNombre(actual ?? vacia, item));
    return {lista: datos ?? vacia, cargando, errorCarga, recargar, incorporar};
}

export function incorporarPorNombre(lista, item) {
    return [...lista.filter(anterior => anterior.id !== item.id), item]
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
