import React, {useEffect, useId, useState} from 'react';
import {request} from './api';
import {AyudaAtributo, Tooltip} from './DescripcionGlosario';
import {formatearDescripcion, segmentosGlosario} from './glosario';
import PresetsMazo from './PresetsMazo';
import Personalidades from './Personalidades';
import {Boton, Panel} from './Panel';
import {cargarPaginas} from './catalogo';
import './jugadores.css';

const camposCombatiente = [
    ['vida', 'Vida actual', 100, Number.MIN_VALUE, 'any'],
    ['vida_maxima', 'Vida máxima', 100, Number.MIN_VALUE, 'any'],
    ['precision', 'Precisión (0–1)', 1, 0, 'any', 1],
    ['penetracion', 'Penetración (0–1)', 0, 0, 'any', 1],
    ['resistencia', 'Resistencia (0–1)', 0, 0, 'any', 1],
];

const ayudaAtributos = {
    precision: 'Probabilidad de acertar con cada disparo. 0,75 equivale al 75 %.',
    penetracion: 'Resta resistencia al enemigo. 0,25 resta 25 puntos porcentuales antes de calcular el daño.',
    resistencia: 'Reduce el daño recibido después de descontar la penetración enemiga.',
};

function perfilNuevo() {
    return {nombre: '', tipo: 'enemigo', configuracion: {
        ...Object.fromEntries(camposCombatiente.map(([campo, , valor]) => [campo, valor])),
        arma_preferida: null, cartas: [], mazo: [], pasivas: [],
    }};
}

function SeleccionCartas({titulo, ayuda, cartas, valor, limite, cambiar}) {
    const [seleccion, setSeleccion] = useState('');
    const nombres = new Map(cartas.map(carta => [carta.id, carta.nombre]));
    function mover(indice, destino) {
        const copia = [...valor];
        [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
        cambiar(copia);
    }
    return <fieldset className="perfil-campo">
        <legend>{titulo} ({valor.length})</legend>
        {ayuda && <p className="sim-hint">{ayuda}</p>}
        <div className="perfil-agregar">
            <label>Carta<select value={seleccion} onChange={e => setSeleccion(e.target.value)}>
                <option value="">Elegí una carta</option>
                {cartas.map(carta => <option key={carta.id} value={carta.id}>{carta.nombre}</option>)}
            </select></label>
            <button type="button" disabled={!nombres.has(seleccion) || valor.length >= limite}
                onClick={() => cambiar([...valor, seleccion])}>Agregar</button>
        </div>
        <ol className="perfil-lista-cartas">{valor.map((id, i) => <li key={`${id}-${i}`}>
            <span className="perfil-nombre-carta">{nombres.get(id) || `Carta no disponible (${id})`}</span>
            <div className="perfil-acciones-carta">
                <button type="button" aria-label={`Subir carta ${i + 1}`} disabled={i === 0} onClick={() => mover(i, i - 1)}>Subir</button>
                <button type="button" aria-label={`Bajar carta ${i + 1}`} disabled={i === valor.length - 1} onClick={() => mover(i, i + 1)}>Bajar</button>
                <button type="button" aria-label={`Quitar carta ${i + 1}`} onClick={() => cambiar(valor.filter((_, indice) => indice !== i))}>Quitar</button>
            </div>
        </li>)}</ol>
    </fieldset>;
}

const limiteMazo = 80;

function CartaDelMazo({carta, cantidad, alLimite, cambiar}) {
    const id = useId();
    const [ancla, setAncla] = useState(null);
    const descripcion = segmentosGlosario(formatearDescripcion(carta.descripcion))
        .map(({texto}) => texto).join('').trim() || 'Esta carta no tiene descripción.';
    const abrir = e => setAncla(e.currentTarget);
    const cerrar = () => setAncla(null);
    return <li className="perfil-mazo-carta" onPointerEnter={e => {
        if (e.pointerType !== 'touch') abrir(e);
    }} onPointerLeave={e => {
        if (!e.currentTarget.contains(document.activeElement)) cerrar();
    }} onFocus={abrir} onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) cerrar();
    }}>
        <label>
            <input type="checkbox" checked={cantidad > 0} disabled={!cantidad && alLimite}
                aria-describedby={id} onChange={e => cambiar(e.target.checked)}/>
            <span>{carta.nombre}{cantidad > 1 && <small> · {cantidad} copias</small>}</span>
        </label>
        <button type="button" aria-label={`Ver descripción de ${carta.nombre}`} aria-describedby={id}
            className="perfil-mazo-info" onClick={abrir}>i</button>
        {ancla ? <Tooltip activo={{ancla}} id={id} cerrar={cerrar}
            definicion={{etiqueta: carta.nombre, significado: descripcion, color: '#ecd098'}}/>
            : <span id={id} hidden>{descripcion}</span>}
    </li>;
}

