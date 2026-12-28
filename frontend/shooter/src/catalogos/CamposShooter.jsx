import React from 'react';
const claseCampo = 'w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-60';

export function etiqueta(valor) {
  return valor.toLowerCase().replaceAll('_', ' ');
}

export function Campo({ titulo, children }) {
  return (
    <label className="block space-y-1 text-sm font-medium text-slate-300">
      <span>{titulo}</span>
      {children}
    </label>
  );
}

export function Entrada(props) {
  return <input className={claseCampo} {...props} />;
}

export function Selector({ opciones, value, onChange, optional = false, ...props }) {
  return (
    <select className={claseCampo} value={value ?? ''} onChange={(event) => onChange(event.target.value)} {...props}>
      {optional && <option value="">Sin asignar</option>}
      {opciones.map((item) => {
        const opcion = typeof item === 'string' ? { value: item, label: etiqueta(item) } : item;
        return <option key={opcion.value} value={opcion.value} disabled={opcion.disabled}>{opcion.label}</option>;
      })}
    </select>
  );
}

export const condicionesIgualdad = ['igual', 'distinto'];

export function nuevaCondicion(catalogo) {
  const [variable] = catalogo.variables_numericas;
  return { variable, comparador: 'igual', valor: 0 };
}

function opcionesVariables(catalogo, claves) {
  return catalogo.variables
    .filter(({ id }) => claves.includes(id))
    .map(({ id, etiqueta, grupo }) => ({ value: id, label: grupo + ' · ' + etiqueta }));
}

export function EditorCondicion({ condicion, catalogo, onChange }) {
  const tipo = catalogo.variables_condicion[condicion.variable];

  function cambiarVariable(variable) {
    const nuevoTipo = catalogo.variables_condicion[variable];
    const valoresIniciales = { numero: 0, texto: '', booleano: false };
    const valor = variable.endsWith('.categoria') ? catalogo.categorias[0] : valoresIniciales[nuevoTipo];
    onChange({ ...condicion, variable, comparador: 'igual', valor });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Campo titulo="Variable de comparación">
        <Selector value={condicion.variable} onChange={cambiarVariable} opciones={opcionesVariables(catalogo, Object.keys(catalogo.variables_condicion))} />
      </Campo>
      <Campo titulo="Comparador">
        <Selector value={condicion.comparador} onChange={(comparador) => onChange({ ...condicion, comparador })}
          opciones={tipo === 'numero' ? catalogo.comparadores : condicionesIgualdad} />
      </Campo>
      <Campo titulo="Valor de comparación">
        {tipo === 'booleano' ? (
          <Selector value={condicion.valor ? 'si' : 'no'} onChange={(valor) => onChange({ ...condicion, valor: valor === 'si' })}
            opciones={[{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]} />
        ) : condicion.variable.endsWith('.categoria') ? (
          <Selector value={condicion.valor} opciones={catalogo.categorias}
            onChange={(valor) => onChange({ ...condicion, valor })} />
        ) : (
          <Entrada required type={tipo === 'numero' ? 'number' : 'text'} step="any" maxLength={160}
            value={condicion.valor} onChange={(event) => onChange({
              ...condicion,
              valor: tipo === 'numero' && event.target.value !== '' ? event.target.valueAsNumber : event.target.value,
            })} />
        )}
      </Campo>
    </div>
  );
}

function EditorValor({ campo, valor, catalogo, onChange }) {
  const opciones = opcionesVariables(catalogo, catalogo.variables_numericas);
  if (valor?.tipo === 'variable' && !catalogo.variables_numericas.includes(valor.variable)) {
    const [anterior] = opcionesVariables(catalogo, [valor.variable]);
    if (anterior) opciones.unshift({ ...anterior, label: anterior.label + ' (referencia guardada)', disabled: true });
  }

  return (
    <div className="space-y-2">
      <Campo titulo={campo.etiqueta}>
        <Selector value={valor?.tipo} optional={!campo.requerido}
          opciones={[{ value: 'fijo', label: 'Valor fijo' }, { value: 'variable', label: 'Variable del combate' }]}
          onChange={(tipo) => {
            if (tipo === '') onChange(undefined);
            if (tipo === 'fijo') onChange({ tipo, valor: 0 });
            if (tipo === 'variable') onChange({ tipo, variable: catalogo.variables_numericas[0], factor: 1 });
          }} />
      </Campo>
      {valor?.tipo === 'fijo' && <p className="text-xs text-slate-400">Guarda el número en la carta. Por ejemplo, sumar 20.</p>}
      {valor?.tipo === 'fijo' && (
        <Campo titulo="Importe fijo">
          <Entrada type="number" step="any" required value={valor.valor} onChange={(event) => onChange({
            ...valor, valor: event.target.value === '' ? '' : event.target.valueAsNumber,
          })} />
        </Campo>
      )}
      {valor?.tipo === 'variable' && (
        <>
          <p className="text-xs text-slate-400">Usa un valor de la partida. Elegí capacidad efectiva para recargar o vida máxima con multiplicador 0,5 para usar el 50 %.</p>
          <Campo titulo="Variable del combate">
            <Selector opciones={opciones} value={valor.variable}
              onChange={(variable) => onChange({ ...valor, variable })} />
          </Campo>
          <Campo titulo="Multiplicador de la variable">
            <Entrada type="number" step="any" required value={valor.factor} onChange={(event) => onChange({
              ...valor, factor: event.target.value === '' ? '' : event.target.valueAsNumber,
            })} />
          </Campo>
        </>
      )}
    </div>
  );
}

export function CampoParametro({ campo, valor, onChange, catalogo }) {
  if (campo.tipo === 'valor') return <EditorValor {...{ campo, valor, onChange, catalogo }} />;

  return (
    <Campo titulo={campo.etiqueta}>
      {campo.tipo === 'seleccion' ? (
        <Selector value={valor} opciones={campo.opciones} optional={!campo.requerido}
          onChange={(nuevo) => onChange(nuevo || undefined)} />
      ) : campo.tipo === 'booleano' ? (
        <Selector value={valor ? 'si' : 'no'} onChange={(nuevo) => onChange(nuevo === 'si')}
          opciones={[{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]} />
      ) : (
        <Entrada value={valor ?? ''} required={campo.requerido} maxLength={160}
          type={campo.tipo === 'entero' ? 'number' : 'text'} min={1} max={1000}
          onChange={(event) => {
            const nuevo = event.target.value;
            onChange(campo.tipo === 'entero' && nuevo !== '' ? event.target.valueAsNumber : nuevo || undefined);
          }} />
      )}
    </Campo>
  );
}
