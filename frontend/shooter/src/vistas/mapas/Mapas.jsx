import {CampoSelector} from '../../compartido/autoria/CamposShooter';
import {Boton, Casilla, Panel} from '../../compartido/ui/Panel';
import React, {useEffect, useId, useRef, useState} from 'react';
import LienzoMapa from './LienzoMapa';
import {avisoMapa, useBibliotecaMapas, useEditorMapa} from './useMapa';
import {colores, tonos} from './mapasModelo';
import './mapas.css';

const porcentaje = valor => `${valor}%`;
const celdas = valor => `${valor} ${valor === 1 ? 'celda' : 'celdas'}`;
const dimensiones = valor => `${valor} × ${valor}`;
const punto = ({x, y}) => `(${x + 1}, ${y + 1})`;

const parametros = [
    ['whitePaths', 'Cantidad de caminos', 1, 8, null, 'Cada camino debe conectar la entrada con la salida.'],
    ['separation', 'Distancia mínima entre caminos', 1, 6, celdas, 'Se aplica entre los tramos independientes. Las rutas pueden compartir el inicio y el final.'],
    ['gap', 'Espacio libre entre caminos', 0, 6, celdas, 'Reserva celdas entre rutas antes de generar las ramas. Estas pueden cruzar el espacio y unirlas. Se aplica la mayor de las dos distancias.'],
    ['spread', 'Probabilidad de separación extra', 0, 100, porcentaje, 'Cada par de caminos vecinos tiene esta probabilidad de dejar una celda más que el mínimo, si hay espacio.'],
    ['turns', 'Probabilidad de giro de los caminos', 0, 100, porcentaje, 'En cada paso libre, 0% mantiene el rumbo y 100% intenta doblar 90°. Los giros obligatorios se mantienen.'],
    ['variation', 'Variación del recorrido', 0, 100, porcentaje, 'Controla cuánto se desvía cada ruta de un recorrido más directo.'],
    ['branches', 'Cantidad de ramificaciones', 0, 100, null, 'Cada rama nace en un cruce distinto. Los tramos separados por un espacio no se conectan.'],
    ['branchLength', 'Longitud máxima de ramificaciones', 2, 30, celdas],
    ['reconnect', 'Probabilidad de reconexión', 0, 100, porcentaje, 'Las ramas pueden terminar en callejones o reconectarse con otros caminos.'],
    ['intersecciones2x2', 'Probabilidad de ensanchar cruces a 2×2', 0, 100, porcentaje,
        'Ajustá el porcentaje para comparar los ensanches sobre el mismo mapa. Solo se aplican donde cabe el bloque.'],
];

const grises = [[5, 'gris oscuro'], [20, 'gris claro']];
const leyenda = [['start', 'Entrada'], ['end', 'Salida'], ['white', 'Camino principal'], ['gray', 'Ramificaciones']];
const metricas = ['Caminos generados', 'Ramificaciones', 'Reconexiones', 'Extremos',
    'Longitud total principal', 'Rutas completas transitables'];
const coloresHabitacion = ['#ad77ef', '#46cbbd', '#e275a9', '#e1c846', '#7898ef', '#f67972'];

function Rango({titulo, valor, min, max, step, formato, ayuda, detalle, disabled, cambiar, confirmar}) {
    const id = useId();
    const input = useRef(null);
    const [borrador, setBorrador] = useState(null);
    const confirmarRef = useRef(confirmar);
    useEffect(() => {
        confirmarRef.current = confirmar;
    }, [confirmar]);
    useEffect(() => {
        const campo = input.current;
        const cambio = () => {
            if (!confirmarRef.current) return;
            confirmarRef.current(Number(campo.value));
            setBorrador(null);
        };
        campo.addEventListener('change', cambio);
        return () => campo.removeEventListener('change', cambio);
    }, []);
    const mostrado = borrador ?? valor;
    return <div className="control">
        <div className="control-head d-flex justify-content-between gap-2 mb-1">
            <label htmlFor={id}>{titulo}</label>
            <output htmlFor={id}>{disabled ? '–' : formato?.(mostrado) ?? mostrado}</output>
        </div>
        <input ref={input} className="form-range" id={id} type="range" min={min} max={max} step={step}
            value={mostrado} disabled={disabled} aria-describedby={ayuda ? id + '-ayuda' : undefined}
            onChange={evento => confirmar ? setBorrador(Number(evento.target.value)) : cambiar(Number(evento.target.value))}/>
        {ayuda && <div className="hint" id={id + '-ayuda'}>{ayuda}</div>}
        {detalle && <div className="hint">{detalle}</div>}
    </div>;
}

