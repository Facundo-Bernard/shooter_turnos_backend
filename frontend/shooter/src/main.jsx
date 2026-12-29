import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Editor, GrafoMano} from './EditorGrafo';
import Mesa from './Mesa';
import {request} from './api';
import ArmasContenido from './ArmasContenido';
import ItemsContenido from './ItemsContenido';
import MapasContenido from './MapasContenido';
import Jugadores from './Jugadores';
import SimuladorContenido from './SimuladorContenido';
import Exploracion from './Exploracion';
import ViewShooter from './catalogos/ViewShooter';
import {PreferenciasGlosario, SelectorGlosario} from './PreferenciasGlosario';
import {montar as montarArmas} from './armasControlador';
import {montar as montarMapas} from './mapasControlador';
import {montar as montarSimulador} from './simuladorControlador';
import './panel.css';
import './armas.css';
import './mapas.css';
import './simulador.css';
import './style.css';

const pestañas = [
    ['cartas', 'Cartas', 'Cartas del shooter'],
    ['efectos', 'Efectos y pasivas', 'Efectos y pasivas'],
    ['acciones', 'Acciones', 'Catálogo de acciones'],
    ['momentos', 'Momentos', 'Momentos del combate'],
    ['variables', 'Variables', 'Variables generales del combate'],
    ['armas', 'Armas', 'Armas del shooter'],
    ['jugadores', 'Jugadores', 'Jugadores y enemigos'],
    ['mapas', 'Mapas', 'Mapas del shooter'],
    ['simulador', 'Simulador', 'Simulador de Shooter'],
    ['items', 'Ítems', 'Ítems del shooter'],
];
const catalogos = new Set(pestañas.slice(0, 5).map(([id]) => id));

function leerRuta() {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    return {
        tab: pestañas.some(([id]) => id === tab) ? tab : 'cartas',
        mapa: tab === 'mapas' ? params.get('mapa') : null,
    };
}

function ruta(tab, mapa) {
    const params = new URLSearchParams({seccion: 'shooter', tab});
    if (mapa) params.set('mapa', mapa);
    return '/admin/juegos?' + params;
}

function Vista({id, visible, montar, children, className = ''}) {
    const ref = useRef(null);
    useEffect(() => montar?.(ref.current), [montar]);
    return <section className={'shooter-view ' + className} data-shooter-view={id} hidden={!visible} ref={ref}>
        {children}
    </section>;
}

function Simulador({visible}) {
    const ref = useRef(null);
    const [destinos, setDestinos] = useState(null);
    useLayoutEffect(() => {
        const vista = ref.current;
        const desmontar = montarSimulador(vista);
        setDestinos({
            mesa: vista.querySelector('#shooter-table'),
            editor: vista.querySelector('#shooter-graph-editor'),
            mano: vista.querySelector('#shooter-graph-hand'),
        });
        return desmontar;
    }, []);
    return <section className="shooter-view shooter-simulator" data-shooter-view="simulador" hidden={!visible} ref={ref}>
        <SimuladorContenido/>
        {destinos && <>
            {createPortal(<Mesa/>, destinos.mesa)}
            {createPortal(<Editor/>, destinos.editor)}
            {createPortal(<GrafoMano/>, destinos.mano)}
        </>}
    </section>;
}

function CargarCatalogos() {
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState('');
    const perfil = document.querySelector('#root header > div > div:last-child');

    async function cargar() {
        if (cargando) return;
        if (window.shooterSimulator?.ocupado()) {
            setError('Esperá a que termine la operación del simulador.');
            return;
        }
        const local = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
        if (local && !window.confirm('¿Restaurar la copia del Shooter? Esto reemplaza cartas, armas, efectos, grafos, catálogos y mapas locales.')) return;
        setError('');
        setCargando(true);
        try {
            await request(local ? '/catalogo/cargar?restaurar=true' : '/catalogo/cargar', {});
            if (local) window.localStorage.removeItem('shooter.glosario.visibilidad');
            window.location.reload();
        } catch (error) {
            setError(error.message);
            setCargando(false);
        }
    }

    const boton = <button type="button" className="shooter-header-catalogos" onClick={cargar} disabled={cargando}>
        {cargando ? 'Cargando catálogos…' : 'Usar mis catálogos'}
    </button>;
    return <>
        {perfil ? createPortal(boton, perfil) : boton}
        {error && <p role="alert">{error}</p>}
    </>;
}

