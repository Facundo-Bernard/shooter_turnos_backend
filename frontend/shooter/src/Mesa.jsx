import React, {useEffect, useId, useRef, useState} from 'react';
import {request} from './api';
import SelectorMano from './SelectorMano';
import './mesa.css';

const lados = [['jugador', 'Jugador 1'], ['enemigo', 'Jugador 2']];
const nombres = {esperando_mano: 'Elegí cinco cartas', esperando_jugadas: 'Esperando las jugadas del turno', mano_finalizada: 'Mano completada', victoria: 'Ganó el jugador 1', derrota: 'Ganó el jugador 2', empate: 'Empate', sin_jugadas: 'No quedan jugadas válidas'};
function Ficha({carta}) {
    return <><small>{carta.categoria}{carta.grupo_arma && <> · {carta.grupo_arma}</>}</small><strong>{carta.nombre}</strong><span>{carta.descripcion || 'Sin descripción.'}</span></>;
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
const duraciones = {mano: 'Esta mano', turno: 'Este turno', combate: 'Este combate', proximo_uso: 'Próximo uso'};

function IconoModificador({mod, estado, abierto, abrir, cerrar}) {
    const descripcionId = useId();
    const [icono, atributo] = atributos[mod.atributo] ?? ['dano', mod.atributo];
    const duracion = duraciones[mod.duracion] ?? mod.duracion.replaceAll('_', ' ');
    const arma = mod.arma === estado.arma_id ? estado.arma_nombre : mod.arma;
    const carta = estado.mano.find(c => c.instancia === mod.carta)?.nombre ?? mod.carta;

    return <li onMouseEnter={abrir} onMouseLeave={cerrar}>
        <button type="button" className="mesa-buff" aria-label={`${mod.nombre} · ${atributo}`}
            aria-describedby={descripcionId} onFocus={abrir} onBlur={cerrar}
            onClick={abrir} onKeyDown={evento => {
                if (evento.key === 'Escape') cerrar();
            }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"><path d={iconos[icono]}/></svg>
        </button>
        <div className="mesa-buff-info" id={descripcionId} role="tooltip" hidden={!abierto}>
            <strong>{mod.nombre}</strong>
            {mod.descripcion && <span>{mod.descripcion}</span>}
            <span>{atributo} {operaciones[mod.operacion]} {mod.valor} · {duracion}</span>
            {arma && <span>Arma: {arma}</span>}
            {carta && <span>Carta: {carta}</span>}
        </div>
    </li>;
}

function Modificadores({estado}) {
    const [abierto, setAbierto] = useState(null);
    const activos = estado.modificadores ?? [];
    if (!activos.length) return null;

    return <div className="mesa-buffs">
        <span>Buffos</span>
        <ul aria-label="Modificadores activos">{activos.map((mod, i) => {
            const clave = `${mod.nombre}-${mod.atributo}-${mod.arma}-${mod.carta}-${i}`;
            return <IconoModificador key={clave} mod={mod} estado={estado} abierto={abierto === clave}
                abrir={() => setAbierto(clave)} cerrar={() => setAbierto(actual => actual === clave ? null : actual)}/>;
        })}</ul>
    </div>;
}
function Mesa({completa, activa}) {
    const [base, setBase] = useState(null), [resultado, setResultado] = useState(null), [jugadas, setJugadas] = useState([]);
    const [elegidas, setElegidas] = useState({}), [automatico, setAutomatico] = useState(true), [ocupado,setOcupado] = useState(false);
    const [mensaje,setMensaje] = useState('Prepará las manos arriba o cargá el ejemplo. Después iniciá la mesa.');
    const [anteriores,setAnteriores] = useState(null), [arrastre,setArrastre] = useState(null);
    const [selecciones, setSelecciones] = useState([]);
    const [oferta, setOferta] = useState({jugador:[], enemigo:[]});
    const tactil = useRef(null), revision = useRef(0), suprimirClick = useRef(false);
    const ruta = completa ? '/simulador/combate' : '/simulador';
    useEffect(() => {
        const reset = evento => {
            if (evento.detail === 'mano' && completa) return;
            revision.current += 1;
            setResultado(null); setBase(null); setJugadas([]); setElegidas({}); setAnteriores(null); setArrastre(null); tactil.current=null;
            setSelecciones([]); setOferta({jugador:[], enemigo:[]});
            setMensaje(evento.detail === 'mano' ? 'Podés jugar la mano preparada en la mesa.' : 'La configuración cambió. Iniciá la mesa de nuevo para usarla.');
        };
        window.addEventListener('shooter-scenario-change', reset);
        return () => window.removeEventListener('shooter-scenario-change', reset);
    }, [completa]);
    useEffect(() => {
        if (activa && resultado) window.shooterSimulator.showResult(resultado);
    }, [activa, resultado]);
    const esperando = resultado?.resultado === 'esperando_jugadas';
    const repartiendo = resultado?.resultado === 'esperando_mano';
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
            const snapshot=JSON.parse(JSON.stringify({...config,decisiones:[],interactiva:true,jugadas:[]}));
            const data=await request(ruta,snapshot);
            if(version!==revision.current)return;
            setBase({...snapshot,firma_catalogo:data.firma_catalogo});setResultado(data);setJugadas([]);setElegidas({});setAnteriores(null);
            setSelecciones([]);setOferta({jugador:[], enemigo:[]});
            setMensaje(nombres[data.resultado]||data.resultado);
        } catch(e) {if(version===revision.current)setMensaje(e.message);}
        finally {window.shooterSimulator.tableBusy=false;setOcupado(false);}
    }
    async function resolver() {
        if(!esperando||ocupado)return;
        const version=revision.current;
        const jugada={jugador:resultado.final.jugador.mano.length?elegidas.jugador??null:null,
            enemigo:resultado.final.enemigo.mano.length?elegidas.enemigo??null:null,enemigo_automatico:automatico};
        const siguientes=[...jugadas,jugada];window.shooterSimulator.tableBusy=true;setOcupado(true);setMensaje('Resolviendo las dos jugadas…');
        try {
            const data=await request(ruta,{...base,jugadas:siguientes,...(completa?{selecciones_mano:selecciones}:{})});
            if(version!==revision.current)return;
            const revelaciones=new Set(base.grafo.nodos.filter(n=>(n.operacion||n.id)==='revelar').map(n=>n.id));
            const ultima=data.pasos.findLast(p=>p.grafo!=='mano'&&revelaciones.has(p.nodo));
            const cierre=ultima&&data.pasos.findLast(p=>p.grafo!=='mano'&&p.turno===ultima.turno);
            setAnteriores(ultima?{turno:ultima.turno, estado:cierre?.estado,
                jugador:ultima.estado.jugador.seleccionada,enemigo:ultima.estado.enemigo.seleccionada}:null);
            setResultado(data);setJugadas(siguientes);setElegidas({});setMensaje(nombres[data.resultado]||data.resultado);
            if(data.resultado==='esperando_mano')setOferta({jugador:[], enemigo:[]});
        } catch(e) {if(version===revision.current)setMensaje(e.message);}
        finally {window.shooterSimulator.tableBusy=false;setOcupado(false);}
    }
    async function confirmarMano(jugador) {
        if (!repartiendo || ocupado || (!automatico && oferta.enemigo.length !== 5)) return;
        const version = revision.current;
        const siguientes = [...selecciones, {jugador, enemigo: automatico ? null : oferta.enemigo}];
        window.shooterSimulator.tableBusy = true;
        setOcupado(true);
        setMensaje('Preparando la mano…');
        try {
            const data = await request(ruta, {...base, jugadas, selecciones_mano: siguientes});
            if (version !== revision.current) return;
            setSelecciones(siguientes);
            setOferta({jugador:[], enemigo:[]});
            setResultado(data);
            setMensaje(nombres[data.resultado] || data.resultado);
        } catch (error) {
            if (version === revision.current) setMensaje(error.message);
        } finally {
            window.shooterSimulator.tableBusy = false;
            setOcupado(false);
        }
    }
    const listo=esperando && lados.every(([lado])=>lado==='enemigo'&&automatico || !resultado.disponibles[lado].length || elegidas[lado]!==undefined);
    const titulo = completa ? 'Combate completo' : 'Mesa de una mano';
    return <section className="mesa" hidden={!activa} aria-label={titulo}>
        <div className="mesa-toolbar"><h2>{titulo}</h2><button type="button" className="sim-primary" onClick={iniciar} disabled={ocupado}>{resultado?(completa?'Reiniciar combate':'Reiniciar mesa'):(completa?'Iniciar combate':'Jugar una mano')}</button>
            <label><input type="checkbox" checked={automatico} disabled={ocupado} onChange={e=>{setAutomatico(e.target.checked);setElegidas(prev=>({...prev,enemigo:undefined}));}}/>Jugador 2 automático (al azar)</label>
            <a href="#sim-grafos" className="mesa-grafos-link">Ver grafos</a>
        </div>
        <p className="mesa-message" role="status" aria-live="polite">{mensaje}{resultado?.numero_mano?` · Mano ${resultado.numero_mano}`:''}{esperando?` · Turno ${resultado.turnos}`:''}</p>
        {esperando && <p className="ge-hint">{automatico?'Elegí tu carta. El rival juega al azar.':'Elegí una carta por jugador.'} Podés arrastrarla, hacer clic o usar el teclado.</p>}
        {repartiendo && <div className="mesa-reparto" key={resultado.numero_mano}>
            {resultado.mano_anterior_bloqueada && <p role="status">Ninguno tenía jugadas válidas. Se descartaron las manos y se repartieron otras cartas.</p>}
            {automatico && <p className="ge-hint">El jugador 2 arma su mano al azar.</p>}
            {!automatico && <SelectorMano titulo="Elegí la mano del jugador 2" cartas={resultado.ofertas.enemigo}
                elegidas={oferta.enemigo} onElegidas={enemigo=>setOferta(prev=>({...prev,enemigo}))} ocupado={ocupado}/>}
            <SelectorMano titulo="Elegí la mano del jugador 1" cartas={resultado.ofertas.jugador}
                elegidas={oferta.jugador} onElegidas={jugador=>setOferta(prev=>({...prev,jugador}))}
                ocupado={ocupado} onConfirmar={confirmarMano} confirmarDeshabilitado={!automatico&&oferta.enemigo.length!==5}/>
        </div>}
        {resultado && <>
            <div className="mesa-lados">{lados.map(([lado,nombre])=>{
                const estado=resultado.final[lado], auto=lado==='enemigo'&&automatico;
                const elegida=estado.mano.find(c=>c.instancia===elegidas[lado]);
                return <section className="mesa-lado" key={lado} aria-label={`Mano del ${nombre.toLowerCase()}`}>
                    <h3>{nombre}</h3><p className="mesa-stats">Vida {estado.vida} / {estado.vida_maxima} · Munición {estado.municion} / {estado.capacidad} · {estado.arma_nombre}</p>
                    <Modificadores estado={estado}/>
                    {!repartiendo && <><div className={`mesa-drop ${elegida?'mesa-preparada':''}`} data-drop-side={lado} role="group" aria-label={`Zona de juego del ${nombre.toLowerCase()}`}
                       >
                        {auto&&esperando?<p>El jugador 2 elegirá al azar al resolver el turno.</p>:elegida?<div className="mesa-played"><Ficha carta={elegida}/></div>:<p>{elegidas[lado]===null?'Pasará este turno.':esperando?'Soltá una carta aquí.':'La mano terminó.'}</p>}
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
                                onPointerUp={e=>{const movimiento=tactil.current;tactil.current=null;setArrastre(null);if(movimiento?.movido){suprimirClick.current=true;const destino=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop-side]');if(destino?.dataset.dropSide===movimiento.lado)elegir(movimiento.lado,movimiento.carta.instancia);}}}>
                                <Ficha carta={carta}/>{marcada?<em>Preparada para jugar</em>:inutilizable?<em>Inutilizable este turno</em>:null}
                            </button>
                        </div>;
                    })}{!estado.mano.length&&<p className="ge-hint">Sin cartas en la mano.</p>}</div>
                    <button type="button" disabled={!esperando||ocupado||auto} onClick={()=>setElegidas(prev=>({...prev,[lado]:null}))}>{`Pasar · ${nombre}`}</button></>}
                    <p className="ge-hint">Descarte: {estado.descarte.map(c=>c.nombre).join(', ')||'vacío'}</p>
                </section>;
            })}</div>
            {esperando && <button type="button" className="mesa-resolver" disabled={!listo||ocupado} onClick={resolver}>Resolver turno</button>}
            {anteriores&&<section className="mesa-ultima" aria-label="Últimas cartas jugadas"><h3>Turno {anteriores.turno} resuelto</h3><div>{lados.map(([lado,nombre])=><div key={lado}><h4>{nombre}</h4>{anteriores[lado]?<div className="mesa-played"><Ficha carta={anteriores[lado]}/></div>:<p>Pasó.</p>}{anteriores.estado&&<p className="mesa-stats">Vida {anteriores.estado[lado].vida} · Munición {anteriores.estado[lado].municion}</p>}</div>)}</div></section>}
        </>}
        {arrastre&&<div className="mesa-drag" style={{left:arrastre.x+12,top:arrastre.y+12}} aria-hidden="true"><Ficha carta={arrastre.carta}/></div>}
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
