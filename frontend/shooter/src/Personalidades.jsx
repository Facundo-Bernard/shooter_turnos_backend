import React, {useEffect, useState} from 'react';
import {request} from './api';
import DiagramaNodos from './DiagramaNodos';
import './personalidades.css';

const categorias = ['ofensiva', 'defensiva', 'utilidad'];
const estilos = {balanceada: 'Balanceada', defensiva: 'Defensiva', agresiva: 'Agresiva'};

const nueva = () => ({nombre: '', sortear_al_inicio: true, reglas: [], pesos: []});
const selectorInicial = () => ({tipo: 'categoria', valor: 'ofensiva'});

function grafoDePersonalidad({reglas, sortear_al_inicio, estrategia}) {
    const decisiones = reglas.map((_, i) => ({id: `decision-${i}`, etiqueta: `Decisión ${i + 1}`, tipo: 'decision'}));
    const sorteo = {id: 'sorteo', etiqueta: sortear_al_inicio ? 'Sortear por peso' : 'Sorteo de respaldo', tipo: 'proceso'};
    const revision = {id: 'revision', etiqueta: '¿La carta es jugable?', tipo: 'decision'};
    const cierre = estrategia?.cierre_ataque_ultimo ? 'cierre' : revision.id;
    const siguiente = sortear_al_inicio ? cierre : sorteo.id;
    const aristas = decisiones.flatMap(({id}, i) => [
        {desde: id, rama: 'Sí', hasta: cierre},
        {desde: id, rama: 'No', hasta: decisiones[i + 1]?.id ?? siguiente},
    ]);
    aristas.push(
        {desde: sorteo.id, hasta: (sortear_al_inicio && decisiones[0]?.id) || cierre},
        {desde: revision.id, rama: 'Sí', hasta: 'jugar'},
        {desde: revision.id, rama: 'No', hasta: 'pasar'},
    );
    const inicioTurno = sortear_al_inicio ? sorteo.id : decisiones[0]?.id ?? sorteo.id;
    const nodosEstrategia = [];
    if (estrategia) {
        nodosEstrategia.push({id: 'estrategia', etiqueta: `Tendencia ${estilos[estrategia.tendencia].toLowerCase()}`, tipo: 'proceso'});
        aristas.push({desde: 'estrategia', hasta: inicioTurno});
    }
    if (cierre === 'cierre') {
        nodosEstrategia.push(
            {id: 'cierre', etiqueta: '¿Quedan un ataque y una preparación?', tipo: 'decision'},
            {id: 'preparar', etiqueta: 'Jugar utilidad o defensa primero', tipo: 'proceso'},
        );
        aristas.push({desde: 'cierre', rama: 'Sí', hasta: 'preparar'},
            {desde: 'cierre', rama: 'No', hasta: revision.id},
            {desde: 'preparar', hasta: revision.id});
    }
    return {
        inicio: estrategia ? 'estrategia' : inicioTurno,
        nodos: [...nodosEstrategia, sorteo, ...decisiones, revision,
            {id: 'jugar', etiqueta: 'Jugar carta', tipo: 'fin'},
            {id: 'pasar', etiqueta: 'Pasar', tipo: 'fin'}],
        aristas,
    };
}

