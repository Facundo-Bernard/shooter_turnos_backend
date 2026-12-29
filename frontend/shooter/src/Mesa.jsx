import React, {useEffect, useId, useMemo, useSyncExternalStore, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {request} from './api';
import SelectorMano from './SelectorMano';
import DetalleDisparos from './DetalleDisparos';
import DescripcionGlosario from './DescripcionGlosario';
import {crearHistorial, descargarHistorial} from './historialSimulacion';
import {crearMesa} from './sesionMesa';
import './mesa.css';

const sesiones = '/simulador/sesiones';
function cerrarSesion(id) {
    if (id) request(sesiones + '/' + id, {}, 'DELETE').catch(() => {});
}
function liberar(store) {
    cerrarSesion(store.getState().sesion);
    store.dispatch({type: 'mesa/liberar'});
}

const lados = [['jugador', 'Jugador 1'], ['enemigo', 'Jugador 2']];
const nombres = {esperando_mano: 'Elegí tu mano', esperando_item: 'Elegí un ítem', esperando_jugadas: 'Esperando las jugadas del turno', mano_finalizada: 'Mano completada', victoria: 'Ganó el jugador 1', derrota: 'Ganó el jugador 2', empate: 'Empate', sin_jugadas: 'No quedan jugadas válidas'};
const motivosCierre = {
    victoria: 'El jugador 2 se quedó sin vida.',
    derrota: 'El jugador 1 se quedó sin vida.',
    empate: 'Ambos jugadores se quedaron sin vida.',
    mano_finalizada: 'Terminó la mano.',
    sin_jugadas: 'No quedan cartas jugables.',
};
const modosJuego = {normal: 'Normal', cambio: 'Con cartas de cambio', items: 'Con ítems'};

function SelectorModoJuego({modo, ocupado, onCambiar}) {
    const grupo = useId();
    return <details className="selector-glosario mesa-modo">
        <summary>Modo de juego <span>({modosJuego[modo]})</span></summary>
        <fieldset className="selector-glosario-opciones" disabled={ocupado}>
            <legend>Modo para el próximo combate</legend>
            {Object.entries(modosJuego).map(([id, etiqueta]) => <label key={id}>
                <input type="radio" name={grupo} value={id} checked={modo === id} onChange={() => onCambiar(id)}/>
                <span>{etiqueta}</span>
            </label>)}
        </fieldset>
    </details>;
}

function RecompensaItems({items, ocupado, onElegir}) {
    return <section className="mesa-recompensa" aria-label="Recompensa de la mano">
        <h3>Elegí un ítem para el jugador 1</h3>
        <div className="mesa-oferta-items">{items.map(item => <button key={item.id} type="button"
            className="mesa-card mesa-item" disabled={ocupado} onClick={() => onElegir(item.id)}>
            {item.imagen && <img src={item.imagen} alt="" referrerPolicy="no-referrer"/>}
            {item.rareza && <small>{item.rareza}</small>}
            <strong>{item.nombre}</strong>
            {item.descripcion && <DescripcionGlosario texto={item.descripcion} enBoton/>}
        </button>)}</div>
    </section>;
}

function Ficha({carta, enBoton = false}) {
    return <><small>{carta.categoria}{carta.grupo_arma && <> · {carta.grupo_arma}</>}</small><strong>{carta.nombre}</strong><DescripcionGlosario texto={carta.descripcion || 'Sin descripción.'} enBoton={enBoton}/></>;
}
const atributos = {
    base: ['dano', 'Daño base'], final: ['dano', 'Daño final'], recibido: ['defensa', 'Daño recibido'],
    resistencia: ['defensa', 'Resistencia'], mitigacion: ['defensa', 'Mitigación'], precision: ['mira', 'Precisión'],
    penetracion: ['mira', 'Penetración'], capacidad: ['carga', 'Capacidad'], costo: ['carga', 'Costo por disparo'], disparos: ['carga', 'Disparos'],
};
const iconos = {
    dano: 'm10 2 1.8 6.2L18 10l-6.2 1.8L10 18l-1.8-6.2L2 10l6.2-1.8Z',
    defensa: 'm10 2 6 3v5c0 3-2.5 6-6 8-3.5-2-6-5-6-8V5Z',
    mira: 'M10 2v4m0 8v4M2 10h4m8 0h4M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
    carga: 'M3 14V8l2-4 2 4v6m1 0V8l2-4 2 4v6m1 0V8l2-4 2 4v6M3 16h14',
};
const operaciones = {multiplicar: '×', sumar: '+', restar: '−', fijar: '='};
const duraciones = {
    mano: 'Resto de la mano', combate: 'Resto de la mano', permanente: 'Resto de la mano', turno: 'Este turno',
    siguiente_ataque: 'Próximo ataque', siguiente_carta: 'Próxima carta', siguiente_turno: 'Próximo turno',
    proximo_uso: 'Próximo uso', ataque: 'Este ataque', jugada: 'Esta jugada',
};
const momentosBuff = {
    ANTES_DE_ATACAR: 'Al atacar', ANTES_DE_RECIBIR_DAÑO: 'Al recibir daño',
    AL_INICIAR_TURNO: 'Al iniciar el turno', AL_FINALIZAR_TURNO: 'Al cerrar el turno',
    AL_INICIAR_MANO: 'Al iniciar la mano', AL_FINALIZAR_MANO: 'Al cerrar la mano',
};

function atributoBuff(mod) {
    return mod.atributo ?? mod.atributo_pendiente ?? (mod.accion === 'AFECTAR_DISPAROS' ? 'disparos' : undefined);
}

function IconoModificador({grupo, estado, abierto, abrir, cerrar}) {
    const mod = grupo[0];
    const descripcionId = useId();
    const tipo = atributoBuff(mod);
    const [icono, atributo] = atributos[tipo] ?? ['dano', tipo];
    const momento = momentosBuff[mod.disparador] ?? mod.disparador?.replaceAll('_', ' ').toLowerCase();
    const duracion = duraciones[mod.duracion] ?? mod.duracion?.replaceAll('_', ' ');
    const proximo = mod.duracion?.startsWith('siguiente_') || mod.duracion === 'proximo_uso';
    const vigencia = mod.estado === 'pendiente' ? ['Pendiente', proximo ? duracion : momento].filter(Boolean).join(' · ')
        : mod.estado === 'activo' ? ['Activo', duracion === 'Resto de la mano' ? 'resto de la mano' : duracion].filter(Boolean).join(' · ') : duracion;
    const arma = mod.arma === estado.arma_id ? estado.arma_nombre : mod.arma;
    const carta = estado.mano.find(c => c.instancia === mod.carta)?.nombre ?? mod.carta;
    const clase = mod.tipo_buff === 'temporal' ? 'Temporal' : mod.tipo_buff ? 'Stackeable' : null;
    const mostrarClase = clase && !mod.descripcion?.toLowerCase().includes(clase.toLowerCase());
    const detalles = grupo.flatMap(efecto => {
        const tipoEfecto = atributoBuff(efecto);
        const etiqueta = atributos[tipoEfecto]?.[1] ?? tipoEfecto;
        const valor = efecto.valor == null ? null : [operaciones[efecto.operacion], efecto.valor].filter(v => v != null).join(' ');
        return etiqueta ? [[etiqueta, valor]] : [];
    });
    if (arma) detalles.push(['Arma', arma]);
    if (carta) detalles.push(['Carta', carta]);

    return <li onMouseEnter={abrir} onMouseLeave={cerrar}>
        <button type="button" className="mesa-buff" aria-label={[mod.nombre, atributo, vigencia].filter(Boolean).join(' · ')}
            aria-describedby={descripcionId} onFocus={abrir} onBlur={cerrar}
            onClick={abrir} onKeyDown={evento => {
                if (evento.key === 'Escape') cerrar();
            }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"><path d={iconos[icono]}/></svg>
        </button>
        <div className="mesa-buff-info" id={descripcionId} role="tooltip" hidden={!abierto}>
            <div className="mesa-buff-cabecera">
                <strong>{mod.nombre}</strong>
                {mostrarClase && <span>{clase}</span>}
            </div>
            {vigencia && <p className="mesa-buff-vigencia">{vigencia}</p>}
            {mod.descripcion && <DescripcionGlosario texto={mod.descripcion} enBoton/>}
            {detalles.length > 0 && <ul className="mesa-buff-detalles">
                {detalles.map(([etiqueta, valor], indice) => <li key={indice}>
                    <span>{etiqueta}</span>{valor !== null && <strong>{valor}</strong>}
                </li>)}
            </ul>}
        </div>
    </li>;
}

function Modificadores({estado}) {
    const [abierto, setAbierto] = useState(null);
    const activos = estado.buffs ?? estado.modificadores ?? [];
    if (!activos.length) return null;
    const grupos = new Map();
    for (const [indice, mod] of activos.entries()) {
        const clave = mod.grupo == null ? `buff-${indice}`
            : `${mod.grupo}-${mod.estado}-${mod.disparador}-${mod.duracion}-${mod.arma}-${mod.carta}`;
        if (!grupos.has(clave)) grupos.set(clave, []);
        grupos.get(clave).push(mod);
    }

    return <div className="mesa-buffs">
        <span>Buffos</span>
        <ul aria-label="Buffos pendientes y activos">{[...grupos].map(([clave, grupo]) => {
            return <IconoModificador key={clave} grupo={grupo} estado={estado} abierto={abierto === clave}
                abrir={() => setAbierto(clave)} cerrar={() => setAbierto(actual => actual === clave ? null : actual)}/>;
        })}</ul>
    </div>;
}
function Mesa({completa, activa}) {
    const [store] = useState(crearMesa);
    const {sesion, version: versionMesa, resultado, historial} = useSyncExternalStore(store.subscribe, store.getState);
    const grafo = historial?.ultima_solicitud_resuelta.grafo;
    const [elegidas, setElegidas] = useState({}), [automatico, setAutomatico] = useState(true), [ocupado,setOcupado] = useState(false);
    const [mensaje,setMensaje] = useState('Prepará las manos arriba o cargá el ejemplo. Después iniciá la mesa.');
    const [turnoExplorado,setTurnoExplorado] = useState(''), [arrastre,setArrastre] = useState(null);
    const [modoJuego, setModoJuego] = useState('normal');
    const [oferta, setOferta] = useState({jugador:[], enemigo:[]});
    const tactil = useRef(null), revision = useRef(0), suprimirClick = useRef(false);
    const ruta = completa ? '/simulador/combate' : '/simulador';
    useEffect(() => {
        const reset = evento => {
            if (evento.detail === 'mano' && completa) return;
            revision.current += 1;
            liberar(store); setElegidas({}); setTurnoExplorado(''); setArrastre(null); tactil.current=null;
            setOferta({jugador:[], enemigo:[]});
            setMensaje(evento.detail === 'mano' ? 'Podés jugar la mano preparada en la mesa.' : 'La configuración cambió. Iniciá la mesa de nuevo para usarla.');
        };
        function salir(evento) {
            const id = store.getState().sesion;
            if (!evento.persisted && id) {
                fetch('/api/admin/shooter' + sesiones + '/' + id, {
                    method: 'DELETE', keepalive: true, headers: globalThis.shooterSession?.headers(),
                }).catch(() => {});
            }
        }
        window.addEventListener('pagehide', salir);
        window.addEventListener('shooter-scenario-change', reset);
        return () => {
            revision.current += 1;
            window.removeEventListener('pagehide', salir);
            window.removeEventListener('shooter-scenario-change', reset);
            liberar(store);
        };
    }, [completa]);
    useEffect(() => {
        if (activa && resultado) window.shooterSimulator.showResult(resultado);
    }, [activa, resultado]);
    const esperando = resultado?.resultado === 'esperando_jugadas';
    const cantidades = resultado?.cantidades_mano ?? {jugador: 5, enemigo: 5};
    const repartiendo = resultado?.resultado === 'esperando_mano';
    const premiando = resultado?.resultado === 'esperando_item';
    useEffect(() => {
        if (!activa || !sesion || !automatico || store.getState().rival || !(esperando || repartiendo)) return;
        const controller = new AbortController();
        request(sesiones + '/' + sesion + '/rival', {version: versionMesa}, 'POST', controller.signal)
            .then(rival => store.dispatch({type: 'mesa/rival', sesion, version: versionMesa, rival}))
            // Si la preparación falla, el servidor calcula la decisión al confirmar.
            .catch(() => {});
        return () => controller.abort();
    }, [activa, automatico, esperando, repartiendo, sesion, versionMesa, store]);

    function permitido(lado, instancia) {
        return esperando && !ocupado && !(lado === 'enemigo' && automatico) && resultado.disponibles[lado]?.includes(instancia);
    }
    function elegir(lado, instancia) {
        if (!permitido(lado, instancia)) return;
        setElegidas(prev=>({...prev,[lado]:instancia}));
    }
    async function iniciar() {
        if(ocupado)return;
        if(window.shooterGraphEditor?.pending)return setMensaje('Esperá a que termine de cargarse el grafo.');
        const version=++revision.current; window.shooterSimulator.tableBusy=true; setOcupado(true);setMensaje('Preparando la mesa…');
        try {
            const config=window.shooterSimulator.configuration(completa);
            const opciones = completa ? {modo_juego: modoJuego, selecciones_mano: [], selecciones_items: []} : {};
            const snapshot=JSON.parse(JSON.stringify({...config,...opciones,decisiones:[],interactiva:true,jugadas:[]}));
            const nuevoHistorial = crearHistorial(completa ? 'combate' : 'mano');
            window.shooterSimulator.limpiarRecorrido();
            liberar(store);
            const data = await request(sesiones, snapshot);
            if(version!==revision.current) return cerrarSesion(data.sesion);
            store.dispatch({type: 'mesa/iniciar', delta: data, config: snapshot, historial: nuevoHistorial,
                operacion: 'iniciar', ruta, fecha: new Date().toISOString()});
            setElegidas({});setTurnoExplorado('');
            setOferta({jugador:[], enemigo:[]});
            setMensaje(nombres[data.resultado]||data.resultado);
        } catch(e) {
            if(version===revision.current)setMensaje(e.message);
        }
        finally {window.shooterSimulator.tableBusy=false;setOcupado(false);}
    }
    async function avanzar(operacion, mensajePendiente, campo, valor) {
        const version = revision.current;
        window.shooterSimulator.tableBusy = true;
        setOcupado(true);
        setMensaje(mensajePendiente);
        try {
            const data = await request(sesiones + '/' + sesion, {version: versionMesa, [campo]: valor});
            if (version !== revision.current) return;
            store.dispatch({type: 'mesa/avanzar', delta: data, campo, valor, operacion, ruta, fecha: new Date().toISOString()});
            setElegidas({});
            setOferta({jugador:[], enemigo:[]});
            setMensaje(nombres[data.resultado] || data.resultado);
        } catch (error) {
            if (version === revision.current) setMensaje(error.message);
        } finally {
            window.shooterSimulator.tableBusy = false;
            setOcupado(false);
        }
    }
    function resolver() {
        if (!esperando || ocupado) return;
        const jugada = {
            jugador: resultado.final.jugador.mano.length ? elegidas.jugador ?? null : null,
            enemigo: resultado.final.enemigo.mano.length ? elegidas.enemigo ?? null : null,
            enemigo_automatico: automatico,
        };
        return avanzar('resolver_turno', 'Resolviendo las dos jugadas…', 'jugada', jugada);
    }
    function confirmarMano(jugador) {
        if (!repartiendo || ocupado || (!automatico && oferta.enemigo.length !== cantidades.enemigo)) return;
        const mano = {jugador, enemigo: automatico ? null : oferta.enemigo};
        return avanzar('confirmar_mano', 'Preparando la mano…', 'mano', mano);
    }
    function confirmarItem(id) {
        if (!premiando || ocupado || !resultado.oferta_items.some(item => item.id === id)) return;
        return avanzar('confirmar_item', 'Aplicando el ítem…', 'item', id);
    }
    const turnosJugados = useMemo(() => {
        const operaciones = new Map(grafo?.nodos.map(n => [n.id, n.operacion || n.id]));
        const turnosJugados = new Map();
        const pasos = resultado?.pasos ?? [];
        for (const [indice, paso] of pasos.entries()) {
            if (paso.grafo === 'mano') continue;
            const mano = paso.mano ?? 1;
            const clave = `${mano}-${paso.turno}`;
            const operacion = operaciones.get(paso.nodo);
            if (!turnosJugados.has(clave)) {
                turnosJugados.set(clave, {mano, turno:paso.turno, turnoEnMano:paso.turno_en_mano ?? paso.turno, rafagas:[], dano:{jugador:0, enemigo:0},
                    inicial: pasos[indice - 1]?.estado ?? resultado.inicial});
            }
            const jugado = turnosJugados.get(clave);
            if (operacion === 'revelar') {
                jugado.revelado = true;
                jugado.jugador = paso.estado.jugador.seleccionada;
                jugado.enemigo = paso.estado.enemigo.seleccionada;
                jugado.motivoEnemigo = paso.motivo_enemigo;
            }
            if (operacion === 'finalizar_mano') {
                jugado.antesDelCierre = pasos[indice - 1]?.estado;
                jugado.estado = paso.estado;
            }
            if (jugado.cerrado) continue;
            jugado.estado = paso.estado;
            if (operacion === 'es_jugador' && paso.rama === 'Victoria inmediata') jugado.rivalInterrumpido = true;
            if (paso.rafagas) jugado.rafagas.push(...paso.rafagas);
            for (const [lado] of lados) jugado.dano[lado] += paso.dano_infligido?.[lado] ?? 0;
            if (['limpiar', 'finalizar_mano', 'resultado'].includes(operacion)) jugado.cerrado = true;
        }
        for (const [clave, jugado] of turnosJugados) {
            if (!jugado.revelado) turnosJugados.delete(clave);
        }
        return turnosJugados;
    }, [grafo, resultado]);
    const motivoCierre = motivosCierre[resultado?.resultado];
    const ultimaClave = [...turnosJugados.keys()].at(-1);
    const ultimo = turnosJugados.get(ultimaClave);
    const ambosPasaron = esperando && ultimo && ultimo.mano === (resultado.numero_mano ?? 1)
        && !ultimo.jugador && !ultimo.enemigo;
    const turnoVisible = turnosJugados.has(turnoExplorado) ? turnoExplorado : ultimaClave;
    const turnoSeleccionado = turnosJugados.get(turnoVisible);
    const listo=esperando && lados.every(([lado])=>lado==='enemigo'&&automatico || !resultado.disponibles[lado].length || elegidas[lado]!==undefined);
    const titulo = completa ? 'Combate completo' : 'Mesa de una mano';
    const destinoModo = completa && activa ? document.getElementById('shooter-modo-juego') : null;
    return <section className="mesa" hidden={!activa} aria-label={titulo}>
        {destinoModo && createPortal(<SelectorModoJuego modo={modoJuego} ocupado={ocupado} onCambiar={setModoJuego}/>, destinoModo)}
        <div className="mesa-toolbar"><h2>{titulo}</h2><button type="button" className="sim-primary" onClick={iniciar} disabled={ocupado}>{motivoCierre ? (completa ? 'Nuevo combate' : 'Jugar otra mano') : resultado ? (completa ? 'Reiniciar combate' : 'Reiniciar mesa') : (completa ? 'Iniciar combate' : 'Jugar una mano')}</button>
            {historial && <button type="button" onClick={() => descargarHistorial(historial)} disabled={ocupado}>Descargar historial JSON</button>}
            <label><input type="checkbox" checked={automatico} disabled={ocupado} onChange={e=>{setAutomatico(e.target.checked);setElegidas(prev=>({...prev,enemigo:undefined}));}}/>Jugador 2 automático</label>
            <a href="#sim-grafos" className="mesa-grafos-link">Ver grafos</a>
        </div>
        <p className="mesa-message" role="status" aria-live="polite">{mensaje}{resultado?.numero_mano?` · Mano ${resultado.numero_mano}`:''}{esperando?` · Turno ${resultado.turno_en_mano ?? resultado.turnos}`:''}</p>
        {motivoCierre && <p className="ge-hint">{motivoCierre}</p>}
        {ambosPasaron && <p role="status">Ambos pasaron y conservaron sus cartas. {ultimo.motivoEnemigo}</p>}
        {esperando && <p className="ge-hint">{automatico?'Elegí tu carta. El rival juega automáticamente.':'Elegí una carta por jugador.'} Podés arrastrarla, hacer clic o usar el teclado.</p>}
        {premiando && <RecompensaItems items={resultado.oferta_items} ocupado={ocupado} onElegir={confirmarItem}/>}
        {repartiendo && <div className="mesa-reparto" key={resultado.numero_mano}>
            {resultado.mano_anterior_bloqueada && <p role="status">Ninguno tenía jugadas válidas. Se descartaron las manos y se repartieron otras cartas.</p>}
            {automatico && <p className="ge-hint">El jugador 2 arma su mano automáticamente.</p>}
            {!automatico && <SelectorMano titulo="Elegí la mano del jugador 2" cartas={resultado.ofertas.enemigo} cantidad={cantidades.enemigo}
                elegidas={oferta.enemigo} onElegidas={enemigo=>setOferta(prev=>({...prev,enemigo}))} ocupado={ocupado}/>}
            <SelectorMano titulo="Elegí la mano del jugador 1" cartas={resultado.ofertas.jugador} cantidad={cantidades.jugador}
                elegidas={oferta.jugador} onElegidas={jugador=>setOferta(prev=>({...prev,jugador}))}
                ocupado={ocupado} onConfirmar={confirmarMano} confirmarDeshabilitado={!automatico&&oferta.enemigo.length!==cantidades.enemigo}/>
        </div>}
        {resultado && <>
            <div className="mesa-lados">{lados.map(([lado,nombre])=>{
                const estado=resultado.final[lado], auto=lado==='enemigo'&&automatico;
                const elegida=estado.mano.find(c=>c.instancia===elegidas[lado]);
                return <section className="mesa-lado" key={lado} aria-label={`Mano del ${nombre.toLowerCase()}`}>
                    <h3>{nombre}</h3><p className="mesa-stats">Vida {estado.vida} / {estado.vida_maxima} · {estado.arma_mostrada === false ? 'Sin arma' : `Munición ${estado.municion} / ${estado.capacidad} · ${estado.arma_nombre}`}</p>
                    {esperando && estado.dano_diferido > 0 &&
                        <p className="mesa-stats">Daño diferido al cierre de la mano · {estado.dano_diferido}</p>}
                    <Modificadores estado={estado}/>
                    {esperando && <><div className={`mesa-drop ${elegida?'mesa-preparada':''}`} data-drop-side={lado} role="group" aria-label={`Zona de juego del ${nombre.toLowerCase()}`}
                       >
                        {auto?<p>La jugada del rival se revela al resolver el turno.</p>:elegida?<div className="mesa-played"><Ficha carta={elegida}/></div>:<p>{elegidas[lado]===null?'Pasará este turno.':'Soltá una carta aquí.'}</p>}
                    </div>
                    <div className="mesa-hand" role="list" aria-label={`Cartas disponibles del ${nombre.toLowerCase()}`}>{estado.mano.map(carta=>{
                        const habilitada=permitido(lado,carta.instancia), marcada=elegidas[lado]===carta.instancia;
                        const inutilizable=esperando && !resultado.disponibles[lado].includes(carta.instancia);
                        return <div role="listitem" key={carta.instancia}>
                            <button type="button" className={`mesa-card${inutilizable?' mesa-card-roja':''}`} data-card={carta.instancia} data-side={lado} draggable={false} disabled={!habilitada} aria-pressed={marcada}
                                aria-label={`Jugar ${carta.nombre} · ${nombre}`} onClick={()=>{if(suprimirClick.current){suprimirClick.current=false;return;}elegir(lado,carta.instancia);}}
                                onDragStart={e=>e.preventDefault()}
                                onPointerDown={e=>{suprimirClick.current=false;if(habilitada&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);tactil.current={lado,carta,x:e.clientX,y:e.clientY,movido:false};}}}
                                onPointerMove={e=>{const origen=tactil.current;if(origen){origen.movido=origen.movido||Math.hypot(e.clientX-origen.x,e.clientY-origen.y)>6;if(origen.movido)setArrastre({carta:origen.carta,x:e.clientX,y:e.clientY});}}}
                                onPointerCancel={()=>{tactil.current=null;setArrastre(null);}}
                                onPointerUp={e => {
                                    const movimiento = tactil.current;
                                    tactil.current = null;
                                    setArrastre(null);
                                    if (!movimiento?.movido) return;
                                    suprimirClick.current = true;
                                    const destino = document.elementFromPoint(e.clientX, e.clientY);
                                    const mismaCarta = e.currentTarget.contains(destino);
                                    const zona = destino?.closest('[data-drop-side]');
                                    if (mismaCarta || zona?.dataset.dropSide === movimiento.lado) {
                                        elegir(movimiento.lado, movimiento.carta.instancia);
                                    }
                                }}>
                                <Ficha carta={carta} enBoton/>{marcada?<em>Preparada para jugar</em>:inutilizable?<em>Inutilizable este turno</em>:null}
                            </button>
                        </div>;
                    })}{!estado.mano.length&&<p className="ge-hint">Sin cartas en la mano.</p>}</div>
                    <button type="button" disabled={ocupado||auto} onClick={()=>setElegidas(prev=>({...prev,[lado]:null}))}>{`Pasar · ${nombre}`}</button></>}
                    <p className="ge-hint">Descarte: {estado.descarte.map(c=>c.nombre).join(', ')||'vacío'}</p>
                </section>;
            })}</div>
            {esperando && <button type="button" className="mesa-resolver" disabled={!listo||ocupado} onClick={resolver}>Resolver turno</button>}
            {esperando && !listo && !ocupado && <span className="ge-hint"> Elegí una carta o pasá con {elegidas.jugador === undefined && resultado.disponibles.jugador.length ? 'Jugador 1' : 'Jugador 2'}.</span>}
            {turnoSeleccionado && <section className="mesa-ultima" aria-label="Historial de cartas jugadas">
                <header className="mesa-historial-cabecera">
                    <h3>Cartas jugadas</h3>
                    <div className="mesa-historial-controles">
                        <label>Turno resuelto
                            <select aria-label="Turno resuelto" value={turnoVisible} onChange={e => setTurnoExplorado(e.target.value)}>
                                {[...turnosJugados].map(([id, paso]) => <option key={id} value={id}>
                                    {completa && `Mano ${paso.mano} · `}Turno {paso.turnoEnMano}
                                </option>)}
                            </select>
                        </label>
                        <a href="#sim-grafos" onClick={() => window.shooterSimulator.explorarTurno(turnoSeleccionado.mano, turnoSeleccionado.turno)}>Ver este turno en los grafos</a>
                    </div>
                </header>
                <p className="mesa-stats">Daño después de la mitigación. La vida compara el inicio y el cierre del turno.</p>
                <div className="mesa-historial-lados">{lados.map(([lado, nombre]) => <div className="mesa-historial-lado" key={lado}>
                    <h4>{nombre}</h4>
                    <div className="mesa-jugada-revelada">
                        {turnoSeleccionado[lado] ? <div className="mesa-played"><Ficha carta={turnoSeleccionado[lado]}/></div> : <p>Pasó.</p>}
                        {lado === 'enemigo' && <div className="mesa-motivo-rival">
                            <h5>¿Por qué eligió esa jugada?</h5>
                            {resultado.personalidad_enemigo && <p><strong>{resultado.personalidad_enemigo}</strong></p>}
                            <p>{turnoSeleccionado.motivoEnemigo ?? 'Este turno se guardó sin un motivo registrado.'}</p>
                            {turnoSeleccionado.rivalInterrumpido && turnoSeleccionado.enemigo &&
                                <p className="mesa-jugada-interrumpida">Carta revelada. El rival quedó fuera de combate antes de ejecutarla.</p>}
                        </div>}
                    </div>
                    {turnoSeleccionado.antesDelCierre?.[lado].dano_diferido > 0 &&
                        <p className="mesa-stats">Al cerrar la mano se aplicaron {turnoSeleccionado.antesDelCierre[lado].dano_diferido} de daño diferido.</p>}
                    <DetalleDisparos rafagas={turnoSeleccionado.rafagas.filter(rafaga => rafaga.actor === lado)}
                        dano={turnoSeleccionado.dano[lado]} inicial={turnoSeleccionado.inicial?.[lado]}
                        final={turnoSeleccionado.estado[lado]}/>
                </div>)}</div>
            </section>}
        </>}
        {arrastre&&<div className="mesa-drag" style={{left:arrastre.x+12,top:arrastre.y+12}} aria-hidden="true"><Ficha carta={arrastre.carta} enBoton/></div>}
    </section>;
}

export default function Simuladores() {
    const [modo, setModo] = useState('mano');
    useEffect(() => {
        const cambiar = evento => setModo(evento.detail);
        window.addEventListener('shooter-mode-change', cambiar);
        return () => window.removeEventListener('shooter-mode-change', cambiar);
    }, []);
    return <><Mesa completa={false} activa={modo==='mano'}/><Mesa completa activa={modo==='completo'}/></>;
}
