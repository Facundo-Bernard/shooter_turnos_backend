import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {request} from '../../../compartido/datos/api';
import {crearHistorial} from '../historialSimulacion';
import {crearMesa} from './sesionMesa';

const sesiones = '/simulador/sesiones';
function cerrarSesion(id) {
    if (id) request(sesiones + '/' + id, {}, 'DELETE').catch(() => {});
}
function liberar(store) {
    cerrarSesion(store.getState().sesion);
    store.dispatch({type: 'mesa/liberar'});
}

const nombres = {esperando_mano: 'Elegí tu mano', esperando_item: 'Elegí un ítem', esperando_jugadas: 'Esperando las jugadas del turno', mano_finalizada: 'Mano completada', victoria: 'Ganó el jugador 1', derrota: 'Ganó el jugador 2', empate: 'Empate', sin_jugadas: 'No quedan jugadas válidas'};

const ofertaVacia = {jugador: [], enemigo: []};

export default function useSesionMesa({completa, activa, tomarMesa, soltarMesa}) {
    const [store] = useState(crearMesa);
    const {sesion, version, resultado, historial} = useSyncExternalStore(store.subscribe, store.getState);
    const [seleccion, setSeleccion] = useState({});
    const [automatico, setAutomatico] = useState(true);
    const [ocupado, setOcupado] = useState(false);
    const [mensaje, setMensaje] = useState('Prepará las manos arriba o cargá el ejemplo. Después iniciá la mesa.');
    const [modoJuego, setModoJuego] = useState('normal');
    const [oferta, setOferta] = useState(ofertaVacia);
    const revision = useRef(0);
    const [turnoExplorado, setTurnoExplorado] = useState('');
    const [arrastre, setArrastre] = useState(null);
    const ruta = completa ? '/simulador/combate' : '/simulador';
    const fase = resultado?.resultado;

    const reiniciarVista = useCallback(() => {
        setTurnoExplorado('');
        setArrastre(null);
    }, []);
    const reiniciar = useCallback((soloMano = false) => {
        revision.current++;
        liberar(store);
        setSeleccion({});
        setOferta(ofertaVacia);
        reiniciarVista();
        setMensaje(soloMano ? 'Podés jugar la mano preparada en la mesa.'
            : 'La configuración cambió. Iniciá la mesa de nuevo para usarla.');
    }, [store, reiniciarVista]);

    useEffect(() => {
        function salir(evento) {
            const id = store.getState().sesion;
            if (!evento.persisted && id) {
                fetch('/api/admin/shooter' + sesiones + '/' + id, {
                    method: 'DELETE', keepalive: true, headers: globalThis.shooterSession?.headers(),
                }).catch(() => {});
            }
        }
        window.addEventListener('pagehide', salir);
        return () => {
            revision.current++;
            window.removeEventListener('pagehide', salir);
            liberar(store);
        };
    }, [store]);

    useEffect(() => {
        if (!activa || !sesion || !automatico || store.getState().rival ||
            !['esperando_jugadas', 'esperando_mano'].includes(fase)) return;
        const controller = new AbortController();
        request(`${sesiones}/${sesion}/rival`, {version}, 'POST', controller.signal)
            .then(rival => store.dispatch({type: 'mesa/rival', sesion, version, rival}))
            // El servidor calcula la decisión al confirmar si no existe la preparación.
            .catch(() => {});
        return () => controller.abort();
    }, [activa, automatico, fase, sesion, version, store]);

    async function ejecutar(mensajePendiente, accion) {
        if (!tomarMesa()) return;
        const vigente = revision.current;
        setOcupado(true);
        setMensaje(mensajePendiente);
        try {
            const resultado = await accion(() => vigente === revision.current);
            if (resultado && vigente === revision.current) {
                setSeleccion({});
                setOferta(ofertaVacia);
                setMensaje(nombres[resultado] || resultado);
            }
        } catch (error) {
            if (vigente === revision.current) setMensaje(error.message);
        } finally {
            soltarMesa();
            setOcupado(false);
        }
    }

    function iniciar(configurar, limpiarRecorrido) {
        return ejecutar('Preparando la mesa…', async vigente => {
            const config = configurar(completa);
            const opciones = completa ? {modo_juego: modoJuego, selecciones_mano: [], selecciones_items: []} : {};
            const snapshot = JSON.parse(JSON.stringify({...config, ...opciones, decisiones: [], interactiva: true, jugadas: []}));
            const historial = crearHistorial(completa ? 'combate' : 'mano');
            limpiarRecorrido();
            liberar(store);
            const delta = await request(sesiones, snapshot);
            if (!vigente()) return cerrarSesion(delta.sesion);
            store.dispatch({type: 'mesa/iniciar', delta, config: snapshot, historial,
                operacion: 'iniciar', ruta, fecha: new Date().toISOString()});
            reiniciarVista();
            return delta.resultado;
        });
    }

    function avanzar(operacion, mensajePendiente, campo, valor) {
        return ejecutar(mensajePendiente, async vigente => {
            const delta = await request(`${sesiones}/${sesion}`, {version, [campo]: valor});
            if (!vigente()) return;
            store.dispatch({type: 'mesa/avanzar', delta, campo, valor, operacion, ruta, fecha: new Date().toISOString()});
            return delta.resultado;
        });
    }

    function cambiarRival(activo) {
        setAutomatico(activo);
        setSeleccion(prev => ({...prev, enemigo: undefined}));
    }

    return {resultado, historial, elegidas: seleccion, setElegidas: setSeleccion, automatico, cambiarRival,
        ocupado, mensaje, modoJuego, setModoJuego, oferta, setOferta, iniciar, avanzar, reiniciar, turnoExplorado, setTurnoExplorado, arrastre, setArrastre};
}