function Selector({valor, cartas, cambiar}) {
    const opciones = valor.tipo === 'carta' ? cartas.map(carta => [carta.id, carta.nombre]) :
        categorias.map(categoria => [categoria, categoria]);
    return <div className="personalidad-selector">
        <label>Seleccionar por
            <select value={valor.tipo} onChange={e => cambiar({
                tipo: e.target.value,
                valor: e.target.value === 'carta' ? cartas[0]?.id ?? '' : categorias[0],
            })}>
                <option value="categoria">Categoría</option>
                <option value="carta" disabled={!cartas.length}>Carta</option>
            </select>
        </label>
        <label>{valor.tipo === 'carta' ? 'Carta' : 'Categoría'}
            <select value={valor.valor} onChange={e => cambiar({...valor, valor: e.target.value})}>
                {!opciones.some(([id]) => id === valor.valor) && <option value={valor.valor}>No disponible ({valor.valor})</option>}
                {opciones.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
            </select>
        </label>
    </div>;
}

function AccionesOrden({indice, cantidad, mover, quitar}) {
    return <div className="personalidad-acciones">
        <button type="button" disabled={!indice} onClick={() => mover(indice, indice - 1)}>Subir</button>
        <button type="button" disabled={indice === cantidad - 1} onClick={() => mover(indice, indice + 1)}>Bajar</button>
        <button type="button" onClick={() => quitar(indice)}>Quitar</button>
    </div>;
}

export default function Personalidades({cartas, valor, cambiar, ocupado}) {
    const [lista, setLista] = useState([]);
    const [borrador, setBorrador] = useState(nueva);
    const [nodo, setNodo] = useState('sorteo');
    const [sucio, setSucio] = useState(false);
    const [revision, setRevision] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        request('/personalidades', undefined, 'GET', controller.signal)
            .then(items => {
                if (!Array.isArray(items)) throw Error('La lista de personalidades no es válida.');
                if (!controller.signal.aborted) setLista(items);
            })
            .catch(error => { if (!controller.signal.aborted) setMensaje(error.message); })
            .finally(() => { if (!controller.signal.aborted) setCargando(false); });
        return () => controller.abort();
    }, [revision]);

    function recargar() {
        setCargando(true);
        setMensaje('');
        setRevision(actual => actual + 1);
    }
    function editar(cambios) {
        setBorrador(anterior => ({...anterior, ...cambios}));
        setSucio(true);
    }
    function abrir(modelo) {
        if (sucio && !window.confirm('¿Descartar los cambios sin guardar?')) return;
        setBorrador(modelo ?? nueva());
        setNodo(modelo?.estrategia ? 'estrategia' : 'sorteo');
        setSucio(false);
        setMensaje('');
    }
    function reemplazar(campo, indice, item) {
        editar({[campo]: borrador[campo].map((actual, i) => i === indice ? item : actual)});
    }
    function mover(campo, desde, hasta) {
        const copia = [...borrador[campo]];
        [copia[desde], copia[hasta]] = [copia[hasta], copia[desde]];
        editar({[campo]: copia});
    }
    function quitar(campo, indice) {
        editar({[campo]: borrador[campo].filter((_, i) => i !== indice)});
    }
    const validoSelector = selector => selector?.tipo === 'categoria' ? categorias.includes(selector.valor) :
        selector?.tipo === 'carta' && cartas.some(carta => carta.id === selector.valor);
    const valido = Boolean(borrador.nombre.trim()) &&
        borrador.reglas.every(regla => regla.requiere_categorias.length && validoSelector(regla.elegir)) &&
        borrador.pesos.every(peso => validoSelector(peso.selector) && String(peso.peso).trim() !== '' &&
            Number.isFinite(Number(peso.peso)) && Number(peso.peso) >= 0 && Number(peso.peso) <= 100);

    async function guardar() {
        if (!valido || ocupado || guardando || cargando) return;
        setGuardando(true);
        setMensaje('');
        const {id, version, nombre, reglas, pesos, sortear_al_inicio, estrategia} = borrador;
        try {
            const guardada = await request(id ? `/personalidades/${id}` : '/personalidades', {
                nombre: nombre.trim(), reglas, sortear_al_inicio, estrategia: estrategia ?? null, pesos: pesos.map(peso => ({...peso, peso: Number(peso.peso)})),
                ...(id ? {version} : {}),
            }, id ? 'PUT' : 'POST');
            setLista(anterior => [...anterior.filter(item => item.id !== guardada.id), guardada]
                .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
            setBorrador(guardada);
            setSucio(false);
            cambiar(guardada.id);
            setMensaje(`Se guardó «${guardada.nombre}».`);
        } catch (error) {
            setMensaje(`${error.message} Recargá la lista antes de volver a guardar si la solicitud se interrumpió.`);
        } finally {
            setGuardando(false);
        }
    }

    const seleccionada = lista.find(item => item.id === valor);
    const bloqueado = ocupado || guardando || cargando;
    const grafo = grafoDePersonalidad(borrador);
    const activo = grafo.nodos.some(item => item.id === nodo) ? nodo : grafo.inicio;
    return <fieldset className="perfil-campo personalidad">
        <legend>Personalidad del enemigo</legend>
        <label>Personalidad asignada
            <select value={valor ?? ''} disabled={bloqueado} onChange={e => cambiar(e.target.value || null)}>
                <option value="">Sin personalidad</option>
                {valor && !seleccionada && <option value={valor}>Personalidad no disponible ({valor})</option>}
                {lista.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
        </label>
        <details>
            <summary>Crear o editar personalidades</summary>
            <div className="personalidad-editor">
                <div className="personalidad-acciones">
                    <button type="button" disabled={bloqueado} onClick={() => abrir(null)}>Nueva</button>
                    <button type="button" disabled={bloqueado || !seleccionada} onClick={() => abrir(seleccionada)}>Editar seleccionada</button>
                    <button type="button" disabled={bloqueado} onClick={recargar}>Recargar lista</button>
                </div>
                <fieldset disabled={bloqueado} className="personalidad-borrador">
                    <legend>{borrador.id ? `Editar · versión ${borrador.version}` : 'Nueva personalidad'}</legend>
                    <label>Nombre
                        <input type="text" maxLength={160} value={borrador.nombre}
                            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                            onChange={e => editar({nombre: e.target.value})}/>
                    </label>
                    <div className="shooter-simulator personalidad-grafo">
                        <DiagramaNodos grafo={grafo} seleccionado={activo} onSeleccionar={setNodo}
                            etiqueta="Grafo de personalidad enemiga"/>
                    </div>
                    <p>Elegí una tendencia preconfigurada o agregá decisiones fijas al grafo.</p>
                    <div className="personalidad-acciones">
                        {Object.entries(estilos).map(([tendencia, etiqueta]) => <button type="button" key={tendencia}
                            aria-pressed={borrador.estrategia?.tendencia === tendencia} onClick={() => {
                                editar({estrategia: {arma_preferida: null, peso_arma: 0, buff_primero: true,
                                    cierre_ataque_ultimo: true, ...borrador.estrategia, tendencia}});
                                setNodo('estrategia');
                            }}>{etiqueta}</button>)}
                        <button type="button" disabled={borrador.reglas.length >= 100} onClick={() => {
                            setNodo(`decision-${borrador.reglas.length}`);
                            editar({reglas: [...borrador.reglas, {requiere_categorias: ['ofensiva'], elegir: selectorInicial()}]});
                        }}>Agregar decisión fija</button>
                    </div>
                    {activo === 'estrategia' && <fieldset className="personalidad-fila">
                        <legend>Tendencia {estilos[borrador.estrategia.tendencia].toLowerCase()}</legend>
                        <p>La tendencia balanceada busca repartir la mano entre ofensivas, defensivas y utilidades. La defensiva o agresiva favorece su categoría.</p>
                        <div className="personalidad-selector">
                            <label>Arma preferida
                                <select value={borrador.estrategia.arma_preferida ?? ''} onChange={e => editar({
                                    estrategia: {...borrador.estrategia, arma_preferida: e.target.value || null},
                                })}>
                                    <option value="">Cualquiera</option>
                                    <option value="escopeta">Escopeta</option>
                                    <option value="pistola">Pistola</option>
                                    <option value="rifle">Rifle</option>
                                </select>
                            </label>
                            <label>Peso adicional del arma
                                <select value={borrador.estrategia.peso_arma} onChange={e => editar({
                                    estrategia: {...borrador.estrategia, peso_arma: Number(e.target.value)},
                                })}>
                                    {[...new Set([0, 2, 5, 8, 15, borrador.estrategia.peso_arma])].sort((a, b) => a - b)
                                        .map(peso => <option key={peso} value={peso}>+{peso}</option>)}
                                </select>
                            </label>
                        </div>
                        <label className="personalidad-opcion">
                            <input type="checkbox" checked={borrador.estrategia.buff_primero} onChange={e => editar({
                                estrategia: {...borrador.estrategia, buff_primero: e.target.checked},
                            })}/>Priorizar un buff en el primer turno de la mano
                        </label>
                        <label className="personalidad-opcion">
                            <input type="checkbox" checked={borrador.estrategia.cierre_ataque_ultimo} onChange={e => editar({
                                estrategia: {...borrador.estrategia, cierre_ataque_ultimo: e.target.checked},
                            })}/>Con dos cartas, dejar el ataque para el final
                        </label>
                        <button type="button" onClick={() => { editar({estrategia: null}); setNodo('sorteo'); }}>Quitar tendencia</button>
                    </fieldset>}
                    {['cierre', 'preparar'].includes(activo) && <p>Si quedan exactamente dos cartas y ambas son jugables, prioriza la utilidad o defensa cuando la otra es ofensiva. Esta decisión se aplica antes de la revisión final.</p>}
                    {['revision', 'jugar', 'pasar'].includes(activo) && <p>Revisión obligatoria. Si la carta propuesta es jugable, el enemigo la juega. Si no hay una propuesta válida, pasa.</p>}
                    {borrador.reglas.map((regla, i) => activo === `decision-${i}` && <fieldset key={i} className="personalidad-fila">
                        <legend>Decisión {i + 1}</legend>
                        <span>Categorías que deben estar presentes</span>
                        <div className="personalidad-categorias">
                            {categorias.map(categoria => <label key={categoria}>
                                <input type="checkbox" checked={regla.requiere_categorias.includes(categoria)}
                                    onChange={e => reemplazar('reglas', i, {...regla, requiere_categorias: e.target.checked ?
                                        [...regla.requiere_categorias, categoria] :
                                        regla.requiere_categorias.filter(item => item !== categoria)})}/>
                                {categoria}
                            </label>)}
                        </div>
                        {borrador.sortear_al_inicio && <label>Categoría que salió en el sorteo inicial
                            <select value={regla.categoria_propuesta ?? ''} onChange={e => reemplazar('reglas', i,
                                {...regla, categoria_propuesta: e.target.value || null})}>
                                <option value="">Cualquiera</option>
                                {categorias.map(categoria => <option key={categoria} value={categoria}>{categoria}</option>)}
                            </select>
                        </label>}
                        <span>Si se cumple, proponer esta carta y pasar a revisión. Si falla, seguir por la salida No.</span>
                        <Selector valor={regla.elegir} cartas={cartas} cambiar={elegir => reemplazar('reglas', i, {...regla, elegir})}/>
                        <AccionesOrden indice={i} cantidad={borrador.reglas.length}
                            mover={(a, b) => { mover('reglas', a, b); setNodo(`decision-${b}`); }}
                            quitar={indice => { quitar('reglas', indice); setNodo('sorteo'); }}/>
                    </fieldset>)}
                    {activo === 'sorteo' && <div className="personalidad-editor">
                    <h3>Sorteo ponderado</h3>
                    <label className="personalidad-opcion">
                        <input type="checkbox" checked={borrador.sortear_al_inicio} onChange={e => editar({
                            sortear_al_inicio: e.target.checked,
                            reglas: e.target.checked ? borrador.reglas : borrador.reglas.map(regla => ({...regla, categoria_propuesta: null})),
                        })}/>Sortear antes de las decisiones
                    </label>
                    <p>Cada carta parte de peso 1. Los pesos de todos los selectores que coinciden se suman.</p>
                    {borrador.pesos.map((peso, i) => <fieldset key={i} className="personalidad-fila">
                        <legend>Peso {i + 1}</legend>
                        <Selector valor={peso.selector} cartas={cartas}
                            cambiar={selector => reemplazar('pesos', i, {...peso, selector})}/>
                        <label>Incremento (0–100)
                            <input type="text" inputMode="decimal" value={peso.peso}
                                onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                                onChange={e => reemplazar('pesos', i, {...peso, peso: e.target.value})}/>
                        </label>
                        <button type="button" onClick={() => quitar('pesos', i)}>Quitar</button>
                    </fieldset>)}
                    <button type="button" disabled={borrador.pesos.length >= 100} onClick={() => editar({pesos: [...borrador.pesos, {
                        selector: selectorInicial(), peso: 1,
                    }]})}>Agregar peso</button>
                    </div>}
                    <button type="button" disabled={!valido} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar personalidad'}</button>
                    {sucio && <p role="status">Hay cambios sin guardar en la personalidad.</p>}
                    {!valido && <p>Ingresá un nombre y completá los selectores y pesos para guardar.</p>}
                </fieldset>
            </div>
        </details>
        {cargando && <p role="status">Cargando personalidades…</p>}
        <p role="status">{mensaje}</p>
    </fieldset>;
}
