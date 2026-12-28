import pytest

from app.features.shooter.combate_simulador import Combate, CombateSimulador
from test_shooter_simulacion import arma, carta, tiros


@pytest.mark.unit
def test_cambio_manual_habilita_cartas_del_arma_equipada():
    armas = {"rifle": arma(), "escopeta": arma("escopeta")}
    cartas = {str(i): carta(str(i), [tiros()], grupo_arma="escopeta") for i in range(12)}
    config = {
        "modo_juego": "cambio", "cambio_arma_automatico": True,
        "jugador": {"cartas": [], "arma_id": "rifle"},
        "enemigo": {"cartas": [], "arma_id": "rifle"},
    }

    def jugar(**decisiones):
        solicitud = CombateSimulador.model_validate({**config, **decisiones})
        return Combate(solicitud, cartas, armas, {}).ejecutar()

    oferta = jugar()["ofertas"]["jugador"]
    cambio = next(c["instancia"] for c in oferta if c["nombre"] == "Equipar escopeta")
    ataques = [c["instancia"] for c in oferta if c["grupo_arma"]]
    manos = [{"jugador": [cambio, *ataques[:4]]}]
    inicio = jugar(selecciones_mano=manos)
    assert inicio["disponibles"]["jugador"] == [cambio]

    turno = jugar(selecciones_mano=manos, jugadas=[{"jugador": cambio, "enemigo_automatico": True}])
    assert turno["final"]["jugador"]["arma_id"] == "escopeta"
    assert turno["disponibles"]["jugador"] == ataques[:4]
    assert all(not c["id"].startswith("sim_cambio_") for c in jugar(modo_juego="normal")["ofertas"]["jugador"])
