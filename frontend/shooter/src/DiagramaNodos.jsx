// Diagrama compartido por los grafos de mano y turno.
import React, {useId, useLayoutEffect, useMemo, useRef, useState} from 'react';

const anchoNodo = 240;
const altoNodo = 110;
const tipos = {proceso:'Proceso', decision:'Decisión', evento:'Evento', subgrafo:'Subgrafo', fin:'Fin'};

export function centrarEnLienzo(lienzo, id) {
    if (!lienzo || !id) return;
    const nodo = [...lienzo.querySelectorAll('[data-node]')].find(elemento => elemento.dataset.node === id);
    if (!nodo) return;
    const area = lienzo.getBoundingClientRect(), tarjeta = nodo.getBoundingClientRect();
    lienzo.scrollTo({
        left: lienzo.scrollLeft + tarjeta.left - area.left - (lienzo.clientWidth - tarjeta.width) / 2,
        top: lienzo.scrollTop + tarjeta.top - area.top - (lienzo.clientHeight - tarjeta.height) / 2
    });
}

function disposicion(grafo) {
    const niveles = new Map([[grafo.inicio, 0]]), cola = [grafo.inicio];
    const salidas = new Map();
    for (const arista of grafo.aristas) {
        if (!salidas.has(arista.desde)) salidas.set(arista.desde, []);
        salidas.get(arista.desde).push(arista);
    }
    for (let i = 0; i < cola.length; i++) {
        for (const arista of salidas.get(cola[i]) || []) {
            if (!niveles.has(arista.hasta)) {
                niveles.set(arista.hasta, niveles.get(cola[i]) + 1);
                cola.push(arista.hasta);
            }
        }
    }
    const columnas = new Map(), posiciones = new Map();
    const ultimoNivel = Math.max(0, ...niveles.values()) + 1;
    for (const nodo of grafo.nodos) {
        const nivel = niveles.get(nodo.id) ?? ultimoNivel;
        const fila = columnas.get(nivel) || 0;
        columnas.set(nivel, fila + 1);
        posiciones.set(nodo.id, {x: nodo.x ?? 30 + nivel * 340, y: nodo.y ?? 35 + fila * 160});
    }
    return {posiciones, ancho: Math.max(800, ...[...posiciones.values()].map(p => p.x + anchoNodo + 70)),
        alto: Math.max(250, ...[...posiciones.values()].map(p => p.y + altoNodo + 75))};
}

function conexion(origen, destino, indice, alto) {
    const x1 = origen.x + anchoNodo, y1 = origen.y + altoNodo / 2;
    const x2 = destino.x, y2 = destino.y + altoNodo / 2;
    if (x2 > x1 + 24) {
        const medio = (x1 + x2) / 2;
        return {trazo: `M${x1} ${y1} C${medio} ${y1},${medio} ${y2},${x2} ${y2}`, textoX:medio, textoY:(y1+y2)/2-9};
    }
    const carril = alto - 20 - (indice % 4) * 12;
    const salida = x1 + 20, entrada = Math.max(8, x2 - 20);
    return {trazo:`M${x1} ${y1} H${salida} V${carril} H${entrada} V${y2} H${x2}`, textoX:(salida+entrada)/2, textoY:carril-5};
}

