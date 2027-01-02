import React from 'react';
import {Casilla} from '../ui/Panel';

export function etiqueta(valor) {
  return valor.toLowerCase().replaceAll('_', ' ');
}

export function Campo({ titulo, children, className = 'd-flex flex-column gap-1 small fw-medium text-body-secondary' }) {
  return (
    <label className={className}>
      <span>{titulo}</span>
      {children}
    </label>
  );
}

export function Entrada(props) {
  return <input className="form-control" {...props} />;
}

export function Selector({ opciones, value, onChange, optional = false, ...props }) {
  return (
    <select className="form-select" value={value ?? ''} onChange={(event) => onChange(event.target.value)} {...props}>
      {optional && <option value="">Sin asignar</option>}
      {opciones.map((item) => {
        const opcion = typeof item === 'string' ? { value: item, label: etiqueta(item) }
          : Array.isArray(item) ? {value: item[0], label: item[1]} : item;
        return <option key={opcion.value} value={opcion.value} disabled={opcion.disabled}>{opcion.label}</option>;
      })}
    </select>
  );
}

export function CampoSelector({titulo, claseCampo, ...props}) {
  return <Campo titulo={titulo} className={claseCampo}><Selector aria-label={typeof titulo === 'string' ? titulo : undefined} {...props}/></Campo>;
}

export const condicionesIgualdad = ['igual', 'distinto'];

function opcionesVariables(catalogo, claves) {
  return catalogo.variables
    .filter(({ id }) => claves.includes(id))
    .map(({ id, etiqueta, grupo }) => ({ value: id, label: grupo + ' · ' + etiqueta }));
}

const comparadoresNumericos = [...condicionesIgualdad, 'mayor', 'mayor_o_igual', 'menor', 'menor_o_igual'];
export const tiposNumericos = ['numero', 'entero', 'decimal'];

export function EditorCondicion({condicion, catalogo, onChange, enGrafo = false}) {
  const {variable, comparador, valor} = condicion;
  const tipos = enGrafo ? Object.fromEntries(catalogo.variables.map(({id, tipo}) => [id, tipo])) : catalogo.variables_condicion;
  const numeros = tiposNumericos.includes(tipos[variable]);
  const opcionesVariable = enGrafo ? catalogo.variables.map(v => [v.id, `${v.etiqueta} · ${v.id}`])
    : opcionesVariables(catalogo, Object.keys(tipos));
  const opcionesComparador = numeros ? (enGrafo ? comparadoresNumericos : catalogo.comparadores) : condicionesIgualdad;
  const esCategoria = id => !enGrafo && id.endsWith('.categoria');
  const opcionesValor = tipos[variable] === 'booleano' ? [['true', enGrafo ? 'Verdadero' : 'Sí'], ['false', enGrafo ? 'Falso' : 'No']]
    : esCategoria(variable) ? catalogo.categorias : null;
  const claseCampo = enGrafo ? '' : undefined;
  const cambiar = (campo, dato) => onChange({...condicion, [campo]: dato});

  return <div className={enGrafo ? undefined : 'row g-3 row-cols-1 row-cols-md-3'}>
    <CampoSelector titulo={enGrafo ? 'Variable' : 'Variable de comparación'} claseCampo={claseCampo} value={variable}
      opciones={opcionesVariable} onChange={id => onChange({...condicion, variable: id, comparador: 'igual',
        valor: esCategoria(id) ? catalogo.categorias[0] : tiposNumericos.includes(tipos[id]) ? 0 : tipos[id] === 'booleano' ? enGrafo : ''})}/>
    <CampoSelector titulo={enGrafo ? 'Comparación' : 'Comparador'} claseCampo={claseCampo} value={comparador}
      opciones={opcionesComparador} onChange={dato => cambiar('comparador', dato)}/>
    {opcionesValor ? <CampoSelector titulo={enGrafo ? 'Valor' : 'Valor de comparación'} claseCampo={claseCampo}
      value={tipos[variable] === 'booleano' ? String(Boolean(valor)) : valor} opciones={opcionesValor}
      onChange={dato => cambiar('valor', tipos[variable] === 'booleano' ? dato === 'true' : dato)}/>
      : <Campo titulo={enGrafo ? 'Valor' : 'Valor de comparación'} className={claseCampo}>
        <Entrada type={numeros ? 'number' : 'text'} step="any" required={!enGrafo} maxLength={enGrafo ? undefined : 160}
          value={valor} onChange={e => cambiar('valor', numeros ? (enGrafo ? Number(e.target.value) : leerNumero(e)) : e.target.value)}/>
      </Campo>}
  </div>;
}

