import {useCallback, useEffect, useRef, useState} from 'react';
import {request} from './api';

const limite = 100;

export function useCatalogoPaginado(ruta) {
    const [registros, setRegistros] = useState([]);
    const [hayMas, setHayMas] = useState(false);
    const [cargando, setCargando] = useState(true);
    const [errorLista, setErrorLista] = useState('');
    const solicitud = useRef(null);

    const cargar = useCallback(async (desde = 0) => {
        solicitud.current?.abort();
        const ciclo = new AbortController();
        solicitud.current = ciclo;
        setCargando(true);
        setErrorLista('');
        try {
            const pagina = await request(`${ruta}?skip=${desde}&limit=${limite}`, undefined, 'GET', ciclo.signal);
            if (ciclo.signal.aborted) return;
            if (!Array.isArray(pagina)) throw Error('El catálogo no devolvió una lista de registros. Volvé a cargarlo.');
            setRegistros(anteriores => desde ? [...anteriores, ...pagina] : pagina);
            setHayMas(pagina.length === limite);
        } catch (error) {
            if (!ciclo.signal.aborted) setErrorLista(error.message);
        } finally {
            if (!ciclo.signal.aborted) setCargando(false);
        }
    }, [ruta]);

    useEffect(() => {
        cargar();
        return () => solicitud.current?.abort();
    }, [cargar]);

    return {registros, hayMas, cargando, errorLista, recargar: cargar, cargarMas: () => cargar(registros.length)};
}
