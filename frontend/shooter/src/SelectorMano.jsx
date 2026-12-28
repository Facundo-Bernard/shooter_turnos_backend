import DescripcionGlosario from './DescripcionGlosario';
import Rareza from './catalogos/Rareza';

export default function SelectorMano({
    cartas,
    cantidad = 5,
    elegidas,
    onElegidas,
    ocupado,
    onConfirmar,
    confirmarDeshabilitado = false,
    titulo = 'Elegí tu mano',
}) {
    const disponibles = new Set(cartas.map(carta => carta.instancia));
    const seleccion = new Set(elegidas.filter(id => disponibles.has(id)));
    const completa = seleccion.size === cantidad;

    function alternar(id) {
        if (ocupado) return;

        if (seleccion.has(id)) {
            onElegidas([...seleccion].filter(elegida => elegida !== id));
        } else if (seleccion.size < cantidad) {
            onElegidas([...seleccion, id]);
        }
    }

    return (
        <section aria-label={titulo}>
            <h3>{titulo}</h3>
            <p className="mesa-message" role="status">
                {seleccion.size} de {cantidad} cartas elegidas
            </p>
            <div className="mesa-hand mesa-oferta" role="list" aria-label="Cartas para elegir">
                {cartas.map(carta => {
                    const marcada = seleccion.has(carta.instancia);
                    return (
                        <div key={carta.instancia} role="listitem">
                            <button
                                type="button"
                                className="mesa-card"
                                style={{ touchAction: 'pan-x pan-y' }}
                                aria-pressed={marcada}
                                disabled={ocupado || (!marcada && seleccion.size >= cantidad)}
                                onClick={() => alternar(carta.instancia)}
                            >
                                {carta.arte ? <img src={carta.arte} alt="" style={{ maxWidth: '100%' }} /> : null}
                                <small>{carta.categoria}{carta.grupo_arma && <> · {carta.grupo_arma}</>}</small>
                                <strong>{carta.nombre} <Rareza valor={carta.rareza} /></strong>
                                <DescripcionGlosario texto={carta.descripcion || 'Sin descripción.'} enBoton/>
                                {marcada ? <em aria-hidden="true">Elegida</em> : null}
                            </button>
                        </div>
                    );
                })}
            </div>
            {onConfirmar && <button
                type="button"
                className="mesa-resolver"
                disabled={ocupado || !completa || confirmarDeshabilitado}
                onClick={() => onConfirmar([...seleccion])}
            >
                Confirmar mano
            </button>}
        </section>
    );
}
