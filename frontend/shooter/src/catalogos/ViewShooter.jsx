import React, { useEffect, useState } from 'react';
import { request } from '../api';
import { Boton, Panel } from '../Panel';
import EditorCarta, { boton, conClave, nuevaAccion, quitarClave } from './EditorCarta';
import PreviewShooter from './PreviewShooter';
import Rareza from './Rareza';
import { etiqueta } from './CamposShooter';
import { ListaMomentos, ListaVariables } from './CatalogosShooter';

const TAMANO_PAGINA = 20;

function solicitar(ruta, { body, method, signal } = {}) {
  return request(ruta, body, method, signal);
}

function cargarParaEditar(carta) {
  return { ...carta, ...(!carta.tipo && { requisitos: carta.requisitos.map(conClave) }), acciones: carta.acciones.map(conClave) };
}

function ErrorShooter({ mensaje, onRetry }) {
  if (!mensaje) return null;
  return (
    <div className="space-y-2 rounded-lg border border-red-500/50 bg-red-950/40 p-3">
      <p role="alert">{mensaje}</p>
      {onRetry && <button type="button" className={boton} onClick={onRetry}>Reintentar</button>}
    </div>
  );
}

export default function ViewShooter({ seccion, cargarCartas }) {
  const [catalogo, setCatalogo] = useState(null);
  const [cartas, setCartas] = useState(null);
  const [borradores, setBorradores] = useState({});
  const editor = borradores[seccion];
  const setEditor = datos => setBorradores(prev => ({...prev, [seccion]: datos}));
  const [guardando, setGuardando] = useState(false);
  const [errorCatalogo, setErrorCatalogo] = useState('');
  const [errorCartas, setErrorCartas] = useState('');
  const [errorGuardado, setErrorGuardado] = useState('');
  const [aviso, setAviso] = useState('');
  const [pagina, setPagina] = useState(0);
  const [recargaCatalogo, setRecargaCatalogo] = useState(0);
  const [recargaCartas, setRecargaCartas] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const opciones = { signal: controller.signal };
    Promise.all([
      solicitar('/catalogo', opciones),
      solicitar('/momentos', opciones),
      solicitar('/variables', opciones),
      solicitar('/efectos', opciones),
    ])
      .then(([acciones, momentos, variables, efectos]) => setCatalogo({
        ...acciones, momentos: momentos.definiciones, variables: variables.definiciones, efectos,
      }))
      .catch((err) => {
        if (!controller.signal.aborted) setErrorCatalogo(err.message);
      });
    return () => controller.abort();
  }, [recargaCatalogo]);

  useEffect(() => {
    if (!cargarCartas) return;
    const controller = new AbortController();
    solicitar('/cartas?skip=' + pagina * TAMANO_PAGINA + '&limit=' + (TAMANO_PAGINA + 1), { signal: controller.signal })
      .then(setCartas)
      .catch((err) => {
        if (!controller.signal.aborted) setErrorCartas(err.message);
      });
    return () => controller.abort();
  }, [pagina, recargaCartas, cargarCartas]);

  function abrirEditor(carta = null) {
    setErrorGuardado('');
    setAviso('');
    setEditor(carta ? cargarParaEditar(carta) : seccion === 'efectos' ? {
      nombre: '', descripcion: '', imagen: '', tipo: 'efecto', acciones: [nuevaAccion(catalogo)],
    } : {
      nombre: '', descripcion: '', arte: '', categoria: catalogo.categorias[0], grupo_arma: null,
      requisitos: [], acciones: [nuevaAccion(catalogo)],
    });
  }

  function actualizar(paginaDestino = pagina) {
    setErrorCartas('');
    setCartas(null);
    if (paginaDestino === pagina) setRecargaCartas((anterior) => anterior + 1);
    else setPagina(paginaDestino);
  }

  function reintentarCatalogo() {
    setErrorCatalogo('');
    setRecargaCatalogo((anterior) => anterior + 1);
  }

  async function guardar(event) {
    event.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setErrorGuardado('');
    const { id, ...datos } = editor;
    try {
      const ruta = datos.tipo ? '/efectos' : '/cartas';
      const guardada = await solicitar(id ? ruta + '/' + encodeURIComponent(id) : ruta, {
        method: id ? 'PUT' : 'POST',
        body: {
          ...datos, ...(!datos.tipo && { grupo_arma: datos.grupo_arma?.trim() || null, requisitos: datos.requisitos.map(quitarClave) }),
          acciones: datos.acciones.map(quitarClave),
        },
      });
      setEditor(null);
      setAviso((datos.tipo ? 'Definición guardada ' : 'Carta guardada ') + guardada.nombre);
      if (datos.tipo) reintentarCatalogo();
      actualizar();
    } catch (err) {
      setErrorGuardado(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="shooter-catalog space-y-5">
      {!editor && ['cartas', 'efectos'].includes(seccion) && (
        <Boton principal disabled={!catalogo} onClick={() => abrirEditor()}>
          {seccion === 'cartas' ? 'Nueva carta' : 'Nuevo efecto o pasiva'}
        </Boton>
      )}
      <ErrorShooter mensaje={errorCatalogo} onRetry={reintentarCatalogo} />
      {editor ? <ErrorShooter mensaje={errorGuardado} /> : seccion === 'cartas' && (
        <ErrorShooter mensaje={errorCartas} onRetry={() => actualizar()} />
      )}
      {['cartas', 'efectos'].includes(seccion) && aviso && <p role="status" className="text-emerald-300">{aviso}</p>}
      {editor ? (
        <>
        <EditorCarta key={seccion} carta={editor} catalogo={catalogo} onChange={setEditor}
          onSubmit={guardar} onCancel={() => { setEditor(null); actualizar(); }} guardando={guardando} />
        {!editor.tipo && <PreviewShooter carta={editor} catalogo={catalogo} solicitar={solicitar} />}
        </>
      ) : seccion === 'efectos' ? (
        catalogo && <ul className="space-y-3">
          {catalogo.efectos.map((efecto) => (
            <Panel as="li" key={efecto.id} className="flex items-center gap-3">
              {efecto.imagen && <img src={efecto.imagen} alt="" className="size-10 rounded object-cover" />}
              <div className="flex-1">
                <h3 className="font-bold">{efecto.nombre} · {etiqueta(efecto.tipo)}</h3>
                <p>{efecto.descripcion}</p>
              </div>
              <button type="button" className={boton} onClick={() => abrirEditor(efecto)}>Editar</button>
            </Panel>
          ))}
          {catalogo.efectos.length === 0 && <li>Todavía no hay efectos ni pasivas.</li>}
        </ul>
      ) : seccion === 'momentos' ? (
        catalogo ? <ListaMomentos definiciones={catalogo.momentos} /> : !errorCatalogo && <p role="status">Cargando momentos…</p>
      ) : seccion === 'variables' ? (
        catalogo ? <ListaVariables definiciones={catalogo.variables} /> : !errorCatalogo && <p role="status">Cargando variables…</p>
      ) : seccion === 'acciones' ? (
        catalogo ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {catalogo.acciones.map((accion) => (
              <Panel as="li" key={accion.id}>
                <h3 className="font-bold">{accion.etiqueta}</h3>
                <p className="mt-1 text-sm text-slate-400">{accion.descripcion}</p>
                <p className="mt-2 text-sm text-slate-300">{accion.campos.map(({ etiqueta }) => etiqueta).join(' · ')}</p>
              </Panel>
            ))}
          </ul>
        ) : !errorCatalogo && <p role="status">Cargando catálogo…</p>
      ) : !cartas ? (
        !errorCartas && <p role="status">Cargando cartas…</p>
      ) : (
        <>
          {cartas.length > 0 ? (
            <ul className="shooter-list">
              {cartas.slice(0, TAMANO_PAGINA).map((carta) => (
                <li key={carta.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <h3 className="font-bold">{carta.nombre} <Rareza valor={carta.rareza} /></h3>
                    <p className="text-sm text-slate-400">{etiqueta(carta.categoria)} · {carta.acciones.length} {carta.acciones.length === 1 ? 'acción' : 'acciones'}</p>
                  </div>
                  <button type="button" className={boton} disabled={!catalogo} aria-label={'Editar ' + carta.nombre} onClick={() => abrirEditor(carta)}>
                    Editar
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>{pagina ? 'No hay cartas en esta página.' : 'Todavía no hay cartas.'}</p>}
          {(pagina > 0 || cartas.length > TAMANO_PAGINA) && (
            <nav aria-label="Páginas de cartas" className="flex items-center gap-3">
              <button type="button" className={boton} disabled={pagina === 0} onClick={() => actualizar(pagina - 1)}>Anterior</button>
              <span>Página {pagina + 1}</span>
              <button type="button" className={boton} disabled={cartas.length <= TAMANO_PAGINA} onClick={() => actualizar(pagina + 1)}>Siguiente</button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
