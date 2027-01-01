import React, {useRef} from 'react';
import {Boton} from '../../../compartido/ui/Panel';
import FichaCarta from '../../../compartido/ui/FichaCarta';
import Modificadores from './ModificadoresMesa';

function CartaJugable({carta, nombre, lado, jugable, seleccionada, ocupado, onElegir, onArrastrar}) {
    const gesto = useRef(null);
    const suprimirClick = useRef(false);

    function terminar(evento, cancelar = false) {
        const actual = gesto.current;
        if (!actual || actual.id !== evento.pointerId) return;
        gesto.current = null;
        onArrastrar(null);
        if (!actual.movido || cancelar) return;
        suprimirClick.current = true;
        const destino = document.elementFromPoint(evento.clientX, evento.clientY);
        if (evento.currentTarget.contains(destino) || destino?.closest('[data-drop-side]')?.dataset.dropSide === lado) {
            onElegir(lado, carta.instancia);
        }
    }

    return <div role="listitem">
        <Boton className={`mesa-card${jugable ? '' : ' mesa-card-roja'}`} data-card={carta.instancia} data-side={lado}
            draggable={false} disabled={!jugable || ocupado} aria-pressed={seleccionada} aria-label={`Jugar ${carta.nombre} · ${nombre}`}
            onClick={evento => {
                if (suprimirClick.current && evento.detail) {
                    suprimirClick.current = false;
                    return;
                }
                onElegir(lado, carta.instancia);
            }}
            onPointerDown={evento => {
                if (!evento.isPrimary || evento.button !== 0) return;
                suprimirClick.current = false;
                evento.currentTarget.setPointerCapture(evento.pointerId);
                gesto.current = {id: evento.pointerId, x: evento.clientX, y: evento.clientY, movido: false};
            }}
            onPointerMove={evento => {
                const actual = gesto.current;
                if (!actual || actual.id !== evento.pointerId) return;
                actual.movido ||= Math.hypot(evento.clientX - actual.x, evento.clientY - actual.y) > 6;
                if (actual.movido) onArrastrar({carta, x: evento.clientX, y: evento.clientY});
            }}
            onPointerUp={terminar}
            onPointerCancel={evento => terminar(evento, true)} onLostPointerCapture={evento => terminar(evento, true)}>
            <FichaCarta carta={carta} enBoton/>
            {seleccionada ? <em>Preparada para jugar</em> : !jugable && <em>Inutilizable este turno</em>}
        </Boton>
    </div>;
}

function ZonaJuego({lado, nombre, auto, seleccion, carta}) {
    return <div className={`mesa-drop d-flex align-items-center justify-content-center${carta ? ' mesa-preparada' : ''}`}
        data-drop-side={lado} role="group" aria-label={`Zona de juego del ${nombre.toLowerCase()}`}>
        {auto ? <p>La jugada del rival se revela al resolver el turno.</p>
            : carta ? <div className="mesa-played d-flex flex-column gap-2 w-100"><FichaCarta carta={carta}/></div>
                : <p>{seleccion === null ? 'Pasará este turno.' : 'Soltá una carta aquí.'}</p>}
    </div>;
}

export default function ManoMesa({lado, nombre, estado, esperando, ocupado, auto, disponibles, seleccion, onElegir, onArrastrar}) {
    const carta = estado.mano.find(item => item.instancia === seleccion);
    const arma = estado.arma_mostrada === false ? 'Sin arma' : `Munición ${estado.municion} / ${estado.capacidad} · ${estado.arma_nombre}`;
    return <section className="mesa-lado" aria-label={`Mano del ${nombre.toLowerCase()}`}>
        <h3>{nombre}</h3>
        <p className="mesa-stats">Vida {estado.vida} / {estado.vida_maxima} · {arma}</p>
        {esperando && estado.dano_diferido > 0 && <p className="mesa-stats">Daño diferido al cierre de la mano · {estado.dano_diferido}</p>}
        <Modificadores estado={estado}/>
        {esperando && <>
            <ZonaJuego lado={lado} nombre={nombre} auto={auto} seleccion={seleccion} carta={carta}/>
            <div className="mesa-hand d-flex gap-2" role="list" aria-label={`Cartas disponibles del ${nombre.toLowerCase()}`}>
                {estado.mano.map(carta => <CartaJugable key={carta.instancia} carta={carta} lado={lado} nombre={nombre}
                    jugable={disponibles.includes(carta.instancia)} ocupado={ocupado || auto}
                    seleccionada={seleccion === carta.instancia} onElegir={onElegir} onArrastrar={onArrastrar}/>)}
                {!estado.mano.length && <p className="ge-hint">Sin cartas en la mano.</p>}
            </div>
            <Boton disabled={ocupado || auto} onClick={() => onElegir(lado, null)}>Pasar · {nombre}</Boton>
        </>}
        <p className="ge-hint">Descarte: {estado.descarte.map(carta => carta.nombre).join(', ') || 'vacío'}</p>
    </section>;
}
