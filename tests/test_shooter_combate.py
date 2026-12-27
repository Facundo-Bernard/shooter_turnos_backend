import pytest

from app.features.shooter.combate_simulador import Combate, CombateSimulador
from test_shooter_simulacion import arma, carta, tiros

pytestmark = pytest.mark.unit


def combate(decisiones=None, jugadas=None, *, municion=20, bloqueo=False):
    requisitos = [{"variable": "arma_activa.municion_actual", "comparador": "mayor", "valor": 0}]
    cartas = {
        f"c{i}": carta(f"c{i}", [tiros()], requisitos=requisitos if bloqueo else [])
        for i in range(10)
    }
    solicitud = CombateSimulador.model_validate(dict(
        semilla=52, selecciones_mano=decisiones or [], jugadas=jugadas or [],
        jugador=dict(cartas=[], arma_id="rifle", vida=24, municion=municion),
        enemigo=dict(cartas=[], arma_id="rifle", vida=26, municion=municion),
    ))
    return Combate(solicitud, cartas, {"rifle": arma(dano=3, capacidad=20)}, {}).ejecutar()


def elegir(oferta, lado):
    return [carta["instancia"] for carta in oferta["ofertas"][lado][:5]]


def test_dos_manos_preservan_estado_y_resuelven_combate():
    decisiones, jugadas = [], []
    resultado = combate()
    assert resultado["resultado"] == "esperando_mano"
    assert resultado == combate()
    assert len(resultado["ofertas"]["jugador"]) == 10
    for _ in range(14):
        if resultado["resultado"] == "esperando_mano":
            decisiones.append({"jugador": elegir(resultado, "jugador"), "enemigo": elegir(resultado, "enemigo")})
        elif resultado["resultado"] == "esperando_jugadas":
            jugadas.append({"jugador": resultado["disponibles"]["jugador"][0], "enemigo_automatico": True})
        else:
            break
        resultado = combate(decisiones, jugadas)
        if resultado["resultado"] == "esperando_mano" and resultado["numero_mano"] == 2:
            assert resultado["final"]["jugador"]["vida"] == 9
            assert resultado["final"]["jugador"]["municion"] == 15
            assert len(resultado["ofertas"]["jugador"]) == 10
    assert resultado["resultado"] == "derrota"
    assert resultado["numero_mano"] == 2
    assert resultado["turnos_resueltos"] == 8
    pasos = resultado["pasos"]
    assert [paso["mano"] for paso in pasos] == sorted(paso["mano"] for paso in pasos)
    for mano in (1, 2):
        assert any(paso["mano"] == mano and paso.get("grafo") == "mano" for paso in pasos)
        assert any(paso["mano"] == mano and paso["nodo"] == "revelar" for paso in pasos)


def test_rechaza_repetir_una_instancia_en_la_eleccion():
    oferta = combate()
    una = oferta["ofertas"]["jugador"][0]["instancia"]
    with pytest.raises(ValueError, match="cinco cartas distintas"):
        combate([{"jugador": [una] * 5}])


def test_mano_bloqueada_produce_otra_oferta_sin_pedir_jugada():
    oferta = combate(municion=0, bloqueo=True)
    siguiente = combate([{"jugador": elegir(oferta, "jugador")}], municion=0, bloqueo=True)
    assert siguiente["resultado"] == "esperando_mano"
    assert siguiente["numero_mano"] == 2
    assert siguiente["mano_anterior_bloqueada"]
    assert siguiente["turnos_resueltos"] == 0
    assert len(siguiente["ofertas"]["enemigo"]) == 10
