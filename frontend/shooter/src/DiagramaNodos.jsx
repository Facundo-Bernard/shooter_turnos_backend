// Adaptación del diagrama de Kings Court: React, BFS por columnas y conexiones SVG.
import React, {useId, useMemo} from 'react';
export default function DiagramaNodos({grafo, seleccionado, onSeleccionar, activo, visitados, etiqueta = 'Diagrama de nodos del shooter'}) {
    const flecha = useId();
    const {posiciones, ancho, alto} = useMemo(() => {
        const niveles = new Map([[grafo.inicio, 0]]), cola = [grafo.inicio];
        for (let i = 0; i < cola.length; i++) {
            for (const arista of grafo.aristas.filter(a => a.desde === cola[i])) {
                if (!niveles.has(arista.hasta)) {
                    niveles.set(arista.hasta, niveles.get(cola[i]) + 1);
                    cola.push(arista.hasta);
                }
            }
        }
        const columnas = new Map(), posiciones = new Map();
        for (const nodo of grafo.nodos) {
            const nivel = niveles.get(nodo.id) ?? Math.max(0, ...niveles.values()) + 1;
            const fila = columnas.get(nivel) || 0;
            columnas.set(nivel, fila + 1);
            posiciones.set(nodo.id, {x: nodo.x ?? 30 + nivel * 310, y: nodo.y ?? 35 + fila * 150});
        }
        return {posiciones, ancho: Math.max(800, ...[...posiciones.values()].map(p => p.x + 290)), alto: Math.max(450, ...[...posiciones.values()].map(p => p.y + 150))};
    }, [grafo]);
    return <div className="ge-canvas" aria-label={etiqueta} tabIndex={0}>
        <div style={{width: ancho, height: alto, position: 'relative'}}>
            <svg width={ancho} height={alto} className="ge-lines" aria-hidden="true">
                <defs><marker id={flecha} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#a5b6ca"/></marker></defs>
                {grafo.aristas.map((a, i) => {
                    const origen = posiciones.get(a.desde), destino = posiciones.get(a.hasta);
                    if (!origen || !destino) return null;
                    const x1 = origen.x + 240, y1 = origen.y + 48, x2 = destino.x, y2 = destino.y + 48, dx = Math.max(50, Math.abs(x2 - x1) / 2);
                    return <g key={`${a.desde}-${a.rama}-${i}`} className={a.desde === seleccionado ? 'ge-line-selected' : ''}>
                        <path d={`M${x1} ${y1} C${x1 + dx} ${y1},${x2 - dx} ${y2},${x2} ${y2}`} markerEnd={`url(#${flecha})`}/>
                        <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 8}>{a.rama || ''}</text>
                    </g>;
                })}
            </svg>
            {grafo.nodos.map(n => {
                const p = posiciones.get(n.id);
                return <button type="button" key={n.id} data-node={n.id} data-type={n.tipo} aria-pressed={n.id === seleccionado}
                    className={`ge-node ${n.id === activo ? 'ge-active' : ''} ${visitados.has(n.id) ? 'ge-visited' : ''}`}
                    style={{left: p.x, top: p.y}} onClick={() => onSeleccionar(n.id)}>
                    <small>{n.id === grafo.inicio ? 'Inicio · ' : ''}{n.tipo}</small><strong>{n.etiqueta}</strong><span>{n.id}</span>
                </button>;
            })}
        </div>
    </div>;
}
