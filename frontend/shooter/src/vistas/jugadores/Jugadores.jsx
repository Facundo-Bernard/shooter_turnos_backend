import React, {useEffect, useState} from 'react';
import {request} from '../../compartido/datos/api';
import Personalidades from './Personalidades';
import {Boton, Panel} from '../../compartido/ui/Panel';
import {cargarPaginas} from '../../compartido/datos/catalogo';
import PerfilFormulario from './PerfilFormulario';
import {cuerpoPerfil, editarPerfil, perfilNuevo} from './perfil';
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

    function cambiarTipo(tipo) {
        if (personalidadPendiente && !window.confirm('¿Descartar los cambios sin guardar de la personalidad?')) return;
        setPersonalidadPendiente(false);
        setPerfil(actual => ({...actual, tipo}));
    }

    return <div className="jugadores-contenido row g-3 align-items-start">
        <div className="col-lg-3"><Panel as="aside" className="perfiles-guardados d-flex flex-column gap-3" aria-label="Perfiles guardados">
            <h2 className="mb-0 text-break">Perfiles guardados</h2>
            <Boton disabled={!datos || guardando} onClick={() => editar()}>
                Nuevo perfil
            </Boton>
            {datos?.perfiles.length === 0 && <p>Todavía no hay perfiles guardados.</p>}
            <ul className="list-group mb-0">{datos?.perfiles.map(item => <li className="list-group-item p-0" key={item.id}>
                <Boton className="w-100 d-flex flex-column align-items-start text-start text-break" seleccionado={perfil?.id === item.id} disabled={guardando} onClick={() => editar(item)}>
                    <strong>{item.nombre}</strong><span className="small">{item.tipo === 'enemigo' ? 'Enemigo' : 'Jugador'}</span>
                </Boton>
            </li>)}</ul>
        </Panel></div>
        <div className="col-lg-9"><Panel className="perfil-panel">
            {datos && <PerfilFormulario perfil={perfil} cartas={datos.cartas} pasivas={datos.pasivas} mensaje={mensaje}
                guardando={guardando} onSubmit={guardar} onConfig={cambiarConfig}
                onNombre={nombre => setPerfil(actual => ({...actual, nombre}))} onTipo={cambiarTipo}
                personalidad={perfil.tipo === 'enemigo' && <Personalidades key={revisionPerfil} cartas={datos.cartas}
                    valor={config.personalidad_id ?? null} editorAbierto={!perfil.id}
                    asignacionPendiente={(config.personalidad_id ?? null) !== (perfilGuardado?.configuracion.personalidad_id ?? null)}
                    informarEdicion={setPersonalidadPendiente}
                    cambiar={personalidad_id => cambiarConfig({personalidad_id})} ocupado={guardando}/>}/>}
            {!datos && <p role="status">{mensaje}</p>}
        </Panel></div>
    </div>;
}
