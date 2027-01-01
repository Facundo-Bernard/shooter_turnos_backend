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
  return reglas?.some((regla) => Object.entries(regla).every(([clave, valor]) => (
    Array.isArray(valor) ? valor.includes(parametros[clave]) : parametros[clave] === valor
  )));
}

export function habilitado(campo, parametros) {
  return !campo.depende_de?.length || coincide(campo.depende_de, parametros);
}

export function requerido(campo, parametros) {
  return campo.requerido || coincide(campo.requerido_en, parametros);
}

export function inicializarParametros(definicion, anteriores = {}) {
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

export function nuevaCondicion(catalogo) {
  const [variable] = catalogo.variables_numericas;
  return { variable, comparador: 'igual', valor: 0 };
}

export function editarDefinicion(definicion) {
  return { ...definicion, ...(!definicion.tipo && { requisitos: definicion.requisitos.map(conClave) }),
    acciones: definicion.acciones.map(conClave) };
}

export function nuevaDefinicion(seccion, catalogo) {
  const base = { nombre: '', descripcion: '', acciones: [nuevaAccion(catalogo)] };
  if (seccion === 'efectos') return { ...base, imagen: '', tipo: 'efecto' };
  return { ...base, arte: '', categoria: catalogo.categorias[0], grupo_arma: null, requisitos: [] };
}

export function cuerpoDefinicion(datos) {
  return {
    ...datos,
    ...(!datos.tipo && { grupo_arma: datos.grupo_arma?.trim() || null, requisitos: datos.requisitos.map(quitarClave) }),
    acciones: datos.acciones.map(quitarClave),
  };
}
