import React, {useState} from 'react';
import {request} from '../../compartido/datos/api';
import {Boton} from '../../compartido/ui/Panel';
import {cargarPaginas} from '../../compartido/datos/catalogo';
import {evitarEnvioConEnter, limiteMazo, minimoMazo, omitirReferencias} from '../../compartido/autoria/edicion';
import {useListaEditable} from '../../compartido/autoria/useListaEditable';

const ruta = '/jugadores/presets-mazo';
const cargarPresets = signal => cargarPaginas(ruta, path => request(path, undefined, 'GET', signal));

export default function PresetsMazo({mazo, cambiar, ocupado, idsCatalogo, children}) {
    const {lista: presets, cargando, errorCarga, recargar, incorporar} = useListaEditable(cargarPresets);
    const [seleccion, setSeleccion] = useState('');
    const [nombre, setNombre] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState('');

    const elegido = presets.find(preset => preset.id === seleccion);
    const bloqueado = ocupado || guardando || cargando;
    const valido = mazo.length >= minimoMazo && mazo.length <= limiteMazo;

    async function guardar() {
        if (bloqueado || !valido || !nombre.trim()) return;
        setGuardando(true);
        setMensaje('');
        try {
            const guardado = await request(ruta, {nombre: nombre.trim(), cartas: [...mazo]});
            incorporar(guardado);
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
        <div className="presets-mazo-contenido d-flex flex-column gap-2 mt-2 small">
            <label className="d-grid gap-1">Nombre para guardar el mazo actual
                <input className="form-control" type="text" maxLength={160} value={nombre} disabled={ocupado || guardando}
                    onKeyDown={evitarEnvioConEnter}
                    onChange={e => setNombre(e.target.value)}/>
            </label>
            <Boton className="align-self-start" disabled={bloqueado || !valido || !nombre.trim()} onClick={guardar}>
                {guardando ? 'Guardando…' : 'Guardar como plantilla'}
            </Boton>
            {!valido && <p>El mazo necesita entre 10 y 80 cartas para guardarse como plantilla.</p>}
            <p role="status">{mensaje}</p>
        </div>
        {children}
        <details className="presets-mazo border rounded p-3">
            <summary className="fw-bold">Plantillas de mazo</summary>
            <div className="presets-mazo-contenido d-flex flex-column gap-2 mt-2 small">
                <label className="d-grid gap-1">Plantilla guardada
                    <select className="form-select" value={seleccion} disabled={bloqueado || !presets.length} onChange={e => setSeleccion(e.target.value)}>
                        <option value="">Elegí una plantilla</option>
                        {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.nombre} ({preset.cartas.length} cartas)</option>)}
                    </select>
                </label>
                <div className="presets-mazo-acciones d-flex flex-wrap gap-2">
                    <Boton disabled={bloqueado || !elegido} onClick={() => {
                        const {vigentes, omitidas} = omitirReferencias(elegido.cartas, idsCatalogo);
                        cambiar(vigentes);
                        const aviso = omitidas ? ` Se omitieron ${omitidas} referencias a cartas fuera del catálogo.` : '';
                        setMensaje(`Se aplicó la plantilla «${elegido.nombre}».${aviso}`);
                    }}>Aplicar plantilla</Boton>
                    <Boton disabled={bloqueado} onClick={recargar}>Recargar</Boton>
                </div>
                {cargando && <p role="status">Cargando plantillas…</p>}
                {errorCarga && <p className="alert alert-danger mb-0" role="alert">{errorCarga}</p>}
                {!cargando && !errorCarga && presets.length === 0 && <p>No hay plantillas guardadas todavía.</p>}
            </div>
        </details>
    </>;
}
