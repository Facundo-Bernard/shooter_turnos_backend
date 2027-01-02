import DescripcionGlosario from '../glosario/DescripcionGlosario';
import {Boton} from './Panel';
import Rareza from './Rareza';

const formatos = {
    jugable: [Boton, 'mesa-card'],
    oferta: ['button', 'mesa-card btn btn-secondary'],
    jugada: ['div', 'mesa-played d-flex flex-column gap-2 w-100'],
    arrastre: ['div', 'mesa-drag'],
    recompensa: ['button', 'btn btn-secondary mesa-card mesa-item'],
};

export default function FichaCarta({carta, formato = 'jugada', inutilizable, indicacion, ...props}) {
    const [Elemento, clase] = formatos[formato];
    const oferta = formato === 'oferta';
    const recompensa = formato === 'recompensa';
    const enLista = oferta || formato === 'jugable';
    const arte = recompensa ? carta.imagen : oferta && carta.arte;
    const categoria = recompensa ? carta.rareza : [carta.categoria, carta.grupo_arma].filter(Boolean).join(' · ');
    const descripcion = recompensa ? carta.descripcion : carta.descripcion || 'Sin descripción.';
    const ficha = <Elemento className={inutilizable ? clase + ' mesa-card-roja' : clase}
        type={oferta || recompensa ? 'button' : undefined} {...props}>
        {arte && <img src={arte} alt="" className={oferta ? 'mw-100' : undefined}
            referrerPolicy={recompensa ? 'no-referrer' : undefined}/>}
        {(categoria || !recompensa) && <small>{categoria}</small>}
        <strong>{carta.nombre}{oferta && <> <Rareza valor={carta.rareza}/></>}</strong>
        {descripcion && <DescripcionGlosario texto={descripcion} enBoton={formato !== 'jugada'}/>}
        {indicacion && <em aria-hidden={oferta || undefined}>{indicacion}</em>}
    </Elemento>;
    return enLista ? <div role="listitem">{ficha}</div> : ficha;
}
