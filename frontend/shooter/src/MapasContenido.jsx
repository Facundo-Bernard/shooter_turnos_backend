import React, {memo} from "react";

export default memo(function MapasContenido() {
    return <>
<p className="subtitle">Pintá un heatmap, guardalo como plantilla y generá distintos mapas jugables a partir de él.</p>
    <section className="panel library" aria-label="Biblioteca de heatmaps">
        <label>Nombre del heatmap<input id="heatmapName" maxLength="100" placeholder="Ej. Búnker norte" /></label>
        <button id="saveHeatmap">Guardar como plantilla</button>
        <label>Heatmaps guardados<select id="heatmaps"><option value="">Elegí una plantilla</option></select></label>
        <button id="loadHeatmap" className="secondary" disabled>Cargar para editar</button>
        <button id="playHeatmap" disabled>Generar y jugar</button>
        <p id="libraryStatus" className="notice" role="status"></p>
    </section>

    <div className="layout">
        <section className="panel paint">
<h2>Mapa de probabilidad</h2>
            <div className="control">
                <div className="control-head"><label htmlFor="size">Tamaño de la grilla</label><output id="sizeValue">20 × 20</output></div>
                <input id="size" type="range" min="8" max="50" defaultValue="20" />
            </div>

<div className="control"><div className="control-head"><label htmlFor="zoom">Zoom del mapa</label><output id="zoomValue">100%</output></div>
<input id="zoom" type="range" min="50" max="150" step="5" defaultValue="100" /></div><div className="palette">
<button className="secondary" data-p="0" aria-pressed="true"><i style={{"background": "black"}}></i>0%</button>
<div className="gray"><button className="secondary" data-p="5" aria-pressed="false" aria-label="Pintar gris oscuro"><i style={{"background": "#555"}}></i></button><input type="number" min="0" max="100" step="1" id="gray5" defaultValue="5" aria-label="Porcentaje del gris oscuro" inputMode="numeric" />%</div>
<div className="gray"><button className="secondary" data-p="20" aria-pressed="false" aria-label="Pintar gris claro"><i style={{"background": "#aaa"}}></i></button><input type="number" min="0" max="100" step="1" id="gray20" defaultValue="20" aria-label="Porcentaje del gris claro" inputMode="numeric" />%</div>
<button className="secondary" data-p="100" aria-pressed="false"><i style={{"background": "white"}}></i>100%</button>
</div>
<div className="control"><div className="control-head"><label htmlFor="radius">Radio</label><output id="rv"></output></div>
<input id="radius" type="range" min="0" max="10" defaultValue="1" /></div>
<div className="control"><div className="control-head"><label htmlFor="halo">Borde gradual</label><output id="hv"></output></div>
<input id="halo" type="range" min="0" max="6" defaultValue="2" /></div>
<div className="tools"><button id="undo" className="secondary" disabled>Deshacer</button><button id="redo" className="secondary" disabled>Rehacer</button><button id="clear" className="secondary wide" style={{"gridColumn": "1/-1"}}>Limpiar lienzo</button></div>
<p className="hint">Hacé clic en el porcentaje para editarlo. El cambio también se aplica a los grises que ya pintaste. Usá el blanco o el botón derecho para borrar.</p>
<hr style={{"border": "0", "borderTop": "1px solid var(--border)", "margin": "18px 0"}} />
<label style={{"display": "block", "marginBottom": "12px"}}><input type="checkbox" id="live" defaultChecked /> Generar al soltar el pincel</label>
<button className="wide" id="generate">Generar caminos</button>
<button className="secondary wide" id="export">Exportar PNG</button>
<p className="hint">Si no hay paso, se prueban hasta 64 sorteos. Los porcentajes se aplican en cada intento. El negro siempre bloquea.</p>
</section>
<section className="panel settings"><h2>Parámetros de generación</h2>
            <div className="control">
                <div className="control-head"><label htmlFor="autoPoints">Entrada y salida</label></div>
                <div className="point-buttons">
                    <button id="rollPoints">Sortear puntos</button>
                    <button id="resetPoints" className="secondary">Volver a esquinas</button>
                </div>
                <label className="hint"><input type="checkbox" id="autoPoints" /> Sortear en cada mapa</label>
                <label className="hint" style={{"display": "block"}}><input type="checkbox" id="relocate" defaultChecked /> Reubicar puntos si no hay paso</label>
                <div className="hint" id="pointInfo" role="status"></div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="whitePaths">Cantidad de caminos</label><output id="whitePathsValue">3</output></div>
                <input id="whitePaths" type="range" min="1" max="8" defaultValue="3" />
                <div className="hint">Cada camino debe conectar la entrada con la salida.</div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="separation">Distancia mínima entre caminos</label><output id="separationValue">2 celdas</output></div>
                <input id="separation" type="range" min="1" max="6" defaultValue="2" />
                <div className="hint">Se aplica entre los tramos independientes. Las rutas pueden compartir el inicio y el final.</div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="gap">Espacio libre entre caminos</label><output id="gapValue">1 celda</output></div>
                <input id="gap" type="range" min="0" max="6" defaultValue="1" />
                <div className="hint">Reserva celdas entre rutas antes de generar las ramas. Estas pueden cruzar el espacio y unirlas. Se aplica la mayor de las dos distancias.</div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="spread">Probabilidad de separación extra</label><output id="spreadValue">50%</output></div>
                <input id="spread" type="range" min="0" max="100" defaultValue="50" />
                <div className="hint">Cada par de caminos vecinos tiene esta probabilidad de dejar una celda más que el mínimo, si hay espacio.</div>
                <div className="hint" id="spreadInfo"></div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="turns">Probabilidad de giro de los caminos</label><output id="turnsValue">40%</output></div>
                <input id="turns" type="range" min="0" max="100" defaultValue="40" />
                <div className="hint">En cada paso libre, 0% mantiene el rumbo y 100% intenta doblar 90°. Los giros obligatorios se mantienen.</div>
                <div className="hint" id="turnInfo"></div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="variation">Variación del recorrido</label><output id="variationValue">55%</output></div>
                <input id="variation" type="range" min="0" max="100" defaultValue="55" />
                <div className="hint">Controla cuánto se desvía cada ruta de un recorrido más directo.</div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="branches">Cantidad de ramificaciones</label><output id="branchesValue">35</output></div>
                <input id="branches" type="range" min="0" max="100" defaultValue="35" />
                <div className="hint">Cada rama nace en un cruce distinto. Los tramos separados por un espacio no se conectan.</div>
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="branchLength">Longitud máxima de ramificaciones</label><output id="branchLengthValue">8 celdas</output></div>
                <input id="branchLength" type="range" min="2" max="30" defaultValue="8" />
            </div>

            <div className="control">
                <div className="control-head"><label htmlFor="reconnect">Probabilidad de reconexión</label><output id="reconnectValue">25%</output></div>
                <input id="reconnect" type="range" min="0" max="100" defaultValue="25" />
                <div className="hint">Las ramas pueden terminar en callejones o reconectarse con otros caminos.</div>
            </div>

        </section>

        <section className="visual-panel">
            <div className="visual-head"><h2>Mapa</h2><label><input type="checkbox" id="show" defaultChecked /> Ver caminos</label><span id="mapSize" className="hint">20 × 20</span></div>
            <div id="stage"><canvas id="map"></canvas><div id="cursor" hidden></div></div>
            <div id="notice" className="notice" role="status"></div><div className="legend">
                <span><i className="swatch" style={{"background": "#27c46b"}}></i> Entrada</span>
                <span><i className="swatch" style={{"background": "#ef4545"}}></i> Salida</span>
                <span><i className="swatch" style={{"background": "#008acb"}}></i> Camino principal</span>
                <span><i className="swatch" style={{"background": "#ff953d"}}></i> Ramificaciones</span>
            </div>
            <div className="stats">
                <div className="stat"><strong id="statWhite">0</strong><small>Caminos generados</small></div>
                <div className="stat"><strong id="statBranches">0</strong><small>Ramificaciones</small></div>
                <div className="stat"><strong id="statReconnect">0</strong><small>Reconexiones</small></div>
                <div className="stat"><strong id="statDead">0</strong><small>Extremos</small></div>
                <div className="stat"><strong id="statLength">0</strong><small>Longitud total principal</small></div>
                <div className="stat"><strong id="statRoutes">0</strong><small>Rutas completas transitables</small></div>
            </div>

        </section>
    </div>
    </>;
});
