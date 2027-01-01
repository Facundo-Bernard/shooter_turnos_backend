import React, {useEffect, useState} from 'react';
import DiagramaNodos from '../../../compartido/grafos/DiagramaNodos';
import {Boton, EstadoVista} from '../../../compartido/ui/Panel';
import InspectorNodo, {Select} from './InspectorNodo';
import {useEditorGrafo} from './useEditorGrafo';
import {request} from '../../../compartido/datos/api';

const estiloBarra = 'ge-toolbar d-flex flex-wrap align-items-end gap-2 my-3';

function AccionesDocumento({nombre, elegido, documento, guardados, catalogos, ocupado, puedeDeshacer, puedeRehacer, acciones}) {
    const guardadosOpciones = guardados.map(({id, nombre, version}) => [id, `${nombre} · v${version}`]);
    return <>
        <div className={estiloBarra}>
            <label>Nombre del grafo<input className="form-control" value={nombre}
                onChange={e => acciones.renombrarGrafo(e.target.value)} disabled={ocupado} maxLength={160}/></label>
            <Boton onClick={acciones.nuevo} disabled={ocupado}>Nuevo grafo</Boton>
            <Boton principal onClick={acciones.guardar} disabled={ocupado || !nombre.trim() || !catalogos}>
                {documento ? 'Guardar cambios' : 'Guardar grafo'}
            </Boton>
            <Boton onClick={acciones.copiar} disabled={ocupado}>Crear copia</Boton>
            <Boton onClick={acciones.validar} disabled={ocupado}>Validar grafo</Boton>
        </div>
        <div className={estiloBarra}>
            <Select label="Grafos guardados" value={elegido} onChange={acciones.elegir}
                options={[[ '', 'Elegí un grafo'], ...guardadosOpciones]}/>
            <Boton onClick={acciones.cargar} disabled={ocupado || !elegido}>Cargar grafo</Boton>
            <Boton onClick={acciones.restaurar} disabled={ocupado}>Restaurar grafo base</Boton>
            <Boton onClick={() => acciones.recorrer()} disabled={ocupado || !puedeDeshacer}>Deshacer</Boton>
            <Boton onClick={() => acciones.recorrer(true)} disabled={ocupado || !puedeRehacer}>Rehacer</Boton>
        </div>
    </>;
}

export function Editor({recorrido, ...controles}) {
    const editor = useEditorGrafo(controles);
    const {grafo, seleccionado, operaciones, catalogos, ocupado, estado, sucio, acciones} = editor;
    const [nuevoTipo, setNuevoTipo] = useState('paso');
    if (!grafo) return <EstadoVista estado="cargando" mensaje="Cargando grafo…"/>;
    const nodo = grafo.nodos.find(item => item.id === seleccionado);

    return <section className="ge-editor" aria-label="Editor de nodos del shooter">
        <p className="ge-hint">Seleccioná nodos para editar sus operaciones y conexiones.</p>
        <AccionesDocumento {...editor}/>
        <p role="status" className="ge-status">{estado}{sucio && ' · Sin guardar'}</p>
        <div className={estiloBarra}>
            <Select label="Nuevo nodo" value={nuevoTipo} onChange={setNuevoTipo}
                options={operaciones.map(({id, etiqueta}) => [id, `${etiqueta} (${id})`])}/>
            <Boton onClick={() => acciones.operacion(nuevoTipo)} disabled={ocupado || !catalogos}>Agregar nodo</Boton>
        </div>
        <div className="ge-layout">
            <div className="ge-diagram"><DiagramaNodos grafo={grafo} seleccionado={seleccionado}
                onSeleccionar={acciones.seleccionar} {...recorrido}/></div>
            {nodo && <InspectorNodo node={nodo} grafo={grafo} operaciones={operaciones} catalogos={catalogos} busy={ocupado}
                renombrar={acciones.renombrarNodo} actualizarNodo={acciones.actualizarNodo} cambiarOperacion={id => acciones.operacion(id, seleccionado)}
                marcarInicio={acciones.marcarInicio} conectar={acciones.conectar} quitar={acciones.quitar}/>}
        </div>
    </section>;
}

export function GrafoMano({grafo, alCargar, recorrido}) {
    const [error, setError] = useState('');
    const [intento, setIntento] = useState(0);
    const [seleccionado, setSeleccionado] = useState(null);

    useEffect(() => {
        const ciclo = new AbortController();
        request('/simulador/grafo-mano', undefined, 'GET', ciclo.signal).then(data => {
            if (ciclo.signal.aborted) return;
            alCargar(data);
            setSeleccionado(data.inicio);
        }).catch(error => {
            if (!ciclo.signal.aborted) setError(error.message);
        });
        return () => ciclo.abort();
    }, [alCargar, intento]);

    return <div className="ge-editor">
        {grafo ? <DiagramaNodos grafo={grafo} seleccionado={seleccionado} onSeleccionar={setSeleccionado}
            {...recorrido} etiqueta="Diagrama de la mano"/>
            : <EstadoVista estado={error ? 'error' : 'cargando'} mensaje={error || 'Cargando grafo…'}
                onReintentar={error ? () => { setError(''); setIntento(prev => prev + 1); } : undefined}/>}
    </div>;
}
