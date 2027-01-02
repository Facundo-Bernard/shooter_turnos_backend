import React, {useId, useLayoutEffect, useMemo, useRef, useState} from 'react';

import {Boton} from '../ui/Panel';
import {conexion, disposicion} from './disposicionGrafo';
import './grafo.css';
const tipos = {proceso:'Proceso', decision:'Decisión', evento:'Evento', subgrafo:'Subgrafo', fin:'Fin'};

function centrarEnLienzo(lienzo, nodo) {
    if (!lienzo || !nodo) return;
    const area = lienzo.getBoundingClientRect(), tarjeta = nodo.getBoundingClientRect();
    lienzo.scrollTo({
        left: lienzo.scrollLeft + tarjeta.left - area.left - (lienzo.clientWidth - tarjeta.width) / 2,
        top: lienzo.scrollTop + tarjeta.top - area.top - (lienzo.clientHeight - tarjeta.height) / 2
    });
}

function NavegacionGrafo({nodos, seleccionado, inicio, activo, onElegir, zoom, onZoom, ampliado, onAmpliar}) {
    return <div className="ge-navigation d-flex flex-wrap align-items-end gap-2">
            <label className="ge-jump">Ir a un nodo
                <select className="form-select" value={seleccionado ?? ''} onChange={e => onElegir(e.target.value)}>
                    <option value="" disabled>Elegí un nodo</option>
                    {nodos.map(n => <option key={n.id} value={n.id}>{n.etiqueta} · {n.id}</option>)}
                </select>
            </label>
            <div className="ge-nav-actions d-flex align-items-center gap-2">
                <Boton onClick={() => onElegir(inicio)}>Inicio</Boton>
                <Boton disabled={!activo} onClick={() => onElegir(activo)}>Paso actual</Boton>
            </div>
            <div className="ge-zoom d-flex align-items-center border rounded-3 overflow-hidden" aria-label="Zoom del grafo">
                <Boton aria-label="Alejar" disabled={zoom <= .5} onClick={() => onZoom(Math.max(.5, Math.round((zoom - .1) * 10) / 10))}>−</Boton>
                <Boton aria-label="Restablecer zoom" onClick={() => onZoom(1)}>{Math.round(zoom*100)}%</Boton>
                <Boton aria-label="Acercar" disabled={zoom >= 1.4} onClick={() => onZoom(Math.min(1.4, Math.round((zoom + .1) * 10) / 10))}>+</Boton>
            </div>
            <Boton seleccionado={ampliado} onClick={onAmpliar}>
                {ampliado ? 'Reducir vista' : 'Ampliar vista'}
            </Boton>
        </div>;
}

function Conexiones({titulo, aristas, nodos, destino, onElegir}) {
    return <div><small>{titulo}</small><div className="ge-links d-flex flex-wrap gap-2">
        {aristas.length ? aristas.map(({rama, ...arista}, i) => {
            const id = arista[destino];
            return <Boton className="ge-link btn-sm" key={`${id}-${i}`} onClick={() => onElegir(id)}>
                {rama && <span>{rama} · </span>}{nodos.get(id)?.etiqueta || id}
            </Boton>;
        }) : <span className="ge-muted">Sin conexiones</span>}
    </div></div>;
}

