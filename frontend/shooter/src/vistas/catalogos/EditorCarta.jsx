import React from 'react';
import { Boton, ControlesOrden, Panel } from '../../compartido/ui/Panel';
import { Campo, CampoParametro, EditorCondicion, Entrada, Selector } from '../../compartido/autoria/CamposShooter';
import { conClave, habilitado, inicializarParametros, nuevaAccion, nuevaCondicion, requerido } from '../../compartido/autoria/definicion';
import { moverEn, quitarEn, reemplazarEn } from '../../compartido/autoria/edicion';

const bloque = 'd-flex flex-column gap-3';

function EditorAccion({ accion, catalogo, onChange }) {
  const definicion = catalogo.acciones.find(({ id }) => id === accion.accion_id);

  function cambiarAccion(accion_id) {
    const nuevaDefinicion = catalogo.acciones.find(({ id }) => id === accion_id);
    onChange({ ...accion, accion_id, parametros: inicializarParametros(nuevaDefinicion) });
  }

  function cambiarParametro(id, valor) {
    const parametros = inicializarParametros(definicion, { ...accion.parametros, [id]: valor });
    onChange({ ...accion, parametros });
  }

  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3 row-cols-1 row-cols-md-3">
        <Campo titulo="Acción">
          <Selector value={accion.accion_id} opciones={catalogo.acciones.map(({ id, etiqueta: label }) => ({ value: id, label }))}
            onChange={cambiarAccion} />
        </Campo>
        <Campo titulo="Disparador">
          <Selector value={accion.disparador} opciones={catalogo.momentos.map(({ id, etiqueta }) => ({ value: id, label: etiqueta }))}
            onChange={(disparador) => onChange({ ...accion, disparador })} />
        </Campo>
        <Campo titulo="Duración">
          <Selector value={accion.duracion} opciones={catalogo.duraciones}
            onChange={(duracion) => onChange({ ...accion, duracion, turnos: duracion === 'n_turnos' ? 1 : null })} />
        </Campo>
        {accion.duracion === 'n_turnos' && (
          <Campo titulo="Cantidad de turnos">
            <Entrada type="number" min={1} max={1000} required value={accion.turnos}
              onChange={(event) => onChange({ ...accion, turnos: event.target.value === '' ? '' : event.target.valueAsNumber })} />
          </Campo>
        )}
      </div>
      <div className="row g-3 row-cols-1 row-cols-md-2 row-cols-xl-3">
        {definicion.campos.filter((campo) => habilitado(campo, accion.parametros)).map((campo) => (
          campo.id === 'estado_id' ? (
            <Campo key={campo.id} titulo="Efecto o pasiva">
              <Selector required value={accion.parametros.estado_id ?? ''} opciones={[
                { value: '', label: 'Elegí un efecto o pasiva' },
                ...(accion.parametros.estado_id && !catalogo.efectos.some(({ id }) => id === accion.parametros.estado_id)
                  ? [{ value: accion.parametros.estado_id, label: accion.parametros.estado_id }] : []),
                ...catalogo.efectos.map(({ id, nombre }) => ({ value: id, label: nombre })),
              ]} onChange={(valor) => cambiarParametro(campo.id, valor)} />
            </Campo>
          ) : <CampoParametro key={campo.id} campo={{ ...campo, requerido: requerido(campo, accion.parametros) }} catalogo={catalogo} valor={accion.parametros[campo.id]}
            onChange={(valor) => cambiarParametro(campo.id, valor)} />
        ))}
      </div>
      <div className="d-flex flex-wrap gap-3">
        <label className="form-check small">
          <input className="form-check-input" type="checkbox" checked={accion.recurrente} onChange={(event) => onChange({ ...accion, recurrente: event.target.checked })} />
          Repetir mientras dure
        </label>
        <label className="form-check small">
          <input className="form-check-input" type="checkbox" checked={Boolean(accion.condicion)}
            onChange={(event) => onChange({ ...accion, condicion: event.target.checked ? nuevaCondicion(catalogo) : null })} />
          Agregar condición
        </label>
      </div>
      {accion.condicion && (
        <EditorCondicion condicion={accion.condicion} catalogo={catalogo}
          onChange={(condicion) => onChange({ ...accion, condicion })} />
      )}
    </div>
  );
}

