(function () {
  'use strict';

  const entidades = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};

  function esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => entidades[caracter]);
  }

  function renderOpcion({id, texto, deshabilitada, motivo, accion, probabilidades}) {
    const atributoAccion = accion ? ` data-action="${esc(accion)}"` : '';
    const bloqueo = motivo ? `<span class="why">${esc(motivo)}</span>` : '';
    const resultados = probabilidades?.map(({titulo, porcentaje}) =>
      `<div>${esc(titulo)} ${Math.round(porcentaje)}%</div>`).join('');
    return `<button type="button" class="opt btn btn-secondary text-start" data-id="${esc(id)}"${atributoAccion}${deshabilitada ? ' disabled' : ''}>` +
      esc(texto) + bloqueo + (probabilidades ? `<span class="probs">${resultados}</span>` : '') + '</button>';
  }

  function renderAfinidad(nombre, valor, monoespaciado = false) {
    return `<div class="aff"><span${monoespaciado ? ' class="mono"' : ''}>${esc(nombre)}</span><span class="aval">${esc(valor)}</span></div>`;
  }

  function renderRecurso({etiqueta, valor, nivel, valorAntes = false, delta}) {
    const porcentaje = Number.isFinite(valor) ? Math.max(0, Math.min(100, valor)) : 0;
    const medidor = `<div class="bar"><div class="fill" style="width:${porcentaje}%"></div></div>`;
    const cantidad = `<span class="rval">${esc(valor)}</span>`;
    const cambio = delta === undefined ? '' : delta ? `<span class="delta ${delta > 0 ? 'pos' : 'neg'}">${delta > 0 ? '+' : ''}${esc(delta)}</span>`
      : '<span class="delta zero">±0</span>';
    const nivelClase = nivel === 'low' || nivel === 'mid' ? ' ' + nivel : '';
    return `<div class="res${nivelClase}"><span class="rlabel">${esc(etiqueta)}</span>` +
      (valorAntes ? cantidad + medidor : medidor + cantidad) + cambio + '</div>';
  }

  window.narrativoPresentacion = {esc, renderOpcion, renderAfinidad, renderRecurso};
}());
