import React, { useState } from 'react';
import { Boton, Panel } from '../../compartido/ui/Panel';
import { cuerpoDefinicion } from '../../compartido/autoria/definicion';
import { etiqueta, Selector } from '../../compartido/autoria/CamposShooter';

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
    try {
      const datos = { ...carta };
      delete datos.version;
      const eventos = secuencia.map(({ variables, ...evento }) => ({
        ...evento, variables: variables?.trim() ? JSON.parse(variables) : {},
      }));
      setResultado(await solicitar('/preview', {
        method: 'POST',
        body: {
          ...(estadosIniciales ? { estados: estadosIniciales } : { carta: {
            ...cuerpoDefinicion(datos), id: datos.id || 'carta_de_prueba',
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
    <Panel className="d-flex flex-column gap-3">
      <h3 className="fw-bold fs-5 mb-0">Simular ciclo de efectos</h3>
      <p>{estadosIniciales ? 'Continuación · ' + estadosIniciales.length + ' estados iniciales' : 'Nueva simulación con esta carta'}</p>
      {estadosIniciales && <Boton className="align-self-start" disabled={simulando} onClick={() => {
        setEstadosIniciales(null);
        setSecuencia([eventoInicial]);
        setResultado(null);
        setError('');
      }}>Comenzar de nuevo</Boton>}
      {secuencia.map((evento, indice) => (
        <fieldset key={indice}>
          <legend className="fs-6 fw-bold">Evento {indice + 1}</legend>
          <div className="row g-2 row-cols-1 row-cols-md-3">
            <label>Momento
              <Selector value={evento.momento}
                opciones={catalogo.momentos.map(({ id, etiqueta: label }) => ({ value: id, label }))}
                onChange={(momento) => actualizarEvento(indice, { momento })} />
            </label>
            {['mano', 'turno', 'jugada', 'ataque'].map((eje) => (
              <label key={eje}>{etiqueta(eje)}
                <input className="form-control" type="number" min={0} value={evento[eje]}
                  onChange={(event) => actualizarEvento(indice, { [eje]: Number(event.target.value) })} />
              </label>
            ))}
            <label>Variables del evento (JSON)
              <input className="form-control" placeholder="{}" value={evento.variables ?? ''}
                onChange={(event) => actualizarEvento(indice, { variables: event.target.value })} />
            </label>
          </div>
          {secuencia.length > 1 && <Boton className="mt-2" onClick={() => {
            setSecuencia(secuencia.filter((_, posicion) => posicion !== indice));
            setResultado(null);
          }}>Quitar evento {indice + 1}</Boton>}
        </fieldset>
      ))}
      <div className="d-flex flex-wrap gap-2">
        <Boton disabled={secuencia.length >= 100}
          onClick={() => setSecuencia([...secuencia, { ...secuencia.at(-1), variables: '' }])}>Agregar evento</Boton>
        <Boton disabled={simulando} onClick={simular}>Simular</Boton>
      </div>
      {resultado && <Boton className="align-self-start" disabled={simulando} onClick={() => {
        setEstadosIniciales(resultado.estados);
        setSecuencia([{ ...secuencia.at(-1), variables: '' }]);
        setResultado(null);
      }}>Continuar desde el último estado</Boton>}
      {error && <p className="alert alert-danger mb-0" role="alert">{error}</p>}
      {resultado?.pasos.map((paso, indice) => (
        <section key={indice} className="d-flex flex-column gap-2 border rounded p-3">
          <h4 className="fw-bold mb-0">{catalogo.momentos.find(({ id }) => id === paso.momento)?.etiqueta}</h4>
          <p>Acciones emitidas {paso.ejecutadas.map(({ accion }) => etiqueta(accion.accion_id)).join(', ') || 'ninguna'}</p>
          <h5 className="fw-semibold mb-0">Estados visibles</h5>
          {paso.estados.length === 0 && <p>Sin estados visibles.</p>}
          <ul className="d-flex flex-column gap-2 mb-0 list-unstyled">
            {paso.estados.map((estado) => (
              <li key={estado.id} className="d-flex align-items-start gap-3">
                {estado.imagen && <img src={estado.imagen} alt="" width={32} height={32} className="rounded object-fit-cover flex-shrink-0" />}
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
    </Panel>
  );
}
