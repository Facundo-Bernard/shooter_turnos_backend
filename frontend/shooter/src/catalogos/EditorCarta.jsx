import React from 'react';
import { Campo, CampoParametro, EditorCondicion, Entrada, Selector, nuevaCondicion } from './CamposShooter';

export const boton = 'shooter-button';
const bloque = 'space-y-4 shooter-surface';

export function quitarClave(item) {
  const datos = {...item};
  delete datos.claveEditor;
  return datos;
}

let ultimaClave = 0;
export function conClave(item) {
  ultimaClave += 1;
  return { ...item, claveEditor: ultimaClave };
}

function coincide(reglas, parametros) {
  return reglas.some((regla) => Object.entries(regla).every(([clave, valor]) => (
    Array.isArray(valor) ? valor.includes(parametros[clave]) : parametros[clave] === valor
  )));
}

function habilitado(campo, parametros) {
  return !campo.depende_de.length || coincide(campo.depende_de, parametros);
}

function requerido(campo, parametros) {
  return campo.requerido || coincide(campo.requerido_en, parametros);
}

function inicializarParametros(definicion, anteriores = {}) {
  const parametros = {};
  for (const campo of definicion.campos) {
    if (!habilitado(campo, parametros)) continue;
    if (anteriores[campo.id] !== undefined) parametros[campo.id] = anteriores[campo.id];
    else if (requerido(campo, parametros) && campo.tipo === 'seleccion') parametros[campo.id] = campo.opciones[0];
    else if (requerido(campo, parametros) && campo.tipo === 'valor') parametros[campo.id] = { tipo: 'fijo', valor: 0 };
    else if (requerido(campo, parametros) && campo.tipo === 'booleano') parametros[campo.id] = false;
  }
  return parametros;
}

export function nuevaAccion(catalogo) {
  const definicion = catalogo.acciones[0];
  return conClave({
    accion_id: definicion.id, parametros: inicializarParametros(definicion),
    disparador: 'AL_EJECUTAR_CARTA', duracion: 'instantanea', turnos: null, recurrente: false, condicion: null,
  });
}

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
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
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
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
      <div className="flex flex-wrap gap-4">
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={accion.recurrente} onChange={(event) => onChange({ ...accion, recurrente: event.target.checked })} />
          Repetir mientras dure
        </label>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={Boolean(accion.condicion)}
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

function actualizarLista(lista, indice, elemento) {
  return lista.map((actual, pos) => pos === indice ? elemento : actual);
}

export default function EditorCarta({ carta, catalogo, onChange, onSubmit, onCancel, guardando }) {
  function cambiarCampo(campo, valor) {
    onChange({ ...carta, [campo]: valor });
  }

  const efecto = Boolean(carta.tipo);
  function moverAccion(indice, delta) {
    const acciones = [...carta.acciones];
    const destino = indice + delta;
    [acciones[indice], acciones[destino]] = [acciones[destino], acciones[indice]];
    cambiarCampo('acciones', acciones);
  }

  return (
    <form className="space-y-5" onSubmit={onSubmit}>
      <fieldset className={bloque} disabled={guardando}>
        <legend className="px-2 text-lg font-bold">{efecto ? (carta.id ? 'Editar efecto o pasiva' : 'Nuevo efecto o pasiva') : (carta.id ? 'Editar carta' : 'Nueva carta')}</legend>
        <div className="grid gap-3 md:grid-cols-2">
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
            <textarea rows={2} maxLength={2000} className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white"
              value={carta.descripcion} onChange={(event) => cambiarCampo('descripcion', event.target.value)} />
          </Campo>
        </div>
        {!efecto && <div className="space-y-3">
          <h3 className="font-semibold">Requisitos de uso</h3>
          {carta.requisitos.map((requisito, indice) => (
            <div key={requisito.claveEditor} className="space-y-2 border-l border-white/15 pl-3">
              <EditorCondicion condicion={requisito} catalogo={catalogo}
                onChange={(nuevo) => cambiarCampo('requisitos', actualizarLista(carta.requisitos, indice, nuevo))} />
              <button type="button" className={boton} onClick={() => cambiarCampo('requisitos', carta.requisitos.filter((_, pos) => pos !== indice))}>
                Quitar requisito {indice + 1}
              </button>
            </div>
          ))}
          <button type="button" className={boton} disabled={carta.requisitos.length >= 20}
            onClick={() => cambiarCampo('requisitos', [...carta.requisitos, conClave(nuevaCondicion(catalogo))])}>
            Agregar requisito
          </button>
        </div>}
      </fieldset>
      <fieldset className="space-y-4" disabled={guardando}>
        <legend className="mb-3 text-lg font-bold">{efecto ? 'Acciones del efecto o pasiva' : 'Acciones de la carta'}</legend>
        {carta.acciones.map((accion, indice) => (
          <section key={accion.claveEditor} className={bloque} aria-label={'Acción ' + (indice + 1)}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Acción {indice + 1}</h3>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={boton} disabled={indice === 0} onClick={() => moverAccion(indice, -1)}>Subir</button>
                <button type="button" className={boton} disabled={indice === carta.acciones.length - 1} onClick={() => moverAccion(indice, 1)}>Bajar</button>
                <button type="button" className={boton} disabled={carta.acciones.length === 1}
                  onClick={() => cambiarCampo('acciones', carta.acciones.filter((_, pos) => pos !== indice))}>Quitar</button>
              </div>
            </div>
            <EditorAccion accion={accion} catalogo={catalogo}
              onChange={(nueva) => cambiarCampo('acciones', actualizarLista(carta.acciones, indice, nueva))} />
          </section>
        ))}
        <button type="button" className={boton} disabled={carta.acciones.length >= 50}
          onClick={() => cambiarCampo('acciones', [...carta.acciones, nuevaAccion(catalogo)])}>Agregar acción</button>
      </fieldset>
      <div className="flex gap-3">
        <button type="submit" disabled={guardando} className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">
          {guardando ? 'Guardando…' : (efecto ? 'Guardar efecto o pasiva' : 'Guardar carta')}
        </button>
        <button type="button" disabled={guardando} className={boton} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}
