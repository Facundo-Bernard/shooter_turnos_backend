import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Editor, GrafoMano} from './EditorGrafo';
import Mesa from './Mesa';
import ArmasContenido from './ArmasContenido';
import MapasContenido from './MapasContenido';
import SimuladorContenido from './SimuladorContenido';
import {PreferenciasGlosario, SelectorGlosario} from './PreferenciasGlosario';
import {montar as montarArmas} from './armasControlador';
import {montar as montarMapas} from './mapasControlador';
import {montar as montarSimulador} from './simuladorControlador';
import './armas.css';
import './mapas.css';
import './simulador.css';
import './style.css';

const tabs = [
    ['cartas', 'Cartas'], ['efectos', 'Efectos y pasivas'], ['acciones', 'Acciones'],
    ['momentos', 'Momentos'], ['variables', 'Variables'],
    ['armas', 'Armas'], ['mapas', 'Mapas'], ['simulador', 'Simulador']
];
const titulos = {armas:'Armas del shooter', mapas:'Mapas del shooter', simulador:'Simulador de Shooter'};
const ruta = id => '/admin/shooter-' + id + '.html';
const pestañaActual = () => Object.keys(titulos).find(id => window.location.pathname === ruta(id)) || 'simulador';

function Armas({hidden}) {
    const ref = useRef(null);
    useEffect(() => { montarArmas(ref.current); }, []);
    return <section className="shooter-view shooter-weapons" data-shooter-view="armas" hidden={hidden} ref={ref}>
        <ArmasContenido/>
    </section>;
}

function Mapas({hidden}) {
    const ref = useRef(null);
    useEffect(() => { montarMapas(ref.current); }, []);
    return <section className="shooter-view shooter-maps" data-shooter-view="mapas" hidden={hidden} ref={ref}>
        <MapasContenido/>
    </section>;
}

function Simulador({hidden}) {
    const ref = useRef(null);
    const [destinos, setDestinos] = useState(null);
    useLayoutEffect(() => {
        const vista = ref.current;
        montarSimulador(vista);
        setDestinos({
            mesa:vista.querySelector('#shooter-table'),
            editor:vista.querySelector('#shooter-graph-editor'),
            mano:vista.querySelector('#shooter-graph-hand'),
        });
    }, []);
    return <section className="shooter-view shooter-weapons shooter-simulator" data-shooter-view="simulador" hidden={hidden} ref={ref}>
        <SimuladorContenido/>
        {destinos && <>
            {createPortal(<Mesa/>, destinos.mesa)}
            {createPortal(<Editor/>, destinos.editor)}
            {createPortal(<GrafoMano/>, destinos.mano)}
        </>}
    </section>;
}

function PanelShooter() {
    const [activa, setActiva] = useState(pestañaActual);
    const [montadas, setMontadas] = useState(() => new Set([activa]));
    const titulo = useRef(null);

    function cambiar(id) {
        setActiva(id);
        setMontadas(anteriores => anteriores.has(id) ? anteriores : new Set([...anteriores, id]));
    }

    useEffect(() => {
        const volver = () => cambiar(pestañaActual());
        window.addEventListener('popstate', volver);
        return () => window.removeEventListener('popstate', volver);
    }, []);

    useEffect(() => {
        document.title = titulos[activa] + ' · CogniJuegos';
        if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }, [activa]);

    function elegir(evento, id) {
        if (!titulos[id] || evento.button !== 0 || evento.metaKey || evento.ctrlKey ||
            evento.shiftKey || evento.altKey || evento.defaultPrevented) return;
        evento.preventDefault();
        if (id === activa) return;
        window.history.pushState(null, '', ruta(id));
        cambiar(id);
        titulo.current.focus();
    }

    return <>
        <h1 className="shooter-page-title" tabIndex={-1} ref={titulo}>{titulos[activa]}</h1>
        <nav className="shooter-tabs" aria-label="Administración del shooter">
            {tabs.map(([id, etiqueta]) => <a
                key={id}
                href={titulos[id] ? ruta(id) : '/admin/juegos?seccion=shooter&tab=' + id}
                aria-current={id === activa ? 'page' : undefined}
                onClick={evento => elegir(evento, id)}
            >{etiqueta}</a>)}
            <SelectorGlosario/>
        </nav>
        {montadas.has('armas') && <Armas hidden={activa !== 'armas'}/>}
        {montadas.has('mapas') && <Mapas hidden={activa !== 'mapas'}/>}
        {montadas.has('simulador') && <Simulador hidden={activa !== 'simulador'}/>}
    </>;
}

createRoot(document.getElementById('shooter-workspace')).render(<PreferenciasGlosario><PanelShooter/></PreferenciasGlosario>);
