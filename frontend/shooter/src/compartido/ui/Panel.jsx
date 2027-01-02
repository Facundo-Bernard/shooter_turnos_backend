import React from 'react';

export function Panel({as: Element = 'section', className = '', titulo, tituloId, children, ...props}) {
    return <Element className={`card shooter-surface p-3 ${className}`.trim()} {...props}>
        {titulo != null && <h2 id={tituloId}>{titulo}</h2>}
        {children}
    </Element>;
}

const variantes = {
    primaria: 'btn-primary shooter-primary',
    secundaria: 'btn-secondary shooter-button',
    discreta: 'btn-outline-secondary',
};

export function Boton({type = 'button', principal = false, variante = principal ? 'primaria' : 'secundaria', className = '', seleccionado, ...props}) {
    const estilo = variantes[variante];
    return <button type={type} aria-pressed={seleccionado}
        className={`btn ${estilo}${seleccionado === undefined ? '' : ' shooter-toggle'} ${className}`.trim()} {...props}/>;
}

export function EstadoVista({estado, mensaje, onReintentar, className = ''}) {
    if (!mensaje) return null;
    const error = estado === 'error';
    const estilo = error ? 'alert alert-danger' : estado === 'exito' ? 'alert alert-success' : '';
    return <div className={`${estilo} ${className}`.trim()}>
        <p className="mb-0" role={error ? 'alert' : 'status'}>{mensaje}</p>
        {onReintentar && <Boton className="mt-2" onClick={onReintentar}>Reintentar</Boton>}
    </div>;
}

export function Tabla({nombre, children, className = '', claseTabla = ''}) {
    return <div className={`shooter-table table-responsive ${className}`.trim()} role="region" aria-label={nombre} tabIndex={0}>
        <table className={`table table-sm text-start mb-0 ${claseTabla}`.trim()}>{children}</table>
    </div>;
}

export function ControlesOrden({
    subir, bajar, quitar, ordenar = true, etiquetas = {}, claseBoton, className = 'd-flex flex-wrap gap-2',
}) {
    return <div className={className}>
        {ordenar && <>
            <Boton className={claseBoton} aria-label={etiquetas.subir} disabled={!subir} onClick={subir}>Subir</Boton>
            <Boton className={claseBoton} aria-label={etiquetas.bajar} disabled={!bajar} onClick={bajar}>Bajar</Boton>
        </>}
        <Boton className={claseBoton} aria-label={etiquetas.quitar} disabled={!quitar} onClick={quitar}>Quitar</Boton>
    </div>;
}

export function Casilla({marcada, onCambiar, children, className, title, ...props}) {
    return <label className={className} title={title}>
        <input className="form-check-input" type="checkbox" checked={marcada}
            onChange={evento => onCambiar(evento.target.checked)} {...props}/> {children}
    </label>;
}

export function PanelDesplegable({titulo, inicialmenteAbierto, className = '', resumenClase = 'btn btn-secondary', children}) {
    return <details className={className} open={inicialmenteAbierto}>
        <summary className={resumenClase}>{titulo}</summary>
        {children}
    </details>;
}
