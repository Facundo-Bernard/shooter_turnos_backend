"""Cartas de cambio de arma para las mesas del simulador."""

from hashlib import sha256

from .schemas import CartaResultado


def cartas_cambio(armas):
    if len(armas) < 2:
        return {}
    cartas = {}
    for arma in armas.values():
        id = "sim_cambio_" + sha256(arma.id.encode()).hexdigest()
        cartas[id] = CartaResultado(
            id=id,
            version=1,
            nombre=f"Equipar {arma.nombre}",
            descripcion=f"Cambia tu arma equipada a {arma.nombre}.",
            categoria="utilidad",
            acciones=[{
                "accion_id": "CAMBIAR_ARMA",
                "parametros": {"objetivo": "propio", "arma_destino": "especifica",
                               "arma_id": arma.id, "alcance": "equipada"},
                "disparador": "AL_EJECUTAR_CARTA",
                "duracion": "instantanea",
            }],
        )
    return cartas
