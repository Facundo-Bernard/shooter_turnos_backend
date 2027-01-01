import React, {useEffect, useState} from 'react';
import {request} from '../../compartido/datos/api';
import {AyudaAtributo} from '../../compartido/glosario/DescripcionGlosario';
import Personalidades from './Personalidades';
import {Boton, Panel} from '../../compartido/ui/Panel';
import {cargarPaginas} from '../../compartido/datos/catalogo';
import {EditorMazo, SeleccionCartas} from './EditorMazo';
import {ayudaAtributos, camposCombatiente, cuerpoPerfil, editarPerfil, perfilNuevo} from './perfil';
import {minimoMazo} from '../../compartido/autoria/edicion';
import {incorporarPorNombre} from '../../compartido/autoria/useListaEditable';
import './jugadores.css';

export default function Jugadores({onGuardado}) {
    const [datos, setDatos] = useState(null);
    const [perfil, setPerfil] = useState(null);
    const [revisionPerfil, setRevisionPerfil] = useState(0);
    const [mensaje, setMensaje] = useState('Cargando perfiles y catálogos…');
    const [guardando, setGuardando] = useState(false);
    const [personalidadPendiente, setPersonalidadPendiente] = useState(false);

    useEffect(() => {
        const ciclo = new AbortController();
        const cargar = ruta => request(ruta, undefined, 'GET', ciclo.signal);
        Promise.all([cargarPaginas('/jugadores', cargar),
            cargarPaginas('/cartas', path => cargar(path + '&solo_jugables=true')),
            cargar('/efectos')]).then(([perfiles, cartas, efectos]) => {
            if (ciclo.signal.aborted) return;
            setDatos({perfiles, cartas, pasivas: efectos.filter(efecto => efecto.tipo === 'pasiva')});
            setPerfil(perfilNuevo());
            setMensaje('');
        }).catch(error => { if (!ciclo.signal.aborted) setMensaje(error.message); });
        return () => ciclo.abort();
    }, []);

    function cambiarConfig(cambios) {
        setPerfil(anterior => ({...anterior, configuracion: {...anterior.configuracion, ...cambios}}));
    }

    async function guardar(evento) {
        evento.preventDefault();
        if (perfil.tipo === 'enemigo' && personalidadPendiente) {
            setMensaje('Guardá primero los cambios de la personalidad y después guardá el perfil.');
            return;
        }
        const {id, ...cuerpo} = perfil;
        const config = cuerpo.configuracion;
        if (config.mazo?.length && config.mazo.length < minimoMazo) {
            setMensaje('El mazo personalizado necesita al menos diez cartas. Dejalo vacío para usar el catálogo.');
            return;
        }
        setGuardando(true);
        setMensaje('Guardando perfil…');
        try {
            const guardado = await request(id ? `/jugadores/${id}` : '/jugadores', cuerpoPerfil(cuerpo), id ? 'PUT' : 'POST');
            setDatos(anterior => ({...anterior, perfiles: incorporarPorNombre(anterior.perfiles, guardado)}));
            setPerfil(guardado);
            setMensaje(`Se guardó ${guardado.nombre}. Ya podés elegirlo en el simulador.`);
            onGuardado?.(guardado);
        } catch (error) {
            setMensaje(error.message);
        } finally {
            setGuardando(false);
        }
    }

    const config = perfil?.configuracion;
    const perfilGuardado = datos?.perfiles.find(item => item.id === perfil?.id);
    function editar(item) {
        if (personalidadPendiente && !window.confirm('¿Descartar los cambios sin guardar de la personalidad?')) return;
        setPersonalidadPendiente(false);
        setRevisionPerfil(actual => actual + 1);
        setMensaje('');
        if (!item) {
            setPerfil(perfilNuevo());
            return;
        }
        const {perfil: borrador, omitidas} = editarPerfil(item, datos.cartas);
        setPerfil(borrador);
        if (omitidas) setMensaje(`Se omitieron ${omitidas} referencias a cartas fuera del catálogo. Guardá el perfil para actualizarlo.`);
    }

    return <div className="jugadores-contenido row g-3 align-items-start">
        <div className="col-lg-3"><Panel as="aside" className="perfiles-guardados d-flex flex-column gap-3" aria-label="Perfiles guardados">
            <h2 className="mb-0 text-break">Perfiles guardados</h2>
            <Boton disabled={!datos || guardando} onClick={() => editar()}>
                Nuevo perfil
            </Boton>
            {datos?.perfiles.length === 0 && <p>Todavía no hay perfiles guardados.</p>}
            <ul className="list-group mb-0">{datos?.perfiles.map(item => <li className="list-group-item p-0" key={item.id}>
                <Boton className="w-100 d-flex flex-column align-items-start text-start text-break" aria-pressed={perfil?.id === item.id} disabled={guardando} onClick={() => editar(item)}>
                    <strong>{item.nombre}</strong><span className="small">{item.tipo === 'enemigo' ? 'Enemigo' : 'Jugador'}</span>
                </Boton>
            </li>)}</ul>
        </Panel></div>
        <div className="col-lg-9"><Panel className="perfil-panel">
            {datos && <form className="perfil-editor d-flex flex-column gap-4" onSubmit={guardar}>
                <h2 className="mb-0 text-break border-bottom pb-3">{perfil.id ? `Editar ${perfil.nombre}` : 'Crear jugador o enemigo'}</h2>
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Identidad</legend>
                    <div className="perfil-campos">
                        <label>Nombre<input className="form-control" required maxLength={160} value={perfil.nombre}
                            onChange={e => setPerfil({...perfil, nombre: e.target.value})}/></label>
                        <label>Tipo<select className="form-select" value={perfil.tipo} onChange={e => {
                            if (personalidadPendiente && !window.confirm('¿Descartar los cambios sin guardar de la personalidad?')) return;
                            setPersonalidadPendiente(false);
                            setPerfil({...perfil, tipo: e.target.value});
                        }}>
                            <option value="jugador">Jugador</option><option value="enemigo">Enemigo</option>
                        </select></label>
                    </div>
                </fieldset>
                {perfil.tipo === 'enemigo' && <Personalidades key={revisionPerfil} cartas={datos.cartas}
                    valor={config.personalidad_id ?? null} editorAbierto={!perfil.id}
                    asignacionPendiente={(config.personalidad_id ?? null) !== (perfilGuardado?.configuracion.personalidad_id ?? null)}
                    informarEdicion={setPersonalidadPendiente}
                    cambiar={personalidad_id => cambiarConfig({personalidad_id})} ocupado={guardando}/>}
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Estadísticas y preferencia</legend>
                    <div className="perfil-campos">
                        <label>Arma preferida
                            <select className="form-select" value={config.arma_preferida ?? ''} onChange={e => cambiarConfig({arma_preferida: e.target.value || null})}>
                                <option value="">Sin preferencia</option>
                                <option value="rifle">Rifle</option>
                                <option value="pistola">Pistola</option>
                                <option value="escopeta">Escopeta</option>
                            </select>
                        </label>
                        {camposCombatiente.map(([campo, etiqueta, valor, min, paso, max]) => <div className="perfil-control" key={campo}>
                        <label><span>{etiqueta}</span>
                            <input className="form-control" type="number" required min={min} step={paso}
                                max={campo === 'vida' ? config.vida_maxima : max}
                                value={config[campo] ?? (campo === 'vida' ? config.vida_maxima : valor)}
                                onChange={e => cambiarConfig({[campo]: e.target.value === '' ? '' : e.target.valueAsNumber})}/>
                            </label>
                        {ayudaAtributos[campo] && <AyudaAtributo nombre={etiqueta} descripcion={ayudaAtributos[campo]}/>}
                        </div>)}
                    </div>
                </fieldset>
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Pasivas</legend>
                    {datos.pasivas.length === 0 && !config.pasivas.length && <p>No hay pasivas en el catálogo.</p>}
                    <div className="perfil-pasivas d-flex flex-wrap gap-2">{[...datos.pasivas, ...config.pasivas.filter(id => !datos.pasivas.some(p => p.id === id))
                        .map(id => ({id, nombre: `Pasiva no disponible (${id})`}))].map(item => <label key={item.id}>
                            <input className="form-check-input" type="checkbox" checked={config.pasivas.includes(item.id)} onChange={e => cambiarConfig({
                                pasivas: e.target.checked ? [...config.pasivas, item.id] : config.pasivas.filter(id => id !== item.id),
                            })}/>{item.nombre}
                        </label>)}</div>
                </fieldset>
                <div className="perfil-cartas d-flex flex-column gap-4 border-top pt-3" inert={guardando}>
                    <SeleccionCartas titulo="Mano preparada" ayuda="Se usa en el simulador de una mano." cartas={datos.cartas}
                        valor={config.cartas} limite={20} cambiar={cartas => cambiarConfig({cartas})}/>
                    <EditorMazo cartas={datos.cartas} mazo={config.mazo ?? []}
                        cambiar={mazo => cambiarConfig({mazo})} ocupado={guardando}/>
                </div>
                <div className="perfil-guardar d-flex flex-wrap align-items-center gap-2 border-top pt-3">
                    <Boton type="submit" principal disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar perfil'}</Boton>
                    <p role="status">{mensaje}</p>
                </div>
            </form>}
            {!datos && <p role="status">{mensaje}</p>}
        </Panel></div>
    </div>;
}
