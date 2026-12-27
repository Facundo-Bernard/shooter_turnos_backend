import React, {useEffect, useId, useRef, useState} from 'react';
import {request} from './api';
import DiagramaNodos from './DiagramaNodos';
import './mesa.css';

const lados = [['jugador', 'Jugador 1'], ['enemigo', 'Jugador 2']];
const nombres = {esperando_jugadas: 'Esperando las jugadas del turno', mano_finalizada: 'Mano completada', victoria: 'Ganó el jugador 1', derrota: 'Ganó el jugador 2', empate: 'Empate', sin_jugadas: 'No quedan jugadas válidas'};
function Ficha({carta}) {
    return <><small>{carta.categoria}</small><strong>{carta.nombre}</strong><span>{carta.descripcion || 'Sin descripción.'}</span></>;
}
const atributos = {
    base: ['✦', 'Daño base'], final: ['✦', 'Daño final'], recibido: ['◈', 'Daño recibido'],
    resistencia: ['◈', 'Resistencia'], mitigacion: ['◈', 'Mitigación'], precision: ['◎', 'Precisión'],
    penetracion: ['◎', 'Penetración'], capacidad: ['▥', 'Capacidad'], costo: ['▥', 'Costo por disparo'], disparos: ['▥', 'Disparos'],
};
const operaciones = {multiplicar: '×', sumar: '+', restar: '−', fijar: '='};
const duraciones = {mano: 'Esta mano', turno: 'Este turno', combate: 'Este combate', proximo_uso: 'Próximo uso'};

