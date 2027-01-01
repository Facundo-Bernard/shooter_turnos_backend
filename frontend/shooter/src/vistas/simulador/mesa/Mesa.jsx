import {resumirTurnos} from './turnosMesa';
import {PanelDesplegable} from '../../../compartido/ui/Panel';
import FichaCarta from '../../../compartido/ui/FichaCarta';
import React, {useId, useMemo} from 'react';
import SelectorMano from './SelectorMano';
import HistorialMesa from './HistorialMesa';
import ManoMesa from './ManoMesa';
import DescripcionGlosario from '../../../compartido/glosario/DescripcionGlosario';
import {descargarHistorial} from '../historialSimulacion';
import './mesa.css';

const lados = [['jugador', 'Jugador 1'], ['enemigo', 'Jugador 2']];
const motivosCierre = {
    victoria: 'El jugador 2 se quedó sin vida.',
    derrota: 'El jugador 1 se quedó sin vida.',
    empate: 'Ambos jugadores se quedaron sin vida.',
    mano_finalizada: 'Terminó la mano.',
    sin_jugadas: 'No quedan cartas jugables.',
};
const modosJuego = {normal: 'Normal', cambio: 'Con cartas de cambio', items: 'Con ítems'};

export function SelectorModoJuego({modo, ocupado, onCambiar}) {
    const grupo = useId();
    return <PanelDesplegable className="selector-glosario mesa-modo" titulo={<>Modo de juego <span>({modosJuego[modo]})</span></>}>
        <fieldset className="selector-glosario-opciones" disabled={ocupado}>
            <legend>Modo para el próximo combate</legend>
            {Object.entries(modosJuego).map(([id, etiqueta]) => <label className="d-flex align-items-center gap-2 p-1" key={id}>
                <input className="form-check-input m-0" type="radio" name={grupo} value={id} checked={modo === id} onChange={() => onCambiar(id)}/>
                <span>{etiqueta}</span>
            </label>)}
        </fieldset>
    </PanelDesplegable>;
}

function RecompensaItems({items, ocupado, onElegir}) {
    return <section className="mesa-recompensa" aria-label="Recompensa de la mano">
        <h3>Elegí un ítem para el jugador 1</h3>
        <div className="mesa-oferta-items">{items.map(item => <button key={item.id} type="button"
            className="btn btn-secondary mesa-card mesa-item" disabled={ocupado} onClick={() => onElegir(item.id)}>
            {item.imagen && <img src={item.imagen} alt="" referrerPolicy="no-referrer"/>}
            {item.rareza && <small>{item.rareza}</small>}
            <strong>{item.nombre}</strong>
            {item.descripcion && <DescripcionGlosario texto={item.descripcion} enBoton/>}
        </button>)}</div>
    </section>;
}

