import React, {useLayoutEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {request} from '../compartido/datos/api';

export default function CargarCatalogos({simuladorOcupado}) {
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState('');
    const [perfil, setPerfil] = useState(null);

    useLayoutEffect(() => {
        setPerfil(document.querySelector('#root header > div > div:last-child'));
    }, []);

    async function cargar() {
        if (cargando) return;
        if (simuladorOcupado) {
            setError('Esperá a que termine la operación del simulador.');
            return;
        }
        const local = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
        if (local && !window.confirm('¿Restaurar la copia del Shooter? Esto reemplaza cartas, armas, efectos, grafos, catálogos y mapas locales.')) return;
        setError('');
        setCargando(true);
        try {
            await request(local ? '/catalogo/cargar?restaurar=true' : '/catalogo/cargar', {});
            if (local) window.localStorage.removeItem('shooter.glosario.visibilidad');
            window.location.reload();
        } catch (error) {
            setError(error.message);
            setCargando(false);
        }
    }

    const boton = <button type="button" className="btn btn-secondary btn-sm" onClick={cargar} disabled={cargando}>
        {cargando ? 'Cargando catálogos…' : 'Usar mis catálogos'}
    </button>;
    return <>
        {perfil ? createPortal(<span className="shooter-bootstrap shooter-header-catalogos" data-bs-theme="dark">{boton}</span>, perfil) : boton}
        {error && <p className="alert alert-danger" role="alert">{error}</p>}
    </>;
}
