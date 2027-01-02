import {Panel} from '../../compartido/ui/Panel';
import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {request} from '../../compartido/datos/api.js';
import {dibujarRecorrido} from './mapasDibujo';

const direcciones = [
    ['ArrowUp', 'Norte', '↑', 0, -1],
    ['ArrowLeft', 'Oeste', '←', -1, 0],
    ['ArrowDown', 'Sur', '↓', 0, 1],
    ['ArrowRight', 'Este', '→', 1, 0],
];

function destino(mapa, dx, dy) {
    if (!mapa || mapa.posicion === mapa.salida) return null;
    const x = mapa.posicion % mapa.lado + dx;
    const y = Math.floor(mapa.posicion / mapa.lado) + dy;
    if (x < 0 || y < 0 || x >= mapa.lado || y >= mapa.lado) return null;
    const celda = y * mapa.lado + x;
    return mapa.pasajes.some(([a, b]) => (a === mapa.posicion && b === celda) ||
        (b === mapa.posicion && a === celda)) ? celda : null;
}

function estadoPosicion(mapa) {
    if (!mapa) return 'Cargando instancia…';
    if (mapa.posicion === mapa.salida) return 'Llegaste a la salida.';
    const coordenadas = `Columna ${mapa.posicion % mapa.lado + 1}, fila ${Math.floor(mapa.posicion / mapa.lado) + 1}`;
    const habitacion = mapa.habitaciones?.find(item => (item.celdas ?? [item.celda]).includes(mapa.posicion));
    return habitacion ? `${habitacion.nombre} · ${coordenadas}` : coordenadas;
}

export default function Exploracion({id, href, volver}) {
    const canvas = useRef(null);
    const ciclo = useRef(null);
    const moviendo = useRef(false);
    const [ocupado, setOcupado] = useState(false);
    const [mapa, setMapa] = useState(null);
    const [mensaje, setMensaje] = useState('');

    const cargar = useCallback(async signal => {
        try {
            if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Generá una instancia desde el apartado Mapas.');
            const mapa = await request('/mapas/' + id, undefined, 'GET', signal);
            if (!signal.aborted) {
                setMapa(mapa);
                setMensaje('');
            }
        } catch (error) {
            if (!signal.aborted) setMensaje(error.message);
        }
    }, [id]);

    useEffect(() => {
        const carga = new AbortController();
        ciclo.current = carga;
        cargar(carga.signal);
        return () => carga.abort();
    }, [cargar]);

    useLayoutEffect(() => {
        if (mapa) dibujarRecorrido(canvas.current, mapa);
    }, [mapa]);

    const mover = useCallback(async (dx, dy) => {
        const celda = destino(mapa, dx, dy);
        if (moviendo.current || celda === null) return;
        const {signal} = ciclo.current;
        moviendo.current = true;
        setOcupado(true);
        try {
            const progreso = await request(`/mapas/${id}/movimientos`, {destino: celda, version: mapa.version}, 'POST', signal);
            if (!signal.aborted) {
                setMapa({...mapa, ...progreso});
                setMensaje('');
            }
        } catch (error) {
            if (signal.aborted) return;
            if (error.status === 409) await cargar(signal);
            else setMensaje(error.message);
        } finally {
            moviendo.current = false;
            if (!signal.aborted) setOcupado(false);
        }
    }, [mapa, id, cargar]);

    useEffect(() => {
        if (!mapa) return;
        function tecla(evento) {
            const dir = direcciones.find(([tecla]) => tecla === evento.key);
            if (!dir || evento.altKey || evento.ctrlKey || evento.metaKey ||
                evento.target.closest?.('input, textarea, select, [contenteditable="true"], details')) return;
            evento.preventDefault();
            mover(...dir.slice(3));
        }
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [mapa, mover]);

    return <section className="shooter-view">
        <a className="btn btn-secondary" href={href} onClick={volver}>Volver a Mapas</a>
        <div className="shooter-exploracion d-grid gap-3 align-items-start mt-3">
            <canvas ref={canvas} aria-label="Mapa de la instancia jugable"/>
            <Panel titulo={mapa?.nombre ?? 'Recorrido'}>
                <p role="status">{mensaje || estadoPosicion(mapa)}</p>
                <div className="shooter-direcciones d-grid">
                    {direcciones.map(([tecla, label, flecha, dx, dy]) => <button type="button" className="btn btn-secondary"
                        key={tecla} aria-label={label} disabled={ocupado || destino(mapa, dx, dy) === null} onClick={() => mover(dx, dy)}>{flecha}</button>)}
                </div>
                <p>Usá las flechas para llegar a la salida roja. La entrada es verde y tu posición es amarilla.</p>
                {Boolean(mapa?.habitaciones?.length) && <ul className="leyenda-habitaciones" aria-label="Tipos de habitación en este mapa">
                    {[...new Map(mapa.habitaciones.map(habitacion => [habitacion.tipo, habitacion])).values()]
                        .map(({tipo, nombre, color}) => <li key={tipo}><i className="swatch" style={{backgroundColor: color}}/> {nombre}</li>)}
                </ul>}
            </Panel>
        </div>
    </section>;
}
