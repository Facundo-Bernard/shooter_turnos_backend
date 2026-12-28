import React, {useEffect, useRef} from 'react';
import {Boton, Panel} from './Panel';
import {shooterMapasApi} from '../../../app/static/admin/shooter-mapas-api.js';

const direcciones = [
    ['ArrowUp', 'Norte', '↑', 0, -1],
    ['ArrowLeft', 'Oeste', '←', -1, 0],
    ['ArrowDown', 'Sur', '↓', 0, 1],
    ['ArrowRight', 'Este', '→', 1, 0],
];

export default function Exploracion({id, href, volver}) {
    const vista = useRef(null);

    useEffect(() => {
        const ciclo = new AbortController();
        const panel = vista.current;
        const canvas = panel.querySelector('canvas');
        const contexto = canvas.getContext('2d');
        const estado = panel.querySelector('[role=status]');
        const controles = [...panel.querySelectorAll('button')];
        let mapa;
        let moviendo = false;

        function destino(dx, dy) {
            if (!mapa || mapa.posicion === mapa.salida) return null;
            const x = mapa.posicion % mapa.lado + dx;
            const y = Math.floor(mapa.posicion / mapa.lado) + dy;
            if (x < 0 || y < 0 || x >= mapa.lado || y >= mapa.lado) return null;
            const celda = y * mapa.lado + x;
            return mapa.pasajes.some(([a, b]) => (a === mapa.posicion && b === celda) ||
                (b === mapa.posicion && a === celda)) ? celda : null;
        }

        function actualizarControles() {
            controles.forEach((boton, i) => {
                boton.disabled = moviendo || destino(...direcciones[i].slice(3)) === null;
            });
        }

        function dibujar() {
            const unidad = 24;
            canvas.width = canvas.height = mapa.lado * unidad;
            const centro = celda => [celda % mapa.lado * unidad + unidad / 2,
                Math.floor(celda / mapa.lado) * unidad + unidad / 2];
            contexto.strokeStyle = '#3a7481';
            contexto.lineWidth = 10;
            contexto.lineCap = 'round';
            contexto.beginPath();
            for (const [a, b] of mapa.pasajes) {
                contexto.moveTo(...centro(a));
                contexto.lineTo(...centro(b));
            }
            contexto.stroke();
            for (const [celda, color, radio] of [
                [mapa.entrada, '#27c46b', 9], [mapa.salida, '#ef4545', 9], [mapa.posicion, '#ffe08a', 5],
            ]) {
                contexto.beginPath();
                contexto.fillStyle = color;
                contexto.arc(...centro(celda), radio, 0, Math.PI * 2);
                contexto.fill();
            }
            estado.textContent = mapa.posicion === mapa.salida ? 'Llegaste a la salida.'
                : `Columna ${mapa.posicion % mapa.lado + 1}, fila ${Math.floor(mapa.posicion / mapa.lado) + 1}`;
            actualizarControles();
        }

        async function cargar() {
            try {
                if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Generá una instancia desde el apartado Mapas.');
                mapa = await shooterMapasApi('/mapas/' + id);
                panel.querySelector('h2').textContent = mapa.nombre;
                dibujar();
            } catch (error) {
                estado.textContent = error.message;
            }
        }

        async function mover(dx, dy) {
            const celda = destino(dx, dy);
            if (moviendo || celda === null) return;
            moviendo = true;
            actualizarControles();
            try {
                const progreso = await shooterMapasApi(`/mapas/${id}/movimientos`, {destino: celda, version: mapa.version});
                Object.assign(mapa, progreso);
                dibujar();
            } catch (error) {
                if (error.status === 409) await cargar();
                else estado.textContent = error.message;
            } finally {
                moviendo = false;
                actualizarControles();
            }
        }

        controles.forEach((boton, i) => {
            boton.onclick = () => mover(...direcciones[i].slice(3));
        });
        document.addEventListener('keydown', evento => {
            const dir = direcciones.find(([tecla]) => tecla === evento.key);
            if (!mapa || !dir || evento.altKey || evento.ctrlKey || evento.metaKey ||
                evento.target.closest('input, textarea, select, [contenteditable="true"], details')) return;
            evento.preventDefault();
            mover(...dir.slice(3));
        }, {signal: ciclo.signal});
        cargar();
        return () => ciclo.abort();
    }, [id]);

    return <section className="shooter-view" ref={vista}>
        <a className="shooter-button" href={href} onClick={volver}>Volver a Mapas</a>
        <div className="shooter-exploracion">
            <canvas aria-label="Mapa de la instancia jugable"/>
            <Panel>
                <h2>Recorrido</h2>
                <p role="status">Cargando instancia…</p>
                <div className="shooter-direcciones">
                    {direcciones.map(([tecla, label, flecha]) => <Boton key={tecla} aria-label={label} disabled>{flecha}</Boton>)}
                </div>
                <p>Usá las flechas para llegar a la salida roja. La entrada es verde y tu posición es amarilla.</p>
            </Panel>
        </div>
    </section>;
}
