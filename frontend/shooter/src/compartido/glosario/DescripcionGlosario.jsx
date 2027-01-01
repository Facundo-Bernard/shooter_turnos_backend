import React, {useEffect, useId, useMemo, useRef} from 'react';
import {AyudaContextual, Tooltip, useAyudaContextual} from '../ui/AyudaContextual';
import {formatearDescripcion, glosario, segmentosGlosario} from './glosario';
import {useVisibilidadGlosario} from './PreferenciasGlosario';
import './glosario.css';

export function AyudaAtributo({nombre, descripcion, icono = '?'}) {
    return <span className="perfil-ayuda">
        <AyudaContextual titulo={nombre} descripcion={descripcion}>{(disparador, ayuda) => <>
            <button type="button" aria-label={`Ayuda sobre ${nombre}`} {...disparador}>{icono}</button>
            {ayuda}
        </>
        }</AyudaContextual>
    </span>;
}

export default function DescripcionGlosario({texto, enBoton = false}) {
    const id = useId();
    const {activo, abrir, cerrar, cancelarCierre, programarCierre} = useAyudaContextual();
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

    return <span ref={contenedor} className="descripcion-glosario">
        {segmentos.map(({id: termino, texto: frase}, indice) => termino
            ? <span key={indice} className="termino-glosario" style={{'--glosario-color': glosario[termino].color}}
                tabIndex={enBoton ? undefined : 0}
                aria-describedby={!enBoton && activo?.indice === indice ? id : undefined}
                onPointerEnter={e => { if (e.pointerType !== 'touch') abrir(e, {termino, indice}); }}
                onPointerLeave={e => { if (e.currentTarget !== document.activeElement) programarCierre(); }}
                onFocus={enBoton ? undefined : e => abrir(e, {termino, indice})}
                onBlur={enBoton ? undefined : programarCierre}
                onClick={enBoton ? undefined : e => abrir(e, {termino, indice})}>{frase}</span>
            : <React.Fragment key={indice}>{frase}</React.Fragment>)}
        {enBoton && !!claves.length && <span id={id + '-ayuda'} hidden>
            {claves.map(clave => `${glosario[clave].etiqueta}. ${glosario[clave].significado}`).join(' ')}
        </span>}
        {activo && segmentos[activo.indice]?.id === activo.termino &&
            <Tooltip ancla={activo.ancla} id={id} color={glosario[activo.termino].color}
                alEntrar={cancelarCierre} alSalir={programarCierre} cerrar={cerrar}>
                <strong>{glosario[activo.termino].etiqueta}</strong><span>{glosario[activo.termino].significado}</span>
            </Tooltip>}
    </span>;
}
