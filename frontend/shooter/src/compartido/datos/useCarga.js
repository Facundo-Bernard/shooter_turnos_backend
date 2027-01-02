import {useEffect, useState} from 'react';

export function useCarga(cargar, {habilitada = true, borrarAlRecargar = false} = {}) {
    const [datos, setDatos] = useState(null);
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        if (!habilitada) return;
        const ciclo = new AbortController();
        cargar(ciclo.signal)
            .then(resultado => { if (!ciclo.signal.aborted) setDatos(resultado); })
            .catch(error => { if (!ciclo.signal.aborted) setError(error.message); })
            .finally(() => { if (!ciclo.signal.aborted) setCargando(false); });
        return () => ciclo.abort();
    }, [cargar, habilitada, revision]);

    function recargar() {
        setError('');
        setCargando(true);
        if (borrarAlRecargar) setDatos(null);
        setRevision(actual => actual + 1);
    }

    return {datos, setDatos, error, cargando, recargar};
}