function Aviso({children}) {
    return <p className="notice estado-vacio alert alert-warning p-2" role="status">{children}</p>;
}

function EnteroHabitacion({etiqueta, valor, min, max, cambiar}) {
    const [borrador, setBorrador] = useState(null);
    return <label>{etiqueta}<input className="form-control" type="number" min={min} max={max} step="1"
        value={borrador ?? valor} onChange={e => setBorrador(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onBlur={e => {
            const numero = e.currentTarget.valueAsNumber;
            if (Number.isFinite(numero)) {
                const acotado = Math.max(min, Math.min(max, Math.round(numero)));
                if (acotado !== valor) cambiar(acotado);
            }
            setBorrador(null);
        }}/></label>;
}

const patronLibre = [[null, null, null], [null, true, null], [null, null, null]];
const direccionesVecinos = [
    ['Noroeste', 'Norte', 'Noreste'], ['Oeste', 'Cuarto', 'Este'], ['Suroeste', 'Sur', 'Sureste'],
];

function PatronVecinos({tipo, cambiar}) {
    const patron = tipo.patron_vecinos ?? patronLibre;
    const reglaAnterior = !tipo.patron_vecinos && (tipo.vecinos?.length ||
        (tipo.intersecciones && tipo.intersecciones !== 'permitidas'));
    return <div role="group" aria-label="Vecinos">
        <div>Vecinos</div>
        <div className="patron-vecinos">
            {patron.flatMap((fila, y) => fila.map((valor, x) => {
                const nombre = direccionesVecinos[y][x];
                if (y === 1 && x === 1) return <span key={nombre} aria-label={nombre}>◆</span>;
                const estado = valor === null ? 'indiferente' : valor ? 'presente' : 'ausente';
                return <button type="button" key={nombre} aria-label={`${nombre}, ${estado}`}
                    title={`${nombre}: ${estado}`} data-estado={estado}
                    onClick={() => cambiar(patron.map((filaActual, fy) => filaActual.map((valorActual, fx) =>
                        fy === y && fx === x ? (valor === null ? true : valor ? false : null) : valorActual)))}>
                    {valor === null ? '·' : valor ? '✓' : '×'}
                </button>;
            }))}
        </div>
        {Boolean(reglaAnterior) && <p className="hint">Se aplica el filtro anterior hasta que dibujes un patrón.</p>}
        <button type="button" className="btn btn-sm btn-link px-0" onClick={() => cambiar(patronLibre)}>Limpiar patrón</button>
    </div>;
}

function TiposHabitacion({tipos, cambiarTipos}) {
    function agregar() {
        cambiarTipos(actuales => [...actuales, {nombre: `Habitación ${actuales.length + 1}`,
            color: coloresHabitacion[actuales.length % coloresHabitacion.length], profundidad_minima: 2,
            probabilidad: 25, maximo: 3, patron_vecinos: patronLibre}]);
    }
    function editar(i, campo, valor) {
        cambiarTipos(actuales => actuales.map((tipo, indice) => indice === i ? {...tipo, [campo]: valor} : tipo),
            campo !== 'nombre' && campo !== 'color');
    }
    return <Panel id="tipos-habitacion" className="panel mt-3" titulo="Tipos de habitación">
        <p className="hint">La profundidad se mide en pasos desde el camino principal. En Vecinos, cada clic alterna entre indiferente (·), presente (✓) y ausente (×). Los lados representan pasajes y las diagonales representan celdas transitables. El dibujo conserva su orientación.</p>
        <div className="reglas-habitacion">
            {tipos.map((tipo, i) => <fieldset key={i} className="regla-habitacion">
                <legend><i className="swatch" style={{backgroundColor: tipo.color}}/> {tipo.nombre || `Tipo ${i + 1}`}</legend>
                <label>Nombre<input className="form-control" maxLength="60" value={tipo.nombre}
                    onChange={e => editar(i, 'nombre', e.target.value)}/></label>
                <label>Color<input className="form-control form-control-color" type="color" value={tipo.color}
                    onChange={e => editar(i, 'color', e.target.value)}/></label>
                <label>Ubicación<select className="form-select" value={tipo.ubicacion ?? 'profundidad'}
                    onChange={e => editar(i, 'ubicacion', e.target.value)}>
                    <option value="profundidad">Por profundidad</option>
                    <option value="final_pasillo">Final de pasillo</option>
                </select></label>
                <EnteroHabitacion etiqueta="Profundidad mínima" valor={tipo.profundidad_minima} min={tipo.unir_2x2 ? 0 : 1} max={2499}
                    cambiar={valor => editar(i, 'profundidad_minima', valor)}/>
                {tipo.ubicacion === 'final_pasillo' &&
                    <p className="hint">La habitación debe cumplir la profundidad indicada y tener una sola conexión hacia el resto del mapa.</p>}
                <EnteroHabitacion etiqueta="Probabilidad por celda (%)" valor={tipo.probabilidad} min={0} max={100}
                    cambiar={valor => editar(i, 'probabilidad', valor)}/>
                <EnteroHabitacion etiqueta="Máximo por mapa" valor={tipo.maximo} min={0} max={2500}
                    cambiar={valor => editar(i, 'maximo', valor)}/>
                <PatronVecinos tipo={tipo} cambiar={valor => editar(i, 'patron_vecinos', valor)}/>
                {tipo.ubicacion !== 'final_pasillo' && <div>
                    <Casilla marcada={tipo.incluir_intersecciones_principales ?? false}
                        onCambiar={valor => editar(i, 'incluir_intersecciones_principales', valor)}>
                        Incluir intersecciones del camino principal
                    </Casilla>
                    <div className="hint">Incluye celdas azules con tres o más pasajes. La profundidad mínima se aplica a las ramificaciones.</div>
                </div>}
                <div>
                    <label className="d-flex align-items-center gap-2">
                        <input type="checkbox" checked={tipo.unir_2x2 ?? false} onChange={e => {
                            const unir = e.target.checked;
                            cambiarTipos(actuales => actuales.map((actual, indice) => indice === i
                                ? {...actual, unir_2x2: unir, profundidad_minima: unir
                                    ? actual.profundidad_minima : Math.max(1, actual.profundidad_minima)}
                                : actual));
                        }}/> Unir bloque 2×2
                    </label>
                    {tipo.unir_2x2 && tipo.ubicacion !== 'final_pasillo' && <div className="hint">Usá profundidad 0 para incluir también tramos azules sin intersección.</div>}
                </div>
                <Boton aria-label={`Quitar tipo ${tipo.nombre || i + 1}`}
                    onClick={() => cambiarTipos(actuales => actuales.filter((_, indice) => indice !== i))}>Quitar</Boton>
            </fieldset>)}
        </div>
        <Boton principal disabled={tipos.length >= 20} onClick={agregar}>Agregar tipo de habitación</Boton>
    </Panel>;
}

function Biblioteca({lista, nombre, setNombre, seleccion, seleccionar, mensaje, ocupado, guardar, cargar}) {
    return <Panel className="panel library d-flex flex-row flex-wrap align-items-end gap-2 mb-3" aria-label="Biblioteca de heatmaps">
        <label>Nombre del heatmap<input className="form-control" value={nombre} onChange={e => setNombre(e.target.value)}
            maxLength="100" placeholder="Ej. Búnker norte"/></label>
        <Boton principal disabled={ocupado} onClick={guardar}>Guardar como plantilla</Boton>
        <CampoSelector titulo="Heatmaps guardados" claseCampo="" value={seleccion} disabled={ocupado} onChange={seleccionar}
            opciones={[['', 'Elegí una plantilla'], ...lista.map(({nombre, lado, id}) => [id, `${nombre} · ${dimensiones(lado)}`])]}/>
        <Boton disabled={ocupado || !seleccion} onClick={() => cargar(false)}>Cargar para editar</Boton>
        <Boton principal disabled={ocupado || !seleccion} onClick={() => cargar(true)}>Generar y jugar</Boton>
        <Aviso>{mensaje}</Aviso>
    </Panel>;
}

function Gris({id, nombre, valor, cambiar, boton}) {
    const [borrador, setBorrador] = useState(null);
    return <div className="gray d-flex align-items-center">{boton}
        <input className="form-control" type="number" min="0" max="100" step="1" value={borrador ?? valor}
            aria-label={`Porcentaje del ${nombre}`} inputMode="numeric" onFocus={e => e.target.select()}
            onClick={e => e.target.select()} onKeyDown={e => {if (e.key === 'Enter') e.target.blur();}}
            onChange={e => setBorrador(e.target.value)} onBlur={e => {
                const valor = e.target.value;
                if (valor !== '') cambiar(id, Math.max(0, Math.min(100, Math.round(Number(valor)))));
                setBorrador(null);
            }}/>%
    </div>;
}

function Pintura({
    tamano, probabilidades, generacionAutomatica, puedeDeshacer, puedeRehacer, herramienta, zoom,
    onCambiarHerramienta, onZoom, onTamano, onProbabilidad, onAutomatico, onDeshacer, onRehacer,
    onLimpiar, onGenerar, onExportar,
}) {
    const botonTono = (tono, nombre) => <Boton
        aria-pressed={herramienta.tono === tono} aria-label={nombre && `Pintar ${nombre}`}
        onClick={() => onCambiarHerramienta('tono', tono)}><i style={{background: tonos[tono]}}/>{nombre ? null : porcentaje(tono)}</Boton>;
    return <Panel className="panel paint" titulo="Mapa de probabilidad">
        <div className="paint-sliders">
            <Rango titulo="Tamaño de la grilla" min={8} max={50} valor={tamano} formato={dimensiones} confirmar={onTamano}/>
            <Rango titulo="Zoom del mapa" min={50} max={150} step={5} valor={zoom} formato={porcentaje} cambiar={onZoom}/>
        </div>
        <div className="palette">
            {botonTono(0)}
            {grises.map(([id, nombre]) => <Gris key={id} id={id} nombre={nombre} valor={probabilidades[id]}
                cambiar={onProbabilidad} boton={botonTono(id, nombre)}/>)}
            {botonTono(100)}
        </div>
        <div className="paint-sliders">
            <Rango titulo="Radio" min={0} max={10} valor={herramienta.radio} formato={n => n || 'Punto'}
                cambiar={valor => onCambiarHerramienta('radio', valor)}/>
            <Rango titulo="Borde gradual" min={0} max={6} valor={herramienta.halo} disabled={herramienta.tono >= 20}
                cambiar={valor => onCambiarHerramienta('halo', valor)}/>
        </div>
        <div className="tools">
            <Boton disabled={!puedeDeshacer} onClick={onDeshacer}>Deshacer</Boton>
            <Boton disabled={!puedeRehacer} onClick={onRehacer}>Rehacer</Boton>
            <Boton className="wide" style={{gridColumn: '1/-1'}} onClick={onLimpiar}>Limpiar lienzo</Boton>
        </div>
        <p className="hint">Hacé clic en el porcentaje para editarlo. El cambio también se aplica a los grises que ya pintaste. Usá el blanco o el botón derecho para borrar.</p>
        <hr/>
        <Casilla className="d-block mb-3" marcada={generacionAutomatica} onCambiar={onAutomatico}>Generar al soltar el pincel</Casilla>
        <Boton principal className="wide" onClick={onGenerar}>Generar mapa</Boton>
        <Boton className="wide" onClick={onExportar}>Exportar PNG</Boton>
        <p className="hint">Si no hay paso, se prueban hasta 64 sorteos. Los porcentajes se aplican en cada intento. El negro siempre bloquea.</p>
    </Panel>;
}

function Ajustes({valores, detalles, entrada, salida, onParametro, onEsquinas, onSortear}) {
    return <Panel className="panel settings" titulo="Parámetros de generación">
        <div className="control">
            <div className="control-head d-flex justify-content-between gap-2 mb-1"><strong>Entrada y salida</strong></div>
            <div className="point-buttons d-flex gap-2 my-2">
                <Boton principal onClick={onSortear}>Sortear puntos</Boton>
                <Boton onClick={onEsquinas}>Volver a esquinas</Boton>
            </div>
            <Casilla className="hint" marcada={valores.autoPoints} onCambiar={valor => onParametro('autoPoints', valor)}>Sortear en cada mapa</Casilla>
            <Casilla className="hint d-block" marcada={valores.relocate} onCambiar={valor => onParametro('relocate', valor)}>Reubicar puntos si no hay paso</Casilla>
            <div className="hint" role="status">Verde {punto(entrada)} · Rojo {punto(salida)} · Columna, fila</div>
        </div>
        {parametros.map(([id, titulo, min, max, formato, ayuda]) => <Rango key={id} titulo={titulo} min={min} max={max}
            formato={formato} ayuda={ayuda} detalle={detalles[id]} valor={valores[id]} confirmar={valor => onParametro(id, valor)}/>)}
    </Panel>;
}

export default function Mapas({abrirMapa}) {
    const estado = useEditorMapa();
    const biblioteca = useBibliotecaMapas(estado, abrirMapa);
    const [herramienta, setHerramienta] = useState({tono: 0, radio: 1, halo: 2});
    const [zoom, setZoom] = useState(100);
    const canvas = useRef(null);
    const trazando = useRef(false);
    const {editor} = estado;

    function exportar() {
        const link = document.createElement('a');
        link.download = 'laberinto.png';
        link.href = canvas.current.toDataURL('image/png');
        link.click();
    }

    function recorrerHistorial(deshacer) {
        if (!trazando.current) estado.historial(deshacer);
    }

    function tecla(e) {
        if (e.target.matches('input, textarea, [contenteditable]')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            recorrerHistorial(!e.shiftKey);
        }
    }

    return <div onKeyDown={tecla}>
        <p className="subtitle">Pintá un heatmap, guardalo como plantilla y generá distintos mapas jugables a partir de él.</p>
        <Biblioteca {...biblioteca}/>
        <p><a href="#tipos-habitacion">Configurar tipos de habitación</a></p>
        <div className="layout">
            <Pintura tamano={editor.size} probabilidades={editor.chance} generacionAutomatica={editor.live}
                puedeDeshacer={editor.past.length > 0} puedeRehacer={editor.future.length > 0}
                herramienta={herramienta} zoom={zoom} onZoom={setZoom} onExportar={exportar}
                onCambiarHerramienta={(campo, valor) => setHerramienta(h => ({...h, [campo]: valor}))}
                onTamano={estado.tamano} onProbabilidad={estado.probabilidad} onAutomatico={estado.live}
                onDeshacer={() => recorrerHistorial(true)} onRehacer={() => recorrerHistorial(false)}
                onLimpiar={estado.limpiar} onGenerar={() => estado.generar()}/>
            <Ajustes valores={editor.parametros} detalles={{spread: editor.spreadInfo, turns: editor.turnInfo}}
                entrada={editor.entry} salida={editor.exit}
                onParametro={estado.parametro} onEsquinas={estado.esquinas} onSortear={() => estado.generar(true)}/>
            <Panel className="visual-panel">
                <div className="visual-head d-flex justify-content-between align-items-center gap-2 mb-3">
                    <h2>Mapa</h2>
                    <Casilla marcada={editor.show} onCambiar={estado.mostrar}>Ver mapa generado</Casilla>
                    <span className="hint">{dimensiones(editor.size)}</span>
                </div>
                <LienzoMapa editor={editor} herramienta={herramienta} zoom={zoom}
                    onPintar={estado.pintar} onFin={estado.terminarTrazo} referencia={canvas} onTrazando={activo => { trazando.current = activo; }}/>
                <Aviso>{avisoMapa(editor)}</Aviso>
                {editor.stats && editor.parametros.intersecciones2x2 > 0 &&
                    <p className="hint">Cruces ensanchados a 2×2 · {editor.ensanches.length}</p>}
                <div className="legend d-flex flex-wrap justify-content-center gap-2 mt-3">
                    {leyenda.map(([tipo, etiqueta]) => <span key={tipo}><i className="swatch" style={{background: colores[tipo]}}/> {etiqueta}</span>)}
                    {editor.tipos_habitacion.map((tipo, i) => <span key={i}>
                        <i className="swatch" style={{background: tipo.color}}/> {tipo.nombre || `Tipo ${i + 1}`}
                        {editor.stats && ` (${editor.habitaciones.filter(habitacion => habitacion.tipo === i).length})`}
                    </span>)}
                </div>
                <div className="stats">
                    {metricas.map((etiqueta, i) => <div className="stat rounded-3 p-2" key={etiqueta}>
                        <strong>{editor.stats?.[i] ?? '–'}</strong><small>{etiqueta}</small>
                    </div>)}
                </div>
            </Panel>
        </div>
        <TiposHabitacion tipos={editor.tipos_habitacion} cambiarTipos={estado.cambiarTipos}/>
    </div>;
}
