import {cargarDefiniciones} from '../../compartido/autoria/cargarDefiniciones';
import { useEffect, useState } from 'react';
import { request } from '../../compartido/datos/api';
import { cuerpoDefinicion, editarDefinicion, nuevaDefinicion } from '../../compartido/autoria/definicion';

export const TAMANO_PAGINA = 20;

export function solicitar(ruta, { body, method, signal } = {}) {
  return request(ruta, body, method, signal);
}

export function useEdicionShooter({ seccion, cargarCartas }) {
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
    cargarDefiniciones(controller.signal)
      .then(datos => { if (!controller.signal.aborted) setCatalogo(datos); })
      .catch((err) => {
        if (!controller.signal.aborted) setErrorCatalogo(err.message);
      });
    return () => controller.abort();
  }, [recargaCatalogo]);

  useEffect(() => {
    if (!cargarCartas) return;
    const controller = new AbortController();
    solicitar('/cartas?skip=' + pagina * TAMANO_PAGINA + '&limit=' + (TAMANO_PAGINA + 1), { signal: controller.signal })
      .then(lista => { if (!controller.signal.aborted) setCartas(lista); })
      .catch((err) => {
        if (!controller.signal.aborted) setErrorCartas(err.message);
      });
    return () => controller.abort();
  }, [pagina, recargaCartas, cargarCartas]);

  function abrirEditor(carta = null) {
    setErrorGuardado('');
    setAviso('');
    setEditor(carta ? editarDefinicion(carta) : nuevaDefinicion(seccion, catalogo));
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
        body: cuerpoDefinicion(datos),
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

  function cancelar() {
    setEditor(null);
    actualizar();
  }

  return { catalogo, cartas, editor, setEditor, guardando, errorCatalogo, errorCartas, errorGuardado, aviso,
    pagina, abrirEditor, actualizar, reintentarCatalogo, guardar, cancelar };
}
