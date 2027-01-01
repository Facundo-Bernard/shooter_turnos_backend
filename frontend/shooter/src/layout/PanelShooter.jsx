import React, {useState} from 'react';
import Simulador from '../vistas/simulador/Simulador';
import Armas from '../vistas/armas/Armas';
import Items from '../vistas/items/Items';
import Mapas from '../vistas/mapas/Mapas';
import Jugadores from '../vistas/jugadores/Jugadores';
import Exploracion from '../vistas/mapas/Exploracion';
import Catalogos from '../vistas/catalogos/Catalogos';
import {SelectorGlosario} from '../compartido/glosario/PreferenciasGlosario';
import useRutaShooter from '../router/useRutaShooter';
import {rutaShooter, secciones} from '../router/rutas';
import CargarCatalogos from './CargarCatalogos';

function Vista({id, visible, children, className = ''}) {
    return <section className={`shooter-view ${className}`.trim()} data-shooter-view={id} hidden={!visible}>
        {children}
    </section>;
}

function Cabecera({ruta, titulo, seguirEnlace}) {
    return <>
        <h1 className="shooter-page-title mb-3" tabIndex={-1} ref={titulo}>
            {ruta.mapa ? 'Exploración' : ruta.seccion.titulo}
        </h1>
        <nav className="nav nav-pills shooter-tabs align-items-start gap-2 mb-4" aria-label="Administración del shooter">
            {secciones.map(({id, etiqueta}) => <a
                key={id}
                href={rutaShooter(id)}
                className={id === ruta.seccion.id ? 'nav-link active' : 'nav-link'}
                aria-current={id === ruta.seccion.id ? 'page' : undefined}
                onClick={evento => seguirEnlace(evento, id)}
            >{etiqueta}</a>)}
            <SelectorGlosario/>
        </nav>
    </>;
}

export default function PanelShooter() {
    const {ruta, visitadas, catalogoActivo, titulo, navegar, seguirEnlace} = useRutaShooter();
    const [simuladorOcupado, setSimuladorOcupado] = useState(false);
    const [revisionPerfiles, setRevisionPerfiles] = useState(0);
    const {vista} = ruta.seccion;

    return <>
        <CargarCatalogos simuladorOcupado={simuladorOcupado}/>
        <Cabecera ruta={ruta} titulo={titulo} seguirEnlace={seguirEnlace}/>
        {/* Las vistas visitadas conservan sus borradores y sesiones al cambiar de pestaña. */}
        {catalogoActivo && <Vista id="catalogos" visible={vista === 'catalogos'}>
            <Catalogos seccion={catalogoActivo} cargarCartas={visitadas.has('cartas')}/>
        </Vista>}
        {visitadas.has('armas') && <Vista id="armas" className="shooter-weapons" visible={vista === 'armas'}>
            <Armas/>
        </Vista>}
        {visitadas.has('jugadores') && <Vista id="jugadores" visible={vista === 'jugadores'}>
            <Jugadores onGuardado={() => setRevisionPerfiles(revision => revision + 1)}/>
        </Vista>}
        {visitadas.has('items') && <Vista id="items" className="shooter-weapons" visible={vista === 'items'}>
            <Items/>
        </Vista>}
        {visitadas.has('mapas') && <Vista id="mapas" className="shooter-maps" visible={vista === 'mapas' && !ruta.mapa}>
            <Mapas abrirMapa={id => navegar('mapas', id)}/>
        </Vista>}
        {ruta.mapa && <Exploracion key={ruta.mapa} id={ruta.mapa}
            volver={evento => seguirEnlace(evento, 'mapas')} href={rutaShooter('mapas')}/>}
        {visitadas.has('simulador') && <Simulador visible={vista === 'simulador'}
            onOcupado={setSimuladorOcupado} revisionPerfiles={revisionPerfiles}/>}
    </>;
}
