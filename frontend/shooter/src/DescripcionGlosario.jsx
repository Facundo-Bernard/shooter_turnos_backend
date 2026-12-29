import React, {useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {formatearDescripcion, glosario, segmentosGlosario} from './glosario';
import {useVisibilidadGlosario} from './PreferenciasGlosario';
import './glosario.css';

export function Tooltip({activo, id, alEntrar, alSalir, cerrar, definicion = glosario[activo.termino]}) {
    const flotante = useRef(null);
    useLayoutEffect(() => {
        function ubicar() {
            const ancla = activo.ancla;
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
    }, [activo, cerrar]);
    const termino = definicion;
    return createPortal(
        <div className="glosario-flotante" role="tooltip" id={id} ref={flotante}
            style={{'--glosario-color': termino.color}} onPointerEnter={alEntrar} onPointerLeave={alSalir}>
            <strong>{termino.etiqueta}</strong>
            <span>{termino.significado}</span>
        </div>, document.body,
    );
}

export function AyudaAtributo({nombre, descripcion, icono = '?'}) {
    const id = useId();
    const [ancla, setAncla] = useState(null);
    const abrir = e => setAncla(e.currentTarget);
    const cerrar = () => setAncla(null);
    return <span className="perfil-ayuda">
        <button type="button" aria-label={`Ayuda sobre ${nombre}`} aria-describedby={id}
            onFocus={abrir} onBlur={cerrar} onPointerEnter={abrir} onClick={abrir}
            onPointerLeave={e => { if (e.currentTarget !== document.activeElement) cerrar(); }}>{icono}</button>
        {ancla ? <Tooltip activo={{ancla}} id={id} cerrar={cerrar}
            definicion={{etiqueta: nombre, significado: descripcion, color: '#ecd098'}}/>
            : <span id={id} hidden>{descripcion}</span>}
    </span>;
}

export default function DescripcionGlosario({texto, enBoton = false}) {
    const id = useId();
    const [activo, setActivo] = useState(null);
    const temporizador = useRef(null);
    const contenedor = useRef(null);
    const mostrar = useVisibilidadGlosario();
    const segmentos = useMemo(() => segmentosGlosario(formatearDescripcion(texto)).map(segmento =>
        segmento.id && !(mostrar?.[segmento.id] ?? glosario[segmento.id].mostrar) ? {texto: segmento.texto} : segmento), [texto, mostrar]);
    const claves = useMemo(() => [...new Set(segmentos.flatMap(segmento => segmento.id ? [segmento.id] : []))], [segmentos]);

    useEffect(() => {
        const boton = enBoton && claves.length ? contenedor.current?.closest('button') : null;
        if (!boton) return;
        const idAyuda = id + '-ayuda';
        const descripcion = () => (boton.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
        boton.setAttribute('aria-describedby', [...new Set([...descripcion(), idAyuda])].join(' '));
        return () => {
            const ids = descripcion().filter(valor => valor !== idAyuda);
            if (ids.length) boton.setAttribute('aria-describedby', ids.join(' '));
            else boton.removeAttribute('aria-describedby');
        };
    }, [claves, enBoton, id]);

    function cancelarCierre() {
        clearTimeout(temporizador.current);
    }
    useEffect(() => () => clearTimeout(temporizador.current), []);

    function abrir(evento, termino, indice) {
        cancelarCierre();
        setActivo({ancla: evento.currentTarget, termino, indice});
    }
    function cerrar() {
        cancelarCierre();
        setActivo(null);
    }
    function programarCierre() {
        cancelarCierre();
        temporizador.current = setTimeout(cerrar, 150);
    }

    return <span ref={contenedor} className="descripcion-glosario">
        {segmentos.map(({id: termino, texto: frase}, indice) => termino
            ? <span key={indice} className="termino-glosario" style={{'--glosario-color': glosario[termino].color}}
                tabIndex={enBoton ? undefined : 0}
                aria-describedby={!enBoton && activo?.indice === indice ? id : undefined}
                onPointerEnter={e => abrir(e, termino, indice)}
                onPointerLeave={e => { if (e.currentTarget !== document.activeElement) programarCierre(); }}
                onFocus={enBoton ? undefined : e => abrir(e, termino, indice)}
                onBlur={enBoton ? undefined : programarCierre}
                onClick={enBoton ? undefined : e => abrir(e, termino, indice)}>{frase}</span>
            : <React.Fragment key={indice}>{frase}</React.Fragment>)}
        {enBoton && !!claves.length && <span id={id + '-ayuda'} hidden>
            {claves.map(clave => `${glosario[clave].etiqueta}. ${glosario[clave].significado}`).join(' ')}
        </span>}
        {activo && segmentos[activo.indice]?.id === activo.termino && <Tooltip activo={activo} id={id} alEntrar={cancelarCierre} alSalir={programarCierre} cerrar={cerrar}/>}
    </span>;
}
