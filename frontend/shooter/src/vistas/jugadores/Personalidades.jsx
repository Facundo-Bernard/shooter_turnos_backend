import {AyudaContextual} from '../../compartido/ui/AyudaContextual';
import React, {useState} from 'react';
import {request} from '../../compartido/datos/api';
import {Boton, ControlesOrden} from '../../compartido/ui/Panel';
import DiagramaNodos from '../../compartido/grafos/DiagramaNodos';
import {AyudaAtributo} from '../../compartido/glosario/DescripcionGlosario';
import {evitarEnvioConEnter, moverEn, quitarEn, reemplazarEn} from '../../compartido/autoria/edicion';
import {bloques, categorias, cuerpoPersonalidad, enfoqueDe, enfoques, grafoDePersonalidad, nueva, pesoBasicoValido,
    selectorInicial, tiposBasicos, validarPersonalidad} from './personalidad';
import {useListaEditable} from '../../compartido/autoria/useListaEditable';
import './personalidades.css';

const ruta = '/personalidades';
async function cargarPersonalidades(signal) {
    const items = await request(ruta, undefined, 'GET', signal);
    if (!Array.isArray(items)) throw Error('La lista de personalidades no es válida.');
    return items;
}

function Ayuda({nombre, descripcion}) {
    return <AyudaAtributo nombre={nombre} descripcion={descripcion} icono="i"/>;
}

function CamposPeso({pesos, cambiar, descuento = false}) {
    return <div className="personalidad-selector">
        {tiposBasicos.map(([tipo, etiqueta]) => {
            const campo = descuento ? `descuento_${tipo}` : tipo;
            return <label key={campo}>{descuento ? 'Descuento' : 'Peso'} de {etiqueta.toLowerCase()}
                <input className="form-control" type="number" min="0" max="100" step="1" value={pesos[campo]}
                    aria-invalid={!pesoBasicoValido(pesos[campo]) || undefined}
                    onKeyDown={evitarEnvioConEnter} onChange={e => cambiar(campo, e.target.value)}/>
            </label>;
        })}
    </div>;
}

function PesosBasicos({pesos, total, rangosValidos, cambiar}) {
    return <fieldset className="personalidad-fila d-flex flex-column gap-2 border rounded p-3">
        <legend>Jugada básica <Ayuda nombre="Jugada básica"
            descripcion="Si ningún bloque ni el plan aportan una carta, el enemigo sortea por peso entre los tipos jugables. Si repite un tipo, les reparte a los otros el peso descontado. Al cambiar de tipo, vuelve a los pesos base."/></legend>
        <CamposPeso pesos={pesos} cambiar={cambiar}/>
        <p role="status">Suma de pesos: {total} / 100. Los tres pesos tienen que sumar 100.</p>
        <CamposPeso pesos={pesos} cambiar={cambiar} descuento/>
        <p>Cada jugada seguida del mismo tipo le baja el peso y reparte la diferencia entre los otros tipos jugables. Al cambiar de tipo, se restablecen los pesos base.</p>
        {!rangosValidos && <p>Usá números enteros del 0 al 100.</p>}
    </fieldset>;
}

