import React from 'react';

export default function CampoCatalogo({id, titulo, className, error, as: Control = 'input', ...props}) {
    const idError = id + '-error';
    return <label className={className} htmlFor={id}>
        {titulo}
        <Control id={id} className={`form-control${error ? ' is-invalid' : ''}`}
            aria-invalid={error ? true : undefined} aria-describedby={error ? idError : undefined} {...props}/>
        {error && <span id={idError} className="invalid-feedback">{error}</span>}
    </label>;
}
