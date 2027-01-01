import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Editor, GrafoMano} from './grafo/EditorGrafo';
import Mesa, {SelectorModoJuego} from './mesa/Mesa';
import SimuladorContenido from './SimuladorContenido';
import {useSimulador} from './useSimulador';
import useSesionMesa from './mesa/useSesionMesa';
import './simulador.css';

export default function Simulador({visible, onOcupado, revisionPerfiles}) {
    const formulario = useRef(null);
    const ajustes = useRef(null);
    const [modo, setModo] = useState('mano');
    const bloqueoMesa = useRef(false);
    const mesaOcupada = useCallback(() => bloqueoMesa.current, []);
    const tomarMesa = useCallback(() => {
        if (bloqueoMesa.current) return false;
        bloqueoMesa.current = true;
        return true;
    }, []);
    const soltarMesa = useCallback(() => { bloqueoMesa.current = false; }, []);

    const completa = modo === 'completo';
    const mano = useSesionMesa({completa: false, activa: !completa, tomarMesa, soltarMesa});
    const combate = useSesionMesa({completa: true, activa: completa, tomarMesa, soltarMesa});
    const reiniciarMano = mano.reiniciar;
    const reiniciarCombate = combate.reiniciar;
    const reiniciarMesas = useCallback((soloMano = false) => {
        reiniciarMano(soloMano);
        if (!soloMano) reiniciarCombate();
    }, [reiniciarMano, reiniciarCombate]);

    const {acciones, preparacion, traza, diagramas, grafo, cambiarGrafo, grafoMano, setGrafoMano,
        grafoPendiente, setGrafoPendiente, configurarMesa, limpiarRecorrido, mostrarResultado, explorarTurno} =
        useSimulador({modo, setModo, mesaOcupada, reiniciarMesas, revisionPerfiles, formulario, ajustes});
    const resultadoVisible = (completa ? combate : mano).resultado;
    const ocupado = preparacion.ocupado || mano.ocupado || combate.ocupado;
    const bloquearCatalogos = ocupado || grafoPendiente;

    useEffect(() => {
        if (resultadoVisible) mostrarResultado(resultadoVisible);
    }, [modo, mostrarResultado, resultadoVisible]);

    useEffect(() => {
        onOcupado?.(bloquearCatalogos);
    }, [bloquearCatalogos, onOcupado]);

    return <section className="shooter-view shooter-simulator" data-shooter-view="simulador" hidden={!visible}>
        <SimuladorContenido formulario={formulario} ajustes={ajustes}
            traza={traza} preparacion={preparacion} acciones={acciones} ocupado={ocupado}
            selectorModo={completa && <SelectorModoJuego modo={combate.modoJuego} ocupado={ocupado}
                onCambiar={combate.setModoJuego}/>}
            mesa={<>
                <Mesa activa={!completa} sesion={mano}
                    onIniciar={() => mano.iniciar(configurarMesa, limpiarRecorrido)} onExplorarTurno={explorarTurno}/>
                <Mesa completa activa={completa} sesion={combate}
                    onIniciar={() => combate.iniciar(configurarMesa, limpiarRecorrido)} onExplorarTurno={explorarTurno}/>
            </>}
            grafoMano={<GrafoMano grafo={grafoMano} alCargar={setGrafoMano} recorrido={diagramas.mano}/>}
            grafoTurno={<Editor grafo={grafo} alCambiarGrafo={cambiarGrafo} ocupado={grafoPendiente}
                setOcupado={setGrafoPendiente} recorrido={diagramas.turno}/>}/>
    </section>;
}