export default function DiagramaNodos({grafo, seleccionado, onSeleccionar, activo, visitados, etiqueta = 'Diagrama de nodos del shooter'}) {
    const flecha = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const lienzo = useRef(null);
    const arrastre = useRef(null);
    const [arrastrando, setArrastrando] = useState(false);
    const [ampliado, setAmpliado] = useState(false);
    const [zoom, setZoom] = useState(1);
    const {posiciones, ancho, alto} = useMemo(() => disposicion(grafo), [grafo]);
    const nodos = new Map(grafo.nodos.map(n => [n.id, n]));
    const actual = nodos.get(seleccionado);
    const entrantes = grafo.aristas.filter(a => a.hasta === seleccionado);
    const salientes = grafo.aristas.filter(a => a.desde === seleccionado);

    useLayoutEffect(() => {
        centrarEnLienzo(lienzo.current, seleccionado || grafo.inicio);
    }, [seleccionado, grafo.inicio, zoom]);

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
        if (id === seleccionado) centrarEnLienzo(lienzo.current, id);
        else onSeleccionar(id);
    }

    function enlaces(lista, entrada) {
        if (!lista.length) return <span className="ge-muted">Sin conexiones</span>;
        return lista.map((a, i) => {
            const id = entrada ? a.desde : a.hasta;
            return <button type="button" className="ge-link" key={`${id}-${i}`} onClick={() => elegir(id)}>
                {a.rama && <span>{a.rama} · </span>}{nodos.get(id)?.etiqueta || id}
            </button>;
        });
    }

    return <div className="ge-viewer">
        <div className="ge-navigation">
            <label className="ge-jump">Ir a un nodo
                <select value={actual ? seleccionado : ''} onChange={e => elegir(e.target.value)}>
                    <option value="" disabled>Elegí un nodo</option>
                    {grafo.nodos.map(n => <option key={n.id} value={n.id}>{n.etiqueta} · {n.id}</option>)}
                </select>
            </label>
            <div className="ge-nav-actions">
                <button type="button" onClick={() => elegir(grafo.inicio)}>Inicio</button>
                <button type="button" disabled={!activo || !nodos.has(activo)} onClick={() => elegir(activo)}>Paso actual</button>
            </div>
            <div className="ge-zoom" aria-label="Zoom del grafo">
                <button type="button" aria-label="Alejar" disabled={zoom <= .5} onClick={() => setZoom(z => Math.max(.5, Math.round((z-.1)*10)/10))}>−</button>
                <button type="button" aria-label="Restablecer zoom" onClick={() => setZoom(1)}>{Math.round(zoom*100)}%</button>
                <button type="button" aria-label="Acercar" disabled={zoom >= 1.4} onClick={() => setZoom(z => Math.min(1.4, Math.round((z+.1)*10)/10))}>+</button>
            </div>
            <button type="button" aria-pressed={ampliado} onClick={() => setAmpliado(valor => !valor)}>
                {ampliado ? 'Reducir vista' : 'Ampliar vista'}
            </button>
        </div>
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
                    {[...grafo.aristas.map((a, i) => ({a, i})).filter(({a}) => a.desde !== seleccionado && a.hasta !== seleccionado),
                        ...grafo.aristas.map((a, i) => ({a, i})).filter(({a}) => a.desde === seleccionado || a.hasta === seleccionado)
                    ].map(({a, i}) => {
                        const origen = posiciones.get(a.desde), destino = posiciones.get(a.hasta);
                        if (!origen || !destino) return null;
                        const {trazo, textoX, textoY} = conexion(origen, destino, i, alto);
                        const enfocada = !!seleccionado && (a.desde === seleccionado || a.hasta === seleccionado);
                        return <g key={i} className={enfocada ? 'ge-line-selected' : ''}>
                            <path d={trazo} markerEnd={`url(#${flecha}${enfocada ? "-seleccion" : ""})`}/>
                            {a.rama && <text x={textoX} y={textoY}>{a.rama}</text>}
                        </g>;
                    })}
                </svg>
                {grafo.nodos.map(n => {
                    const p = posiciones.get(n.id);
                    return <button type="button" key={n.id} data-node={n.id} data-type={n.tipo} aria-pressed={n.id === seleccionado}
                        aria-current={n.id === activo ? 'step' : undefined}
                        className={`ge-node ${n.id === activo ? 'ge-active' : ''} ${visitados?.has(n.id) ? 'ge-visited' : ''}`}
                        style={{left:p.x, top:p.y}} onClick={() => elegir(n.id)} title={`${n.etiqueta} · ${n.id}`}>
                        <small>{tipos[n.tipo] || n.tipo}{n.id === grafo.inicio ? ' · Inicio' : ''}{n.id === activo ? ' · Actual' : ''}</small>
                        <strong>{n.etiqueta}</strong><span>{n.id}</span>
                    </button>;
                })}
            </div>
        </div>
        {actual && <div className="ge-connections" aria-live="polite">
            <div className="ge-selection"><small>Nodo seleccionado</small><strong>{actual.etiqueta}</strong><span>{actual.id}</span></div>
            <div><small>Entradas</small><div className="ge-links">{enlaces(entrantes, true)}</div></div>
            <div><small>Salidas</small><div className="ge-links">{enlaces(salientes, false)}</div></div>
        </div>}
    </div>;
}
