import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {moverEn, quitarEn} from '../../compartido/autoria/edicion';
import {request as solicitar} from '../../compartido/datos/api';
import {cargarPaginas, prepararCatalogo} from '../../compartido/datos/catalogo';
import {acotarTraza, cambiosVariable, estadoPaso, manosTraza, resumenTraza, variables} from './simuladorTraza';
import {crearHistorial, descargarHistorial, registrarOperacion} from './historialSimulacion';
import {lados, manoConDecisiones, preparacionInicial, prepararParticipante, serializarPreparacion} from './simuladorPreparacion';

const recorridoInicial = {resultado: null, mano: 1, turno: '', indice: -1, lado: 'jugador', campo: 0, centro: null};

function limitesRecorrido(resultado, mano, turno) {
    const manos = manosTraza(resultado.pasos);
    const manoValida = manos.includes(Number(mano)) ? Number(mano) : manos[0];
    const limites = acotarTraza(resultado.pasos, manoValida, String(turno));
    return {...limites, manos, mano: manoValida, turno: limites.turnos.includes(Number(turno)) ? String(turno) : ''};
}

function posicionar(recorrido, limites, indice, centrar) {
    const actual = Math.max(limites.first - 1, Math.min(indice, limites.last));
    const paso = actual >= limites.first ? recorrido.resultado.pasos[actual] : null;
    return {...recorrido, mano: limites.mano, turno: limites.turno, indice: actual,
        centro: centrar && paso ? {id: paso.nodo, tipo: paso.grafo || 'turno'} : recorrido.centro};
}

function presentarRecorrido(recorrido, grafo, grafoMano) {
    const {resultado, mano, turno, indice: actual, lado, campo, centro} = recorrido;
    const diagramas = {};
    if (!resultado) return {traza: {}, diagramas};
    const {manos, turnos, first, last} = limitesRecorrido(resultado, mano, turno);
    const inicial = first - 1;
    const paso = actual >= first ? resultado.pasos[actual] : null;
    const total = last - inicial;
    const nombrePaso = paso => {
        const diagrama = paso.grafo === 'mano' ? grafoMano : grafo;
        return diagrama?.nodos.find(nodo => nodo.id === paso.nodo)?.etiqueta || paso.nodo;
    };
    for (const tipo of ['turno', 'mano']) {
        const nodos = resultado.pasos.slice(first, actual + 1)
            .filter(paso => (paso.grafo || 'turno') === tipo).map(paso => paso.nodo);
        diagramas[tipo] = {activo: nodos.at(-1), visitados: new Set(nodos), centro: centro?.tipo === tipo ? centro : null};
    }
    const inicioLista = Math.max(first, actual - 15);
    const pasos = resultado.pasos.slice(inicioLista, Math.min(last + 1, inicioLista + 40)).map((paso, offset) => {
        const indice = inicioLista + offset;
        return {indice, activo: indice === actual, nombre: `${indice - inicial}. ${nombrePaso(paso)}`, detalle: paso.detalle};
    });
    const cambios = cambiosVariable(resultado, first, last, lado, variables[campo][1]).map(({indice, texto}) => ({
        indice, texto,
        nombre: indice === inicial ? 'Estado inicial de la selección' : `${indice - inicial}. ${nombrePaso(resultado.pasos[indice])}`,
    }));
    return {diagramas, traza: {
        resumen: resumenTraza(resultado), manos, turnos, mano, turno,
        ladoVariable: lado, campoVariable: campo, posicion: actual - inicial, total, pasos, cambios,
        etiqueta: paso ? `Paso ${actual - inicial} de ${total} · Turno ${paso.turno}${paso.actor ? ` · ${paso.actor === 'jugador' ? 'Jugador' : 'Rival'}` : ''}` : `Estado inicial de la selección · ${total} pasos`,
        descripcion: paso?.detalle || 'Avanzá para ver el primer nodo de la selección.',
        eventos: paso ? [paso.rama && `Salida: ${paso.rama}`, paso.eventos?.length && `Momentos: ${paso.eventos.join(' · ')}`].filter(Boolean).join(' · ') : '',
        comparacion: {antes: estadoPaso(resultado, paso ? actual - 1 : inicial), despues: estadoPaso(resultado, actual)},
    }};
}

