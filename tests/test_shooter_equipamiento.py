import pytest

from app.features.shooter.combate_simulador import Combate, CombateSimulador
from app.features.shooter.catalogos_documentos import leer_catalogo_actual
from app.features.shooter.items import Item, resultado
from app.features.shooter.simulacion import simular_mano
from test_shooter_simulacion import arma, carta, config, tiros

pytestmark = pytest.mark.unit
ITEMS = {doc["_id"]: resultado(doc) for doc in leer_catalogo_actual()["shooter_items"]}
ARMAS = {"rifle": arma(), "escopeta": arma("escopeta", capacidad=3)}


def mano(*ids):
    solicitud = config(jugador={"items": ["item_" + id for id in ids], "vida": 50})
    return simular_mano(solicitud, {"ataque": carta(acciones=[tiros()])}, ARMAS, {}, items=ITEMS)


def test_cupos_y_capacidades():
    ids = ["expandir_cargadores", "intercambiar_cargadores", "carta_extra", "oferta_color", "oferta_rara"]
    with pytest.raises(ValueError, match="espacios"):
        mano(*ids)
    estado = mano("espacios_extra", *ids)["inicial"]
    assert estado["jugador"]["municion"] == estado["jugador"]["capacidad"] == 7
    assert estado["enemigo"]["capacidad"] == ARMAS["rifle"].balas_base == 5


def test_dano_diferido_cura_y_disparo_adicional():
    resultado = mano("dano_diferido", "curar_por_dano", "disparo_gratis", "potencia_riesgosa")
    assert resultado["inicial"]["enemigo"]["vida"] == 150
    assert any(p["estado"]["enemigo"]["dano_diferido"] == 30 and
               p["estado"]["enemigo"]["vida"] == 150 for p in resultado["pasos"])
    assert resultado["final"]["enemigo"]["vida"] == 120
    assert resultado["final"]["jugador"]["vida"] == 55
    assert resultado["final"]["jugador"]["municion"] == 4
    assert resultado["final"]["jugador"]["dano_diferido"] == 0


def test_oferta_con_garantias_y_mano_ampliada():
    cartas = {str(i): carta(str(i), rareza=4 if i < 2 else None,
              descripcion="Recarga. Recarga. Recarga." if 2 <= i < 5 else "") for i in range(25)}
    solicitud = CombateSimulador.model_validate({
        "jugador": {"cartas": [], "arma_id": "rifle", "items": [
            "item_carta_extra", "item_oferta_color", "item_oferta_rara", "item_preferir_rifle"]},
        "enemigo": {"cartas": [], "arma_id": "rifle"},
    })
    def jugar():
        return Combate(solicitud, cartas, ARMAS, {}, items=ITEMS).ejecutar()
    resultado = jugar()
    oferta = resultado["ofertas"]["jugador"]
    assert oferta == jugar()["ofertas"]["jugador"]
    reparto = resultado["pasos"][-1]
    assert reparto["eventos"] == ["AL_PREPARAR_OFERTA"]
    for id in solicitud.jugador.items[1:]:
        assert ITEMS[id].nombre in reparto["detalle"]
    assert sum(c["rareza"] == 4 for c in oferta) == 2
    assert sum(bool(c["descripcion"]) for c in oferta) == 3
    assert len({c["instancia"] for c in oferta}) == 10
    assert resultado["cantidades_mano"] == {"jugador": 6, "enemigo": 5}


def test_parametros_y_cofre():
    assert not ITEMS["item_cofre"].idacciones
    assert len(ITEMS) == 14
    for tipo in ("escopeta", "rifle", "pistola"):
        assert ITEMS["item_preferir_" + tipo].parametros["PREFERIR_" + tipo.upper()] == {"porcentaje": 30}
    for invalido in (0, 6, 1.5, True):
        with pytest.raises(ValueError):
            Item(nombre="Extra", rareza="*", idacciones=["CARTA_EXTRA"],
                 parametros={"CARTA_EXTRA": {"cantidad": invalido}})


def test_disparo_gratis_sin_balas_solo_para_el_portador():
    solicitud = config(jugador={"municion": 0, "items": ["item_disparo_gratis"]},
                       enemigo={"municion": 0})
    resultado = simular_mano(solicitud, {"ataque": carta(acciones=[tiros()])}, ARMAS, {}, items=ITEMS)
    assert resultado["final"]["enemigo"]["vida"] == 90
    assert resultado["final"]["jugador"]["vida"] == 100
    assert resultado["final"]["jugador"]["municion"] == 0
    pasos = [p for p in resultado["pasos"] if "AL_PREPARAR_RAFAGA" in p["eventos"]]
    assert len(pasos) == 1
    assert pasos[0]["rafagas"][0]["balas"][0]["costo"] == 0


def test_ramas_de_estrategia_aislan_items_buffs_y_municion():
    from app.features.shooter.plan_enemigo import copiar_rama
    from app.features.shooter.simulacion import JugadaMesa, Motor
    from test_shooter_simulacion import efecto_disparos

    cartas = {"buff": carta("buff", [efecto_disparos("multiplicar", 2)]),
              "ataque": carta(acciones=[tiros()])}
    solicitud = config(jugador={"cartas": []}, enemigo={"cartas": ["buff", "ataque"],
        "items": ["item_disparo_gratis", "item_curar_por_dano"], "vida": 50}, interactiva=True)
    motor = Motor(solicitud, cartas, ARMAS, {}, items=ITEMS)
    motor.ejecutar()
    def elegir(estado):
        id = estado.enemigo.mano[0].instancia
        estado.ejecutar_hasta_pausa(JugadaMesa(jugador=None, enemigo=id, enemigo_automatico=False))

    elegir(motor)
    original = motor.foto()
    azar = motor.azar.getstate()
    rama = copiar_rama(motor)
    elegir(rama)
    assert rama.jugador.vida == 70 and rama.enemigo.vida == 65
    assert rama.enemigo.municion == 3
    assert motor.foto() == original and motor.azar.getstate() == azar
    elegir(motor)
    assert motor.foto() == rama.foto()
