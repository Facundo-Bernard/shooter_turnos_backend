import React, {useEffect, useState} from 'react';
import {request} from './api';
import DiagramaNodos from './DiagramaNodos';
import {AyudaAtributo} from './DescripcionGlosario';
import './personalidades.css';

const categorias = ['ofensiva', 'defensiva', 'utilidad'];
const enfoques = {
    balanceado: ['Balanceado', 'Busca la misma cantidad de ataques, defensas y buffs, en lo posible.'],
    defensivo: ['Defensivo', 'Busca 1 ataque, 2 buffs y 3 escudos para priorizar la defensa.'],
    ofensivo: ['Ofensivo', 'Busca 3 ataques y 3 buffs para priorizar el daño.'],
};
const bloques = [
    ['defender_ultimo_ataque', 'Si al jugador solo le queda una carta de ataque, jugar una defensa'],
    ['vida_critica', 'Si tengo 20 % de vida o menos, priorizar hacer daño'],
    ['rival_con_buffs', 'Si el jugador tiene más de 2 buffs, defenderme de inmediato'],
    ['vida_baja', 'Si tengo menos del 50 % de vida, priorizar curarme o defenderme'],
    ['buff_inicial', 'En el primer turno, jugar un buff primero'],
    ['buff_antes_ataque', 'Si me quedan un buff y un ataque, jugar el buff primero'],
];
const enfoqueDe = estrategia => estrategia?.enfoque ?? (
    ({defensiva: 'defensivo', agresiva: 'ofensivo'})[estrategia?.tendencia] ?? 'balanceado'
);

const tiposBasicos = [['buff', 'Buff'], ['ataque', 'Ataque'], ['defensa', 'Defensa']];
const pesosBasicosPredeterminados = {
    buff: 70, ataque: 20, defensa: 10,
    descuento_buff: 20, descuento_ataque: 10, descuento_defensa: 10,
};
const pesoBasicoValido = peso => /^\d+$/.test(String(peso)) && Number(peso) <= 100;

const nueva = () => ({nombre: '', estrategia: {enfoque: 'balanceado', bloques: []}, sortear_al_inicio: true, reglas: [], pesos: []});
const selectorInicial = () => ({tipo: 'categoria', valor: 'ofensiva'});

