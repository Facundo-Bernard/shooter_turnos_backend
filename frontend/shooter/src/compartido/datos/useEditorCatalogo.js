import {useEffect, useRef, useState} from 'react';
import {erroresPorCampo} from './api';
import {useCatalogoPaginado} from './useCatalogoPaginado';

export function useEditorCatalogo({ruta, crearBorrador, mensajeGuardado, onRestablecer, onConflicto}) {
    const [borrador, setBorrador] = useState(crearBorrador);
    const [editando, setEditando] = useState(null);
    const [errores, setErrores] = useState({});
    const [estado, setEstado] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const nombreRef = useRef(null);
    const escritura = useRef(null);
    const lista = useCatalogoPaginado(ruta);

    useEffect(() => () => escritura.current?.abort(), []);

    function restablecer(registro = null) {
        setEditando(registro);
        setBorrador(crearBorrador(registro));
        setErrores({});
        setEstado(null);
        onRestablecer?.();
        if (registro) nombreRef.current?.focus();
    }

    function limpiarErrores(...campos) {
        setErrores(actual => Object.fromEntries(Object.entries(actual).filter(([campo]) => !campos.includes(campo))));
    }

    function cambiar(campo, valor) {
        setBorrador(actual => ({...actual, [campo]: valor}));
        if (errores[campo]) limpiarErrores(campo);
    }

    async function ejecutar(tarea, alError) {
        if (escritura.current) return;
        const ciclo = new AbortController();
        escritura.current = ciclo;
        setGuardando(true);
        setEstado(null);
        try {
            await tarea(ciclo.signal);
        } catch (error) {
            if (!ciclo.signal.aborted && !alError?.(error)) setEstado({estado: 'error', mensaje: error.message});
        } finally {
            escritura.current = null;
            if (!ciclo.signal.aborted) setGuardando(false);
        }
    }

    function guardar(escribir) {
        return ejecutar(async signal => {
            setErrores({});
            await escribir(signal);
            if (signal.aborted) return;
            restablecer();
            setEstado({estado: 'exito', mensaje: mensajeGuardado});
            await lista.recargar();
        }, error => {
            if (error.status === 409 && editando && onConflicto) {
                onConflicto();
                return true;
            }
            setErrores(erroresPorCampo(error));
            return false;
        });
    }

    return {borrador, setBorrador, editando, errores, estado, guardando, nombreRef, lista,
        cambiar, limpiarErrores, restablecer, ejecutar, guardar};
}
