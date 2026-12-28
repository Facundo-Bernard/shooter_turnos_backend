import React, {memo} from "react";

export default memo(function SimuladorContenido() {
    return <>
    <div className="sim-modes" role="group" aria-label="Modo de simulación">
        <button type="button" id="mode-hand" aria-pressed="true">Simulador de mano</button>
        <button type="button" id="mode-complete" aria-pressed="false">Simulador completo</button>
        <div id="shooter-modo-juego"></div>
    </div>
    <p id="mode-description" className="sim-intro">Jugá la mano preparada en la mesa o resolvela automáticamente desde Preparación.</p>
    <details id="sim-setup" className="sim-setup">
        <summary>Preparación de la simulación</summary>
        <form id="sim-form" className="sim-form">
            <div className="sim-toolbar">
                <label>Semilla de azar<input id="seed" type="number" defaultValue="42" min="0" max="2147483647" step="1" required /></label>
                <button type="button" id="load-example">Cargar ejemplo</button>
                <button type="button" id="refresh-profiles">Actualizar perfiles y catálogos</button>
                <button type="button" id="reload-catalogs">Usar mis catálogos</button>
                <button id="run-simulation" type="submit" className="sim-primary" disabled>Simular mano automáticamente</button>
            </div>
            <label className="sim-arma-auto"><input id="auto-weapon" type="checkbox" defaultChecked /> Cambio automático de arma</label>
            <p id="catalog-status" role="status">Cargando cartas, armas y grafo…</p>
            <p id="profile-status" role="status"></p>
            <div id="participants" className="sim-participants"></div>
        </form>
    </details>
    <p id="sim-status" role="status" aria-live="polite"></p>
    <button type="button" id="download-auto-history" hidden>Descargar historial de la última simulación automática</button>
    <div id="shooter-table"></div>
    <section id="sim-result" className="sim-result" hidden aria-label="Resultado de la simulación">
        <h2 id="result-title"></h2>
        <p id="result-description"></p>
    </section>
    <section id="sim-grafos" className="sim-workspace" aria-label="Grafos y recorrido">
        <div className="sim-trace-panel">
            <h2>Recorrido de la mano</h2>
            <div id="trace-filters" className="sim-trace-filters" hidden>
                <label>Mano<select id="trace-hand"></select></label>
                <label>Turno<select id="trace-turn"></select></label>
            </div>
            <div className="sim-playback">
                <button type="button" id="previous-step" disabled>Anterior</button>
                <button type="button" id="next-step" disabled>Siguiente nodo</button>
                <button type="button" id="end-step" disabled>Último paso</button>
            </div>
            <label className="sim-progress-label" htmlFor="step-range" id="step-label">Sin simulación</label>
            <input id="step-range" type="range" min="0" max="0" defaultValue="0" disabled />
            <p id="step-description" className="sim-step-description">Jugá un turno en la mesa o cargá el ejemplo desde Preparación de la simulación.</p>
            <p id="step-events" className="sim-hint"></p>
            <ol id="trace-list" className="sim-trace-list" aria-label="Pasos de la simulación"></ol>
            <details id="variable-history" className="sim-variable-history" hidden>
                <summary>Evolución de variables</summary>
                <div className="sim-trace-filters">
                    <label>Participante<select id="variable-side"><option value="jugador">Jugador</option><option value="enemigo">Rival</option></select></label>
                    <label>Variable<select id="variable-field"></select></label>
                </div>
                <div className="sim-variable-values" role="region" aria-label="Cambios de la variable" tabIndex="0">
                    <table>
                        <thead><tr><th scope="col">Paso</th><th scope="col">Valor</th></tr></thead>
                        <tbody id="variable-values"></tbody>
                    </table>
                </div>
            </details>
        </div>
        <section className="sim-graph-panel" aria-labelledby="sim-hand-graph-title">
            <h2 id="sim-hand-graph-title">Grafo de mano</h2>
            <div id="shooter-graph-hand"></div>
        </section>
        <section className="sim-graph-panel" aria-labelledby="sim-turn-graph-title">
            <h2 id="sim-turn-graph-title">Grafo de turno</h2>
            <div id="shooter-graph-editor"></div>
        </section>
    </section>
    <section id="state-inspector" className="sim-state-panel" hidden aria-label="Estado del combate">
        <h2>Estado en este paso</h2>
        <div id="state-summary" className="sim-state-summary"></div>
        <details><summary>Comparar estado antes y después</summary><div className="sim-snapshots"><div><h3>Antes</h3><pre id="state-before"></pre></div><div><h3>Después</h3><pre id="state-after"></pre></div></div></details>
    </section>
    </>;
});
