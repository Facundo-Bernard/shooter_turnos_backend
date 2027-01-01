const anchoNodo = 240;
const altoNodo = 110;

export function disposicion(grafo) {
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

export function conexion(origen, destino, indice, alto) {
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
