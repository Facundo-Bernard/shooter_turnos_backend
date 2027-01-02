import React from 'react';
import { etiqueta } from '../../compartido/autoria/CamposShooter';
import { Tabla } from '../../compartido/ui/Panel';
import TarjetaCatalogo from '../../compartido/ui/TarjetaCatalogo';

const tipos = {
  entero: 'Entero', numero: 'Número', decimal: 'Decimal', texto: 'Texto',
  enumeracion: 'Enumeración', booleano: 'Booleano', lista: 'Lista', objeto: 'Objeto',
};

export function TarjetasReferencia({definiciones, mostrarCodigo = false, resumir}) {
  return <ul className="row g-3 row-cols-1 row-cols-md-2 list-unstyled mb-0">
    {definiciones.map(({id, etiqueta, descripcion, campos}) => <li key={id}>
      <TarjetaCatalogo formato="referencia" titulo={etiqueta}>
        {mostrarCodigo && <code className="text-break small text-warning">{id}</code>}
        <p className="small text-body-secondary mb-0">{descripcion}</p>
        {resumir && <p className="mt-1 small text-body-secondary mb-0">{resumir(campos)}</p>}
      </TarjetaCatalogo>
    </li>)}
  </ul>;
}

export function ListaVariables({ definiciones }) {
  const grupos = new Map();
  for (const variable of definiciones) {
    if (!grupos.has(variable.grupo)) grupos.set(variable.grupo, []);
    grupos.get(variable.grupo).push(variable);
  }
  return (
    <div className="d-flex flex-column gap-3">
      <p className="small text-body-secondary">
        Las referencias guardan la clave de la variable. El valor vendrá del contexto de la partida al resolver la carta.
      </p>
      {[...grupos].map(([grupo, variables]) => (
        <section key={grupo} className="d-flex flex-column gap-2 mb-0">
          <h3 className="fw-bold mb-0">{grupo}</h3>
          <Tabla nombre={grupo}>
              <thead >
                <tr>
                  <th scope="col" className="p-3">Variable</th>
                  <th scope="col" className="p-3">Tipo</th>
                  <th scope="col" className="p-3">Descripción</th>
                  <th scope="col" className="p-3">Ejemplo</th>
                </tr>
              </thead>
              <tbody >
                {variables.map((variable) => (
                  <tr key={variable.id}>
                    <th scope="row" className="p-3 fw-semibold">
                      {variable.etiqueta}
                      <code className="d-block text-break small fw-normal text-warning">{variable.id}</code>
                    </th>
                    <td className="p-3">{tipos[variable.tipo] || etiqueta(variable.tipo)}{variable.anulable ? ' o nulo' : ''}</td>
                    <td className="p-3 text-body-secondary">{variable.descripcion}</td>
                    <td className="p-3 text-body-secondary">
                      {typeof variable.ejemplo === 'string' ? variable.ejemplo : JSON.stringify(variable.ejemplo)}
                    </td>
                  </tr>
                ))}
              </tbody>
          </Tabla>
        </section>
      ))}
    </div>
  );
}
