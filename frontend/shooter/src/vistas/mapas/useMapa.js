import {useEffect, useRef, useState} from 'react';
import {request} from '../../compartido/datos/api.js';
import {aplicarEnsanches, generarHabitaciones, generarMapa} from './mapasGenerador.js';
import {esquinas, leerHeatmap, limpios, parametrosIniciales, redimensionar, serializarHeatmap, serializarMapa} from './mapasModelo.js';

const inicial = () => generar({
    size: 20, mask: limpios(20), chance: {0: 0, 5: 5, 20: 20, 100: 100},
    parametros: parametrosIniciales, tipos_habitacion: [], ...esquinas(20), live: true, past: [], future: [],
});

function distribuirHabitaciones(editor) {
    if (!editor.stats) return {...editor, habitaciones: []};
    let semilla = editor.semillaHabitaciones;
    const azar = () => {
        semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
        return semilla / 2 ** 32;
    };
    return {...editor, habitaciones: generarHabitaciones(editor, azar)};
}

function generar(editor, roll) {
    const resultado = generarMapa(editor, roll);
    return distribuirHabitaciones({...editor, ...resultado, show: Boolean(resultado.stats), generado: true,
        semillaHabitaciones: Math.floor(Math.random() * 2 ** 32)});
}

function invalidar(editor) {
    return {...editor, mapaBase: null, stats: undefined, ensanches: [], habitaciones: [], show: false,
        generado: false, spreadInfo: '', turnInfo: ''};
}

export function avisoMapa({generado, stats, moved, tries, parametros}) {
    if (!generado) return '';
    if (!stats) return parametros.relocate
        ? 'No hay dos celdas conectadas disponibles. Abrí un tramo con el pincel blanco.'
        : 'Sin paso entre los puntos. Abrí un corredor blanco o activá la reubicación.';
    const [caminos, ramas] = stats;
    const mensajes = [];
    if (moved) mensajes.push('Se reubicaron los puntos en la zona conectada más grande.');
    else if (tries > 1) mensajes.push('Paso encontrado en el intento ' + tries + '.');
    if (caminos < parametros.whitePaths)
        mensajes.push(`Caminos: ${caminos} de ${parametros.whitePaths}. Probá sortear los puntos de nuevo, reducir la separación o ampliar la matriz.`);
    if (ramas < parametros.branches)
        mensajes.push(`Ramificaciones: ${ramas} de ${parametros.branches}. Faltan cruces libres en este mapa. Probá regenerarlo o ampliar la matriz.`);
    return mensajes.join(' ');
}

const guardarTrazo = (editor, before) => editor.mask.some((p, i) => p !== before[i])
    ? {...editor, past: [...editor.past.slice(-79), before], future: []}
    : editor;

const refrescar = editor => editor.live ? generar(editor) : invalidar(editor);

export function useEditorMapa() {
    const [editor, setEditor] = useState(inicial);

    function parametro(campo, valor) {
        setEditor(actual => {
            const siguiente = {...actual, parametros: {...actual.parametros, [campo]: valor}};
            if (campo === 'intersecciones2x2') {
                return actual.mapaBase ? distribuirHabitaciones({...siguiente, ...aplicarEnsanches(actual.mapaBase, valor)}) : siguiente;
            }
            if (campo === 'autoPoints' && !valor) return siguiente;
            return generar(siguiente, campo === 'autoPoints');
        });
    }

    function historial(deshacer) {
        const origen = deshacer ? 'past' : 'future';
        const destino = deshacer ? 'future' : 'past';
        setEditor(actual => {
            const mask = actual[origen].at(-1);
            return mask ? refrescar({...actual, mask, [origen]: actual[origen].slice(0, -1),
                [destino]: [...actual[destino], actual.mask]}) : actual;
        });
    }

    function cargar(heatmap, jugar) {
        const plantilla = leerHeatmap(heatmap);
        const actualizado = {...plantilla, live: editor.live, past: [], future: []};
        const siguiente = jugar ? generar(actualizado) : invalidar(actualizado);
        setEditor(siguiente);
        return siguiente;
    }

    return {
        editor, parametro, historial, cargar,
        cambiarTipos: (cambiar, redistribuir = true) => setEditor(actual => {
            const siguiente = {...actual, tipos_habitacion: cambiar(actual.tipos_habitacion)};
            return redistribuir ? distribuirHabitaciones(siguiente) : siguiente;
        }),
        generar: roll => setEditor(actual => generar(actual, roll)),
        tamano: size => setEditor(actual => size === actual.size ? actual :
            generar({...actual, size, mask: redimensionar(actual.mask, actual.size, size), past: [], future: []})),
        esquinas: () => setEditor(actual => generar({...actual, ...esquinas(actual.size),
            parametros: {...actual.parametros, autoPoints: false, relocate: false}})),
        live: live => setEditor(actual => live ? generar({...actual, live}) : {...actual, live}),
        mostrar: show => setEditor(actual => show && !actual.stats ? generar(actual) : {...actual, show}),
        probabilidad: (tono, chance) => setEditor(actual => {
            if (actual.chance[tono] === chance) return actual;
            const siguiente = {...actual, chance: {...actual.chance, [tono]: chance}};
            return actual.live || actual.stats ? generar(siguiente) : siguiente;
        }),
        pintar: mask => setEditor(actual => invalidar({...actual, mask})),
        terminarTrazo: before => setEditor(actual => refrescar(guardarTrazo(actual, before))),
        limpiar: () => setEditor(actual => refrescar(guardarTrazo({...actual, mask: limpios(actual.size)}, actual.mask))),
    };
}

