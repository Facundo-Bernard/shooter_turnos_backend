import React from 'react';

export function Panel({as: Element = 'section', className = '', ...props}) {
    return <Element className={('card shooter-surface p-3 ' + className).trim()} {...props}/>;
}

const variantes = {
    primaria: 'btn-primary shooter-primary',
    secundaria: 'btn-secondary shooter-button',
    discreta: 'btn-outline-secondary',
};

export function Boton({type = 'button', principal = false, variante = principal ? 'primaria' : 'secundaria', className = '', ...props}) {
    const estilo = variantes[variante];
    return <button type={type} className={`btn ${estilo} ${className}`.trim()} {...props}/>;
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

export function Tabla({nombre, children}) {
    return <div className="shooter-table table-responsive" role="region" aria-label={nombre} tabIndex={0}>
        <table className="table table-sm text-start mb-0">{children}</table>
    </div>;
}

export function ControlesOrden({subir, bajar, quitar, className = 'd-flex flex-wrap gap-2'}) {
    return <div className={className}>
        <Boton disabled={!subir} onClick={subir}>Subir</Boton>
        <Boton disabled={!bajar} onClick={bajar}>Bajar</Boton>
        <Boton disabled={!quitar} onClick={quitar}>Quitar</Boton>
    </div>;
}

export function PanelDesplegable({titulo, inicialmenteAbierto, className = '', resumenClase = 'btn btn-secondary', children}) {
    return <details className={className} open={inicialmenteAbierto}>
        <summary className={resumenClase}>{titulo}</summary>
        {children}
    </details>;
}