export default function DiagramaNodos({grafo, seleccionado, onSeleccionar, activo, visitados, centro, etiqueta = 'Diagrama de nodos del shooter'}) {
    const flecha = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const lienzo = useRef(null);
    const elementosNodo = useRef(new Map());
    const arrastre = useRef(null);
    const [arrastrando, setArrastrando] = useState(false);
    const [ampliado, setAmpliado] = useState(false);
    const [zoom, setZoom] = useState(1);
    const {posiciones, ancho, alto} = useMemo(() => disposicion(grafo), [grafo]);
    const nodos = new Map(grafo.nodos.map(n => [n.id, n]));
    const actual = nodos.get(seleccionado);
    const entrantes = grafo.aristas.filter(a => a.hasta === seleccionado);
    const salientes = grafo.aristas.filter(a => a.desde === seleccionado);
    const aristas = grafo.aristas.map((a, i) => ({
        a, i, enfocada: a.desde === seleccionado || a.hasta === seleccionado,
    })).sort((a, b) => Number(a.enfocada) - Number(b.enfocada));

    useLayoutEffect(() => {
        centrarEnLienzo(lienzo.current, elementosNodo.current.get(seleccionado || grafo.inicio));
    }, [seleccionado, grafo.inicio, zoom]);

    useLayoutEffect(() => {
        if (centro) centrarEnLienzo(lienzo.current, elementosNodo.current.get(centro.id));
    }, [centro]);

    function iniciarArrastre(evento) {
        if (!evento.isPrimary || evento.button !== 0) return;
        const area = evento.currentTarget;
        const rect = area.getBoundingClientRect();
        arrastre.current = null;
        if (evento.clientX >= rect.left + area.clientLeft + area.clientWidth ||
            evento.clientY >= rect.top + area.clientTop + area.clientHeight) return;
        arrastre.current = {
            id: evento.pointerId, x: evento.clientX, y: evento.clientY,
            izquierda: area.scrollLeft, arriba: area.scrollTop, movido: false,
        };
    }

    function desplazar(evento) {
        const gesto = arrastre.current;
        if (gesto?.id !== evento.pointerId || !(evento.buttons & 1)) return;
        const dx = evento.clientX - gesto.x, dy = evento.clientY - gesto.y;
        const area = evento.currentTarget;
        if (!gesto.movido) {
            if (Math.hypot(dx, dy) < 5) return;
            gesto.movido = true;
            area.setPointerCapture(evento.pointerId);
            setArrastrando(true);
        }
        area.scrollLeft = gesto.izquierda - dx;
        area.scrollTop = gesto.arriba - dy;
    }

    function finalizarArrastre(evento) {
        if (arrastre.current?.id !== evento.pointerId) return;
        setArrastrando(false);
    }

    function evitarClicDeArrastre(evento) {
        if (evento.detail && arrastre.current?.movido) evento.stopPropagation();
        arrastre.current = null;
    }

    function elegir(id) {
        if (id === seleccionado) centrarEnLienzo(lienzo.current, elementosNodo.current.get(id));
        else onSeleccionar(id);
    }

    return <div className="ge-viewer">
        <NavegacionGrafo nodos={grafo.nodos} seleccionado={actual?.id} inicio={grafo.inicio}
            activo={nodos.has(activo) ? activo : undefined} onElegir={elegir}
            zoom={zoom} onZoom={setZoom} ampliado={ampliado} onAmpliar={() => setAmpliado(valor => !valor)}/>
        <div className="ge-legend">
            {Object.entries(tipos).map(([tipo, nombre]) => <span key={tipo} data-type={tipo}>{nombre}</span>)}
            <span className="ge-legend-help">Arrastrá para recorrer el grafo. Seleccioná un nodo para ver sus conexiones.</span>
        </div>
        <div className="ge-canvas" ref={lienzo} data-ampliado={ampliado} data-arrastrando={arrastrando}
            style={{'--ge-altura': `${alto * zoom + 2}px`}} role="region" aria-label={etiqueta} tabIndex={0}
            onPointerDown={iniciarArrastre} onPointerMove={desplazar} onPointerUp={finalizarArrastre}
            onPointerCancel={finalizarArrastre} onLostPointerCapture={finalizarArrastre}
            onClickCapture={evitarClicDeArrastre}>
            <div className="ge-plane" style={{width:ancho, height:alto, zoom}}>
                <svg width={ancho} height={alto} className="ge-lines" aria-hidden="true">
                    <defs>
                        <marker id={flecha} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10z"/></marker>
                        <marker id={`${flecha}-seleccion`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10z"/></marker>
                    </defs>
                    {aristas.map(({a, i, enfocada}) => {
                        const origen = posiciones.get(a.desde), destino = posiciones.get(a.hasta);
                        if (!origen || !destino) return null;
                        const {trazo, textoX, textoY} = conexion(origen, destino, i, alto);
                        return <g key={i} className={enfocada ? 'ge-line-selected' : ''}>
                            <path d={trazo} markerEnd={`url(#${flecha}${enfocada ? "-seleccion" : ""})`}/>
                            {a.rama && <text x={textoX} y={textoY}>{a.rama}</text>}
                        </g>;
                    })}
                </svg>
                {grafo.nodos.map(n => {
                    const p = posiciones.get(n.id);
                    return <button type="button" key={n.id} data-node={n.id} data-type={n.tipo}
                        ref={elemento => {
                            if (elemento) elementosNodo.current.set(n.id, elemento);
                            else elementosNodo.current.delete(n.id);
                        }} aria-pressed={n.id === seleccionado}
                        aria-current={n.id === activo ? 'step' : undefined}
                        className={`btn ge-node ${n.id === activo ? 'ge-active' : ''} ${visitados?.has(n.id) ? 'ge-visited' : ''}`}
                        style={{left:p.x, top:p.y}} onClick={() => elegir(n.id)} title={`${n.etiqueta} · ${n.id}`}>
                        <small>{tipos[n.tipo] || n.tipo}{n.id === grafo.inicio ? ' · Inicio' : ''}{n.id === activo ? ' · Actual' : ''}</small>
                        <strong>{n.etiqueta}</strong><span>{n.id}</span>
                    </button>;
                })}
            </div>
        </div>
        {actual && <div className="ge-connections" aria-live="polite">
            <div className="ge-selection"><small>Nodo seleccionado</small><strong>{actual.etiqueta}</strong><span>{actual.id}</span></div>
            <Conexiones titulo="Entradas" aristas={entrantes} nodos={nodos} destino="desde" onElegir={elegir}/>
            <Conexiones titulo="Salidas" aristas={salientes} nodos={nodos} destino="hasta" onElegir={elegir}/>
        </div>}
    </div>;
}
