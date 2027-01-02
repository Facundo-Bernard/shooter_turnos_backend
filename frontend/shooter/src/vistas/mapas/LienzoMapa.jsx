import React, {useLayoutEffect, useRef} from 'react';
import {dibujarHeatmap} from './mapasDibujo.js';
import {pintar} from './mapasModelo.js';

export default function LienzoMapa({editor, herramienta, zoom, onPintar, onFin, referencia, onTrazando}) {
    const cursor = useRef(null);
    const trazo = useRef(null);
    const {size} = editor;

    useLayoutEffect(() => dibujarHeatmap(referencia.current, editor, editor.show && Boolean(editor.stats)), [editor, referencia]);

    function mover(evento) {
        const box = evento.currentTarget.getBoundingClientRect();
        const unidad = box.width / size;
        const punto = {x: Math.floor((evento.clientX - box.left) / unidad), y: Math.floor((evento.clientY - box.top) / unidad)};
        const activo = trazo.current;
        const tono = activo?.tono ?? herramienta.tono;
        const halo = tono >= 20 ? 0 : herramienta.halo;
        const alcance = (2 * (herramienta.radio + halo) + 1) * unidad;
        cursor.current.hidden = false;
        Object.assign(cursor.current.style, {left: (punto.x + .5) * unidad + 'px',
            top: (punto.y + .5) * unidad + 'px', width: alcance + 'px', height: alcance + 'px'});
        if (activo?.id !== evento.pointerId || punto.x < 0 || punto.y < 0 || punto.x >= size || punto.y >= size) return;
        activo.mask = pintar(activo.mask, size, activo.ultimo ?? punto, punto, herramienta.radio, halo, tono);
        activo.ultimo = punto;
        onPintar(activo.mask);
    }

    function iniciar(evento) {
        if (trazo.current || ![0, 2].includes(evento.button)) return;
        evento.currentTarget.setPointerCapture(evento.pointerId);
        trazo.current = {id: evento.pointerId, before: editor.mask, mask: editor.mask,
            tono: evento.button === 2 ? 100 : herramienta.tono};
        onTrazando(true);
        mover(evento);
    }

    function soltar(evento) {
        if (trazo.current?.id === evento.pointerId) {
            onFin(trazo.current.before);
            trazo.current = null;
            onTrazando(false);
        }
        ocultarCursor();
    }

    const ocultarCursor = () => { cursor.current.hidden = true; };
    return <div className="mapa-lienzo" style={{'--zoom': zoom / 100}}>
        <canvas aria-label="Mapa de probabilidad" ref={referencia} onContextMenu={evento => evento.preventDefault()}
            onPointerDown={iniciar} onPointerMove={mover} onPointerLeave={ocultarCursor} onLostPointerCapture={soltar}/>
        <div className="mapa-cursor" ref={cursor} hidden/>
    </div>;
}
