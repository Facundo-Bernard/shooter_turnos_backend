import React from 'react';
import { etiqueta } from './CamposShooter';
import { Panel, Tabla } from '../Panel';

const tipos = {
  entero: 'Entero', numero: 'Número', decimal: 'Decimal', texto: 'Texto',
  enumeracion: 'Enumeración', booleano: 'Booleano', lista: 'Lista', objeto: 'Objeto',
};

export function ListaMomentos({ definiciones }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {definiciones.map((momento) => (
        <Panel as="li" key={momento.id} className="space-y-1">
          <h3 className="font-bold">{momento.etiqueta}</h3>
          <code className="break-all text-xs text-amber-200">{momento.id}</code>
          <p className="text-sm text-slate-300">{momento.descripcion}</p>
        </Panel>
      ))}
    </ul>
  );
}

export function ListaVariables({ definiciones }) {
  const grupos = new Map();
  for (const variable of definiciones) {
    if (!grupos.has(variable.grupo)) grupos.set(variable.grupo, []);
    grupos.get(variable.grupo).push(variable);
  }
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-300">
        Las referencias guardan la clave de la variable. El valor vendrá del contexto de la partida al resolver la carta.
      </p>
      {[...grupos].map(([grupo, variables]) => (
        <section key={grupo} className="space-y-2">
          <h3 className="font-bold">{grupo}</h3>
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
                    <th scope="row" className="p-3 font-semibold">
                      {variable.etiqueta}
                      <code className="block break-all text-xs font-normal text-amber-200">{variable.id}</code>
                    </th>
                    <td className="p-3">{tipos[variable.tipo] || etiqueta(variable.tipo)}{variable.anulable ? ' o nulo' : ''}</td>
                    <td className="p-3 text-slate-300">{variable.descripcion}</td>
                    <td className="p-3 text-slate-300">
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