function EditorValor({campo, valor, onChange, opciones, enGrafo}) {
  const modo = valor?.tipo ?? (enGrafo ? 'fijo' : '');
  const fijo = modo === 'fijo';
  function cambiarOrigen(tipo) {
    onChange(tipo === 'fijo' ? {tipo, valor: enGrafo ? 1 : 0}
      : tipo === 'variable' ? {tipo, variable: opciones.find(opcion => !opcion.disabled)?.value, factor: 1} : undefined);
  }
  const titulo = fijo ? (enGrafo ? 'Número' : 'Importe fijo') : (enGrafo ? 'Factor' : 'Multiplicador de la variable');
  const clave = fijo ? 'valor' : 'factor';
  const claseCampo = enGrafo ? '' : undefined;
  return <div className="d-flex flex-column gap-2 mb-0">
    <CampoSelector titulo={campo.etiqueta} claseCampo={claseCampo} value={modo} optional={!enGrafo && !campo.requerido}
      opciones={[['fijo', enGrafo ? 'Número fijo' : 'Valor fijo'], ['variable', 'Variable del combate']]} onChange={cambiarOrigen}/>
    {modo && <>
      {!enGrafo && <p className="small text-body-secondary mb-0">{fijo
        ? 'Guarda el número en la carta. Por ejemplo, sumar 20.'
        : 'Usa un valor de la partida. Elegí capacidad efectiva para recargar o vida máxima con multiplicador 0,5 para usar el 50 %.'}</p>}
      {!fijo && <CampoSelector titulo={enGrafo ? 'Variable numérica' : 'Variable del combate'} claseCampo={claseCampo}
        opciones={opciones} value={valor.variable} onChange={variable => onChange({...valor, variable})}/>}
      <Campo titulo={titulo} className={claseCampo}>
        <Entrada type="number" step="any" required={!enGrafo} value={valor?.[clave] ?? (fijo && enGrafo ? 1 : '')}
          onChange={e => onChange({...valor, tipo: modo, [clave]: enGrafo ? Number(e.target.value) : leerNumero(e)})}/>
      </Campo>
    </>}
  </div>;
}

const leerNumero = e => e.target.value === '' ? '' : e.target.valueAsNumber;

export function CampoParametro({campo, valor, onChange, catalogo, enGrafo = false}) {
  const claseCampo = enGrafo ? '' : undefined;
  if (campo.tipo === 'valor') {
    const claves = catalogo.variables_numericas;
    const opciones = enGrafo ? claves.map(id => ({value: id, label: id})) : opcionesVariables(catalogo, claves);
    if (!enGrafo && valor?.tipo === 'variable' && !claves.includes(valor.variable)) {
      const [anterior] = opcionesVariables(catalogo, [valor.variable]);
      if (anterior) opciones.unshift({...anterior, label: anterior.label + ' (referencia guardada)', disabled: true});
    }
    return <EditorValor {...{campo, valor, onChange, opciones, enGrafo}}/>;
  }

  if (campo.tipo === 'seleccion') return <CampoSelector titulo={campo.etiqueta} claseCampo={claseCampo}
    value={valor} opciones={enGrafo ? campo.opciones.map(opcion => [opcion, opcion]) : campo.opciones}
    optional={!enGrafo && !campo.requerido} onChange={nuevo => onChange(enGrafo ? nuevo : nuevo || undefined)}/>;
  if (campo.tipo === 'booleano') return enGrafo
    ? <Casilla marcada={Boolean(valor)} onCambiar={onChange}>{campo.etiqueta}</Casilla>
    : <CampoSelector titulo={campo.etiqueta} value={valor ? 'si' : 'no'}
        opciones={[['si', 'Sí'], ['no', 'No']]} onChange={nuevo => onChange(nuevo === 'si')}/>;

  const entero = campo.tipo === 'entero';
  return <Campo titulo={campo.etiqueta} className={claseCampo}>
    <Entrada value={valor ?? ''} type={entero ? 'number' : 'text'} required={!enGrafo && campo.requerido}
      maxLength={enGrafo ? undefined : 160} min={enGrafo ? undefined : 1} max={enGrafo ? undefined : 1000}
      onChange={e => onChange(enGrafo ? (entero ? Number(e.target.value) : e.target.value)
        : (!e.target.value ? undefined : entero ? leerNumero(e) : e.target.value))}/>
  </Campo>;
}
