import React from 'react';
import DescripcionGlosario from '../../../compartido/glosario/DescripcionGlosario';
import {CampoParametro, CampoSelector, EditorCondicion, tiposNumericos} from '../../../compartido/autoria/CamposShooter';
import {habilitado} from '../../../compartido/autoria/definicion';
import {accionInicial, completarParametros} from './edicionGrafo';

const lados = [['jugador', 'Jugador'], ['enemigo', 'Rival']];
export function Select({label, value, options, onChange}) {
    return <CampoSelector titulo={label} claseCampo="" aria-label={label} value={value} opciones={options} onChange={onChange}/>;
}
function AccionEditor({value, onChange, catalogo, variables}) {
    const definicion = catalogo.acciones.find(a => a.id === value.accion_id);
    const catalogoGrafo = {variables_numericas: variables.filter(v => tiposNumericos.includes(v.tipo) && !v.anulable).map(v => v.id)};
    function parametro(clave, valor) {
        onChange({...value, parametros: completarParametros(definicion, {...value.parametros, [clave]: valor})});
    }
    return <>
        <Select label="Acción" value={value.accion_id} options={catalogo.acciones.map(a => [a.id, a.etiqueta])} onChange={id => onChange(accionInicial(catalogo.acciones.find(a => a.id === id)))}/>
        <div className="ge-hint"><DescripcionGlosario texto={definicion?.descripcion}/></div>
        {definicion?.campos.filter(c => habilitado(c, value.parametros)).map(campo =>
            <CampoParametro key={campo.id} enGrafo campo={campo} catalogo={catalogoGrafo}
                valor={value.parametros[campo.id]} onChange={valor => parametro(campo.id, valor)}/>)}
        <Select label="Duración" value={value.duracion} options={catalogo.duraciones.map(x => [x,x])} onChange={duracion => onChange({...value, duracion, ...(duracion === 'n_turnos' ? {turnos:1} : {turnos:undefined})})}/>
        {value.duracion === 'n_turnos' && <label>Turnos<input className="form-control" type="number" min="1" value={value.turnos} onChange={e => onChange({...value,turnos:Number(e.target.value)})}/></label>}
    </>;
}

export default function InspectorNodo({
    node, grafo, operaciones, catalogos, busy, renombrar, actualizarNodo, cambiarOperacion,
    marcarInicio, conectar, quitar,
}) {
    const selected = node.id;
    return <fieldset className="ge-inspector border rounded-3 p-3" disabled={busy}><legend>Editar nodo · {node.id}</legend>
        <label>Identificador<input className="form-control" value={node.id} maxLength={160} onChange={e=>renombrar(e.target.value)}/></label>
        <label>Etiqueta<input className="form-control" value={node.etiqueta} maxLength={160} onChange={e=>actualizarNodo({etiqueta:e.target.value})}/></label>
        <Select label="Operación del nodo" value={node.operacion||node.id} options={operaciones.map(o=>[o.id,`${o.etiqueta} (${o.id})`])} onChange={cambiarOperacion}/>
        <label><input className="form-check-input" type="checkbox" checked={selected===grafo.inicio} onChange={marcarInicio}/>Nodo inicial</label>
        {['accion','condicion','evento'].includes(node.operacion) && catalogos && <>
            <Select label="Participante" value={node.parametros.actor} options={node.operacion==='evento'?[['ambos','Ambos'],...lados]:lados} onChange={actor=>actualizarNodo({parametros:{...node.parametros,actor}})}/>
            {node.operacion==='condicion' && <EditorCondicion enGrafo condicion={node.parametros.condicion}
                catalogo={{variables: catalogos.variables.filter(v => [...tiposNumericos, 'texto', 'enumeracion', 'booleano'].includes(v.tipo))}}
                onChange={condicion => actualizarNodo({parametros: {...node.parametros, condicion}})}/>}
            {node.operacion==='accion' && <AccionEditor value={node.parametros.accion} catalogo={catalogos} variables={catalogos.variables} onChange={accion=>actualizarNodo({parametros:{...node.parametros,accion}})}/>}
            {node.operacion==='evento' && <Select label="Momento del combate" value={node.parametros.momento} options={catalogos.momentos.map(m=>[m.id,m.etiqueta])} onChange={momento=>actualizarNodo({parametros:{...node.parametros,momento}})}/>}
        </>}
        <h3>Conexiones de salida</h3>
        {(operaciones.find(o=>o.id===(node.operacion||node.id))?.salidas||[]).map(rama=><Select key={rama||'siguiente'} label={rama||'Siguiente nodo'} value={grafo.aristas.find(a=>a.desde===selected && a.rama===rama)?.hasta||''} options={[["","Sin conectar"],...grafo.nodos.map(n=>[n.id,`${n.etiqueta} (${n.id})`])]} onChange={hasta => conectar(rama, hasta)}/>)}
        <div className="ge-coordinates"><label>Posición X<input className="form-control" type="number" min="0" value={node.x??''} placeholder="Automática" onChange={e=>actualizarNodo({x:e.target.value===''?undefined:Number(e.target.value)})}/></label><label>Posición Y<input className="form-control" type="number" min="0" value={node.y??''} placeholder="Automática" onChange={e=>actualizarNodo({y:e.target.value===''?undefined:Number(e.target.value)})}/></label></div>
        <button className="btn btn-secondary" type="button" onClick={quitar} disabled={selected===grafo.inicio||grafo.nodos.length===1}>Eliminar nodo</button>
        <p className="ge-hint">Al eliminar un nodo se quitan sus conexiones. Reconectá las salidas antes de guardar.</p>
    </fieldset>;
}
