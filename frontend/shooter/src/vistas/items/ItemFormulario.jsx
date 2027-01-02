import React from 'react';
import {Boton, Casilla, EstadoVista, Panel} from '../../compartido/ui/Panel';
import {gruposAcciones} from './itemsApi';
import CampoCatalogo, {CamposCatalogo} from '../../compartido/ui/CampoCatalogo';

const campos = [
    ['nombre', 'Nombre', {required: true, maxLength: 160}],
    ['descripcion', 'Descripción', {as: 'textarea', maxLength: 2000}],
    ['rareza', 'Rareza (opcional)', {maxLength: 160}],
    ['imagen', 'Imagen (URL o ruta, opcional)', {maxLength: 2048}],
];

function AccionesItem({form, acciones, conocidas, errores, errorAcciones, onReintentar, onMarcar, onAjustar}) {
    return <div className="item-acciones col-12" role="group" aria-labelledby="item-acciones-titulo"
        aria-describedby={errores.idacciones ? 'item-acciones-error' : undefined}>
        <h3 className="fw-bold fs-6 mb-2" id="item-acciones-titulo">Acciones del ítem</h3>
        {errores.idacciones && <p id="item-acciones-error" className="text-danger">{errores.idacciones}</p>}
        <div className="row g-3 row-cols-1 row-cols-lg-2">
            {errorAcciones ? <EstadoVista estado="error" mensaje={errorAcciones} onReintentar={onReintentar}/>
                : !acciones && <EstadoVista estado="cargando" mensaje="Cargando catálogo de acciones…"/>}
            {acciones && gruposAcciones.map(([grupo, titulo]) => <div key={grupo}>
                <h3>{titulo}</h3>
                {(acciones[grupo] || []).length ? acciones[grupo].map(({id, etiqueta, descripcion, parametros}) => <div key={id}>
                    <Casilla className="form-check" marcada={form.idacciones.includes(id)} onCambiar={() => onMarcar(id)}>
                        {etiqueta} {descripcion && <small className="text-body-secondary">· {descripcion}</small>}
                    </Casilla>
                    {form.idacciones.includes(id) && Object.entries(parametros || {}).map(([clave, campo]) => {
                        return <CampoCatalogo className="d-block mb-2" key={clave} id={`item-parametro-${id}-${clave}`}
                            titulo={campo.etiqueta} error={errores[`parametros.${id}.${clave}`]} type="number"
                            required step={1} min={campo.minimo} max={campo.maximo}
                            value={form.parametros[id]?.[clave] ?? campo.valor} onChange={event => onAjustar(id, clave, event.target.value)}/>;
                    })}
                </div>) : <p>Sin acciones disponibles.</p>}
            </div>)}
            {form.idacciones.filter(id => !conocidas.has(id)).map(id => <div key={id}><Casilla className="form-check" marcada onCambiar={() => onMarcar(id)}>{id}</Casilla></div>)}
        </div>
    </div>;
}

export default function ItemFormulario({form, editando, acciones, conocidas, guardando, errores, errorAcciones, nombre,
    onCambiar, onMarcar, onAjustar, onSubmit, onLimpiar, onReintentar}) {
    return <Panel as="form" onSubmit={onSubmit}>
        <fieldset disabled={guardando} className="row g-3">
            <h2 className="col-12 mb-0">{editando ? 'Editar ítem' : 'Crear ítem'}</h2>
            <CamposCatalogo campos={campos} prefijo="item" valores={form} errores={errores} onCambiar={onCambiar}
                nombreRef={nombre} className="col-sm-6"/>
            {form.imagen && <div className="col-12"><img width={96} height={96} src={form.imagen} alt="Vista previa del ítem" referrerPolicy="no-referrer"/></div>}
            <AccionesItem {...{form, acciones, conocidas, errores, errorAcciones, onMarcar, onAjustar, onReintentar}}/>
            <div className="col-12 d-flex flex-wrap gap-2">
                <Boton type="submit" principal disabled={!acciones}>{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar ítem'}</Boton>
                <Boton onClick={onLimpiar}>Limpiar</Boton>
            </div>
        </fieldset>
    </Panel>;
}