export default function Mesa({completa, activa, sesion, onIniciar, onExplorarTurno}) {
    const {resultado, historial, elegidas, setElegidas, automatico, cambiarRival, ocupado, mensaje,
        oferta, setOferta, avanzar, turnoExplorado, setTurnoExplorado, arrastre, setArrastre} = sesion;
    const grafo = historial?.ultima_solicitud_resuelta.grafo;
    const esperando = resultado?.resultado === 'esperando_jugadas';
    const cantidades = resultado?.cantidades_mano ?? {jugador: 5, enemigo: 5};
    const repartiendo = resultado?.resultado === 'esperando_mano';
    const premiando = resultado?.resultado === 'esperando_item';

    function elegir(lado, instancia) {
        if (!esperando || ocupado || (lado === 'enemigo' && automatico)) return;
        if (instancia !== null && !resultado.disponibles[lado]?.includes(instancia)) return;
        setElegidas(prev => ({...prev, [lado]: instancia}));
    }

    function resolver() {
        if (!esperando || ocupado) return;
        const jugada = {
            jugador: resultado.final.jugador.mano.length ? elegidas.jugador ?? null : null,
            enemigo: resultado.final.enemigo.mano.length ? elegidas.enemigo ?? null : null,
            enemigo_automatico: automatico,
        };
        return avanzar('resolver_turno', 'Resolviendo las dos jugadas…', 'jugada', jugada);
    }
    function confirmarMano(jugador) {
        if (!repartiendo || ocupado || (!automatico && oferta.enemigo.length !== cantidades.enemigo)) return;
        const mano = {jugador, enemigo: automatico ? null : oferta.enemigo};
        return avanzar('confirmar_mano', 'Preparando la mano…', 'mano', mano);
    }
    function confirmarItem(id) {
        if (!premiando || ocupado || !resultado.oferta_items.some(item => item.id === id)) return;
        return avanzar('confirmar_item', 'Aplicando el ítem…', 'item', id);
    }
    const turnosJugados = useMemo(() => resumirTurnos(grafo, resultado), [grafo, resultado]);
    const motivoCierre = motivosCierre[resultado?.resultado];
    const ultimaClave = [...turnosJugados.keys()].at(-1);
    const ultimo = turnosJugados.get(ultimaClave);
    const ambosPasaron = esperando && ultimo && ultimo.mano === (resultado.numero_mano ?? 1)
        && !ultimo.jugador && !ultimo.enemigo;
    const turnoVisible = turnosJugados.has(turnoExplorado) ? turnoExplorado : ultimaClave;
    const listo=esperando && lados.every(([lado])=>lado==='enemigo'&&automatico || !resultado.disponibles[lado].length || elegidas[lado]!==undefined);
    const titulo = completa ? 'Combate completo' : 'Mesa de una mano';
    return <section className="mesa card my-4 p-3 p-md-4" hidden={!activa} aria-label={titulo}>
        <div className="mesa-toolbar d-flex flex-wrap align-items-center gap-3"><h2>{titulo}</h2><button type="button" className="btn btn-primary" onClick={onIniciar} disabled={ocupado}>{motivoCierre ? (completa ? 'Nuevo combate' : 'Jugar otra mano') : resultado ? (completa ? 'Reiniciar combate' : 'Reiniciar mesa') : (completa ? 'Iniciar combate' : 'Jugar una mano')}</button>
            {historial && <button className="btn btn-secondary" type="button" onClick={() => descargarHistorial(historial)} disabled={ocupado}>Descargar historial JSON</button>}
            <label className="d-flex align-items-center gap-2 small"><input className="form-check-input m-0" type="checkbox" checked={automatico} disabled={ocupado} onChange={e => cambiarRival(e.target.checked)}/>Jugador 2 automático</label>
            <a href="#sim-grafos" className="mesa-grafos-link">Ver grafos</a>
        </div>
        <p className="mesa-message" role="status" aria-live="polite">{mensaje}{resultado?.numero_mano?` · Mano ${resultado.numero_mano}`:''}{esperando?` · Turno ${resultado.turno_en_mano ?? resultado.turnos}`:''}</p>
        {motivoCierre && <p className="ge-hint">{motivoCierre}</p>}
        {ambosPasaron && <p role="status">Ambos pasaron y conservaron sus cartas. {ultimo.motivoEnemigo}</p>}
        {esperando && <p className="ge-hint">{automatico?'Elegí tu carta. El rival juega automáticamente.':'Elegí una carta por jugador.'} Podés arrastrarla, hacer clic o usar el teclado.</p>}
        {premiando && <RecompensaItems items={resultado.oferta_items} ocupado={ocupado} onElegir={confirmarItem}/>}
        {repartiendo && <div className="mesa-reparto" key={resultado.numero_mano}>
            {resultado.mano_anterior_bloqueada && <p role="status">Ninguno tenía jugadas válidas. Se descartaron las manos y se repartieron otras cartas.</p>}
            {automatico && <p className="ge-hint">El jugador 2 arma su mano automáticamente.</p>}
            {!automatico && <SelectorMano titulo="Elegí la mano del jugador 2" cartas={resultado.ofertas.enemigo} cantidad={cantidades.enemigo}
                elegidas={oferta.enemigo} onElegidas={enemigo=>setOferta(prev=>({...prev,enemigo}))} ocupado={ocupado}/>}
            <SelectorMano titulo="Elegí la mano del jugador 1" cartas={resultado.ofertas.jugador} cantidad={cantidades.jugador}
                elegidas={oferta.jugador} onElegidas={jugador=>setOferta(prev=>({...prev,jugador}))}
                ocupado={ocupado} onConfirmar={confirmarMano} confirmarDeshabilitado={!automatico&&oferta.enemigo.length!==cantidades.enemigo}/>
        </div>}
        {resultado && <>
            <div className="mesa-lados">{lados.map(([lado, nombre]) => <ManoMesa key={lado} lado={lado} nombre={nombre}
                estado={resultado.final[lado]} esperando={esperando} ocupado={ocupado} auto={lado === 'enemigo' && automatico}
                disponibles={resultado.disponibles[lado]} seleccion={elegidas[lado]} onElegir={elegir} onArrastrar={setArrastre}/>)}</div>
            {esperando && <button type="button" className="mesa-resolver btn btn-primary mt-3" disabled={!listo||ocupado} onClick={resolver}>Resolver turno</button>}
            {esperando && !listo && !ocupado && <span className="ge-hint"> Elegí una carta o pasá con {elegidas.jugador === undefined && resultado.disponibles.jugador.length ? 'Jugador 1' : 'Jugador 2'}.</span>}
            <HistorialMesa lados={lados} completa={completa} turnosJugados={turnosJugados} turnoVisible={turnoVisible}
                onTurno={setTurnoExplorado} onExplorar={onExplorarTurno} personalidad={resultado.personalidad_enemigo}/>

        </>}
        {arrastre&&<div className="mesa-drag" style={{left:arrastre.x+12,top:arrastre.y+12}} aria-hidden="true"><FichaCarta carta={arrastre.carta} enBoton/></div>}
    </section>;
}