function Selector({valor, cartas, cambiar}) {
    const opciones = valor.tipo === 'carta' ? cartas.map(carta => [carta.id, carta.nombre]) :
        categorias.map(categoria => [categoria, categoria]);
    return <div className="personalidad-selector">
        <label>Seleccionar por
            <select className="form-select" value={valor.tipo} onChange={e => cambiar({
                tipo: e.target.value,
                valor: e.target.value === 'carta' ? cartas[0]?.id ?? '' : categorias[0],
            })}>
                <option value="categoria">Categoría</option>
                <option value="carta" disabled={!cartas.length}>Carta</option>
            </select>
        </label>
        <label>{valor.tipo === 'carta' ? 'Carta' : 'Categoría'}
            <select className="form-select" value={valor.valor} onChange={e => cambiar({...valor, valor: e.target.value})}>
                {!opciones.some(([id]) => id === valor.valor) && <option value={valor.valor}>No disponible ({valor.valor})</option>}
                {opciones.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
            </select>
        </label>
    </div>;
}

function AccionesOrden({indice, cantidad, mover, quitar}) {
    return <ControlesOrden subir={indice ? () => mover(indice, indice - 1) : undefined}
        bajar={indice < cantidad - 1 ? () => mover(indice, indice + 1) : undefined}
        quitar={() => quitar(indice)}/>;
}

export default function Personalidades({cartas, valor, cambiar, ocupado, editorAbierto, asignacionPendiente, informarEdicion}) {
    const {lista, cargando, errorCarga, recargar, incorporar} = useListaEditable(cargarPersonalidades);
    const [edicion, setEdicion] = useState(null);
    const [nodo, setNodo] = useState(null);
    const [sucio, setSucio] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [mensaje, setMensaje] = useState('');
    const seleccionada = lista.find(item => item.id === valor);
    const borrador = edicion ?? seleccionada ?? nueva();
    const {conEnfoque, pesosBasicos, totalBasico, rangosValidos, validoLegado, valido} = validarPersonalidad(borrador, cartas);

    function volverACargar() {
        if (descartarEdicion()) recargar();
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
        editar({[campo]: reemplazarEn(borrador[campo], indice, item)});
    }
    function mover(campo, desde, hasta) {
        editar({[campo]: moverEn(borrador[campo], desde, hasta)});
    }
    function quitar(campo, indice) {
        editar({[campo]: quitarEn(borrador[campo], indice)});
    }
    function configurarSorteo(sortear_al_inicio) {
        editar({sortear_al_inicio, reglas: sortear_al_inicio ? borrador.reglas :
            borrador.reglas.map(regla => ({...regla, categoria_propuesta: null}))});
    }
    async function guardar() {
        if (!valido || ocupado || guardando || cargando) return;
        setGuardando(true);
        setMensaje('');
        const {id} = borrador;
        try {
            const guardada = await request(id ? `${ruta}/${id}` : ruta, cuerpoPersonalidad(borrador, pesosBasicos), id ? 'PUT' : 'POST');
            incorporar(guardada);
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
            <select className="form-select" value={valor ?? ''} disabled={bloqueado} onChange={e => {
                if (!descartarEdicion()) return;
                cambiar(e.target.value || null);
            }}>
                <option value="">Sin personalidad</option>
                {valor && !seleccionada && <option value={valor}>Personalidad no disponible ({valor})</option>}
                {lista.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
        </label>
        {asignacionPendiente && <p role="status">Asignación sin guardar. Usá «Guardar perfil» para aplicarla a este enemigo.</p>}
        <details className="border rounded p-3 mt-3" open={editorAbierto}>
            <summary className="fw-bold">Crear o editar personalidades</summary>
            <div className="personalidad-editor d-flex flex-column gap-2 mt-2">
                <div className="personalidad-acciones d-flex flex-wrap gap-2">
                    <Boton disabled={bloqueado} onClick={() => abrir(null)}>Nueva</Boton>
                    <Boton disabled={bloqueado || !seleccionada} onClick={() => abrir(seleccionada)}>Editar seleccionada</Boton>
                    <Boton disabled={bloqueado} onClick={volverACargar}>Recargar lista</Boton>
                </div>
                <fieldset disabled={bloqueado} className="personalidad-borrador d-flex flex-column gap-2 border rounded p-3">
                    <legend>{borrador.id ? `Editar · versión ${borrador.version}` : 'Nueva personalidad'}</legend>
                    <label>Nombre
                        <input className="form-control" type="text" maxLength={160} value={borrador.nombre}
                            onKeyDown={evitarEnvioConEnter}
                            onChange={e => editar({nombre: e.target.value})}/>
                    </label>
                    <div className="personalidad-grafo">
                        <DiagramaNodos grafo={grafo} seleccionado={activo} onSeleccionar={setNodo}
                            etiqueta="Grafo de personalidad enemiga"/>
                    </div>
                    <fieldset className="personalidad-fila d-flex flex-column gap-2 border rounded p-3">
                        <legend>Enfoque <Ayuda nombre="Enfoque"
                            descripcion="Marca la mezcla de cartas que el enemigo busca cuando arma su mano."/></legend>
                        <div className="personalidad-acciones enfoques d-flex flex-wrap gap-2">
                            {Object.entries(enfoques).map(([enfoque, [etiqueta, descripcion]]) => <span className="enfoque-ayuda" key={enfoque}>
                                <AyudaContextual titulo={etiqueta} descripcion={descripcion}>{(disparador, ayuda) => <>
                                    <Boton {...disparador} aria-pressed={enfoqueDe(borrador.estrategia) === enfoque}
                                        onClick={evento => { disparador.onClick(evento); configurarEstrategia({enfoque}); setNodo('estrategia'); }}>
                                        {etiqueta}
                                    </Boton>{ayuda}
                                </>
                                }</AyudaContextual>
                            </span>)}
                        </div>
                        <p>{enfoques[enfoqueDe(borrador.estrategia)][1]}</p>
                        <div className="personalidad-opcion-ayuda d-flex align-items-center gap-2">
                            <label className="personalidad-opcion form-check small">
                                <input className="form-check-input" type="checkbox" checked={Boolean(borrador.estrategia?.mejor_estrategia)}
                                    onChange={e => {
                                        configurarEstrategia({mejor_estrategia: e.target.checked});
                                        setNodo(e.target.checked ? 'seleccion-mano' : 'estrategia');
                                    }}/>Mejor estrategia
                            </label>
                            <Ayuda nombre="Mejor estrategia"
                                descripcion="Al recibir la oferta, el enemigo compara combinaciones de cartas para armar su mano. En cada turno usa los bloques y, si ninguno se aplica, los pesos de la jugada básica."/>
                        </div>
                    </fieldset>
                    <fieldset className="personalidad-fila d-flex flex-column gap-2 border rounded p-3">
                        <legend>Bloques <Ayuda nombre="Bloques"
                            descripcion="El enemigo revisa los bloques de arriba abajo. Si debe defender ante el último ataque y no tiene defensa jugable, pasa."/></legend>
                        {bloques.map(([id, etiqueta]) => <label className="personalidad-opcion form-check small" key={id}>
                            <input className="form-check-input" type="checkbox" checked={Boolean(borrador.estrategia?.bloques?.includes(id))}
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
                    {conEnfoque && borrador.reglas.length > 0 && activo === 'jugada-basica' && <label className="personalidad-opcion form-check small">
                        <input className="form-check-input" type="checkbox" checked={borrador.sortear_al_inicio}
                            onChange={e => configurarSorteo(e.target.checked)}/>Sortear antes de las decisiones fijas
                    </label>}
                    {(activo === 'sorteo' || activo === 'jugada-basica') && <Boton className="align-self-start" disabled={borrador.reglas.length >= 100} onClick={() => {
                        setNodo('decision-' + borrador.reglas.length);
                        editar({reglas: [...borrador.reglas, {requiere_categorias: ['ofensiva'], elegir: selectorInicial()}]});
                    }}>Agregar decisión fija</Boton>}
                    {['cierre', 'preparar'].includes(activo) && <p>Con dos cartas jugables, deja el ataque para el final después de una utilidad o defensa.</p>}
                    {['revision', 'jugar', 'pasar'].includes(activo) && <p>Revisión obligatoria. Si la carta propuesta es jugable, el enemigo la juega. Si no hay una propuesta válida, pasa.</p>}
                    {borrador.reglas.map((regla, i) => activo === `decision-${i}` && <fieldset key={i} className="personalidad-fila d-flex flex-column gap-2 border rounded p-3">
                        <legend>Decisión {i + 1}</legend>
                        <span>Categorías que deben estar presentes</span>
                        <div className="personalidad-categorias d-flex flex-wrap gap-2">
                            {categorias.map(categoria => <label className="form-check" key={categoria}>
                                <input className="form-check-input" type="checkbox" checked={regla.requiere_categorias.includes(categoria)}
                                    onChange={e => reemplazar('reglas', i, {...regla, requiere_categorias: e.target.checked ?
                                        [...regla.requiere_categorias, categoria] :
                                        regla.requiere_categorias.filter(item => item !== categoria)})}/>
                                {categoria}
                            </label>)}
                        </div>
                        {borrador.sortear_al_inicio && <label>Categoría de la propuesta inicial
                            <select className="form-select" value={regla.categoria_propuesta ?? ''} onChange={e => reemplazar('reglas', i,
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
                    {activo === 'sorteo' && <div className="personalidad-editor d-flex flex-column gap-2 mt-2">
                    <h3>Sorteo ponderado</h3>
                    <label className="personalidad-opcion form-check small">
                        <input className="form-check-input" type="checkbox" checked={borrador.sortear_al_inicio}
                            onChange={e => configurarSorteo(e.target.checked)}/>Sortear antes de las decisiones
                    </label>
                    <p>Cada carta parte de peso 1. Los pesos de todos los selectores que coinciden se suman.</p>
                    {borrador.pesos.map((peso, i) => <fieldset key={i} className="personalidad-fila d-flex flex-column gap-2 border rounded p-3">
                        <legend>Peso {i + 1}</legend>
                        <Selector valor={peso.selector} cartas={cartas}
                            cambiar={selector => reemplazar('pesos', i, {...peso, selector})}/>
                        <label>Incremento (0–100)
                            <input className="form-control" type="text" inputMode="decimal" value={peso.peso}
                                onKeyDown={evitarEnvioConEnter}
                                onChange={e => reemplazar('pesos', i, {...peso, peso: e.target.value})}/>
                        </label>
                        <Boton className="align-self-start" onClick={() => quitar('pesos', i)}>Quitar</Boton>
                    </fieldset>)}
                    <Boton className="align-self-start" disabled={borrador.pesos.length >= 100} onClick={() => editar({pesos: [...borrador.pesos, {
                        selector: selectorInicial(), peso: 1,
                    }]})}>Agregar peso</Boton>
                    </div>}
                    <Boton className="align-self-start" principal disabled={!valido} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar personalidad'}</Boton>
                    {sucio && <p role="status">Hay cambios sin guardar en la personalidad.</p>}
                    {(!borrador.nombre.trim() || !validoLegado) && <p>Ingresá un nombre y completá los selectores y pesos para guardar.</p>}
                </fieldset>
            </div>
        </details>
        {cargando && <p role="status">Cargando personalidades…</p>}
        <p role="status">{mensaje || errorCarga}</p>
    </fieldset>;
}
