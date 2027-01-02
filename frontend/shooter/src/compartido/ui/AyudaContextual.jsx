import React, {useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

export function useAyudaContextual() {
    const [activo, setActivo] = useState(null);
    const temporizador = useRef(null);
    const cancelarCierre = useCallback(() => clearTimeout(temporizador.current), []);
    const cerrar = useCallback(() => {
        cancelarCierre();
        setActivo(null);
    }, [cancelarCierre]);

    useEffect(() => cancelarCierre, [cancelarCierre]);
    function abrir(evento, datos) {
        cancelarCierre();
        setActivo({ancla: evento.currentTarget, ...datos});
    }
    function programarCierre() {
        cancelarCierre();
        temporizador.current = setTimeout(cerrar, 150);
    }

    return {activo, abrir, cerrar, cancelarCierre, programarCierre};
}

export function Tooltip({ancla, id, color, alEntrar, alSalir, cerrar, className = '', children}) {
    const flotante = useRef(null);
    useLayoutEffect(() => {
        function ubicar() {
            const nodo = flotante.current;
            if (!ancla.isConnected || !ancla.getClientRects().length) {
                cerrar();
                return;
            }
            const origen = ancla.getBoundingClientRect();
            const {width, height} = nodo.getBoundingClientRect();
            const margen = 10;
            const ancho = document.documentElement.clientWidth;
            const alto = document.documentElement.clientHeight;
            nodo.style.left = Math.max(margen, Math.min(origen.left, ancho - width - margen)) + 'px';
            const debajo = origen.bottom + 6;
            const arriba = origen.top - height - 6;
            nodo.style.top = (debajo + height <= alto - margen ? debajo : Math.max(margen, arriba)) + 'px';
        }
        function alTeclado(evento) {
            if (evento.key === 'Escape') cerrar();
        }
        ubicar();
        window.addEventListener('resize', ubicar);
        window.addEventListener('scroll', ubicar, true);
        window.addEventListener('keydown', alTeclado);
        return () => {
            window.removeEventListener('resize', ubicar);
            window.removeEventListener('scroll', ubicar, true);
            window.removeEventListener('keydown', alTeclado);
        };
    }, [ancla, cerrar]);
    return createPortal(
        <div className={`glosario-flotante shooter-tooltip ${className}`.trim()} role="tooltip" id={id} ref={flotante}
            style={{'--tooltip-color': color}} onPointerEnter={alEntrar} onPointerLeave={alSalir}>
            {children}
        </div>, document.body,
    );
}

export function AyudaContextual({titulo, descripcion, contenido, claseFlotante, children}) {
    const id = useId();
    const {activo, abrir, cerrar, cancelarCierre, programarCierre} = useAyudaContextual();
    const disparador = {
        'aria-describedby': id,
        onFocus: evento => abrir(evento),
        onBlur: evento => {
            if (!evento.currentTarget.contains(evento.relatedTarget)) programarCierre();
        },
        onPointerEnter: evento => { if (evento.pointerType !== 'touch') abrir(evento); },
        onPointerLeave: evento => {
            if (!evento.currentTarget.contains(document.activeElement)) programarCierre();
        },
        onClick: evento => abrir(evento),
    };
    const ayuda = <>
        <span id={id} hidden>{descripcion}</span>
        {activo && <Tooltip ancla={activo.ancla} cerrar={cerrar} alEntrar={cancelarCierre} alSalir={programarCierre} className={claseFlotante}>
            {contenido ?? <>{titulo && <strong>{titulo}</strong>}<span>{descripcion}</span></>}
        </Tooltip>}
    </>;
    return children(disparador, ayuda);
}
