import React, { useState } from 'react';
import { boton, quitarClave } from './EditorCarta';
import { etiqueta, Selector } from './CamposShooter';

const eventoInicial = { momento: 'AL_EJECUTAR_CARTA', mano: 1, turno: 1, jugada: 1, ataque: 0 };

export default function PreviewShooter({ carta, catalogo, solicitar }) {
  const [secuencia, setSecuencia] = useState([eventoInicial]);
  const [estadosIniciales, setEstadosIniciales] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  const [simulando, setSimulando] = useState(false);

  function actualizarEvento(indice, cambio) {
    setSecuencia(secuencia.map((evento, posicion) => posicion === indice ? { ...evento, ...cambio } : evento));
    setResultado(null);
  }

  async function simular() {
    setSimulando(true);
    setError('');
    setResultado(null);
    const datos = {...carta};
    delete datos.version;
    try {
      const eventos = secuencia.map(({ variables, ...evento }) => ({
        ...evento, variables: variables?.trim() ? JSON.parse(variables) : {},
      }));
      setResultado(await solicitar('/preview', {
        method: 'POST',
        body: {
          ...(estadosIniciales ? { estados: estadosIniciales } : { carta: {
            ...datos, id: datos.id || 'carta_de_prueba', grupo_arma: datos.grupo_arma?.trim() || null,
            acciones: datos.acciones.map(quitarClave), requisitos: datos.requisitos.map(quitarClave),
          } }),
          secuencia: eventos,
        },
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSimulando(false);
    }
  }

  return (
    <section className="space-y-3 shooter-surface">
      <h3 className="text-lg font-bold">Simular ciclo de efectos</h3>
      <p>{estadosIniciales ? 'Continuación · ' + estadosIniciales.length + ' estados iniciales' : 'Nueva simulación con esta carta'}</p>
      {estadosIniciales && <button type="button" className={boton} disabled={simulando} onClick={() => {
        setEstadosIniciales(null);
        setSecuencia([eventoInicial]);
        setResultado(null);
        setError('');
      }}>Comenzar de nuevo</button>}
      {secuencia.map((evento, indice) => (
        <fieldset key={indice} className="grid gap-2 md:grid-cols-3">
          <legend>Evento {indice + 1}</legend>
          <label>Momento
            <Selector value={evento.momento}
              opciones={catalogo.momentos.map(({ id, etiqueta: label }) => ({ value: id, label }))}
              onChange={(momento) => actualizarEvento(indice, { momento })} />
          </label>
          {['mano', 'turno', 'jugada', 'ataque'].map((eje) => (
            <label key={eje}>{etiqueta(eje)}
              <input className="block w-full rounded bg-slate-950 p-2" type="number" min={0} value={evento[eje]}
                onChange={(event) => actualizarEvento(indice, { [eje]: Number(event.target.value) })} />
            </label>
          ))}
          <label>Variables del evento (JSON)
            <input className="block w-full rounded bg-slate-950 p-2" placeholder="{}" value={evento.variables ?? ''}
              onChange={(event) => actualizarEvento(indice, { variables: event.target.value })} />
          </label>
          {secuencia.length > 1 && <button type="button" className={boton} onClick={() => {
            setSecuencia(secuencia.filter((_, posicion) => posicion !== indice));
            setResultado(null);
          }}>Quitar evento {indice + 1}</button>}
        </fieldset>
      ))}
      <div className="flex gap-2">
        <button type="button" className={boton} disabled={secuencia.length >= 100}
          onClick={() => setSecuencia([...secuencia, { ...secuencia.at(-1), variables: '' }])}>Agregar evento</button>
        <button type="button" className={boton} disabled={simulando} onClick={simular}>Simular</button>
      </div>
      {resultado && <button type="button" className={boton} disabled={simulando} onClick={() => {
        setEstadosIniciales(resultado.estados);
        setSecuencia([{ ...secuencia.at(-1), variables: '' }]);
        setResultado(null);
      }}>Continuar desde el último estado</button>}
      {error && <p role="alert">{error}</p>}
      {resultado?.pasos.map((paso, indice) => (
        <section key={indice} className="space-y-2 rounded border border-white/10 p-3">
          <h4 className="font-bold">{catalogo.momentos.find(({ id }) => id === paso.momento)?.etiqueta}</h4>
          <p>Acciones emitidas {paso.ejecutadas.map(({ accion }) => etiqueta(accion.accion_id)).join(', ') || 'ninguna'}</p>
          <h5 className="font-semibold">Estados visibles</h5>
          {paso.estados.length === 0 && <p>Sin estados visibles.</p>}
          <ul className="space-y-2">
            {paso.estados.map((estado) => (
              <li key={estado.id} className="flex items-start gap-3">
                {estado.imagen && <img src={estado.imagen} alt="" className="size-8 rounded object-cover" />}
                <div>
                  <p>{estado.nombre} · {etiqueta(estado.estado)} · {etiqueta(estado.accion.duracion)}</p>
                  {estado.descripcion && <p>{estado.descripcion}</p>}
                  <p>{etiqueta(estado.origen.tipo)} {estado.origen.id} · {etiqueta(estado.accion.disparador)}
                    {estado.usos_restantes !== null && ' · usos restantes ' + estado.usos_restantes}</p>
                  <p>Mano {estado.ventana.mano} · turno {estado.ventana.turno} · jugada {estado.ventana.jugada}</p>
                  {estado.accion.condicion && <p>{estado.accion.condicion.variable} · {etiqueta(estado.accion.condicion.comparador)} · {String(estado.accion.condicion.valor)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
