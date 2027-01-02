import React, {useId} from 'react';

export default function CampoCatalogo({
    id, titulo, className, error, ayuda, as: Control = 'input', 'aria-describedby': descripcion, ...props
}) {
    const generado = useId();
    const campo = id ?? generado;
    const idError = campo + '-error';
    const idAyuda = campo + '-ayuda';
    const referencias = [descripcion, ayuda && idAyuda, error && idError].filter(Boolean).join(' ');
    return <label className={className} htmlFor={campo}>
        {titulo}
        <Control id={campo} className={`form-control${error ? ' is-invalid' : ''}`}
            aria-invalid={error ? true : undefined} aria-describedby={referencias || undefined} {...props}/>
        {ayuda && <span className="form-text" id={idAyuda}>{ayuda}</span>}
        {error && <span id={idError} className="invalid-feedback">{error}</span>}
    </label>;
}

export function CamposCatalogo({campos, prefijo, valores, errores, onCambiar, nombreRef, className}) {
    return campos.map(([campo, titulo, props]) => <CampoCatalogo key={campo} id={`${prefijo}-${campo}`}
        titulo={titulo} className={className} ref={campo === 'nombre' ? nombreRef : undefined}
        value={valores[campo]} error={errores[campo]} onChange={e => onCambiar(campo, e.target.value)} {...props}/>);
}
