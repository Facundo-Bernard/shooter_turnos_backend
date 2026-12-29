import React, {useEffect, useState} from 'react';
import {request} from './api';
import {AyudaAtributo} from './DescripcionGlosario';
import PresetsMazo from './PresetsMazo';
import Personalidades from './Personalidades';
import {Boton, Panel} from './Panel';
import {cargarPaginas} from './catalogo';
import './jugadores.css';

const camposCombatiente = [
    ['vida', 'Vida actual', 100, Number.MIN_VALUE, 'any'],
    ['vida_maxima', 'Vida máxima', 100, Number.MIN_VALUE, 'any'],
    ['municion', 'Munición inicial', 0, 0, 1],
    ['precision', 'Precisión (0–1)', 1, 0, 'any', 1],
    ['penetracion', 'Penetración (0–1)', 0, 0, 'any', 1],
    ['resistencia', 'Resistencia (0–1)', 0, 0, 'any', 1],
];

const ayudaAtributos = {
    precision: 'Probabilidad de acertar con cada disparo. 0,75 equivale al 75 %.',
    penetracion: 'Resta resistencia al enemigo. 0,25 resta 25 puntos porcentuales antes de calcular el daño.',
    resistencia: 'Reduce el daño recibido después de descontar la penetración enemiga.',
};

function perfilNuevo(arma) {
    return {nombre: '', tipo: 'jugador', configuracion: {
        ...Object.fromEntries(camposCombatiente.map(([campo, , valor]) => [campo, valor])),
        arma_id: arma?.id ?? '', municion: null, cartas: [], mazo: [], pasivas: [],
    }};
}

function SeleccionCartas({titulo, ayuda, cartas, valor, limite, cambiar, children}) {
    const [seleccion, setSeleccion] = useState('');
    const nombres = new Map(cartas.map(carta => [carta.id, carta.nombre]));
    function mover(indice, destino) {
        const copia = [...valor];
        [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
        cambiar(copia);
    }
    return <fieldset className="perfil-campo">
        <legend>{titulo} ({valor.length})</legend>
        <p className="sim-hint">{ayuda}</p>
        {children}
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

export default function Jugadores() {
    const [datos, setDatos] = useState(null);
    const [perfil, setPerfil] = useState(null);
    const [mensaje, setMensaje] = useState('Cargando perfiles y catálogos…');
    const [guardando, setGuardando] = useState(false);

    useEffect(() => {
        let activo = true;
        Promise.all([cargarPaginas('/jugadores', request), cargarPaginas('/armas', request),
            cargarPaginas('/cartas', request), request('/efectos')]).then(([perfiles, armas, cartas, efectos]) => {
            if (!activo) return;
            setDatos({perfiles, armas, cartas, pasivas: efectos.filter(efecto => efecto.tipo === 'pasiva')});
            setPerfil(perfilNuevo(armas[0]));
            setMensaje('');
        }).catch(error => { if (activo) setMensaje(error.message); });
        return () => { activo = false; };
    }, []);

    function cambiarConfig(cambios) {
        setPerfil(anterior => ({...anterior, configuracion: {...anterior.configuracion, ...cambios}}));
    }

    async function guardar(evento) {
        evento.preventDefault();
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
                ...cuerpo, configuracion: {...config, mazo: config.mazo?.length ? config.mazo : null,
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
    const arma = datos?.armas.find(item => item.id === config?.arma_id);
    function editar(item) {
        setPerfil(item ?? perfilNuevo(datos.armas[0]));
        setMensaje('');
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
                {datos.armas.length === 0 && <p>Creá un arma en la pestaña Armas para guardar un perfil.</p>}
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Identidad</legend>
                    <div className="perfil-campos">
                        <label>Nombre<input required maxLength={160} value={perfil.nombre}
                            onChange={e => setPerfil({...perfil, nombre: e.target.value})}/></label>
                        <label>Tipo<select value={perfil.tipo} onChange={e => setPerfil({...perfil, tipo: e.target.value})}>
                            <option value="jugador">Jugador</option><option value="enemigo">Enemigo</option>
                        </select></label>
                    </div>
                </fieldset>
                {perfil.tipo === 'enemigo' && <Personalidades cartas={datos.cartas}
                    valor={config.personalidad_id ?? null}
                    cambiar={personalidad_id => cambiarConfig({personalidad_id})} ocupado={guardando}/>}
                <fieldset className="perfil-campo" disabled={guardando}>
                    <legend>Estadísticas y equipo inicial</legend>
                    <div className="perfil-campos">
                        <label>Arma inicial<select required value={config.arma_id} onChange={e => {
                            const siguiente = datos.armas.find(item => item.id === e.target.value);
                            cambiarConfig({arma_id: e.target.value, municion: config.municion == null ? null : siguiente?.balas_base ?? 0});
                        }}>
                            <option value="">Elegí un arma</option>
                            {!arma && config.arma_id && <option value={config.arma_id}>Arma no disponible</option>}
                            {datos.armas.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                        </select></label>
                        {camposCombatiente.map(([campo, etiqueta, valor, min, paso, max]) => <div className="perfil-control" key={campo}>
                        <label><span>{etiqueta}</span>
                            <input type="number" required min={min} step={paso} disabled={campo === "municion" && config.municion == null}
                                max={campo === 'municion' ? arma?.balas_base : campo === 'vida' ? config.vida_maxima : max}
                                value={config[campo] ?? (campo === 'municion' ? arma?.balas_base ?? valor : campo === 'vida' ? config.vida_maxima : valor)}
                                onChange={e => cambiarConfig({[campo]: e.target.value === '' ? '' : e.target.valueAsNumber})}/>
                            </label>
                        {ayudaAtributos[campo] && <AyudaAtributo nombre={etiqueta} descripcion={ayudaAtributos[campo]}/>}
                        {campo === 'municion' && <label className="perfil-max">
                            <input type="checkbox" checked={config.municion == null}
                                onChange={e => cambiarConfig({municion: e.target.checked ? null : arma?.balas_base ?? 0})}/>Max
                        </label>}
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
                    <SeleccionCartas titulo="Mazo para combate completo" ayuda="Agregá al menos diez cartas. Si queda vacío, se sortea del catálogo." cartas={datos.cartas}
                        valor={config.mazo ?? []} limite={80} cambiar={mazo => cambiarConfig({mazo})}>
                        <PresetsMazo mazo={config.mazo ?? []} cambiar={mazo => cambiarConfig({mazo})} ocupado={guardando}/>
                    </SeleccionCartas>
                </div>
                <div className="perfil-guardar">
                    <Boton type="submit" principal disabled={guardando || !arma}>{guardando ? 'Guardando…' : 'Guardar perfil'}</Boton>
                    <p role="status">{mensaje}</p>
                </div>
            </form>}
            {!datos && <p role="status">{mensaje}</p>}
        </Panel>
    </div>;
}
