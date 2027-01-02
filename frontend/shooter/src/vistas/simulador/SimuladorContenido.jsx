import React from 'react';
import {Boton, Panel, Tabla} from '../../compartido/ui/Panel';
import {CampoSelector} from '../../compartido/autoria/CamposShooter';
import ParticipanteSimulador from './ParticipanteSimulador';
import {lados} from './simuladorPreparacion';
import {variables} from './simuladorTraza';

function Preparacion({datos, acciones, formulario, ajustes, ocupado}) {
    const {semilla, modo, estadoCatalogo, estadoPerfil, grafoListo, catalogos, participantes, perfiles, ejemplo} = datos;
    return <details id="sim-setup" className="sim-setup" ref={ajustes}>
        <summary>Preparación de la simulación</summary>
        <form id="sim-form" className="sim-form" ref={formulario} onInvalid={event => {
            ajustes.current.open = true;
            const opcional = event.target.closest('.sim-ajustes-jugador');
            if (opcional) opcional.open = true;
        }} onSubmit={event => {
            event.preventDefault();
            acciones?.simular();
        }}>
            <div className="sim-toolbar d-flex flex-wrap align-items-end gap-3">
                <label>Semilla de azar<input className="form-control" id="seed" type="number" value={semilla}
                    onChange={event => acciones?.cambiarSemilla(event.target.value)} min="0" max="2147483647" step="1" required /></label>
                <button className="btn btn-secondary" type="button" id="load-example" disabled={ocupado}
                    onClick={acciones?.loadExample}>Cargar ejemplo</button>
                <button className="btn btn-secondary" type="button" id="refresh-profiles" disabled={ocupado}
                    onClick={acciones?.actualizarCatalogos}>Actualizar perfiles y catálogos</button>
                <button id="run-simulation" type="submit" className="btn btn-primary" hidden={modo === 'completo'}
                    disabled={ocupado || !grafoListo || !catalogos.armas.length}>
                    {ocupado ? 'Resolviendo mano…' : 'Simular mano automáticamente'}
                </button>
            </div>
            <p id="catalog-status" role="status">{estadoCatalogo}</p>
            <p id="profile-status" role="status">{estadoPerfil}</p>
            <div id="participants" className={`sim-participants${modo === 'completo' ? ' sim-complete-setup' : ''}`} inert={ocupado}>
                {lados.map(lado => <ParticipanteSimulador key={lado} lado={lado} datos={participantes[lado]}
                    acciones={acciones} catalogos={catalogos} perfiles={perfiles} ejemplo={ejemplo}/>)}
            </div>
        </form>
    </details>;
}

function Recorrido({traza, acciones}) {
    const {pasos = [], cambios = [], manos = [], turnos = [], mano = '', turno = '', ladoVariable = 'jugador',
        campoVariable = 0, posicion = 0, total = 0, etiqueta = 'Sin simulación', eventos,
        descripcion = 'Jugá un turno en la mesa o cargá el ejemplo desde Preparación de la simulación.'} = traza;
    return <Panel as="div" className="sim-trace-panel p-md-4" titulo="Recorrido de la mano">
        <div id="trace-filters" className="sim-trace-filters d-flex flex-wrap gap-3 my-3" hidden={!traza.resumen}>
            <CampoSelector titulo="Mano" claseCampo="" id="trace-hand" value={mano}
                opciones={manos.map(numero => [numero, `Mano ${numero}`])} onChange={valor => acciones?.filtrarTraza(valor, '')}/>
            <CampoSelector titulo="Turno" claseCampo="" id="trace-turn" value={turno}
                opciones={[['', 'Mano entera'], ...turnos.map(numero => [numero, `Turno ${numero}`])]}
                onChange={valor => acciones?.filtrarTraza(mano, valor)}/>
        </div>
        <div className="sim-playback d-flex flex-wrap gap-2">
            <Boton className="btn-sm" id="previous-step" disabled={posicion <= 0} onClick={() => acciones?.avanzarPaso(-1)}>Anterior</Boton>
            <Boton className="btn-sm" id="next-step" disabled={posicion >= total} onClick={() => acciones?.avanzarPaso(1)}>Siguiente nodo</Boton>
            <Boton className="btn-sm" id="end-step" disabled={posicion >= total} onClick={acciones?.ultimarPaso}>Último paso</Boton>
        </div>
        <label className="sim-progress-label" htmlFor="step-range" id="step-label">{etiqueta}</label>
        <input className="form-range" id="step-range" type="range" min="0" max={total} value={posicion}
            onChange={event => acciones?.situarPaso(event.target.value)} disabled={!total} />
        <p id="step-description" className="sim-step-description">{descripcion}</p>
        <p id="step-events" className="sim-hint">{eventos}</p>
        <ol id="trace-list" className="sim-trace-list list-unstyled overflow-auto p-0 m-0" aria-label="Pasos de la simulación">
            {pasos.map(({indice, activo, nombre, detalle}) => <li key={indice}>
                <button className="btn btn-sm w-100 text-start" type="button" aria-current={activo ? 'step' : undefined}
                    title={detalle} onClick={() => acciones?.elegirPaso(indice)}>{nombre}</button>
            </li>)}
        </ol>
        <details id="variable-history" className="sim-variable-history" hidden={!traza.resumen}>
            <summary>Evolución de variables</summary>
            <div className="sim-trace-filters d-flex flex-wrap gap-3 my-3">
                <CampoSelector titulo="Participante" claseCampo="" id="variable-side" value={ladoVariable}
                    opciones={[['jugador', 'Jugador'], ['enemigo', 'Rival']]}
                    onChange={lado => acciones?.cambiarVariable(lado, campoVariable)}/>
                <CampoSelector titulo="Variable" claseCampo="" id="variable-field" value={campoVariable}
                    opciones={variables.map(([nombre], i) => [i, nombre])} onChange={campo => acciones?.cambiarVariable(ladoVariable, campo)}/>
            </div>
            <Tabla nombre="Cambios de la variable" className="sim-variable-values" claseTabla="align-top">
                    <thead><tr><th scope="col">Paso</th><th scope="col">Valor</th></tr></thead>
                    <tbody id="variable-values">
                        {cambios.map(({indice, nombre, texto}) => <tr key={indice}>
                            <td><Boton className="btn-sm" onClick={() => acciones?.elegirPaso(indice)}>{nombre}</Boton></td>
                            <td><pre>{texto}</pre></td>
                        </tr>)}
                    </tbody>
            </Tabla>
        </details>
    </Panel>;
}

