import React, {useEffect, useState} from 'react';
import {request} from './api';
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

function perfilNuevo(arma) {
    return {nombre: '', tipo: 'jugador', configuracion: {
        ...Object.fromEntries(camposCombatiente.map(([campo, , valor]) => [campo, valor])),
        arma_id: arma?.id ?? '', municion: arma?.balas_base ?? 0, cartas: [], mazo: [], pasivas: [],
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
        <p className="sim-hint">{ayuda}</p>
        <div className="sim-add-card">
            <label>Carta<select value={seleccion} onChange={e => setSeleccion(e.target.value)}>
                <option value="">Elegí una carta</option>
                {cartas.map(carta => <option key={carta.id} value={carta.id}>{carta.nombre}</option>)}
            </select></label>
            <button type="button" disabled={!nombres.has(seleccion) || valor.length >= limite}
                onClick={() => cambiar([...valor, seleccion])}>Agregar</button>
        </div>
        <ol className="sim-hand">{valor.map((id, i) => <li key={`${id}-${i}`}>
            <span className="sim-hand-label">{nombres.get(id) || `Carta no disponible (${id})`}</span>
            <button type="button" disabled={i === 0} onClick={() => mover(i, i - 1)}>Subir</button>
            <button type="button" disabled={i === valor.length - 1} onClick={() => mover(i, i + 1)}>Bajar</button>
            <button type="button" onClick={() => cambiar(valor.filter((_, indice) => indice !== i))}>Quitar</button>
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
                ...cuerpo, configuracion: {...config, mazo: config.mazo?.length ? config.mazo : null},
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
        <aside className="shooter-surface perfiles-guardados" aria-label="Perfiles guardados">
            <h2>Perfiles guardados</h2>
            <button type="button" className="shooter-primary" disabled={!datos || guardando} onClick={() => editar()}>
                Nuevo perfil
            </button>
            {datos?.perfiles.length === 0 && <p>Todavía no hay perfiles guardados.</p>}
            <ul>{datos?.perfiles.map(item => <li key={item.id}>
                <button type="button" aria-pressed={perfil?.id === item.id} disabled={guardando} onClick={() => editar(item)}>
                    <strong>{item.nombre}</strong><span>{item.tipo === 'enemigo' ? 'Enemigo' : 'Jugador'}</span>
                </button>
            </li>)}</ul>
        </aside>
        <div>
        {datos && <form className="perfil-editor" onSubmit={guardar}>
            <h2>{perfil.id ? `Editar ${perfil.nombre}` : 'Crear jugador o enemigo'}</h2>
            {datos.armas.length === 0 && <p>Creá un arma en la pestaña Armas para guardar un perfil.</p>}
            <fieldset className="perfil-campo" disabled={guardando}>
                <legend>Datos iniciales</legend>
                <div className="perfil-campos">
                    <label>Nombre<input required maxLength={160} value={perfil.nombre}
                        onChange={e => setPerfil({...perfil, nombre: e.target.value})}/></label>
                    <label>Tipo<select value={perfil.tipo} onChange={e => setPerfil({...perfil, tipo: e.target.value})}>
                        <option value="jugador">Jugador</option><option value="enemigo">Enemigo</option>
                    </select></label>
                    <label>Arma inicial<select required value={config.arma_id} onChange={e => {
                        const siguiente = datos.armas.find(item => item.id === e.target.value);
                        cambiarConfig({arma_id: e.target.value, municion: siguiente?.balas_base ?? 0});
                    }}>
                        <option value="">Elegí un arma</option>
                        {!arma && config.arma_id && <option value={config.arma_id}>Arma no disponible</option>}
                        {datos.armas.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                    </select></label>
                    {camposCombatiente.map(([campo, etiqueta, valor, min, paso, max]) => <label key={campo}>{etiqueta}
                        <input type="number" required min={min} step={paso}
                            max={campo === 'municion' ? arma?.balas_base : campo === 'vida' ? config.vida_maxima : max}
                            value={config[campo] ?? (campo === 'municion' ? arma?.balas_base ?? valor : campo === 'vida' ? config.vida_maxima : valor)}
                            onChange={e => cambiarConfig({[campo]: e.target.value === '' ? '' : e.target.valueAsNumber})}/>
                    </label>)}
                </div>
                <h3>Pasivas</h3>
                <div className="sim-passives">{[...datos.pasivas, ...config.pasivas.filter(id => !datos.pasivas.some(p => p.id === id))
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
                    valor={config.mazo ?? []} limite={80} cambiar={mazo => cambiarConfig({mazo})}/>
            </div>
            <button type="submit" className="shooter-primary" disabled={guardando || !arma}>Guardar perfil</button>
        </form>}
        <p role="status">{mensaje}</p>
        </div>
    </div>;
}
