import {useCarga} from '../../compartido/datos/useCarga';
import {cargarDefiniciones} from '../../compartido/autoria/cargarDefiniciones';
import { useCallback, useState } from 'react';
import { request } from '../../compartido/datos/api';
import { cuerpoDefinicion, editarDefinicion, nuevaDefinicion } from '../../compartido/autoria/definicion';

export const TAMANO_PAGINA = 20;

export function solicitar(ruta, { body, method, signal } = {}) {
  return request(ruta, body, method, signal);
}

export function useEdicionShooter({ seccion, cargarCartas }) {
  const {datos: catalogo, error: errorCatalogo, recargar: reintentarCatalogo} = useCarga(cargarDefiniciones);
  const [borradores, setBorradores] = useState({});
  const editor = borradores[seccion];
  const setEditor = datos => setBorradores(prev => ({...prev, [seccion]: datos}));
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState('');
  const [aviso, setAviso] = useState('');
  const [pagina, setPagina] = useState(0);
  const cargarPagina = useCallback(signal => solicitar(
    `/cartas?skip=${pagina * TAMANO_PAGINA}&limit=${TAMANO_PAGINA + 1}`, {signal}), [pagina]);
  const {datos: cartas, error: errorCartas, recargar: recargarCartas} = useCarga(cargarPagina, {
    habilitada: cargarCartas, borrarAlRecargar: true,
  });

  function abrirEditor(carta = null) {
    setErrorGuardado('');
    setAviso('');
    setEditor(carta ? editarDefinicion(carta) : nuevaDefinicion(seccion, catalogo));
  }

  function actualizar(paginaDestino = pagina) {
    recargarCartas();
    setPagina(paginaDestino);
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
