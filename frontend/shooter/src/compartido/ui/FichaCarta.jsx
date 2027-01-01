import DescripcionGlosario from '../glosario/DescripcionGlosario';
import Rareza from './Rareza';

export default function FichaCarta({carta, enBoton = false, mostrarArte = false, mostrarRareza = false}) {
    return <>
        {mostrarArte && carta.arte && <img src={carta.arte} alt="" className="mw-100"/>}
        <small>{carta.categoria}{carta.grupo_arma && <> · {carta.grupo_arma}</>}</small>
        <strong>{carta.nombre}{mostrarRareza && <> <Rareza valor={carta.rareza}/></>}</strong>
        <DescripcionGlosario texto={carta.descripcion || 'Sin descripción.'} enBoton={enBoton}/>
    </>;
}