function Cabecera({activa, explorando, elegir, titulo}) {
    return <>
        <h1 className="shooter-page-title" tabIndex={-1} ref={titulo}>
            {explorando ? 'Exploración' : pestañas.find(([id]) => id === activa)[2]}
        </h1>
        <nav className="shooter-tabs" aria-label="Administración del shooter">
            {pestañas.map(([id, etiqueta]) => <a
                key={id}
                href={ruta(id)}
                aria-current={id === activa ? 'page' : undefined}
                onClick={evento => elegir(evento, id)}
            >{etiqueta}</a>)}
            <SelectorGlosario/>
        </nav>
    </>;
}

function PanelShooter() {
    const [{tab: activa, mapa}, setRuta] = useState(leerRuta);
    const [montadas, setMontadas] = useState(() => new Set([activa]));
    const [catalogoActivo, setCatalogoActivo] = useState(() => catalogos.has(activa) ? activa : null);
    const titulo = useRef(null);
    const enfocarTitulo = useRef(false);

    useLayoutEffect(() => {
        if (enfocarTitulo.current) {
            titulo.current.focus();
            enfocarTitulo.current = false;
        }
        if (window.location.hash) {
            const destino = window.location.hash.slice(1);
            window.requestAnimationFrame(() => document.getElementById(destino)?.scrollIntoView());
        }
    }, [activa, mapa]);

    useEffect(() => {
        function alNavegar() {
            const siguiente = leerRuta();
            setRuta(siguiente);
            setMontadas(prev => prev.has(siguiente.tab) ? prev : new Set([...prev, siguiente.tab]));
            if (catalogos.has(siguiente.tab)) setCatalogoActivo(siguiente.tab);
        }
        window.addEventListener('popstate', alNavegar);
        return () => window.removeEventListener('popstate', alNavegar);
    }, []);

    function navegar(tab, mapaId) {
        if (tab === activa && mapa === (mapaId ?? null)) return;
        window.history.pushState(window.history.state, '', ruta(tab, mapaId));
        setRuta({tab, mapa: mapaId ?? null});
        setMontadas(prev => prev.has(tab) ? prev : new Set([...prev, tab]));
        if (catalogos.has(tab)) setCatalogoActivo(tab);
        enfocarTitulo.current = true;
    }

    function elegir(evento, id) {
        if (evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey ||
            evento.altKey || evento.defaultPrevented) return;
        evento.preventDefault();
        navegar(id);
    }

    return <>
        <CargarCatalogos/>
        <Cabecera activa={activa} explorando={!!mapa} elegir={elegir} titulo={titulo}/>
        {catalogoActivo && <Vista id="catalogos" visible={catalogos.has(activa)}>
            <ViewShooter seccion={catalogoActivo} cargarCartas={montadas.has('cartas')}/>
        </Vista>}
        {montadas.has('armas') && <Vista id="armas" className="shooter-weapons" visible={activa === 'armas'} montar={montarArmas}>
            <ArmasContenido/>
        </Vista>}
        {montadas.has('jugadores') && <Vista id="jugadores" visible={activa === 'jugadores'}>
            <Jugadores/>
        </Vista>}
        {montadas.has('items') && <Vista id="items" className="shooter-weapons" visible={activa === 'items'}>
            <ItemsContenido/>
        </Vista>}
        {montadas.has('mapas') && <Vista id="mapas" className="shooter-maps" visible={activa === 'mapas' && !mapa}>
            <EditorMapas navegar={navegar}/>
        </Vista>}
        {mapa && <Exploracion key={mapa} id={mapa} volver={evento => elegir(evento, 'mapas')} href={ruta('mapas')}/>}
        {montadas.has('simulador') && <Simulador visible={activa === 'simulador'}/>}
    </>;
}

function EditorMapas({navegar}) {
    const ref = useRef(null);
    const navegarActual = useRef(navegar);
    useLayoutEffect(() => { navegarActual.current = navegar; }, [navegar]);
    useEffect(() => montarMapas(ref.current, id => navegarActual.current('mapas', id)), []);
    return <div ref={ref}><MapasContenido/></div>;
}

class ShooterPanel extends HTMLElement {
    connectedCallback() {
        this.root = createRoot(this);
        this.root.render(<PreferenciasGlosario><PanelShooter/></PreferenciasGlosario>);
    }

    disconnectedCallback() {
        this.root.unmount();
    }
}

window.customElements.define('shooter-panel', ShooterPanel);
