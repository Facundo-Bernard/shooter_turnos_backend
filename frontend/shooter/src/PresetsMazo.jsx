import React, {useEffect, useState} from 'react';
import {request} from './api';
import {cargarPaginas} from './catalogo';
import './presetsMazo.css';

const ruta = '/jugadores/presets-mazo';

export default function PresetsMazo({mazo, cambiar, ocupado, idsCatalogo, children}) {
    const [presets, setPresets] = useState([]);
    const [seleccion, setSeleccion] = useState('');
    const [nombre, setNombre] = useState('');
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [revision, setRevision] = useState(0);
    const [errorCarga, setErrorCarga] = useState('');
    const [mensaje, setMensaje] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        cargarPaginas(ruta, path => request(path, undefined, 'GET', controller.signal))
            .then(lista => {
                if (!controller.signal.aborted) setPresets(lista);
            })
            .catch(error => {
                if (!controller.signal.aborted) setErrorCarga(error.message);
            })
            .finally(() => {
                if (!controller.signal.aborted) setCargando(false);
            });
        return () => controller.abort();
    }, [revision]);

    const elegido = presets.find(preset => preset.id === seleccion);
    const bloqueado = ocupado || guardando || cargando;
    const valido = mazo.length >= 10 && mazo.length <= 80;

    function recargar() {
        setCargando(true);
        setErrorCarga('');
        setRevision(anterior => anterior + 1);
    }

    async function guardar() {
        if (bloqueado || !valido || !nombre.trim()) return;
        setGuardando(true);
        setMensaje('');
        try {
            const guardado = await request(ruta, {nombre: nombre.trim(), cartas: [...mazo]});
            setPresets(anteriores => [...anteriores, guardado].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
            setSeleccion(guardado.id);
            setNombre('');
            setMensaje(`Se guardó la plantilla «${guardado.nombre}».`);
        } catch (error) {
            setMensaje(`${error.message} Si la solicitud se interrumpió, recargá las plantillas antes de volver a guardar.`);
        } finally {
            setGuardando(false);
        }
    }

    return <>
        <div className="presets-mazo-contenido">
            <label>Nombre para guardar el mazo actual
                <input type="text" maxLength={160} value={nombre} disabled={ocupado || guardando}
                    onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                    onChange={e => setNombre(e.target.value)}/>
            </label>
            <button type="button" disabled={bloqueado || !valido || !nombre.trim()} onClick={guardar}>
                {guardando ? 'Guardando…' : 'Guardar como plantilla'}
            </button>
            {!valido && <p>El mazo necesita entre 10 y 80 cartas para guardarse como plantilla.</p>}
            <p role="status">{mensaje}</p>
        </div>
        {children}
        <details className="presets-mazo">
            <summary>Plantillas de mazo</summary>
            <div className="presets-mazo-contenido">
                <label>Plantilla guardada
                    <select value={seleccion} disabled={bloqueado || !presets.length} onChange={e => setSeleccion(e.target.value)}>
                        <option value="">Elegí una plantilla</option>
                        {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.nombre} ({preset.cartas.length} cartas)</option>)}
                    </select>
                </label>
                <div className="presets-mazo-acciones">
                    <button type="button" disabled={bloqueado || !elegido} onClick={() => {
                        const cartas = elegido.cartas.filter(id => idsCatalogo.has(id));
                        const omitidas = elegido.cartas.length - cartas.length;
                        cambiar(cartas);
                        const aviso = omitidas ? ` Se omitieron ${omitidas} referencias a cartas fuera del catálogo.` : '';
                        setMensaje(`Se aplicó la plantilla «${elegido.nombre}».${aviso}`);
                    }}>Aplicar plantilla</button>
                    <button type="button" disabled={bloqueado} onClick={recargar}>Recargar</button>
                </div>
                {cargando && <p role="status">Cargando plantillas…</p>}
                {errorCarga && <p role="alert">{errorCarga}</p>}
                {!cargando && !errorCarga && presets.length === 0 && <p>No hay plantillas guardadas todavía.</p>}
            </div>
        </details>
    </>;
}
