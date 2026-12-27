import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import DiagramaNodos from './DiagramaNodos';
import './style.css';

const clone = value => JSON.parse(JSON.stringify(value));
import {request} from './api';
import Mesa from './Mesa';
import {cargarPaginas, prepararCatalogo} from './catalogo';
window.shooterCatalog = {cargarPaginas, prepararCatalogo};
const lados = [['jugador', 'Jugador'], ['enemigo', 'Rival']];
function Select({label, value, options, onChange}) {
    return <label>{label}<select aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value)}>{options.map(([id, nombre]) => <option value={id} key={id}>{nombre}</option>)}</select></label>;
}
function CondicionEditor({value, onChange, variables}) {
    const variable = variables.find(v => v.id === value.variable);
    const numeric = ['numero', 'entero', 'decimal'].includes(variable?.tipo);
    function cambiarVariable(id) {
        const v = variables.find(item => item.id === id);
        onChange({variable: id, comparador: 'igual', valor: ['numero', 'entero', 'decimal'].includes(v.tipo) ? 0 : v.tipo === 'booleano' ? true : ''});
    }
    return <>
        <Select label="Variable" value={value.variable} options={variables.map(v => [v.id, v.etiqueta + ' · ' + v.id])} onChange={cambiarVariable}/>
        <Select label="Comparación" value={value.comparador} options={(numeric ? ['igual', 'distinto', 'mayor', 'mayor_o_igual', 'menor', 'menor_o_igual'] : ['igual', 'distinto']).map(x => [x, x.replaceAll('_', ' ')])} onChange={comparador => onChange({...value, comparador})}/>
        {variable?.tipo === 'booleano' ? <Select label="Valor" value={String(value.valor)} options={[[true, 'Verdadero'], [false, 'Falso']]} onChange={v => onChange({...value, valor: v === 'true'})}/>
            : <label>Valor<input type={numeric ? 'number' : 'text'} step="any" value={value.valor} onChange={e => onChange({...value, valor: numeric ? Number(e.target.value) : e.target.value})}/></label>}
    </>;
}
function habilitado(campo, p) {
    return !campo.depende_de?.length || campo.depende_de.some(regla => Object.entries(regla).every(([key, values]) => (Array.isArray(values) ? values : [values]).includes(p[key])));
}
function defaults(accion) {
    const p = {};
    for (const c of accion.campos) if (habilitado(c, p) && c.requerido) p[c.id] = c.tipo === 'valor' ? {tipo: 'fijo', valor: 1} : c.tipo === 'booleano' ? false : c.tipo === 'entero' ? 1 : c.opciones?.[0] || '';
    return {accion_id: accion.id, disparador: 'AL_EJECUTAR_CARTA', duracion: 'instantanea', recurrente: false, parametros: p};
}
function AccionEditor({value, onChange, catalogo, variables}) {
    const definicion = catalogo.acciones.find(a => a.id === value.accion_id);
    function parametro(key, val) {
        const p = {...value.parametros, [key]: val};
        for (const c of definicion.campos) {
            if (!habilitado(c, p)) delete p[c.id];
            else if (!(c.id in p) && (c.requerido || c.requerido_en?.some(regla => Object.entries(regla).every(([k, v]) => (Array.isArray(v) ? v : [v]).includes(p[k]))))) p[c.id] = c.tipo === 'valor' ? {tipo: 'fijo', valor: 1} : c.tipo === 'booleano' ? false : c.tipo === 'entero' ? 1 : c.opciones?.[0] || '';
        }
        onChange({...value, parametros: p});
    }
    return <>
        <Select label="Acción" value={value.accion_id} options={catalogo.acciones.map(a => [a.id, a.etiqueta])} onChange={id => onChange(defaults(catalogo.acciones.find(a => a.id === id)))}/>
        <p className="ge-hint">{definicion?.descripcion}</p>
        {definicion?.campos.filter(c => habilitado(c, value.parametros)).map(c => {
            const v = value.parametros[c.id];
            if (c.tipo === 'seleccion') return <Select key={c.id} label={c.etiqueta} value={v} options={c.opciones.map(x => [x, x])} onChange={v => parametro(c.id, v)}/>;
            if (c.tipo === 'booleano') return <label key={c.id}><input type="checkbox" checked={v || false} onChange={e => parametro(c.id, e.target.checked)}/>{c.etiqueta}</label>;
            if (c.tipo === 'valor') return <fieldset key={c.id}><legend>{c.etiqueta}</legend>
                <Select label="Origen del valor" value={v?.tipo || 'fijo'} options={[["fijo", "Número fijo"], ["variable", "Variable del combate"]]} onChange={tipo => parametro(c.id, tipo === 'fijo' ? {tipo, valor: 1} : {tipo, variable: variables.find(x => ['numero','entero','decimal'].includes(x.tipo) && !x.anulable)?.id, factor: 1})}/>
                {v?.tipo === 'variable' ? <><Select label="Variable numérica" value={v.variable} options={variables.filter(x => ['numero','entero','decimal'].includes(x.tipo) && !x.anulable).map(x => [x.id,x.id])} onChange={variable => parametro(c.id, {...v, variable})}/><label>Factor<input type="number" step="any" value={v.factor} onChange={e => parametro(c.id,{...v,factor:Number(e.target.value)})}/></label></> : <label>Número<input type="number" step="any" value={v?.valor ?? 1} onChange={e => parametro(c.id, {tipo:'fijo',valor:Number(e.target.value)})}/></label>}
            </fieldset>;
            return <label key={c.id}>{c.etiqueta}<input type={c.tipo === 'entero' ? 'number' : 'text'} value={v ?? ''} onChange={e => parametro(c.id, c.tipo === 'entero' ? Number(e.target.value) : e.target.value)}/></label>;
        })}
        <Select label="Duración" value={value.duracion} options={catalogo.duraciones.map(x => [x,x])} onChange={duracion => onChange({...value, duracion, ...(duracion === 'n_turnos' ? {turnos:1} : {turnos:undefined})})}/>
        {value.duracion === 'n_turnos' && <label>Turnos<input type="number" min="1" value={value.turnos} onChange={e => onChange({...value,turnos:Number(e.target.value)})}/></label>}
    </>;
}
const bridge = {};
window.shooterGraphEditor = bridge;
function Editor() {
    const [grafo, setGrafo] = useState(null), ref = useRef(null);
    const [catalogos, setCatalogos] = useState(null), [operaciones, setOperaciones] = useState([]);
    const [selected, setSelected] = useState(''), [nuevoTipo, setNuevoTipo] = useState('paso');
    const [nombre, setNombre] = useState('Grafo del shooter'), [guardados, setGuardados] = useState([]), [elegido, setElegido] = useState('');
    const [documento, setDocumento] = useState(null), [status, setStatus] = useState('Cargando operaciones…'), [busy,setBusy] = useState(false), [dirty,setDirty] = useState(false);
    const [playback, setPlayback] = useState({pasos:[], current:-1}), [zoom,setZoom] = useState(1);
    const historia = useRef([]), futuro = useRef([]);
    function aplicar(next, edit = true) {
        if (edit && ref.current) {historia.current.push(clone(ref.current)); historia.current = historia.current.slice(-40); futuro.current = [];}
        ref.current = next; setGrafo(next);
        if (edit) {setDirty(true); setStatus('Cambios sin guardar. Validá el grafo antes de simular.'); window.dispatchEvent(new CustomEvent('shooter-graph-change', {detail: next}));}
    }
    useEffect(() => {
        bridge.setGraph = data => {ref.current = clone(data); setGrafo(ref.current); setSelected(data.inicio);};
        bridge.getGraph = () => ref.current;
        bridge.showStep = data => setPlayback(data);
        bridge.centerCurrentNode = id => centrarNodo('shooter-graph-editor', id);
        window.dispatchEvent(new CustomEvent('shooter-editor-ready'));
        Promise.all([request('/simulador/operaciones'),request('/catalogo'),request('/variables'),request('/momentos'),request('/simulador/grafos')])
            .then(([ops,c,v,m,g]) => {setOperaciones(ops);setCatalogos({...c, variables:v.definiciones, momentos:m.definiciones});setGuardados(g);setStatus('Elegí un nodo del diagrama o creá uno nuevo.');})
            .catch(e=>setStatus(e.message));
        return () => {delete bridge.setGraph;};
    }, []);
    useEffect(() => {
        const canvas = document.querySelector('.ge-canvas');
        const card = [...document.querySelectorAll('[data-node]')].find(n => n.dataset.node === selected);
        if (canvas && card) canvas.scrollTo({left: Math.max(0, card.offsetLeft - canvas.clientWidth / 2 + 120), top: Math.max(0, card.offsetTop - canvas.clientHeight / 2 + 55)});
    }, [selected]);
    function actualizarNodo(cambio) {
        aplicar({...grafo, nodos:grafo.nodos.map(n=>n.id===selected?{...n,...cambio}:n)});
    }
    function parametros(op) {
        if(op==='condicion') return {actor:'jugador',condicion:{variable:'propio.vida_actual',comparador:'mayor',valor:0}};
        if(op==='accion') return {actor:'jugador',accion:defaults(catalogos.acciones.find(a=>a.id==='AFECTAR_VIDA'))};
        if(op==='evento') return {actor:'ambos',momento:'AL_FINALIZAR_TURNO'};
        return {};
    }
    function cambiarOperacion(id) {
        const op=operaciones.find(o=>o.id===id);
        aplicar({...grafo,nodos:grafo.nodos.map(n=>n.id===selected?{...n,operacion:id,tipo:op.tipo,parametros:parametros(id)}:n), aristas:grafo.aristas.filter(a=>a.desde!==selected).concat(op.salidas.map(rama=>({desde:selected,hasta:grafo.nodos.find(n=>n.tipo==='fin')?.id||grafo.inicio,rama})))});
    }
    function agregar() {
        const op=operaciones.find(o=>o.id===nuevoTipo); if(!op)return;
        let i=1;while(grafo.nodos.some(n=>n.id===`nodo_${i}`))i++;
        const id=`nodo_${i}`, nodo={id,operacion:op.id,tipo:op.tipo,etiqueta:op.etiqueta,parametros:parametros(op.id)};
        aplicar({...grafo,nodos:[...grafo.nodos,nodo],aristas:[...grafo.aristas,...op.salidas.map(rama=>({desde:id,hasta:grafo.nodos.find(n=>n.tipo==='fin')?.id||grafo.inicio,rama}))]});setSelected(id);
    }
    function renombrar(id) {
        if (!id.trim() || grafo.nodos.some(n=>n.id===id && n.id!==selected)) {setStatus('Usá un identificador único y no vacío.');return;}
        aplicar({...grafo,inicio:grafo.inicio===selected?id:grafo.inicio,nodos:grafo.nodos.map(n=>n.id===selected?{...n,id}:n),aristas:grafo.aristas.map(a=>({...a,desde:a.desde===selected?id:a.desde,hasta:a.hasta===selected?id:a.hasta}))});setSelected(id);
    }
    function nuevoGrafo() {
        if(dirty && !window.confirm('¿Descartar los cambios sin guardar para crear otro grafo?'))return;
        aplicar({inicio:'inicio',nodos:[{id:'inicio',operacion:'paso',tipo:'proceso',etiqueta:'Inicio',parametros:{}},{id:'fin',operacion:'mano_finalizada',tipo:'fin',etiqueta:'Fin de la mano',parametros:{}}],aristas:[{desde:'inicio',hasta:'fin',rama:null}]});setSelected('inicio');setNombre('Nuevo grafo');setDocumento(null);setElegido('');
    }
    function quitar() {
        if(grafo.nodos.length===1 || selected===grafo.inicio)return;
        aplicar({...grafo,nodos:grafo.nodos.filter(n=>n.id!==selected),aristas:grafo.aristas.filter(a=>a.desde!==selected && a.hasta!==selected)});setSelected(grafo.inicio);
    }
    async function operacionTrabajo(task) {if(busy)return;bridge.pending=true;setBusy(true);try{await task();}catch(e){setStatus(e.message);}finally{bridge.pending=false;setBusy(false);}}
    function validar() {return operacionTrabajo(async()=>{await request('/simulador/validar',{grafo:ref.current});setStatus('Estructura válida. La simulación comprobará la preparación de las operaciones.');});}
    function guardar() {return operacionTrabajo(async()=>{
        const data=await request('/simulador/grafos'+(documento?'/'+documento.id:''),{nombre,grafo:ref.current,...(documento?{version:documento.version}:{})},documento?'PUT':'POST');
        setDocumento(data);setElegido(data.id);setGuardados(await request('/simulador/grafos'));setDirty(false);setStatus(`Guardado: ${data.nombre} · versión ${data.version}`);
    });}
    function cargar() {if(dirty && !window.confirm('¿Descartar los cambios sin guardar y cargar el grafo?'))return;return operacionTrabajo(async()=>{
        const lista=await request('/simulador/grafos');setGuardados(lista);const d=lista.find(g=>g.id===elegido);if(!d)throw Error('Elegí un grafo guardado.');
        aplicar(clone(d.grafo));setSelected(d.grafo.inicio);setDocumento(d);setNombre(d.nombre);setDirty(false);historia.current=[];futuro.current=[];setStatus('Grafo cargado.');
    });}
    function deshacer(redo=false) {
        const origen=redo?futuro:historia,destino=redo?historia:futuro;if(!origen.current.length)return;
        destino.current.push(clone(ref.current));const next=origen.current.pop();aplicar(next,false);setDirty(true);window.dispatchEvent(new CustomEvent('shooter-graph-change',{detail:next}));
    }
    const node=grafo?.nodos.find(n=>n.id===selected), step=playback.pasos[playback.current];
    const visitados = new Set(playback.pasos.slice(0,playback.current+1).map(p=>p.nodo));
    if(!grafo)return <p role="status">Cargando grafo…</p>;
    return <section className="ge-editor" aria-label="Editor de nodos del shooter">
        <p className="ge-hint">Seleccioná nodos para editar sus operaciones y conexiones.</p>
        <div className="ge-toolbar"><label>Nombre del grafo<input value={nombre} onChange={e=>{setNombre(e.target.value);setDirty(true);}} maxLength={160}/></label>
            <button type="button" onClick={nuevoGrafo} disabled={busy}>Nuevo grafo</button>
            <button type="button" onClick={guardar} disabled={busy||!nombre.trim()||!catalogos}>{documento?'Guardar cambios':'Guardar grafo'}</button>
            <button type="button" onClick={()=>{setDocumento(null);setElegido('');setNombre(nombre+' · copia');setDirty(true);setStatus('Copia independiente. Guardala con un nombre.');}}>Crear copia</button>
            <button type="button" disabled={busy} onClick={validar}>Validar grafo</button>
        </div>
        <div className="ge-toolbar"><Select label="Grafos guardados" value={elegido} options={[["","Elegí un grafo"],...guardados.map(g=>[g.id,`${g.nombre} · v${g.version}`])]} onChange={setElegido}/><button type="button" onClick={cargar} disabled={busy||!elegido}>Cargar grafo</button>
            <button type="button" disabled={busy} onClick={()=>{if(dirty && !window.confirm('¿Descartar los cambios sin guardar y restaurar el grafo base?'))return;return operacionTrabajo(async()=>{aplicar(await request('/simulador/grafo'));setSelected('iniciar_mano');setDocumento(null);setElegido('');setNombre('Grafo del shooter');});}}>Restaurar grafo base</button>
            <button type="button" onClick={()=>deshacer()} disabled={!historia.current.length}>Deshacer</button><button type="button" onClick={()=>deshacer(true)} disabled={!futuro.current.length}>Rehacer</button>
        </div>
        <p role="status" className="ge-status">{status}{dirty?' · Sin guardar':''}</p>
        <div className="ge-toolbar"><Select label="Nuevo nodo" value={nuevoTipo} options={operaciones.map(o=>[o.id,`${o.etiqueta} (${o.id})`])} onChange={setNuevoTipo}/><button type="button" onClick={agregar} disabled={!catalogos}>Agregar nodo</button><label>Zoom<input type="range" min=".4" max="1.4" step=".1" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label></div>
        <div className="ge-layout"><div className="ge-diagram" style={{'--ge-zoom':zoom}}><DiagramaNodos grafo={grafo} seleccionado={selected} onSeleccionar={setSelected} activo={step?.nodo} visitados={visitados}/></div>
            {node && <fieldset className="ge-inspector" disabled={busy}><legend>Editar nodo · {node.id}</legend>
                <label>Identificador<input value={node.id} maxLength={160} onChange={e=>renombrar(e.target.value)}/></label>
                <label>Etiqueta<input value={node.etiqueta} maxLength={160} onChange={e=>actualizarNodo({etiqueta:e.target.value})}/></label>
                <Select label="Operación del nodo" value={node.operacion||node.id} options={operaciones.map(o=>[o.id,`${o.etiqueta} (${o.id})`])} onChange={cambiarOperacion}/>
                <label><input type="checkbox" checked={selected===grafo.inicio} onChange={()=>aplicar({...grafo,inicio:selected})}/>Nodo inicial</label>
                {['accion','condicion','evento'].includes(node.operacion) && catalogos && <>
                    <Select label="Participante" value={node.parametros.actor} options={node.operacion==='evento'?[['ambos','Ambos'],...lados]:lados} onChange={actor=>actualizarNodo({parametros:{...node.parametros,actor}})}/>
                    {node.operacion==='condicion' && <CondicionEditor value={node.parametros.condicion} variables={catalogos.variables.filter(v=>['numero','entero','decimal','texto','enumeracion','booleano'].includes(v.tipo))} onChange={condicion=>actualizarNodo({parametros:{...node.parametros,condicion}})}/>}
                    {node.operacion==='accion' && <AccionEditor value={node.parametros.accion} catalogo={catalogos} variables={catalogos.variables} onChange={accion=>actualizarNodo({parametros:{...node.parametros,accion}})}/>}
                    {node.operacion==='evento' && <Select label="Momento del combate" value={node.parametros.momento} options={catalogos.momentos.map(m=>[m.id,m.etiqueta])} onChange={momento=>actualizarNodo({parametros:{...node.parametros,momento}})}/>}
                </>}
                <h3>Conexiones de salida</h3>
                {(operaciones.find(o=>o.id===(node.operacion||node.id))?.salidas||[]).map(rama=><Select key={rama||'siguiente'} label={rama||'Siguiente nodo'} value={grafo.aristas.find(a=>a.desde===selected && a.rama===rama)?.hasta||''} options={[["","Sin conectar"],...grafo.nodos.map(n=>[n.id,`${n.etiqueta} (${n.id})`])]} onChange={hasta=>aplicar({...grafo,aristas:grafo.aristas.filter(a=>!(a.desde===selected && a.rama===rama)).concat(hasta?[{desde:selected,hasta,rama}]:[])})}/>)}
                <div className="ge-coordinates"><label>Posición X<input type="number" min="0" value={node.x??''} placeholder="Automática" onChange={e=>actualizarNodo({x:e.target.value===''?undefined:Number(e.target.value)})}/></label><label>Posición Y<input type="number" min="0" value={node.y??''} placeholder="Automática" onChange={e=>actualizarNodo({y:e.target.value===''?undefined:Number(e.target.value)})}/></label></div>
                <button type="button" onClick={quitar} disabled={selected===grafo.inicio||grafo.nodos.length===1}>Eliminar nodo</button>
                <p className="ge-hint">Al eliminar un nodo se quitan sus conexiones. Reconectá las salidas antes de guardar.</p>
            </fieldset>}
        </div>
    </section>;
}
function centrarNodo(contenedor, id) {
    [...document.getElementById(contenedor).querySelectorAll('[data-node]')].find(nodo => nodo.dataset.node === id)
        ?.scrollIntoView({block:'nearest',inline:'center'});
}

