import { Boton, EstadoVista, Panel } from '../../compartido/ui/Panel';
import EditorCarta from './EditorCarta';
import PreviewShooter from './PreviewShooter';
import Rareza from '../../compartido/ui/Rareza';
import { etiqueta } from '../../compartido/autoria/CamposShooter';
import { ListaMomentos, ListaVariables } from './CatalogosShooter';
import { solicitar, TAMANO_PAGINA, useEdicionShooter } from './useEdicionShooter';
import './catalogos.css';

export default function Catalogos({ seccion, cargarCartas }) {
  const { catalogo, cartas, editor, setEditor, guardando, errorCatalogo, errorCartas, errorGuardado,
    aviso, pagina, abrirEditor, actualizar, reintentarCatalogo, guardar, cancelar } = useEdicionShooter({ seccion, cargarCartas });
  const editable = seccion === 'cartas' || seccion === 'efectos';
  return (
    <section className="shooter-catalog d-flex flex-column gap-3">
      {!editor && editable && (
        <Boton principal className="align-self-start" disabled={!catalogo} onClick={() => abrirEditor()}>
          {seccion === 'cartas' ? 'Nueva carta' : 'Nuevo efecto o pasiva'}
        </Boton>
      )}
      <EstadoVista estado="error" mensaje={errorCatalogo} onReintentar={reintentarCatalogo} />
      {editor ? <EstadoVista estado="error" mensaje={errorGuardado} /> : seccion === 'cartas' && (
        <EstadoVista estado="error" mensaje={errorCartas} onReintentar={() => actualizar()} />
      )}
      {editable && aviso && <p role="status" className="alert alert-success mb-0">{aviso}</p>}
      {editor ? (
        <>
        <EditorCarta key={seccion} carta={editor} catalogo={catalogo} onChange={setEditor}
          onSubmit={guardar} onCancel={cancelar} guardando={guardando} />
        {!editor.tipo && <PreviewShooter carta={editor} catalogo={catalogo} solicitar={solicitar} />}
        </>
      ) : seccion === 'efectos' ? (
        catalogo ? <ul className="d-flex flex-column gap-3 list-unstyled mb-0">
          {catalogo.efectos.map((efecto) => (
            <Panel as="li" key={efecto.id} className="d-flex flex-row flex-wrap align-items-center gap-3">
              {efecto.imagen && <img src={efecto.imagen} alt="" width={40} height={40} className="rounded object-fit-cover flex-shrink-0" />}
              <div className="flex-grow-1 text-break">
                <h3 className="fw-bold mb-0">{efecto.nombre} · {etiqueta(efecto.tipo)}</h3>
                <p className="mb-0">{efecto.descripcion}</p>
              </div>
              <Boton onClick={() => abrirEditor(efecto)}>Editar</Boton>
            </Panel>
          ))}
          {catalogo.efectos.length === 0 && <li>Todavía no hay efectos ni pasivas.</li>}
        </ul> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando efectos y pasivas…" />
      ) : seccion === 'momentos' ? (
        catalogo ? <ListaMomentos definiciones={catalogo.momentos} /> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando momentos…" />
      ) : seccion === 'variables' ? (
        catalogo ? <ListaVariables definiciones={catalogo.variables} /> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando variables…" />
      ) : seccion === 'acciones' ? (
        catalogo ? (
          <ul className="row g-3 row-cols-1 row-cols-md-2 list-unstyled mb-0">
            {catalogo.acciones.map((accion) => (
              <li key={accion.id}><Panel className="h-100">
                <h3 className="fw-bold mb-0">{accion.etiqueta}</h3>
                <p className="mt-1 small text-body-secondary mb-0">{accion.descripcion}</p>
                <p className="mt-2 small text-body-secondary mb-0">{accion.campos.map(({ etiqueta }) => etiqueta).join(' · ')}</p>
              </Panel></li>
            ))}
          </ul>
        ) : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando catálogo…" />
      ) : !cartas ? (
        !errorCartas && <EstadoVista estado="cargando" mensaje="Cargando cartas…" />
      ) : (
        <>
          {cartas.length > 0 ? (
            <ul className="shooter-list list-group">
              {cartas.slice(0, TAMANO_PAGINA).map((carta) => (
                <li key={carta.id} className="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-3 px-4 py-3">
                  <div>
                    <h3 className="fw-bold mb-0">{carta.nombre} <Rareza valor={carta.rareza} /></h3>
                    <p className="small text-body-secondary mb-0">{etiqueta(carta.categoria)} · {carta.acciones.length} {carta.acciones.length === 1 ? 'acción' : 'acciones'}</p>
                  </div>
                  <Boton disabled={!catalogo} aria-label={'Editar ' + carta.nombre} onClick={() => abrirEditor(carta)}>
                    Editar
                  </Boton>
                </li>
              ))}
            </ul>
          ) : <p>{pagina ? 'No hay cartas en esta página.' : 'Todavía no hay cartas.'}</p>}
          {(pagina > 0 || cartas.length > TAMANO_PAGINA) && (
            <nav aria-label="Páginas de cartas" className="d-flex flex-row flex-wrap align-items-center gap-3">
              <Boton disabled={pagina === 0} onClick={() => actualizar(pagina - 1)}>Anterior</Boton>
              <span>Página {pagina + 1}</span>
              <Boton disabled={cartas.length <= TAMANO_PAGINA} onClick={() => actualizar(pagina + 1)}>Siguiente</Boton>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