function IconoModificador({mod, estado, abierto, abrir, cerrar}) {
    const descripcionId = useId();
    const [icono, atributo] = atributos[mod.atributo] ?? ['◆', mod.atributo];
    const duracion = duraciones[mod.duracion] ?? mod.duracion.replaceAll('_', ' ');
    const arma = mod.arma === estado.arma_id ? estado.arma_nombre : mod.arma;
    const carta = estado.mano.find(c => c.instancia === mod.carta)?.nombre ?? mod.carta;

    return <li onMouseEnter={abrir} onMouseLeave={cerrar}>
        <button type="button" className="mesa-buff" aria-label={`${mod.nombre} · ${atributo}`}
            aria-describedby={descripcionId} onFocus={abrir} onBlur={cerrar}
            onClick={abrir} onKeyDown={evento => {
                if (evento.key === 'Escape') cerrar();
            }}>
            <span aria-hidden="true">{icono}</span>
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
function RecorridoMano() {
    const [grafo, setGrafo] = useState(null);
    const [mensaje, setMensaje] = useState('');
    const [seleccionado, setSeleccionado] = useState(null);

    async function cargar(evento) {
        if (!evento.currentTarget.open || grafo) return;
        setMensaje('Cargando grafo…');
        try {
            setGrafo(await request('/simulador/grafo-mano'));
        } catch (error) {
            setMensaje(error.message);
        }
    }

    return <details onToggle={cargar}>
        <summary>Grafo de la mano</summary>
        {grafo ? <DiagramaNodos grafo={grafo} seleccionado={seleccionado} onSeleccionar={setSeleccionado}
            visitados={new Set()} etiqueta="Diagrama del ciclo de mano"/> : <p role="status">{mensaje}</p>}
    </details>;
}
export default function Mesa() {
    const [base, setBase] = useState(null), [resultado, setResultado] = useState(null), [jugadas, setJugadas] = useState([]);
    const [elegidas, setElegidas] = useState({}), [automatico, setAutomatico] = useState(true), [ocupado,setOcupado] = useState(false);
    const [mensaje,setMensaje] = useState('Prepará las manos arriba o cargá el ejemplo. Después iniciá la mesa.');
    const [anteriores,setAnteriores] = useState(null), [arrastre,setArrastre] = useState(null);
    const tactil = useRef(null), revision = useRef(0), suprimirClick = useRef(false);
    useEffect(() => {
        const reset = () => {
            revision.current += 1;
            setResultado(null); setBase(null); setJugadas([]); setElegidas({}); setAnteriores(null); setArrastre(null); tactil.current=null;
            setMensaje('La configuración cambió. Iniciá la mesa de nuevo para usarla.');
        };
        window.addEventListener('shooter-scenario-change', reset);
        return () => window.removeEventListener('shooter-scenario-change', reset);
    }, []);
    const esperando = resultado?.resultado === 'esperando_jugadas';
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
            const config=window.shooterSimulator.configuration();
            const snapshot=JSON.parse(JSON.stringify({...config,decisiones:[],interactiva:true,jugadas:[]}));
            const data=await request('/simulador',snapshot);
            if(version!==revision.current)return;
            setBase({...snapshot,firma_catalogo:data.firma_catalogo});setResultado(data);setJugadas([]);setElegidas({});setAnteriores(null);
            setMensaje(nombres[data.resultado]||data.resultado);
            window.shooterSimulator.showResult(data);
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
            const data=await request('/simulador',{...base,jugadas:siguientes});
            if(version!==revision.current)return;
            const revelaciones=new Set(base.grafo.nodos.filter(n=>(n.operacion||n.id)==='revelar').map(n=>n.id));
            const ultima=[...data.pasos].reverse().find(p=>revelaciones.has(p.nodo));
            setAnteriores(ultima?{turno:ultima.turno,jugador:ultima.estado.jugador.seleccionada,enemigo:ultima.estado.enemigo.seleccionada}:null);
            setResultado(data);setJugadas(siguientes);setElegidas({});setMensaje(nombres[data.resultado]||data.resultado);
            window.shooterSimulator.showResult(data);
        } catch(e) {if(version===revision.current)setMensaje(e.message);}
        finally {window.shooterSimulator.tableBusy=false;setOcupado(false);}
    }
    const listo=esperando && lados.every(([lado])=>lado==='enemigo'&&automatico || !resultado.final[lado].mano.length || elegidas[lado]!==undefined);
    return <section className="mesa" aria-label="Mesa de una mano">
        <div className="mesa-toolbar"><h2>Mesa de una mano</h2><button type="button" onClick={iniciar} disabled={ocupado}>{resultado?'Reiniciar mesa':'Iniciar mesa'}</button>
            <label><input type="checkbox" checked={automatico} disabled={ocupado} onChange={e=>{setAutomatico(e.target.checked);setElegidas(prev=>({...prev,enemigo:undefined}));}}/>Jugador 2 automático (al azar)</label>
        </div>
        <p className="mesa-message" role="status" aria-live="polite">{mensaje}{esperando?` · Turno ${resultado.turnos}`:''}</p>
        <p className="ge-hint">Arrastrá una carta de cada mano a su zona. También podés seleccionarla con un clic o con el teclado. Las dos cartas se revelan y resuelven juntas.</p>
        {resultado && <>
            <div className="mesa-lados">{lados.map(([lado,nombre])=>{
                const estado=resultado.final[lado], auto=lado==='enemigo'&&automatico;
                const elegida=estado.mano.find(c=>c.instancia===elegidas[lado]);
                return <section className="mesa-lado" key={lado} aria-label={`Mano del ${nombre.toLowerCase()}`}>
                    <h3>{nombre}</h3><p className="mesa-stats">Vida {estado.vida} / {estado.vida_maxima} · Munición {estado.municion} / {estado.capacidad} · {estado.arma_nombre}</p>
                    <Modificadores estado={estado}/>
                    <div className={`mesa-drop ${elegida?'mesa-preparada':''}`} data-drop-side={lado} role="group" aria-label={`Zona de juego del ${nombre.toLowerCase()}`}
                       >
                        {auto&&esperando?<p>El jugador 2 elegirá al azar al resolver el turno.</p>:elegida?<div className="mesa-played"><Ficha carta={elegida}/></div>:<p>{elegidas[lado]===null?'Pasará este turno.':esperando?'Soltá una carta aquí.':'La mano terminó.'}</p>}
                    </div>
                    <div className="mesa-hand" role="list" aria-label={`Cartas disponibles del ${nombre.toLowerCase()}`}>{estado.mano.map(carta=>{
                        const habilitada=permitido(lado,carta.instancia), marcada=elegidas[lado]===carta.instancia;
                        return <div role="listitem" key={carta.instancia}>
                            <button type="button" className="mesa-card" data-card={carta.instancia} data-side={lado} draggable={false} disabled={!habilitada} aria-pressed={marcada}
                                aria-label={`Jugar ${carta.nombre} · ${nombre}`} onClick={()=>{if(suprimirClick.current){suprimirClick.current=false;return;}elegir(lado,carta.instancia);}}
                                onDragStart={e=>e.preventDefault()}
                                onPointerDown={e=>{suprimirClick.current=false;if(habilitada&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);tactil.current={lado,carta,x:e.clientX,y:e.clientY,movido:false};}}}
                                onPointerMove={e=>{const origen=tactil.current;if(origen){origen.movido=origen.movido||Math.hypot(e.clientX-origen.x,e.clientY-origen.y)>6;if(origen.movido)setArrastre({carta:origen.carta,x:e.clientX,y:e.clientY});}}}
                                onPointerCancel={()=>{tactil.current=null;setArrastre(null);}}
                                onPointerUp={e=>{const movimiento=tactil.current;tactil.current=null;setArrastre(null);if(movimiento?.movido){suprimirClick.current=true;const destino=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop-side]');if(destino?.dataset.dropSide===movimiento.lado)elegir(movimiento.lado,movimiento.carta.instancia);}}}>
                                <Ficha carta={carta}/>{marcada?<em>Preparada para jugar</em>:!auto&&esperando&&!habilitada?<em>No cumple los requisitos</em>:null}
                            </button>
                        </div>;
                    })}{!estado.mano.length&&<p className="ge-hint">Sin cartas en la mano.</p>}</div>
                    <button type="button" disabled={!esperando||ocupado||auto} onClick={()=>setElegidas(prev=>({...prev,[lado]:null}))}>{`Pasar · ${nombre}`}</button>
                    <p className="ge-hint">Descarte: {estado.descarte.map(c=>c.nombre).join(', ')||'vacío'}</p>
                </section>;
            })}</div>
            <button type="button" className="mesa-resolver" disabled={!listo||ocupado} onClick={resolver}>Resolver turno</button>
            {anteriores&&<section className="mesa-ultima" aria-label="Últimas cartas jugadas"><h3>Turno {anteriores.turno}: cartas jugadas</h3><div>{lados.map(([lado,nombre])=><div key={lado}><h4>{nombre}</h4>{anteriores[lado]?<div className="mesa-played"><Ficha carta={anteriores[lado]}/></div>:<p>Pasó.</p>}</div>)}</div></section>}
        </>}
        {arrastre&&<div className="mesa-drag" style={{left:arrastre.x+12,top:arrastre.y+12}} aria-hidden="true"><Ficha carta={arrastre.carta}/></div>}
        <RecorridoMano/>
    </section>;
}
