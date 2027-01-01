import {PanelDesplegable} from '../ui/Panel';
import React, {createContext, useContext, useEffect, useState} from 'react';
import {glosario} from './glosario';

const clave = 'shooter.glosario.visibilidad';
const terminos = Object.entries(glosario);
const ContextoGlosario = createContext(null);

function leerPreferencias() {
    try {
        const guardadas = JSON.parse(localStorage.getItem(clave));
        return Object.fromEntries(terminos.map(([id, termino]) => [
            id, typeof guardadas?.[id] === 'boolean' ? guardadas[id] : termino.mostrar,
        ]));
    } catch {
        return Object.fromEntries(terminos.map(([id, termino]) => [id, termino.mostrar]));
    }
}

export function PreferenciasGlosario({children}) {
    const [mostrar, setMostrar] = useState(leerPreferencias);
    useEffect(() => {
        try {
            localStorage.setItem(clave, JSON.stringify(mostrar));
        } catch {
            // El selector sigue funcionando durante esta sesión.
        }
    }, [mostrar]);
    function cambiar(id, visible) {
        setMostrar(anterior => ({...anterior, [id]: visible}));
    }
    return <ContextoGlosario.Provider value={{mostrar, cambiar}}>{children}</ContextoGlosario.Provider>;
}

export function useVisibilidadGlosario() {
    return useContext(ContextoGlosario)?.mostrar;
}

export function SelectorGlosario() {
    const {mostrar, cambiar} = useContext(ContextoGlosario);
    const cantidad = Object.values(mostrar).filter(Boolean).length;
    return <PanelDesplegable className="selector-glosario" titulo={<>Glosario <span>({cantidad} de {terminos.length})</span></>}>
        <fieldset className="selector-glosario-opciones">
            <legend>Términos que querés resaltar</legend>
            {terminos.map(([id, termino]) => <label className="d-flex align-items-center gap-2 p-1" key={id}>
                <input className="form-check-input m-0" type="checkbox" checked={mostrar[id]} onChange={e => cambiar(id, e.target.checked)}/>
                <span style={{color: mostrar[id] ? termino.color : undefined}}>{termino.etiqueta}</span>
            </label>)}
        </fieldset>
    </PanelDesplegable>;
}