function EditorMazo({cartas, mazo, cambiar, ocupado}) {
    const cantidades = new Map();
    for (const id of mazo) cantidades.set(id, (cantidades.get(id) ?? 0) + 1);
    const idsCatalogo = new Set(cartas.map(({id}) => id));
    const faltantes = cartas.filter(({id}) => !cantidades.has(id));
    const todosMarcados = cartas.length > 0 && faltantes.length === 0;
    const seleccionParcial = faltantes.length > 0 && faltantes.length < cartas.length;
    const cabenTodas = mazo.length + faltantes.length <= limiteMazo;

    return <fieldset className="perfil-campo perfil-mazo">
        <legend>Mazo para combate completo</legend>
        <div className="perfil-mazo-cabecera">
            <p>Marcá las cartas que querés incluir. Elegí al menos 10 o dejá el mazo vacío para sortear del catálogo.</p>
            <span role="status">{mazo.length} / {limiteMazo} cartas</span>
        </div>
        {cartas.length > 0 && <div className="perfil-pasivas">
            <label>
                <input type="checkbox" checked={todosMarcados}
                    ref={input => { if (input) input.indeterminate = seleccionParcial; }}
                    disabled={!todosMarcados && !cabenTodas}
                    onChange={e => cambiar(e.target.checked
                        ? [...mazo, ...faltantes.map(({id}) => id)]
                        : mazo.filter(id => !idsCatalogo.has(id)))}/>
                Todos
            </label>
            {!cabenTodas && <p>No hay espacio para marcar todas las cartas.</p>}
        </div>}
        {cartas.length ? <ul className="perfil-mazo-catalogo" aria-label="Cartas disponibles">
            {cartas.map(carta => <CartaDelMazo key={carta.id} carta={carta} cantidad={cantidades.get(carta.id) ?? 0}
                alLimite={mazo.length >= limiteMazo} cambiar={marcada => cambiar(marcada
                    ? [...mazo, carta.id] : mazo.filter(id => id !== carta.id))}/>)}
        </ul> : <p>No hay cartas disponibles. Podés crearlas en la pestaña Cartas.</p>}
        {mazo.length > 0 && mazo.length < 10 && <p>Te faltan {10 - mazo.length} para completar el mínimo.</p>}
        <PresetsMazo mazo={mazo} cambiar={cambiar} ocupado={ocupado} idsCatalogo={idsCatalogo}>
            <details className="presets-mazo">
                <summary>Orden y copias</summary>
                <div className="presets-mazo-contenido">
                    <SeleccionCartas titulo="Cartas del mazo" ayuda="Agregá copias, ordená las cartas o quitá una copia por vez."
                        cartas={cartas} valor={mazo} limite={limiteMazo} cambiar={cambiar}/>
                </div>
            </details>
        </PresetsMazo>
    </fieldset>;
}

