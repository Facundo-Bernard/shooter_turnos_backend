import pytest

from app.features.shooter.combate_simulador import Combate, CombateSimulador
from app.features.shooter.items import ItemResultado
from app.features.shooter.items_acciones import ATRIBUTOS_EFECTIVOS, REGLAS_POR_EVENTO
from test_shooter_simulacion import arma, carta, tiros

pytestmark = pytest.mark.unit


def combate(decisiones=None, jugadas=None, *, municion=20, bloqueo=False, modo="normal",
            items=None, equipados=(), seleccion_items=(), vida_enemigo=26, ejecutar=True):
    requisitos = [{"variable": "arma_activa.municion_actual", "comparador": "mayor", "valor": 0}]
    cartas = {
        f"c{i}": carta(f"c{i}", [tiros()], grupo_arma="rifle", requisitos=requisitos if bloqueo else [])
        for i in range(10)
    }
    solicitud = CombateSimulador.model_validate(dict(
        semilla=52, selecciones_mano=decisiones or [], jugadas=jugadas or [],
        modo_juego=modo, selecciones_items=list(seleccion_items),
        jugador=dict(cartas=[], arma_id="rifle", vida=24, municion=municion, items=list(equipados)),
        enemigo=dict(cartas=[], arma_id="rifle", vida=vida_enemigo, municion=municion),
    ))
    partida = Combate(solicitud, cartas, {"rifle": arma(dano=3, capacidad=20)}, {}, items=items)
    return partida.ejecutar() if ejecutar else partida


def elegir(oferta, lado):
    return [carta["instancia"] for carta in oferta["ofertas"][lado][:5]]


def test_dos_manos_conservan_vida_y_recargan_ambos_lados():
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
            for lado in resultado["final"].values():
                assert lado["municion"] == 20
                assert not lado["arma_mostrada"]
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


def item_prueba(id, *acciones):
    return ItemResultado(id=id, nombre=id, rareza="*", idacciones=list(acciones), version=1)


def test_items_ofrece_tres_deterministas_y_ejerce_eleccion_antes_del_nuevo_reparto():
    catalogo = {
        item.id: item for item in (
            item_prueba("potencia", "POTENCIA_RIESGOSA"),
            item_prueba("vacio"),
            item_prueba("mano", "CARTA_EXTRA"),
            item_prueba("cargador", "EXPANDIR_CARGADORES"),
            item_prueba("rareza", "OFERTA_RARA"),
        )
    }
    opciones = dict(modo="items", items=catalogo, equipados=["potencia"], municion=0, bloqueo=True)
    inicial = combate(**opciones)
    decisiones = [{"jugador": elegir(inicial, "jugador")}]
    premio = combate(decisiones, **opciones)

    assert premio["resultado"] == "esperando_item"
    assert premio["numero_mano"] == 1
    assert not premio["ofertas"]
    assert premio["oferta_items"] == combate(decisiones, **opciones)["oferta_items"]
    assert {item["id"] for item in premio["oferta_items"]} == {"mano", "cargador", "rareza"}
    assert next(item for item in premio["oferta_items"] if item["id"] == "mano") == catalogo["mano"].model_dump()
    with pytest.raises(ValueError, match="ítem de la oferta vigente"):
        combate(decisiones, **opciones, seleccion_items=["potencia"])

    siguiente = combate(decisiones, **opciones, seleccion_items=["mano"])
    assert siguiente["resultado"] == "esperando_mano"
    assert siguiente["numero_mano"] == 2
    assert not siguiente["oferta_items"]
    assert siguiente["cantidades_mano"] == {"jugador": 6, "enemigo": 5}
    assert siguiente["final"]["enemigo"]["vida"] == premio["final"]["enemigo"]["vida"] == 39

    decisiones.append({"jugador": [c["instancia"] for c in siguiente["ofertas"]["jugador"][:6]]})
    jugadas = [{"jugador": id} for id in decisiones[-1]["jugador"]]
    segundo_premio = combate(decisiones, jugadas, **opciones, seleccion_items=["mano"])
    assert {item["id"] for item in segundo_premio["oferta_items"]} == {"cargador", "rareza"}
    siguiente = combate(decisiones, jugadas, **opciones, seleccion_items=["mano", "cargador"])
    assert siguiente["final"]["jugador"]["capacidad"] == 24
    assert siguiente["final"]["jugador"]["municion"] == 24