function GrafoMano() {
    const [grafo, setGrafo] = useState(null);
    const [mensaje, setMensaje] = useState('Cargando grafo…');
    const [seleccionado, setSeleccionado] = useState(null);
    const [recorrido, setRecorrido] = useState({pasos:[], current:-1});

    function cargar() {
        setMensaje('Cargando grafo…');
        request('/simulador/grafo-mano').then(data => {
            window.shooterHandGraph.grafo = data;
            setGrafo(data);
        }).catch(error => setMensaje(error.message));
    }

    useEffect(() => {
        window.shooterHandGraph = {showStep: setRecorrido, centerCurrentNode: id => centrarNodo('shooter-graph-hand', id)};
        cargar();
    }, []);

    return <div className="ge-editor">
        {grafo ? <DiagramaNodos grafo={grafo} seleccionado={seleccionado} onSeleccionar={setSeleccionado}
            activo={recorrido.pasos[recorrido.current]?.nodo}
            visitados={new Set(recorrido.pasos.slice(0, recorrido.current + 1).map(paso => paso.nodo))}
            etiqueta="Diagrama del ciclo de mano"/> : <p role="status">{mensaje}{mensaje !== 'Cargando grafo…' && <button type="button" onClick={cargar}>Reintentar</button>}</p>}
    </div>;
}

createRoot(document.getElementById('shooter-graph-editor')).render(<Editor/>);
createRoot(document.getElementById('shooter-graph-hand')).render(<GrafoMano/>);

createRoot(document.getElementById('shooter-table')).render(<Mesa/>);
