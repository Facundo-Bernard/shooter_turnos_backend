import React from 'react';

export function Panel({as: Element = 'section', className = '', ...props}) {
    return <Element className={('shooter-surface ' + className).trim()} {...props}/>;
}

export function Boton({type = 'button', principal = false, ...props}) {
    return <button type={type} className={principal ? 'shooter-primary' : 'shooter-button'} {...props}/>;
}

export function Tabla({nombre, children}) {
    return <div className="shooter-table" role="region" aria-label={nombre} tabIndex={0}>
        <table className="w-full text-left">{children}</table>
    </div>;
}
