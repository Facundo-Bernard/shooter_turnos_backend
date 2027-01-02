import { Boton, EstadoVista } from '../../compartido/ui/Panel';
import EditorCarta from './EditorCarta';
import PreviewShooter from './PreviewShooter';
import Rareza from '../../compartido/ui/Rareza';
import TarjetaCatalogo from '../../compartido/ui/TarjetaCatalogo';
import { etiqueta } from '../../compartido/autoria/CamposShooter';
import { TarjetasReferencia, ListaVariables } from './CatalogosShooter';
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
          {catalogo.efectos.map(efecto => <TarjetaCatalogo key={efecto.id} as="li" formato="horizontal"
            titulo={`${efecto.nombre} · ${etiqueta(efecto.tipo)}`} onEditar={() => abrirEditor(efecto)}
            media={efecto.imagen && <img src={efecto.imagen} alt="" width={40} height={40} className="rounded object-fit-cover flex-shrink-0"/>}>
            <p className="mb-0">{efecto.descripcion}</p>
          </TarjetaCatalogo>)}
          {catalogo.efectos.length === 0 && <li>Todavía no hay efectos ni pasivas.</li>}
        </ul> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando efectos y pasivas…" />
      ) : seccion === 'momentos' ? (
        catalogo ? <TarjetasReferencia definiciones={catalogo.momentos} mostrarCodigo/> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando momentos…" />
      ) : seccion === 'variables' ? (
        catalogo ? <ListaVariables definiciones={catalogo.variables} /> : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando variables…" />
      ) : seccion === 'acciones' ? (
        catalogo ? <TarjetasReferencia definiciones={catalogo.acciones}
          resumir={campos => campos.map(({etiqueta}) => etiqueta).join(' · ')}/>
          : !errorCatalogo && <EstadoVista estado="cargando" mensaje="Cargando catálogo…" />
      ) : !cartas ? (
        !errorCartas && <EstadoVista estado="cargando" mensaje="Cargando cartas…" />
      ) : (
        <>
          {cartas.length > 0 ? (
            <ul className="shooter-list list-group">
              {cartas.slice(0, TAMANO_PAGINA).map(carta => <TarjetaCatalogo key={carta.id} as="li" formato="lista"
                titulo={carta.nombre} insignia={<Rareza valor={carta.rareza}/>}
                ocupado={!catalogo} etiquetaEditar={'Editar ' + carta.nombre} onEditar={() => abrirEditor(carta)}>
                <p className="small text-body-secondary mb-0">{etiqueta(carta.categoria)} · {carta.acciones.length} {carta.acciones.length === 1 ? 'acción' : 'acciones'}</p>
              </TarjetaCatalogo>)}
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
