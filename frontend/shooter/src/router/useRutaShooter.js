import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {leerRuta, registrarVisita, rutaShooter} from './rutas';

export default function useRutaShooter() {
    const [estado, setEstado] = useState(() => registrarVisita(null, leerRuta(window.location.search)));
    const titulo = useRef(null);
    const enfocarTitulo = useRef(false);
    const {ruta} = estado;

    useLayoutEffect(() => {
        if (enfocarTitulo.current) {
            titulo.current?.focus();
            enfocarTitulo.current = false;
        }
        const destino = window.location.hash.slice(1);
        if (destino) {
            const frame = window.requestAnimationFrame(() => document.getElementById(destino)?.scrollIntoView());
            return () => window.cancelAnimationFrame(frame);
        }
    }, [ruta]);

    useEffect(() => {
        function alNavegar() {
            const siguiente = leerRuta(window.location.search);
            setEstado(anterior => registrarVisita(anterior, siguiente));
        }
        window.addEventListener('popstate', alNavegar);
        return () => window.removeEventListener('popstate', alNavegar);
    }, []);

    function navegar(tab, mapa = null) {
        if (tab === ruta.seccion.id && mapa === ruta.mapa) return;
        const destino = rutaShooter(tab, mapa);
        window.history.pushState(window.history.state, '', destino);
        enfocarTitulo.current = true;
        const siguiente = leerRuta(window.location.search);
        setEstado(anterior => registrarVisita(anterior, siguiente));
    }

    function seguirEnlace(evento, tab) {
        if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey ||
            evento.ctrlKey || evento.shiftKey || evento.altKey) return;
        evento.preventDefault();
        navegar(tab);
    }

    return {...estado, titulo, navegar, seguirEnlace};
}