export default function Jugadores() {
    const [datos, setDatos] = useState(null);
    const [perfil, setPerfil] = useState(null);
    const [revisionPerfil, setRevisionPerfil] = useState(0);
    const [mensaje, setMensaje] = useState('Cargando perfiles y catálogos…');
    const [guardando, setGuardando] = useState(false);
    const [personalidadPendiente, setPersonalidadPendiente] = useState(false);

    useEffect(() => {
        let activo = true;
        Promise.all([cargarPaginas('/jugadores', request),
            cargarPaginas('/cartas', path => request(path + '&solo_jugables=true')),
            request('/efectos')]).then(([perfiles, cartas, efectos]) => {
            if (!activo) return;
            setDatos({perfiles, cartas, pasivas: efectos.filter(efecto => efecto.tipo === 'pasiva')});
            setPerfil(perfilNuevo());
            setMensaje('');
        }).catch(error => { if (activo) setMensaje(error.message); });
        return () => { activo = false; };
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
        if (config.mazo?.length && config.mazo.length < 10) {
            setMensaje('El mazo personalizado necesita al menos diez cartas. Dejalo vacío para usar el catálogo.');
            return;
        }
        setGuardando(true);
        setMensaje('Guardando perfil…');
        try {
            const guardado = await request(id ? `/jugadores/${id}` : '/jugadores', {
                ...cuerpo, configuracion: {...config, arma_id: null, municion: null, mazo: config.mazo?.length ? config.mazo : null,
                        personalidad_id: cuerpo.tipo === 'enemigo' ? config.personalidad_id ?? null : null},
            }, id ? 'PUT' : 'POST');
            setDatos(anterior => ({...anterior, perfiles: [...anterior.perfiles.filter(item => item.id !== guardado.id), guardado]
                .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))}));
            setPerfil(guardado);
            setMensaje(`Se guardó ${guardado.nombre}. Ya podés elegirlo en el simulador.`);
            window.dispatchEvent(new Event('shooter-jugadores-change'));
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
        const ids = new Set(datos.cartas.map(carta => carta.id));
        const config = item.configuracion;
        const cartas = config.cartas.filter(id => ids.has(id));
        const mazo = config.mazo?.filter(id => ids.has(id)) ?? null;
        const omitidas = config.cartas.length - cartas.length + (config.mazo?.length ?? 0) - (mazo?.length ?? 0);
        setPerfil({...item, configuracion: {...config, cartas, mazo}});
        if (omitidas) setMensaje(`Se omitieron ${omitidas} referencias a cartas fuera del catálogo. Guardá el perfil para actualizarlo.`);
    }

    return <div className="jugadores-contenido">
        <Panel as="aside" className="perfiles-guardados" aria-label="Perfiles guardados">
            <h2>Perfiles guardados</h2>
            <Boton disabled={!datos || guardando} onClick={() => editar()}>
                Nuevo perfil
            </Boton>
            {datos?.perfiles.length === 0 && <p>Todavía no hay perfiles guardados.</p>}
            <ul>{datos?.perfiles.map(item => <li key={item.id}>
                <button type="button" aria-pressed={perfil?.id === item.id} disabled={guardando} onClick={() => editar(item)}>
                    <strong>{item.nombre}</strong><span>{item.tipo === 'enemigo' ? 'Enemigo' : 'Jugador'}</span>
                </button>
            </li>)}</ul>
        </Panel>
        <Panel className="perfil-panel">
            {datos && <form className="perfil-editor" onSubmit={guardar}>
                <h2>{perfil.id ? `Editar ${perfil.nombre}` : 'Crear jugador o enemigo'}</h2>
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Identidad</legend>
                    <div className="perfil-campos">
                        <label>Nombre<input required maxLength={160} value={perfil.nombre}
                            onChange={e => setPerfil({...perfil, nombre: e.target.value})}/></label>
                        <label>Tipo<select value={perfil.tipo} onChange={e => {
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
                            <select value={config.arma_preferida ?? ''} onChange={e => cambiarConfig({arma_preferida: e.target.value || null})}>
                                <option value="">Sin preferencia</option>
                                <option value="rifle">Rifle</option>
                                <option value="pistola">Pistola</option>
                                <option value="escopeta">Escopeta</option>
                            </select>
                        </label>
                        {camposCombatiente.map(([campo, etiqueta, valor, min, paso, max]) => <div className="perfil-control" key={campo}>
                        <label><span>{etiqueta}</span>
                            <input type="number" required min={min} step={paso}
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
                    <div className="perfil-pasivas">{[...datos.pasivas, ...config.pasivas.filter(id => !datos.pasivas.some(p => p.id === id))
                        .map(id => ({id, nombre: `Pasiva no disponible (${id})`}))].map(item => <label key={item.id}>
                            <input type="checkbox" checked={config.pasivas.includes(item.id)} onChange={e => cambiarConfig({
                                pasivas: e.target.checked ? [...config.pasivas, item.id] : config.pasivas.filter(id => id !== item.id),
                            })}/>{item.nombre}
                        </label>)}</div>
                </fieldset>
                <div className="perfil-cartas" inert={guardando}>
                    <SeleccionCartas titulo="Mano preparada" ayuda="Se usa en el simulador de una mano." cartas={datos.cartas}
                        valor={config.cartas} limite={20} cambiar={cartas => cambiarConfig({cartas})}/>
                    <EditorMazo cartas={datos.cartas} mazo={config.mazo ?? []}
                        cambiar={mazo => cambiarConfig({mazo})} ocupado={guardando}/>
                </div>
                <div className="perfil-guardar">
                    <Boton type="submit" principal disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar perfil'}</Boton>
                    <p role="status">{mensaje}</p>
                </div>
            </form>}
            {!datos && <p role="status">{mensaje}</p>}
        </Panel>
    </div>;
}
