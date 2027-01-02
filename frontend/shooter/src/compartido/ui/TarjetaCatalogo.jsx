import React from 'react';
import {Boton, Panel} from './Panel';

const formatos = {
    vertical: 'd-flex flex-column align-items-start gap-2',
    horizontal: 'd-flex flex-row flex-wrap align-items-center gap-3',
    lista: 'list-group-item d-flex flex-wrap align-items-center justify-content-between gap-3 px-4 py-3',
    referencia: 'h-100 d-flex flex-column gap-1',
};

export default function TarjetaCatalogo({
    as: Element = 'article', formato = 'vertical', titulo, insignia, media, children,
    onEditar, ocupado, etiquetaEditar, claseBoton, className = '',
}) {
    const clase = `${formatos[formato]} ${className}`.trim();
    const contenido = <><h3 className="fw-bold mb-0">{titulo}{insignia && <> {insignia}</>}</h3>{children}</>;
    const cuerpo = <>
        {media}
        {formato === 'horizontal' ? <div className="flex-grow-1 text-break">{contenido}</div>
            : formato === 'lista' ? <div>{contenido}</div> : contenido}
        {onEditar && <Boton className={claseBoton} disabled={ocupado} aria-label={etiquetaEditar} onClick={onEditar}>Editar</Boton>}
    </>;
    return formato === 'lista' ? <Element className={clase}>{cuerpo}</Element>
        : <Panel as={Element} className={clase}>{cuerpo}</Panel>;
}