export function useBibliotecaMapas(estado, abrirMapa) {
    const [lista, setLista] = useState([]);
    const [nombre, setNombre] = useState('');
    const [seleccion, seleccionar] = useState('');
    const [mensaje, setMensaje] = useState('');
    const [ocupado, setOcupado] = useState(true);
    const operacion = useRef(null);

    useEffect(() => {
        const carga = new AbortController();
        operacion.current = carga;
        request('/heatmaps', undefined, 'GET', carga.signal).then(heatmaps => {
            if (!carga.signal.aborted) setLista(heatmaps);
        }).catch(error => {
            if (!carga.signal.aborted) setMensaje(error.message);
        }).finally(() => {
            if (!carga.signal.aborted) setOcupado(false);
        });
        return () => operacion.current?.abort();
    }, []);

    async function ejecutar(accion) {
        if (ocupado) return;
        const ciclo = new AbortController();
        operacion.current = ciclo;
        const vigente = () => !ciclo.signal.aborted;
        setOcupado(true);
        setMensaje('');
        try {
            await accion(vigente, ciclo.signal);
        } catch (error) {
            if (vigente()) setMensaje(error.message);
        } finally {
            if (vigente()) setOcupado(false);
        }
    }

    const guardar = () => ejecutar(async (vigente, signal) => {
        if (!nombre.trim()) throw Error('Ingresá un nombre para guardar el heatmap.');
        if (estado.editor.tipos_habitacion.some(tipo => !tipo.nombre.trim())) throw Error('Ingresá un nombre para cada tipo de habitación.');
        const guardado = await request('/heatmaps', serializarHeatmap(estado.editor, nombre.trim()), 'POST', signal);
        if (!vigente()) return;
        const heatmaps = await request('/heatmaps', undefined, 'GET', signal);
        if (!vigente()) return;
        setLista(heatmaps);
        seleccionar(guardado.id);
        setMensaje(`Plantilla guardada: ${guardado.nombre}.`);
    });

    const cargar = jugar => ejecutar(async (vigente, signal) => {
        const heatmap = await request(`/heatmaps/${seleccion}`, undefined, 'GET', signal);
        if (!vigente()) return;
        const siguiente = estado.cargar(heatmap, jugar);
        setNombre(heatmap.nombre);
        if (!jugar) {
            setMensaje('Editá la pintura o los parámetros y guardá una nueva plantilla.');
            return;
        }
        if (!siguiente.stats) throw Error('No se pudo conectar la entrada con la salida. Revisá el heatmap o volvé a generar.');
        const mapa = await request('/mapas', serializarMapa(heatmap.id, siguiente), 'POST', signal);
        if (vigente()) abrirMapa(mapa.id);
    });

    return {lista, nombre, setNombre, seleccion, seleccionar, mensaje, ocupado, guardar, cargar};
}
