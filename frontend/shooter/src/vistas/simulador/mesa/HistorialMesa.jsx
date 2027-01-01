import React from 'react';
import DetalleDisparos from './DetalleDisparos';
import FichaCarta from '../../../compartido/ui/FichaCarta';

export default function HistorialMesa({lados, completa, turnosJugados, turnoVisible, onTurno, onExplorar, personalidad}) {
    const turnoSeleccionado = turnosJugados.get(turnoVisible);
    if (!turnoSeleccionado) return null;
    return <section className="mesa-ultima mt-4 border-top pt-3" aria-label="Historial de cartas jugadas">
        <header className="mesa-historial-cabecera d-flex flex-wrap align-items-center justify-content-between gap-3">
            <h3>Cartas jugadas</h3>
            <div className="mesa-historial-controles d-flex flex-wrap align-items-center justify-content-between gap-3">
                <label>Turno resuelto
                    <select className="form-select" aria-label="Turno resuelto" value={turnoVisible} onChange={e => onTurno(e.target.value)}>
                        {[...turnosJugados].map(([id, paso]) => <option key={id} value={id}>
                            {completa && `Mano ${paso.mano} · `}Turno {paso.turnoEnMano}
                        </option>)}
                    </select>
                </label>
                <a href="#sim-grafos" onClick={() => onExplorar(turnoSeleccionado.mano, turnoSeleccionado.turno)}>Ver este turno en los grafos</a>
            </div>
        </header>
        <p className="mesa-stats">Daño después de la mitigación. La vida compara el inicio y el cierre del turno.</p>
        <div className="mesa-historial-lados">{lados.map(([lado, nombre]) => <div className="mesa-historial-lado" key={lado}>
            <h4>{nombre}</h4>
            <div className="mesa-jugada-revelada d-flex flex-wrap align-items-start gap-3">
                {turnoSeleccionado[lado] ? <div className="mesa-played d-flex flex-column gap-2 w-100"><FichaCarta carta={turnoSeleccionado[lado]}/></div> : <p>Pasó.</p>}
                {lado === 'enemigo' && <div className="mesa-motivo-rival">
                    <h5>¿Por qué eligió esa jugada?</h5>
                    {personalidad && <p><strong>{personalidad}</strong></p>}
                    <p>{turnoSeleccionado.motivoEnemigo ?? 'Este turno se guardó sin un motivo registrado.'}</p>
                    {turnoSeleccionado.rivalInterrumpido && turnoSeleccionado.enemigo &&
                        <p className="mesa-jugada-interrumpida">Carta revelada. El rival quedó fuera de combate antes de ejecutarla.</p>}
                </div>}
            </div>
            {turnoSeleccionado.antesDelCierre?.[lado].dano_diferido > 0 &&
                <p className="mesa-stats">Al cerrar la mano se aplicaron {turnoSeleccionado.antesDelCierre[lado].dano_diferido} de daño diferido.</p>}
            <DetalleDisparos rafagas={turnoSeleccionado.rafagas.filter(rafaga => rafaga.actor === lado)}
                dano={turnoSeleccionado.dano[lado]} inicial={turnoSeleccionado.inicial?.[lado]}
                final={turnoSeleccionado.estado[lado]}/>
        </div>)}</div>
    </section>;
}
