import {useEffect, useState} from 'react';

export function useListaEditable(cargar) {
    const [lista, setLista] = useState([]);
    const [revision, setRevision] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');

    useEffect(() => {
        const ciclo = new AbortController();
        cargar(ciclo.signal)
            .then(items => { if (!ciclo.signal.aborted) setLista(items); })
            .catch(error => { if (!ciclo.signal.aborted) setErrorCarga(error.message); })
            .finally(() => { if (!ciclo.signal.aborted) setCargando(false); });
        return () => ciclo.abort();
    }, [cargar, revision]);

    function recargar() {
        setCargando(true);
        setErrorCarga('');
        setRevision(actual => actual + 1);
    }

    function incorporar(item) {
        setLista(actual => incorporarPorNombre(actual, item));
    }

    return {lista, cargando, errorCarga, recargar, incorporar};
}

export function incorporarPorNombre(lista, item) {
    return [...lista.filter(anterior => anterior.id !== item.id), item]
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
