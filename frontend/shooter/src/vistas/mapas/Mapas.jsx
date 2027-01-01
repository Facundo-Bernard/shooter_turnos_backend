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
];

const grises = [[5, 'gris oscuro'], [20, 'gris claro']];
const leyenda = [['start', 'Entrada'], ['end', 'Salida'], ['white', 'Camino principal'], ['gray', 'Ramificaciones']];
const metricas = ['Caminos generados', 'Ramificaciones', 'Reconexiones', 'Extremos',
    'Longitud total principal', 'Rutas completas transitables'];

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

function Opcion({checked, cambiar, className, children}) {
    return <label className={className}>
        <input className="form-check-input" type="checkbox" checked={checked} onChange={evento => cambiar(evento.target.checked)}/> {children}
    </label>;
}

function Aviso({children}) {
    return <p className="notice estado-vacio alert alert-warning p-2" role="status">{children}</p>;
}

function Biblioteca({lista, nombre, setNombre, seleccion, seleccionar, mensaje, ocupado, guardar, cargar}) {
    return <section className="panel library card d-flex flex-row flex-wrap align-items-end gap-2 p-3 mb-3" aria-label="Biblioteca de heatmaps">
        <label>Nombre del heatmap<input className="form-control" value={nombre} onChange={e => setNombre(e.target.value)}
            maxLength="100" placeholder="Ej. Búnker norte"/></label>
        <button type="button" className="btn btn-primary" disabled={ocupado} onClick={guardar}>Guardar como plantilla</button>
        <label>Heatmaps guardados<select className="form-select" value={seleccion} disabled={ocupado} onChange={e => seleccionar(e.target.value)}>
            <option value="">Elegí una plantilla</option>
            {lista.map(({nombre, lado, id}) => <option key={id} value={id}>{nombre} · {dimensiones(lado)}</option>)}
        </select></label>
        <button type="button" className="btn btn-secondary" disabled={ocupado || !seleccion} onClick={() => cargar(false)}>Cargar para editar</button>
        <button type="button" className="btn btn-primary" disabled={ocupado || !seleccion} onClick={() => cargar(true)}>Generar y jugar</button>
        <Aviso>{mensaje}</Aviso>
    </section>;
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

function Pintura({estado, herramienta, ajustarHerramienta, zoom, zoomCambiar, exportar, trazando}) {
    const {editor, historial} = estado;
    const botonTono = (tono, nombre) => <button type="button" className="btn btn-secondary"
        aria-pressed={herramienta.tono === tono} aria-label={nombre && `Pintar ${nombre}`}
        onClick={() => ajustarHerramienta('tono', tono)}><i style={{background: tonos[tono]}}/>{nombre ? null : porcentaje(tono)}</button>;
    return <section className="panel paint card p-3">
        <h2>Mapa de probabilidad</h2>
        <div className="paint-sliders">
            <Rango titulo="Tamaño de la grilla" min={8} max={50} valor={editor.size} formato={dimensiones} confirmar={estado.tamano}/>
            <Rango titulo="Zoom del mapa" min={50} max={150} step={5} valor={zoom} formato={porcentaje} cambiar={zoomCambiar}/>
        </div>
        <div className="palette">
            {botonTono(0)}
            {grises.map(([id, nombre]) => <Gris key={id} id={id} nombre={nombre} valor={editor.chance[id]}
                cambiar={estado.probabilidad} boton={botonTono(id, nombre)}/>)}
            {botonTono(100)}
        </div>
        <div className="paint-sliders">
            <Rango titulo="Radio" min={0} max={10} valor={herramienta.radio} formato={n => n || 'Punto'}
                cambiar={valor => ajustarHerramienta('radio', valor)}/>
            <Rango titulo="Borde gradual" min={0} max={6} valor={herramienta.halo} disabled={herramienta.tono >= 20}
                cambiar={valor => ajustarHerramienta('halo', valor)}/>
        </div>
        <div className="tools">
            <button type="button" className="btn btn-secondary" disabled={!editor.past.length} onClick={() => !trazando() && historial(true)}>Deshacer</button>
            <button type="button" className="btn btn-secondary" disabled={!editor.future.length} onClick={() => !trazando() && historial(false)}>Rehacer</button>
            <button type="button" className="btn btn-secondary wide" style={{gridColumn: '1/-1'}} onClick={estado.limpiar}>Limpiar lienzo</button>
        </div>
        <p className="hint">Hacé clic en el porcentaje para editarlo. El cambio también se aplica a los grises que ya pintaste. Usá el blanco o el botón derecho para borrar.</p>
        <hr/>
        <Opcion className="d-block mb-3" checked={editor.live} cambiar={estado.live}>Generar al soltar el pincel</Opcion>
        <button type="button" className="btn btn-primary wide" onClick={() => estado.generar()}>Generar caminos</button>
        <button type="button" className="btn btn-secondary wide" onClick={exportar}>Exportar PNG</button>
        <p className="hint">Si no hay paso, se prueban hasta 64 sorteos. Los porcentajes se aplican en cada intento. El negro siempre bloquea.</p>
    </section>;
}

function Ajustes({editor, parametro, esquinas, generar}) {
    const detalles = {spread: editor.spreadInfo, turns: editor.turnInfo};
    return <section className="panel settings card p-3">
        <h2>Parámetros de generación</h2>
        <div className="control">
            <div className="control-head d-flex justify-content-between gap-2 mb-1"><strong>Entrada y salida</strong></div>
            <div className="point-buttons d-flex gap-2 my-2">
                <button type="button" className="btn btn-primary" onClick={() => generar(true)}>Sortear puntos</button>
                <button type="button" className="btn btn-secondary" onClick={esquinas}>Volver a esquinas</button>
            </div>
            <Opcion className="hint" checked={editor.parametros.autoPoints} cambiar={valor => parametro('autoPoints', valor)}>Sortear en cada mapa</Opcion>
            <Opcion className="hint d-block" checked={editor.parametros.relocate} cambiar={valor => parametro('relocate', valor)}>Reubicar puntos si no hay paso</Opcion>
            <div className="hint" role="status">Verde {punto(editor.entry)} · Rojo {punto(editor.exit)} · Columna, fila</div>
        </div>
        {parametros.map(([id, titulo, min, max, formato, ayuda]) => <Rango key={id} titulo={titulo} min={min} max={max}
            formato={formato} ayuda={ayuda} detalle={detalles[id]} valor={editor.parametros[id]} confirmar={valor => parametro(id, valor)}/>)}
    </section>;
}

export default function Mapas({abrirMapa}) {
    const estado = useEditorMapa();
    const biblioteca = useBibliotecaMapas(estado, abrirMapa);
    const [herramienta, setHerramienta] = useState({tono: 0, radio: 1, halo: 2});
    const [zoom, setZoom] = useState(100);
    const canvas = useRef(null);
    const trazo = useRef(null);
    const {editor} = estado;

    function exportar() {
        const link = document.createElement('a');
        link.download = 'laberinto.png';
        link.href = canvas.current.toDataURL('image/png');
        link.click();
    }

    function tecla(e) {
        if (e.target.matches('input, textarea, [contenteditable]')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (!trazo.current) estado.historial(!e.shiftKey);
        }
    }

    return <div onKeyDown={tecla}>
        <p className="subtitle">Pintá un heatmap, guardalo como plantilla y generá distintos mapas jugables a partir de él.</p>
        <Biblioteca {...biblioteca}/>
        <div className="layout">
            <Pintura estado={estado} herramienta={herramienta} zoom={zoom} zoomCambiar={setZoom} exportar={exportar}
                trazando={() => Boolean(trazo.current)} ajustarHerramienta={(campo, valor) => setHerramienta(h => ({...h, [campo]: valor}))}/>
            <Ajustes {...estado}/>
            <section className="visual-panel card p-3">
                <div className="visual-head d-flex justify-content-between align-items-center gap-2 mb-3">
                    <h2>Mapa</h2>
                    <Opcion checked={editor.show} cambiar={estado.mostrar}>Ver caminos</Opcion>
                    <span className="hint">{dimensiones(editor.size)}</span>
                </div>
                <LienzoMapa editor={editor} herramienta={herramienta} zoom={zoom}
                    onPintar={estado.pintar} onFin={estado.terminarTrazo} referencia={canvas} trazo={trazo}/>
                <Aviso>{avisoMapa(editor)}</Aviso>
                <div className="legend d-flex flex-wrap justify-content-center gap-2 mt-3">
                    {leyenda.map(([tipo, etiqueta]) => <span key={tipo}><i className="swatch" style={{background: colores[tipo]}}/> {etiqueta}</span>)}
                </div>
                <div className="stats">
                    {metricas.map((etiqueta, i) => <div className="stat rounded-3 p-2" key={etiqueta}>
                        <strong>{editor.stats?.[i] ?? '–'}</strong><small>{etiqueta}</small>
                    </div>)}
                </div>
            </section>
        </div>
    </div>;
}