export function useSimulador({modo, setModo, mesaOcupada, reiniciarMesas, revisionPerfiles, formulario, ajustes}) {
    const [preparacion, setPreparacion] = useState(() => ({...preparacionInicial(), ocupado: true}));
    const preparacionActual = useRef(preparacion);
    const [grafo, setGrafo] = useState(null);
    const [grafoMano, setGrafoMano] = useState(null);
    const [grafoPendiente, setGrafoPendiente] = useState(false);
    const [recorrido, setRecorrido] = useState(recorridoInicial);
    const perfilEnemigoCargado = useRef(null);
    const historialAutomatico = useRef(null);
    const versionPerfiles = useRef(0);
    const ciclo = useRef(null);

    const actualizar = useCallback(cambio => {
        if (ciclo.current?.signal.aborted) return;
        preparacionActual.current = {...preparacionActual.current, ...cambio};
        setPreparacion(preparacionActual.current);
    }, []);
    function actualizarParticipante(lado, cambio, limpiar = true) {
        const {participantes} = preparacionActual.current;
        actualizar({participantes: {...participantes, [lado]: {...participantes[lado], ...cambio}}});
        if (limpiar) clearSimulation();
    }
    const request = useCallback((path, body) => solicitar(path, body,
        body === undefined ? 'GET' : 'POST', ciclo.current?.signal), []);
    const listAll = useCallback(path => cargarPaginas(path, request), [request]);

    function ocupado() {
        return preparacionActual.current.ocupado || mesaOcupada();
    }
    function configuration() {
        return serializarPreparacion({...preparacionActual.current, grafo});
    }

    function aplicarCatalogos(catalogos, ejemplo, config) {
        const participantes = Object.fromEntries(lados.map(lado => {
            const anterior = preparacionActual.current.participantes[lado];
            const datos = prepararParticipante(config?.[lado]);
            if (!ejemplo) datos.perfil = anterior.perfil;
            datos.carta = catalogos.cartas[0]?.id ?? '';
            return [lado, datos];
        }));
        participantes.jugador.mano = manoConDecisiones(participantes.jugador.mano, config?.decisiones);
        actualizar({catalogos, ejemplo, participantes, semilla: config?.semilla ?? preparacionActual.current.semilla});
        clearSimulation();
    }

    const cargarPerfiles = useCallback(async () => {
        const {signal} = ciclo.current;
        const version = ++versionPerfiles.current;
        try {
            const perfiles = await listAll('/jugadores');
            if (signal.aborted || version !== versionPerfiles.current) return;
            const participantes = Object.fromEntries(lados.map(lado => {
                const datos = preparacionActual.current.participantes[lado];
                return [lado, {...datos, perfil: perfiles.some(perfil => perfil.id === datos.perfil) ? datos.perfil : ''}];
            }));
            actualizar({perfiles, participantes, estadoPerfil: perfiles.length ? '' : 'Creá un perfil en la pestaña Jugadores para seleccionarlo acá.'});
        } catch (error) {
            if (!signal.aborted && version === versionPerfiles.current) actualizar({estadoPerfil: `No se pudieron cargar los perfiles. ${error.message}`});
        }
    }, [actualizar, listAll]);

    function cargarPerfil(lado) {
        if (ocupado() || preparacionActual.current.ejemplo) return;
        const {catalogos, participantes, perfiles} = preparacionActual.current;
        const anterior = participantes[lado];
        const perfil = perfiles.find(item => item.id === anterior.perfil);
        if (!perfil) return;
        const config = perfil.configuracion;
        const idsCartas = new Set(catalogos.cartas.map(carta => carta.id));
        const idsPasivas = new Set(catalogos.pasivas.map(pasiva => pasiva.id));
        if ([...config.cartas, ...(config.mazo ?? [])].some(id => !idsCartas.has(id))
                || config.pasivas.some(id => !idsPasivas.has(id))) {
            actualizar({estadoPerfil: 'El perfil tiene referencias que requieren revisión. Actualizá los catálogos o editá el perfil.'});
            return;
        }
        actualizarParticipante(lado, {...prepararParticipante(config, anterior.items), perfil: anterior.perfil, carta: anterior.carta});
        if (lado === 'enemigo') perfilEnemigoCargado.current = perfil;
        const aviso = lado === 'enemigo' && !config.personalidad_id ? ' Este perfil no tiene una personalidad asignada.' : '';
        actualizar({estadoPerfil: `Se cargó ${perfil.nombre} en ${lado === 'jugador' ? 'Jugador 1' : 'Jugador 2'}.${aviso}`});
    }

    async function loadCatalogs(anterior) {
        const {signal} = ciclo.current;
        const {participantes} = preparacionActual.current;
        actualizar({ocupado: true, estadoCatalogo: 'Cargando catálogos…'});
        try {
            const [cartas, armas, efectos, items] = await Promise.all([
                cargarPaginas('/cartas', path => request(path + '&solo_jugables=true')),
                listAll('/armas'), request('/efectos'), listAll('/items'),
            ]);
            if (signal.aborted) return;
            const pasivas = efectos.filter(item => item.tipo === 'pasiva');
            const catalogos = {cartas, armas, pasivas, items};
            const config = prepararCatalogo(catalogos, anterior) ?? {};
            for (const lado of lados) {
                config[lado] = {...config[lado], items: participantes[lado].items.filter(id => items.some(item => item.id === id))};
            }
            aplicarCatalogos(catalogos, false, config);
            const {jugador, enemigo} = preparacionActual.current.participantes;
            const detalle = !cartas.length || !armas.length
                ? 'Podés cargar el ejemplo aislado o crear contenido en las pestañas Cartas y Armas.'
                : `Manos preparadas: ${jugador.mano.filter(Boolean).length} cartas para el jugador 1 y ${enemigo.mano.length} para el jugador 2. Se preservaron las cartas elegidas que siguen guardadas.`;
            actualizar({estadoCatalogo: `${cartas.length} cartas · ${armas.length} armas · ${pasivas.length} pasivas. ${detalle}`});
        } catch (error) {
            if (!signal.aborted) actualizar({estadoCatalogo: error.message});
        } finally {
            if (!signal.aborted) actualizar({ocupado: false});
        }
    }

    async function loadExample() {
        if (ocupado()) return;
        const {signal} = ciclo.current;
        actualizar({ocupado: true, estadoCatalogo: 'Cargando ejemplo aislado…'});
        try {
            const {cartas, armas, pasivas, configuracion} = await request('/simulador/ejemplo');
            if (signal.aborted) return;
            perfilEnemigoCargado.current = null;
            aplicarCatalogos({cartas, armas, pasivas, items: preparacionActual.current.catalogos.items}, true, configuracion);
            actualizar({
                estadoCatalogo: 'Ejemplo aislado cargado. Podés cambiar el orden y los valores; no se guarda nada en tus catálogos.',
                estadoSimulacion: 'Ejemplo listo para jugar en la mesa.',
            });
        } catch (error) {
            if (!signal.aborted) actualizar({estadoCatalogo: error.message});
        } finally {
            if (!signal.aborted) actualizar({ocupado: false});
        }
    }

    const limpiarRecorrido = useCallback(() => {
        setRecorrido(previo => previo.resultado ? {...recorridoInicial, lado: previo.lado, campo: previo.campo} : previo);
    }, []);
    function clearSimulation() {
        reiniciarMesas();
        limpiarRecorrido();
        if (recorrido.resultado) actualizar({estadoSimulacion: ''});
    }
    function cambiarGrafo(siguiente) {
        setGrafo(siguiente);
        clearSimulation();
    }
    function seleccionarPaso(elegir, centrar = false) {
        setRecorrido(previo => {
            if (!previo.resultado) return previo;
            const limites = limitesRecorrido(previo.resultado, previo.mano, previo.turno);
            return posicionar(previo, limites, elegir(previo, limites), centrar);
        });
    }
    function filtrarTraza(mano, turno, explorar = false) {
        setRecorrido(previo => {
            if (!previo.resultado) return previo;
            const limites = limitesRecorrido(previo.resultado, mano, turno);
            return posicionar(previo, limites, (explorar ? limites.first : limites.first - 1), explorar);
        });
    }
    const mostrarResultado = useCallback((resultado, deMesa = true) => {
        setRecorrido(previo => {
            const continuar = deMesa && previo.resultado;
            const limites = limitesRecorrido(resultado, continuar ? previo.mano : resultado.numero_mano ?? 1,
                continuar ? previo.turno : '');
            return posicionar({...previo, resultado}, limites, continuar ? previo.indice : limites.first - 1, false);
        });
        actualizar({estadoSimulacion: 'Explorá los pasos registrados y la evolución de las variables en el recorrido.'});
    }, [actualizar]);

    function abrirPreparacion() {
        ajustes.current.open = true;
    }
    function validarPerfilEnemigo() {
        const {perfiles, participantes} = preparacionActual.current;
        const perfil = perfiles.find(item => item.id === participantes.enemigo.perfil);
        const cargado = perfilEnemigoCargado.current;
        if (perfil && (perfil.id !== cargado?.id || perfil.version !== cargado.version)) {
            abrirPreparacion();
            throw Error('Tocá «Cargar perfil» en Jugador 2 para aplicar el enemigo seleccionado.');
        }
    }
    function hayCartas() {
        return lados.some(lado => preparacionActual.current.participantes[lado].mano.some(Boolean));
    }
    function configurarMesa(completa) {
        if (grafoPendiente) throw Error('Esperá a que termine la operación del grafo.');
        if (!preparacionActual.current.catalogos.armas.length || !grafo) {
            throw Error('Cargá el ejemplo o las armas y cartas guardadas antes de iniciar la mesa.');
        }
        validarPerfilEnemigo();
        if (!formulario.current.reportValidity()) throw Error('Completá los valores iniciales del simulador.');
        if (!completa && !hayCartas()) {
            abrirPreparacion();
            throw Error('Agregá cartas a las manos antes de iniciar la mesa, o cargá el ejemplo.');
        }
        return configuration();
    }

    const acciones = {
        cambiarSemilla(semilla) {
            actualizar({semilla});
            clearSimulation();
        },
        seleccionarPerfil: (lado, perfil) => actualizarParticipante(lado, {perfil}, false),
        cargarPerfil,
        cambiarAtributo(lado, campo, valor) {
            const valores = {...preparacionActual.current.participantes[lado].valores, [campo]: valor};
            actualizarParticipante(lado, {valores});
        },
        cambiarEquipamiento(lado, campo, id, marcado) {
            const seleccion = preparacionActual.current.participantes[lado][campo];
            actualizarParticipante(lado, {[campo]: marcado ? [...seleccion, id] : seleccion.filter(item => item !== id)});
        },
        seleccionarCarta: (lado, carta) => actualizarParticipante(lado, {carta}),
        agregarCarta(lado) {
            const {mano, carta} = preparacionActual.current.participantes[lado];
            if (preparacionActual.current.ocupado || !carta) return;
            if (mano.filter(Boolean).length >= 20) {
                actualizar({estadoSimulacion: 'Cada mano admite hasta 20 cartas.'});
                return;
            }
            actualizarParticipante(lado, {mano: [...mano, carta]});
        },
        agregarPase() {
            const {mano} = preparacionActual.current.participantes.jugador;
            if (preparacionActual.current.ocupado) return;
            if (mano.length >= 40) {
                actualizar({estadoSimulacion: 'El plan admite hasta 40 jugadas, contando pases.'});
                return;
            }
            actualizarParticipante('jugador', {mano: [...mano, null]});
        },
        moverCarta(lado, indice, delta) {
            const {mano} = preparacionActual.current.participantes[lado];
            const destino = indice + delta;
            if (preparacionActual.current.ocupado || indice < 0 || indice >= mano.length || destino < 0 || destino >= mano.length) return;
            actualizarParticipante(lado, {mano: moverEn(mano, indice, destino)});
        },
        quitarCarta(lado, indice) {
            if (preparacionActual.current.ocupado) return;
            actualizarParticipante(lado, {mano: quitarEn(preparacionActual.current.participantes[lado].mano, indice)});
        },
        loadExample,
        async actualizarCatalogos() {
            if (ocupado()) return;
            const anterior = !preparacionActual.current.ejemplo && grafo ? configuration() : null;
            await Promise.all([loadCatalogs(anterior), cargarPerfiles()]);
        },
        cambiarModo(siguiente) {
            if (siguiente === modo || ocupado()) return;
            setModo(siguiente);
            limpiarRecorrido();
            actualizar({estadoSimulacion: ''});
        },
        async simular() {
            if (modo !== 'mano' || ocupado()) return;
            if (grafoPendiente) {
                actualizar({estadoSimulacion: 'Esperá a que termine la operación del grafo.'});
                return;
            }
            if (!hayCartas()) {
                actualizar({estadoSimulacion: 'Agregá al menos una carta a alguna de las dos manos.'});
                return;
            }
            const {signal} = ciclo.current;
            reiniciarMesas(true);
            actualizar({ocupado: true, estadoSimulacion: 'El backend está resolviendo la mano…'});
            try {
                validarPerfilEnemigo();
                const solicitud = configuration();
                const ruta = '/simulador';
                historialAutomatico.current = crearHistorial('mano-automatica');
                const result = await registrarOperacion(historialAutomatico.current, 'simular', ruta, solicitud, () => request(ruta, solicitud));
                if (!signal.aborted) mostrarResultado(result, false);
            } catch (error) {
                if (!signal.aborted) actualizar({estadoSimulacion: error.message});
            } finally {
                if (!signal.aborted) actualizar({ocupado: false, historialAutomatico: Boolean(historialAutomatico.current)});
            }
        },
        descargarHistorial: () => descargarHistorial(historialAutomatico.current),
        filtrarTraza,
        cambiarVariable(lado, campo) {
            setRecorrido(previo => ({...previo, lado, campo: Number(campo)}));
        },
        elegirPaso: indice => seleccionarPaso(() => indice, true),
        avanzarPaso: delta => seleccionarPaso(previo => previo.indice + delta, true),
        ultimarPaso: () => seleccionarPaso((_, limites) => limites.last, true),
        situarPaso: posicion => seleccionarPaso((_, limites) => limites.first - 1 + Number(posicion), true),
    };

    useEffect(() => {
        const carga = new AbortController();
        ciclo.current = carga;
        (async () => {
            try {
                const base = await request('/simulador/grafo');
                if (!carga.signal.aborted) setGrafo(base);
            } catch (error) {
                if (!carga.signal.aborted) actualizar({estadoSimulacion: error.message});
            }
            if (!carga.signal.aborted) await loadCatalogs();
        })();
        return () => carga.abort();
    }, []);
    useEffect(() => {
        cargarPerfiles();
    }, [cargarPerfiles, revisionPerfiles]);

    const {traza, diagramas} = useMemo(() => presentarRecorrido(recorrido, grafo, grafoMano), [recorrido, grafo, grafoMano]);
    return {acciones, preparacion: {...preparacion, modo, grafoListo: Boolean(grafo)}, traza, diagramas,
        grafo, cambiarGrafo, grafoMano, setGrafoMano, grafoPendiente, setGrafoPendiente,
        configurarMesa, limpiarRecorrido, mostrarResultado, explorarTurno: (mano, turno) => filtrarTraza(mano, turno, true)};
}