function PanelGrafo({id, titulo, contenidoId, inactivo, children}) {
    return <Panel className="sim-graph-panel p-md-4" titulo={titulo} tituloId={id} aria-labelledby={id} inert={inactivo}>
        <div id={contenidoId}>{children}</div>
    </Panel>;
}

function EstadoParticipante({titulo, estado}) {
    const {vida, vida_maxima, municion, capacidad, arma_mostrada, arma_nombre, arma_activa,
        dano_pendiente, dano_diferido, mano, seleccionada, descarte, estados} = estado;
    const mostrarArma = arma_mostrada !== false;
    return <div className="sim-side-state">
        <h3>{titulo}</h3>
        <p>Vida {vida} / {vida_maxima}{mostrarArma && ` · Munición ${municion} / ${capacidad}`}</p>
        <p>Arma: {mostrarArma ? arma_nombre : 'Sin arma'}
            {mostrarArma && arma_activa && ` · Daño base: ${arma_activa.dano_base}`} · Daño pendiente: {dano_pendiente}</p>
        {!!dano_diferido && <p>Daño al cierre de la mano: {dano_diferido}</p>}
        <p>Mano ({mano.length}): {mano.map(carta => carta.nombre).join(', ') || 'vacía'}</p>
        <p>Carta seleccionada: {seleccionada?.nombre || 'ninguna'}</p>
        <p>Descarte ({descarte.length}): {descarte.map(carta => carta.nombre).join(', ') || 'vacío'}</p>
        <p>Estados: {estados.join(', ') || 'ninguno'}</p>
    </div>;
}

function Comparacion({antes, despues}) {
    return <Panel id="state-inspector" className="sim-state-panel mt-3 p-md-4" aria-label="Estado del combate" titulo="Estado en este paso">
        <div id="state-summary" className="sim-state-summary">
            <EstadoParticipante titulo="Jugador" estado={despues.jugador}/>
            <EstadoParticipante titulo="Rival" estado={despues.enemigo}/>
        </div>
        <details>
            <summary>Comparar estado antes y después</summary>
            <div className="sim-snapshots">
                <div><h3>Antes</h3><pre id="state-before">{JSON.stringify(antes, null, 2)}</pre></div>
                <div><h3>Después</h3><pre id="state-after">{JSON.stringify(despues, null, 2)}</pre></div>
            </div>
        </details>
    </Panel>;
}

export default function SimuladorContenido({mesa, grafoMano, grafoTurno, selectorModo, traza, preparacion, acciones, formulario, ajustes, ocupado}) {
    const completo = preparacion.modo === 'completo';
    return <>
        <div className="sim-modes d-flex flex-wrap gap-2" role="group" aria-label="Modo de simulación">
            <Boton id="mode-hand" seleccionado={!completo} disabled={ocupado}
                onClick={() => acciones?.cambiarModo('mano')}>Simulador de mano</Boton>
            <Boton id="mode-complete" seleccionado={completo} disabled={ocupado}
                onClick={() => acciones?.cambiarModo('completo')}>Simulador completo</Boton>
            {selectorModo}
        </div>
        <p id="mode-description" className="sim-intro">{completo
            ? 'Elegí tu mano entre diez cartas al inicio de cada mano. Jugá hasta resolver el combate.'
            : 'Jugá la mano preparada en la mesa o resolvela automáticamente desde Preparación.'}</p>
        <Preparacion datos={preparacion} acciones={acciones} formulario={formulario} ajustes={ajustes} ocupado={ocupado}/>
        <p id="sim-status" className="estado-vacio" role="status" aria-live="polite">{preparacion.estadoSimulacion}</p>
        <button className="btn btn-secondary" type="button" id="download-auto-history" hidden={completo || !preparacion.historialAutomatico}
            onClick={acciones?.descargarHistorial}>Descargar historial de la última simulación automática</button>
        <div id="shooter-table" inert={preparacion.ocupado}>{mesa}</div>
        <Panel id="sim-result" className="sim-result my-4" hidden={!traza.resumen} aria-label="Resultado de la simulación"
            titulo={traza.resumen?.titulo ?? ''} tituloId="result-title">
            <p id="result-description">{traza.resumen?.descripcion}</p>
        </Panel>
        <section id="sim-grafos" className="sim-workspace d-grid gap-3 mt-4" aria-label="Grafos y recorrido">
            <Recorrido traza={traza} acciones={acciones}/>
            <PanelGrafo id="sim-hand-graph-title" titulo="Grafo de mano" contenidoId="shooter-graph-hand">{grafoMano}</PanelGrafo>
            <PanelGrafo id="sim-turn-graph-title" titulo="Grafo de turno" contenidoId="shooter-graph-editor"
                inactivo={preparacion.ocupado}>{grafoTurno}</PanelGrafo>
        </section>
        {traza.comparacion && <Comparacion {...traza.comparacion}/>}
    </>;
}
