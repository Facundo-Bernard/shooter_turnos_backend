import {useEffect, useRef, useState} from 'react';
import {request} from '../../../compartido/datos/api';
import {cargarDefiniciones} from '../../../compartido/autoria/cargarDefiniciones';
import {incorporarPorNombre} from '../../../compartido/autoria/useListaEditable';
import {asignarOperacion, conectarNodos, editarNodo, eliminarNodo, grafoNuevo, renombrarNodo} from './edicionGrafo';

const rutaGrafos = '/simulador/grafos';
const nombreBase = 'Grafo del shooter';
const avisoEdicion = 'Cambios sin guardar. Validá el grafo antes de simular.';

async function cargarCatalogos(signal) {
    const cargar = ruta => request(ruta, undefined, 'GET', signal);
    const [operaciones, catalogos, guardados] = await Promise.all([
        cargar('/simulador/operaciones'), cargarDefiniciones(signal, false), cargar(rutaGrafos),
    ]);
    return {operaciones, catalogos, guardados};
}

export function useEditorGrafo({grafo, alCambiarGrafo, ocupado, setOcupado}) {
    const [nodoSeleccionado, seleccionar] = useState('');
    const seleccionado = nodoSeleccionado || grafo?.inicio;
    const [nombre, setNombre] = useState(nombreBase);
    const [elegido, elegir] = useState('');
    const [documento, setDocumento] = useState(null);
    const [datos, setDatos] = useState({operaciones: [], catalogos: null, guardados: []});
    const [estado, setEstado] = useState('Cargando operaciones…');
    const [sucio, setSucio] = useState(false);
    const historial = useRef({pasado: [], futuro: []});
    const ciclo = useRef(null);
    useEffect(() => {
        const carga = new AbortController();
        ciclo.current = carga;
        cargarCatalogos(carga.signal).then(datos => {
            if (!carga.signal.aborted) {
                setDatos(datos);
                setEstado('Elegí un nodo del diagrama o creá uno nuevo.');
            }
        }).catch(error => {
            if (!carga.signal.aborted) setEstado(error.message);
        });
        return () => carga.abort();
    }, []);

    function publicar(siguiente, nodo) {
        alCambiarGrafo(siguiente);
        seleccionar(nodo);
        setSucio(true);
        setEstado(avisoEdicion);
    }

    function editar(siguiente, nodo = seleccionado) {
        if (siguiente === grafo) return;
        const pasado = historial.current.pasado;
        pasado.push({grafo: grafo, seleccionado});
        if (pasado.length > 40) pasado.shift();
        historial.current.futuro = [];
        publicar(siguiente, nodo);
    }

    function recorrer(redo = false) {
        const {pasado, futuro} = historial.current;
        const origen = redo ? futuro : pasado;
        if (!origen.length) return;
        const destino = redo ? pasado : futuro;
        destino.push({grafo: grafo, seleccionado});
        const version = origen.pop();
        publicar(version.grafo, version.seleccionado);
    }

    async function ejecutar(accion) {
        if (ocupado) return;
        const {signal} = ciclo.current;
        setOcupado(true);
        try {
            await accion(signal);
        } catch (error) {
            if (!signal.aborted) setEstado(error.message);
        } finally {
            if (!signal.aborted) setOcupado(false);
        }
    }

    function cambiarDocumento(doc, base, titulo) {
        editar(base, base.inicio);
        setDocumento(doc);
        elegir(doc?.id || '');
        setNombre(titulo);
    }

    function operacion(id, nodo) {
        const op = datos.operaciones.find(item => item.id === id);
        if (!op) return;
        const siguiente = asignarOperacion(grafo, nodo, op, datos.catalogos);
        editar(siguiente.grafo, siguiente.seleccionado);
    }

    const acciones = {
        seleccionar, elegir, operacion, recorrer,
        renombrarGrafo(titulo) { setNombre(titulo); setSucio(true); },
        actualizarNodo: cambios => editar(editarNodo(grafo, seleccionado, cambios)),
        conectar: (rama, hasta) => editar(conectarNodos(grafo, seleccionado, rama, hasta)),
        marcarInicio: () => editar({...grafo, inicio: seleccionado}),
        quitar: () => editar(eliminarNodo(grafo, seleccionado), grafo.inicio),
        renombrarNodo(id) {
            try {
                editar(renombrarNodo(grafo, seleccionado, id), id);
            } catch (error) { setEstado(error.message); }
        },
        nuevo() {
            if (!sucio || window.confirm('¿Descartar los cambios sin guardar para crear otro grafo?')) {
                cambiarDocumento(null, grafoNuevo(), 'Nuevo grafo');
            }
        },
        copiar() {
            setDocumento(null);
            elegir('');
            setNombre(nombre + ' · copia');
            setSucio(true);
            setEstado('Copia independiente. Guardala con un nombre.');
        },
        restaurar() {
            if (sucio && !window.confirm('¿Descartar los cambios sin guardar y restaurar el grafo base?')) return;
            return ejecutar(async signal => {
                const base = await request('/simulador/grafo', undefined, 'GET', signal);
                if (!signal.aborted) cambiarDocumento(null, base, nombreBase);
            });
        },
        validar: () => ejecutar(async signal => {
            await request('/simulador/validar', {grafo: grafo}, 'POST', signal);
            if (!signal.aborted) setEstado('Estructura válida. La simulación comprobará la preparación de las operaciones.');
        }),
        guardar: () => ejecutar(async signal => {
            const ruta = documento ? rutaGrafos + '/' + encodeURIComponent(documento.id) : rutaGrafos;
            const contenido = {nombre, grafo: grafo, ...(documento && {version: documento.version})};
            const guardado = await request(ruta, contenido, documento ? 'PUT' : 'POST', signal);
            if (signal.aborted) return;
            setDocumento(guardado);
            elegir(guardado.id);
            setDatos(prev => ({...prev, guardados: incorporarPorNombre(prev.guardados, guardado)}));
            setSucio(false);
            setEstado(`Guardado: ${guardado.nombre} · versión ${guardado.version}`);
        }),
        cargar() {
            if (sucio && !window.confirm('¿Descartar los cambios sin guardar y cargar el grafo?')) return;
            return ejecutar(async signal => {
                const guardados = await request(rutaGrafos, undefined, 'GET', signal);
                if (signal.aborted) return;
                setDatos(prev => ({...prev, guardados}));
                const doc = guardados.find(item => item.id === elegido);
                if (!doc) throw Error('Elegí un grafo guardado.');
                cambiarDocumento(doc, doc.grafo, doc.nombre);
                historial.current = {pasado: [], futuro: []};
                setSucio(false);
                setEstado('Grafo cargado.');
            });
        },
    };

    return {grafo, seleccionado, nombre, elegido, documento, ...datos, estado, ocupado, sucio, acciones,
        puedeDeshacer: historial.current.pasado.length > 0, puedeRehacer: historial.current.futuro.length > 0};
}