@pytest.mark.parametrize("modo,cantidad,catalogo_vacio", [
    ("normal", 0, False), ("items", 4, False), ("items", 0, True),
])
def test_sin_premio_si_el_modo_o_el_catalogo_no_lo_permiten(modo, cantidad, catalogo_vacio):
    catalogo = {str(i): item_prueba(str(i), "OFERTA_RARA") for i in range(5)}
    if catalogo_vacio:
        catalogo = {"vacio": item_prueba("vacio")}
    opciones = dict(modo=modo, items=catalogo, equipados=list(catalogo)[:cantidad], municion=0, bloqueo=True)
    inicial = combate(**opciones)
    decisiones = [{"jugador": elegir(inicial, "jugador")}]
    siguiente = combate(decisiones, **opciones)
    assert siguiente["resultado"] == "esperando_mano"
    assert siguiente["numero_mano"] == 2
    assert not siguiente["oferta_items"]
    with pytest.raises(ValueError, match="selecciones de ítems fuera de la fase"):
        combate(decisiones, **opciones, seleccion_items=["0"])


def test_no_hay_oferta_de_items_al_terminar_el_combate():
    opciones = dict(modo="items", items={"mano": item_prueba("mano", "CARTA_EXTRA")}, vida_enemigo=1)
    inicial = combate(**opciones)
    decisiones = [{"jugador": elegir(inicial, "jugador")}]
    jugadas = [{"jugador": decisiones[0]["jugador"][0]}]
    terminado = combate(decisiones, jugadas, **opciones)
    assert terminado["resultado"] == "victoria"
    assert not terminado["oferta_items"]

def test_grafo_aplica_atributos_y_registra_reglas_antes_del_reparto(monkeypatch):
    orden = []

    def atributo(motor, portador, item):
        orden.append(("atributo", portador.nombre))

    def regla(motor, portador, item, actor):
        assert actor is None
        orden.append(("regla", portador.nombre))
        return True

    monkeypatch.setitem(ATRIBUTOS_EFECTIVOS, "atributo_prueba", {
        "etiqueta": "Atributo de prueba", "descripcion": "", "ejecutar": atributo,
    })
    monkeypatch.setitem(REGLAS_POR_EVENTO, "regla_prueba", {
        "etiqueta": "Regla de prueba", "descripcion": "",
        "momento": "AL_INICIAR_COMBATE", "ejecutar": regla,
    })
    item = ItemResultado(id="prueba", nombre="Prueba", rareza="Prueba",
                         idacciones=["atributo_prueba", "regla_prueba"], version=1)
    solicitud = CombateSimulador.model_validate({
        "jugador": {"cartas": [], "arma_id": "rifle", "items": [item.id]},
        "enemigo": {"cartas": [], "arma_id": "rifle"},
    })
    cartas = {f"c{i}": carta(f"c{i}") for i in range(10)}
    resultado = Combate(solicitud, cartas, {"rifle": arma()}, {}, items={item.id: item}).ejecutar()

    assert orden == [("atributo", "jugador"), ("regla", "jugador")]
    nodos = [paso["nodo"] for paso in resultado["pasos"]]
    assert nodos.index("atributos_items") < nodos.index("reglas_items") < nodos.index("reparto_enemigo")
    assert resultado["pasos"][nodos.index("reglas_items")]["eventos"] == ["AL_INICIAR_COMBATE"]


def test_sesion_reanuda_premio_sin_volver_a_sortear():
    from app.features.shooter import sesiones

    catalogo = {str(i): item_prueba(str(i), "CARTA_EXTRA") for i in range(5)}
    opciones = dict(modo="items", items=catalogo, municion=0, bloqueo=True)
    inicio = sesiones.crear(combate(**opciones, ejecutar=False), {})
    clave = inicio["sesion"]
    try:
        mano = {"jugador": elegir(inicio, "jugador")}
        premio = sesiones.avanzar(clave, {}, sesiones.Decision(version=0, mano=mano))
        assert premio["resultado"] == "esperando_item"
        elegido = premio["oferta_items"][0]["id"]
        siguiente = sesiones.avanzar(clave, {}, sesiones.Decision(version=1, item=elegido))
        assert siguiente["resultado"] == "esperando_mano"
        assert siguiente["cantidades_mano"]["jugador"] == 6
        mano2 = {"jugador": [c["instancia"] for c in siguiente["ofertas"]["jugador"][:6]]}
        otro = sesiones.avanzar(clave, {}, sesiones.Decision(version=2, mano=mano2))
        assert otro["resultado"] == "esperando_jugadas"
        assert otro["final"]["jugador"]["municion"] == 20
        esperado = combate([mano, mano2], **opciones, seleccion_items=[elegido])
        assert otro["oferta_items"] == esperado["oferta_items"]
        pasos = []
        for delta in (inicio, premio, siguiente, otro):
            pasos[delta["desde"]:] = delta["pasos"]
        assert pasos == esperado["pasos"]
    finally:
        sesiones.liberar(clave)