export default function EditorCarta({ carta, catalogo, onChange, onSubmit, onCancel, guardando }) {
  function cambiarCampo(campo, valor) {
    onChange({ ...carta, [campo]: valor });
  }

  const efecto = Boolean(carta.tipo);
  function moverAccion(indice, delta) {
    cambiarCampo('acciones', moverEn(carta.acciones, indice, indice + delta));
  }

  return (
    <form className="d-flex flex-column gap-3" onSubmit={onSubmit}>
      <Panel as="fieldset" className={bloque} disabled={guardando}>
        <legend className="px-2 fs-5 fw-bold">{efecto ? (carta.id ? 'Editar efecto o pasiva' : 'Nuevo efecto o pasiva') : (carta.id ? 'Editar carta' : 'Nueva carta')}</legend>
        <div className="row g-3 row-cols-1 row-cols-md-2">
          <Campo titulo="Nombre">
            <Entrada required maxLength={160} value={carta.nombre} onChange={(event) => cambiarCampo('nombre', event.target.value)} />
          </Campo>
          {efecto ? (
            <Campo titulo="Tipo">
              <Selector opciones={['efecto', 'pasiva']} value={carta.tipo} onChange={(tipo) => cambiarCampo('tipo', tipo)} />
            </Campo>
          ) : <>
          <Campo titulo="Categoría">
            <Selector opciones={catalogo.categorias} value={carta.categoria}
              onChange={(categoria) => cambiarCampo('categoria', categoria)} />
          </Campo>
          <Campo titulo="Grupo de arma (opcional)">
            <Entrada maxLength={160} value={carta.grupo_arma ?? ''}
              onChange={(event) => cambiarCampo('grupo_arma', event.target.value || null)} />
          </Campo>
          <Campo titulo="Rareza (opcional)">
            <Selector optional opciones={[1, 2, 3, 4].map(value => ({ value, label: '★'.repeat(value) }))}
              value={carta.rareza} onChange={valor => cambiarCampo('rareza', valor ? Number(valor) : null)} />
          </Campo>
          </>}
          <Campo titulo={efecto ? 'Imagen pequeña (URL o ruta)' : 'Arte (URL o ruta)'}>
            <Entrada maxLength={2048} value={efecto ? carta.imagen : carta.arte} onChange={(event) => cambiarCampo(efecto ? 'imagen' : 'arte', event.target.value)} />
          </Campo>
          <Campo titulo="Descripción">
            <textarea rows={2} maxLength={2000} className="form-control"
              value={carta.descripcion} onChange={(event) => cambiarCampo('descripcion', event.target.value)} />
          </Campo>
        </div>
        {!efecto && <div className="d-flex flex-column gap-3">
          <h3 className="fw-semibold mb-0">Requisitos de uso</h3>
          {carta.requisitos.map((requisito, indice) => (
            <div key={requisito.claveEditor} className="d-flex flex-column gap-2 border-start ps-3">
              <EditorCondicion condicion={requisito} catalogo={catalogo}
                onChange={(nuevo) => cambiarCampo('requisitos', reemplazarEn(carta.requisitos, indice, nuevo))} />
              <Boton className="align-self-start" onClick={() => cambiarCampo('requisitos', quitarEn(carta.requisitos, indice))}>
                Quitar requisito {indice + 1}
              </Boton>
            </div>
          ))}
          <Boton className="align-self-start" disabled={carta.requisitos.length >= 20}
            onClick={() => cambiarCampo('requisitos', [...carta.requisitos, conClave(nuevaCondicion(catalogo))])}>
            Agregar requisito
          </Boton>
        </div>}
      </Panel>
      <fieldset className="d-flex flex-column gap-3" disabled={guardando}>
        <legend className="mb-3 fs-5 fw-bold">{efecto ? 'Acciones del efecto o pasiva' : 'Acciones de la carta'}</legend>
        {carta.acciones.map((accion, indice) => (
          <Panel key={accion.claveEditor} className={bloque} aria-label={'Acción ' + (indice + 1)}>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <h3 className="fw-semibold mb-0">Acción {indice + 1}</h3>
              <ControlesOrden subir={indice > 0 ? () => moverAccion(indice, -1) : undefined}
                bajar={indice < carta.acciones.length - 1 ? () => moverAccion(indice, 1) : undefined}
                quitar={carta.acciones.length > 1
                  ? () => cambiarCampo('acciones', quitarEn(carta.acciones, indice))
                  : undefined}/>
            </div>
            <EditorAccion accion={accion} catalogo={catalogo}
              onChange={(nueva) => cambiarCampo('acciones', reemplazarEn(carta.acciones, indice, nueva))} />
          </Panel>
        ))}
        <Boton className="align-self-start" disabled={carta.acciones.length >= 50}
          onClick={() => cambiarCampo('acciones', [...carta.acciones, nuevaAccion(catalogo)])}>Agregar acción</Boton>
      </fieldset>
      <div className="d-flex flex-wrap gap-3">
        <Boton type="submit" disabled={guardando} principal>
          {guardando ? 'Guardando…' : (efecto ? 'Guardar efecto o pasiva' : 'Guardar carta')}
        </Boton>
        <Boton disabled={guardando} onClick={onCancel}>Cancelar</Boton>
      </div>
    </form>
  );
}
