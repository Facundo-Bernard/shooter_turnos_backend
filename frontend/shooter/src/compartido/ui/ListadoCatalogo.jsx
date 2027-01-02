import React from 'react';
import {Boton, EstadoVista} from './Panel';

export default function ListadoCatalogo({
    titulo, registros, cargando, errorLista, hayMas, recargar, cargarMas,
    mensajeCarga, mensajeVacio, ocupado, className, as: Contenedor = 'section', renderRegistro,
}) {
    return <>
        <h2 className="mt-4 mb-3">{titulo}</h2>
        {errorLista ? <EstadoVista estado="error" mensaje={errorLista} onReintentar={() => recargar()}/>
            : cargando ? <EstadoVista estado="cargando" mensaje={mensajeCarga}/>
                : !registros.length && <EstadoVista estado="vacio" mensaje={mensajeVacio}/>}
        <Contenedor className={className}>{registros.map(renderRegistro)}</Contenedor>
        {hayMas && <Boton className="mt-3" disabled={cargando || ocupado} onClick={cargarMas}>Ver más</Boton>}
    </>;
}