function grafoDePersonalidad({reglas, sortear_al_inicio, estrategia}) {
    const conEnfoque = Boolean(estrategia?.enfoque);
    const decisiones = reglas.map((_, i) => ({id: `decision-${i}`, etiqueta: `Decisión ${i + 1}`, tipo: 'decision'}));
    const sorteo = conEnfoque ? {id: 'jugada-basica', etiqueta: 'Jugada básica', tipo: 'proceso'} :
        {id: 'sorteo', etiqueta: sortear_al_inicio ? 'Sortear por peso' : 'Sorteo de respaldo', tipo: 'proceso'};
    const revision = {id: 'revision', etiqueta: '¿La carta es jugable?', tipo: 'decision'};
    const cierre = estrategia && !estrategia.enfoque && estrategia.cierre_ataque_ultimo ? 'cierre' : revision.id;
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
    if (conEnfoque) {
        nodosEstrategia.push({id: 'estrategia', etiqueta: `Enfoque ${enfoqueDe(estrategia)}`, tipo: 'proceso'});
        const bloquesActivos = bloques.filter(([id]) => estrategia.bloques?.includes(id));
        const inicioBloques = bloquesActivos[0]?.[0] ?? inicioTurno;
        if (estrategia.mejor_estrategia) {
            nodosEstrategia.push({id: 'seleccion-mano', etiqueta: 'Elegir la mejor combinación del reparto', tipo: 'proceso'});
            aristas.push({desde: 'estrategia', hasta: 'seleccion-mano'},
                {desde: 'seleccion-mano', hasta: inicioBloques});
        } else {
            aristas.push({desde: 'estrategia', hasta: inicioBloques});
        }
        if (bloquesActivos.length) {
            nodosEstrategia.push({id: 'prioridad', etiqueta: 'Elegir una carta del bloque', tipo: 'proceso'});
            aristas.push({desde: 'prioridad', hasta: revision.id});
        }
        for (const [i, [id, etiqueta]] of bloquesActivos.entries()) {
            nodosEstrategia.push({id, etiqueta, tipo: 'decision'});
            aristas.push({desde: id, hasta: 'prioridad', rama: 'Sí'});
            aristas.push({desde: id, hasta: bloquesActivos[i + 1]?.[0] ?? inicioTurno, rama: 'No'});
        }
    } else if (estrategia) {
        nodosEstrategia.push({id: 'estrategia', etiqueta: `Enfoque ${enfoqueDe(estrategia)}`, tipo: 'proceso'});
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

function Ayuda({nombre, descripcion}) {
    return <AyudaAtributo nombre={nombre} descripcion={descripcion} icono="i"/>;
}

function PesosBasicos({pesos, total, rangosValidos, cambiar}) {
    return <fieldset className="personalidad-fila">
        <legend>Jugada básica <Ayuda nombre="Jugada básica"
            descripcion="Si ningún bloque ni el plan aportan una carta, el enemigo sortea por peso entre los tipos jugables. Si repite un tipo, les reparte a los otros el peso descontado. Al cambiar de tipo, vuelve a los pesos base."/></legend>
        <div className="personalidad-selector">
            {tiposBasicos.map(([tipo, etiqueta]) => <label key={tipo}>Peso de {etiqueta.toLowerCase()}
                <input type="number" min="0" max="100" step="1" value={pesos[tipo]}
                    aria-invalid={!pesoBasicoValido(pesos[tipo]) || undefined}
                    onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                    onChange={e => cambiar(tipo, e.target.value)}/>
            </label>)}
        </div>
        <p role="status">Suma de pesos: {total} / 100. Los tres pesos tienen que sumar 100.</p>
        <div className="personalidad-selector">
            {tiposBasicos.map(([tipo, etiqueta]) => {
                const campo = `descuento_${tipo}`;
                return <label key={tipo}>Descuento de {etiqueta.toLowerCase()}
                    <input type="number" min="0" max="100" step="1" value={pesos[campo]}
                        aria-invalid={!pesoBasicoValido(pesos[campo]) || undefined}
                        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                        onChange={e => cambiar(campo, e.target.value)}/>
                </label>;
            })}
        </div>
        <p>Cada jugada seguida del mismo tipo le baja el peso y reparte la diferencia entre los otros tipos jugables. Al cambiar de tipo, se restablecen los pesos base.</p>
        {!rangosValidos && <p>Usá números enteros del 0 al 100.</p>}
    </fieldset>;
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

export default function Personalidades({cartas, valor, cambiar, ocupado, editorAbierto, asignacionPendiente, informarEdicion}) {
    const [lista, setLista] = useState([]);
    const [edicion, setEdicion] = useState(null);
    const [nodo, setNodo] = useState(null);
    const [sucio, setSucio] = useState(false);
    const [revision, setRevision] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState('');
    const seleccionada = lista.find(item => item.id === valor);
    const borrador = edicion ?? seleccionada ?? nueva();
    const conEnfoque = Boolean(borrador.estrategia?.enfoque);
    const pesosBasicos = {...pesosBasicosPredeterminados, ...borrador.estrategia?.pesos_basicos};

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
        if (!descartarEdicion()) return;
        setCargando(true);
        setMensaje('');
        setRevision(actual => actual + 1);
    }
    function editar(cambios) {
        setEdicion(anterior => ({...(anterior ?? seleccionada ?? nueva()), ...cambios}));
        setSucio(true);
        informarEdicion(true);
    }
    function descartarEdicion() {
        if (sucio && !window.confirm('¿Descartar los cambios sin guardar?')) return false;
        setEdicion(null);
        setNodo(null);
        setSucio(false);
        informarEdicion(false);
        setMensaje('');
        return true;
    }
    function abrir(modelo) {
        if (!descartarEdicion()) return;
        setEdicion(modelo ?? nueva());
    }
    function configurarEstrategia(cambios) {
        const actual = borrador.estrategia;
        const enfoque = enfoqueDe(actual);
        const reglas = actual?.bloques ?? [];
        editar({estrategia: {...actual, enfoque, bloques: reglas, ...cambios}});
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
    function configurarSorteo(sortear_al_inicio) {
        editar({sortear_al_inicio, reglas: sortear_al_inicio ? borrador.reglas :
            borrador.reglas.map(regla => ({...regla, categoria_propuesta: null}))});
    }
    const validoSelector = selector => selector?.tipo === 'categoria' ? categorias.includes(selector.valor) :
        selector?.tipo === 'carta' && cartas.some(carta => carta.id === selector.valor);
    const totalBasico = tiposBasicos.reduce((total, [tipo]) => total + (Number(pesosBasicos[tipo]) || 0), 0);
    const rangosValidos = Object.keys(pesosBasicosPredeterminados).every(campo => pesoBasicoValido(pesosBasicos[campo]));
    const validoBasico = !conEnfoque || (rangosValidos && totalBasico === 100);
    const validoLegado = borrador.reglas.every(regla => regla.requiere_categorias.length && validoSelector(regla.elegir)) &&
        (conEnfoque || borrador.pesos.every(peso => validoSelector(peso.selector) && String(peso.peso).trim() !== '' &&
            Number.isFinite(Number(peso.peso)) && Number(peso.peso) >= 0 && Number(peso.peso) <= 100));
    const valido = Boolean(borrador.nombre.trim()) && validoLegado && validoBasico;

    async function guardar() {
        if (!valido || ocupado || guardando || cargando) return;
        setGuardando(true);
        setMensaje('');
        const {id, version, nombre, reglas, pesos, sortear_al_inicio, estrategia} = borrador;
        try {
            const estrategiaGuardada = conEnfoque ? {...estrategia, pesos_basicos: Object.fromEntries(
                Object.keys(pesosBasicosPredeterminados).map(campo => [campo, Number(pesosBasicos[campo])]),
            )} : estrategia ?? null;
            const guardada = await request(id ? `/personalidades/${id}` : '/personalidades', {
                nombre: nombre.trim(), reglas, sortear_al_inicio, estrategia: estrategiaGuardada,
                pesos: pesos.map(peso => ({...peso, peso: Number(peso.peso)})),
                ...(id ? {version} : {}),
            }, id ? 'PUT' : 'POST');
            setLista(anterior => [...anterior.filter(item => item.id !== guardada.id), guardada]
                .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
            setEdicion(null);
            setSucio(false);
            informarEdicion(false);
            cambiar(guardada.id);
            setMensaje(`Se guardó la personalidad «${guardada.nombre}».`);
        } catch (error) {
            setMensaje(`${error.message} Recargá la lista antes de volver a guardar si la solicitud se interrumpió.`);
        } finally {
            setGuardando(false);
        }
    }

    const bloqueado = ocupado || guardando || cargando;
    const grafo = grafoDePersonalidad(borrador);
    const activo = grafo.nodos.some(item => item.id === nodo) ? nodo : grafo.inicio;
    return <fieldset className="perfil-campo personalidad">
        <legend>Personalidad del enemigo</legend>
        <label>Personalidad asignada
            <select value={valor ?? ''} disabled={bloqueado} onChange={e => {
                if (!descartarEdicion()) return;
                cambiar(e.target.value || null);
            }}>
                <option value="">Sin personalidad</option>
                {valor && !seleccionada && <option value={valor}>Personalidad no disponible ({valor})</option>}
                {lista.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
        </label>
        {asignacionPendiente && <p role="status">Asignación sin guardar. Usá «Guardar perfil» para aplicarla a este enemigo.</p>}
        <details open={editorAbierto}>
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
                    <fieldset className="personalidad-fila">
                        <legend>Enfoque <Ayuda nombre="Enfoque"
                            descripcion="Marca la mezcla de cartas que el enemigo busca cuando arma su mano."/></legend>
                        <div className="personalidad-acciones">
                            {Object.entries(enfoques).map(([enfoque, [etiqueta, descripcion]]) => <span className="enfoque-ayuda" key={enfoque}>
                                <button type="button" aria-pressed={enfoqueDe(borrador.estrategia) === enfoque}
                                    aria-describedby={`enfoque-ayuda-${enfoque}`}
                                    onClick={() => { configurarEstrategia({enfoque}); setNodo('estrategia'); }}>{etiqueta}</button>
                                <span id={`enfoque-ayuda-${enfoque}`} className="enfoque-tooltip" role="tooltip">{descripcion}</span>
                            </span>)}
                        </div>
                        <p>{enfoques[enfoqueDe(borrador.estrategia)][1]}</p>
                        <div className="personalidad-opcion-ayuda">
                            <label className="personalidad-opcion">
                                <input type="checkbox" checked={Boolean(borrador.estrategia?.mejor_estrategia)}
                                    onChange={e => {
                                        configurarEstrategia({mejor_estrategia: e.target.checked});
                                        setNodo(e.target.checked ? 'seleccion-mano' : 'estrategia');
                                    }}/>Mejor estrategia
                            </label>
                            <Ayuda nombre="Mejor estrategia"
                                descripcion="Al recibir la oferta, el enemigo compara combinaciones de cartas para armar su mano. En cada turno usa los bloques y, si ninguno se aplica, los pesos de la jugada básica."/>
                        </div>
                    </fieldset>
                    <fieldset className="personalidad-fila">
                        <legend>Bloques <Ayuda nombre="Bloques"
                            descripcion="El enemigo revisa los bloques de arriba abajo. Si debe defender ante el último ataque y no tiene defensa jugable, pasa."/></legend>
                        {bloques.map(([id, etiqueta]) => <label className="personalidad-opcion" key={id}>
                            <input type="checkbox" checked={Boolean(borrador.estrategia?.bloques?.includes(id))}
                                onChange={e => {
                                    const activos = borrador.estrategia?.bloques ?? [];
                                    configurarEstrategia({bloques: e.target.checked ? [...activos, id] : activos.filter(bloque => bloque !== id)});
                                    setNodo(e.target.checked ? id : 'estrategia');
                                }}/>{etiqueta}
                        </label>)}
                    </fieldset>
                    {conEnfoque && <PesosBasicos pesos={pesosBasicos} total={totalBasico} rangosValidos={rangosValidos}
                        cambiar={(campo, peso) => {
                            configurarEstrategia({pesos_basicos: {...pesosBasicos, [campo]: peso}});
                            setNodo('jugada-basica');
                        }}/>}
                    {conEnfoque && borrador.reglas.length > 0 && activo === 'jugada-basica' && <label className="personalidad-opcion">
                        <input type="checkbox" checked={borrador.sortear_al_inicio}
                            onChange={e => configurarSorteo(e.target.checked)}/>Sortear antes de las decisiones fijas
                    </label>}
                    {(activo === 'sorteo' || activo === 'jugada-basica') && <button type="button" disabled={borrador.reglas.length >= 100} onClick={() => {
                        setNodo('decision-' + borrador.reglas.length);
                        editar({reglas: [...borrador.reglas, {requiere_categorias: ['ofensiva'], elegir: selectorInicial()}]});
                    }}>Agregar decisión fija</button>}
                    {['cierre', 'preparar'].includes(activo) && <p>Con dos cartas jugables, deja el ataque para el final después de una utilidad o defensa.</p>}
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
                        {borrador.sortear_al_inicio && <label>Categoría de la propuesta inicial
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
                            quitar={indice => { quitar('reglas', indice); setNodo(conEnfoque ? 'jugada-basica' : 'sorteo'); }}/>
                    </fieldset>)}
                    {activo === 'sorteo' && <div className="personalidad-editor">
                    <h3>Sorteo ponderado</h3>
                    <label className="personalidad-opcion">
                        <input type="checkbox" checked={borrador.sortear_al_inicio}
                            onChange={e => configurarSorteo(e.target.checked)}/>Sortear antes de las decisiones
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
                    {(!borrador.nombre.trim() || !validoLegado) && <p>Ingresá un nombre y completá los selectores y pesos para guardar.</p>}
                </fieldset>
            </div>
        </details>
        {cargando && <p role="status">Cargando personalidades…</p>}
        <p role="status">{mensaje}</p>
    </fieldset>;
}
