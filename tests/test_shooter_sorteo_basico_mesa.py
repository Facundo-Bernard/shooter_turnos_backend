"""El sorteo usa la racha del combate y respeta bloques y jugadas planeadas."""

import pytest

from app.features.shooter.personalidades import NuevaPersonalidad, tipo_basico
from app.features.shooter.simulacion import Instancia, JugadaMesa, Motor
from test_shooter_simulacion import accion, arma, carta, config, tiros

pytestmark = pytest.mark.unit


def test_la_preferencia_de_mano_no_sesga_el_turno_y_la_carta_equipa(monkeypatch):
    rifle = carta("rifle", [tiros()]).model_copy(update={"grupo_arma": "rifle"})
    pistola = carta("pistola", [tiros()]).model_copy(update={"grupo_arma": "pistola"})
    generica = carta("generica", [tiros()])
    solicitud = config(jugador={"cartas": []}, enemigo={
        "cartas": ["rifle", "pistola", "generica"], "arma_id": None, "arma_preferida": "rifle",
    })
    motor = Motor(solicitud, {c.id: c for c in (rifle, pistola, generica)},
                  {id: arma(id) for id in ("rifle", "pistola")}, {})
    assert not motor.enemigo.arma_mostrada
    assert [c.definicion.id for c in motor.cartas_validas(motor.enemigo)] == ["rifle", "pistola"]

    monkeypatch.setattr(motor.azar, "choice", lambda cartas: cartas[1])
    seleccion = motor.elegir(motor.enemigo)
    assert motor.equipar_por_carta(motor.enemigo, seleccion)
    assert motor.enemigo.arma_mostrada and motor.enemigo.arma.id == "pistola"
    assert "generica" in [c.definicion.id for c in motor.cartas_validas(motor.enemigo)]


@pytest.mark.parametrize("recarga", [False, True], ids=["combo", "recarga_rapida"])
def test_preparacion_sin_arma_y_rotacion_por_carta(recarga):
    multiplicador = accion("AFECTAR_DISPAROS", {
        "objetivo": "propio", "seleccion": "actual", "operacion": "multiplicar",
        "cantidad": {"tipo": "fijo", "valor": 2}, "costo_extra": "normal",
    }, momento="ANTES_DE_ATACAR", duracion="siguiente_ataque")
    acciones = [multiplicador]
    if recarga:
        acciones.insert(0, accion("AFECTAR_MUNICION", {
            "arma": "activa", "atributo": "municion", "operacion": "fijar", "limite": "normal",
            "valor": {"tipo": "variable", "variable": "arma_activa.capacidad_efectiva", "factor": 1},
        }))
    preparacion = carta("preparacion", acciones).model_copy(update={"categoria": "utilidad"})
    rifle = carta("rifle", [tiros()], grupo_arma="rifle")
    pistola = carta("pistola", [tiros()], grupo_arma="pistola")
    cartas = {c.id: c for c in (preparacion, rifle, pistola)}
    solicitud = config(jugador={"cartas": list(cartas), "arma_id": None},
                       enemigo={"cartas": [], "arma_id": None}, interactiva=True)
    motor = Motor(solicitud, cartas, {id: arma(id) for id in ("rifle", "pistola")}, {})
    balas_antes = dict(motor.jugador.balas)
    motor.ejecutar_hasta_pausa(por_turno=True)

    def jugar(id):
        instancia = next(c.instancia for c in motor.cartas_validas(motor.jugador) if c.definicion.id == id)
        motor.ejecutar_hasta_pausa(JugadaMesa(jugador=instancia), por_turno=True)
        motor.ejecutar_hasta_pausa(por_turno=True)

    jugar("preparacion")
    assert not motor.jugador.arma_mostrada
    assert motor.jugador.balas == balas_antes
    jugar("rifle")
    assert motor.jugador.arma_mostrada and motor.jugador.arma.id == "rifle"
    assert motor.jugador.arma_previa is None
    assert motor.jugador.balas["rifle"] == 3
    jugar("pistola")
    assert motor.jugador.arma.id == "pistola"
    assert motor.jugador.arma_previa.id == "rifle"
    assert motor.jugador.balas == {"rifle": 3, "pistola": 4}


def mesa(*, bloques=(), vida=100):
    ataque = carta("ataque", [tiros()])
    buff = carta("buff", [accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "base", "seleccion": "actual", "operacion": "multiplicar",
        "valor": {"tipo": "fijo", "valor": 2},
    }, duracion="mano")]).model_copy(update={"categoria": "utilidad"})
    personalidad = NuevaPersonalidad.model_validate({
        "nombre": "Prueba", "estrategia": {"enfoque": "balanceado", "bloques": list(bloques),
            "pesos_basicos": {"buff": 100, "ataque": 0, "defensa": 0, "descuento_buff": 100}},
    })
    solicitud = config(jugador={"cartas": []}, enemigo={"cartas": [], "vida": vida}, interactiva=True)
    motor = Motor(solicitud, {"ataque": ataque, "buff": buff}, {"rifle": arma()}, {}, personalidad=personalidad)
    mano = [Instancia(definicion, f"{definicion.id}{n}") for n in (1, 2) for definicion in (ataque, buff)]
    motor.iniciar_mano([], mano)
    motor.ejecutar_hasta_pausa()
    return motor


def turno(motor):
    antes = set(c.instancia for c in motor.enemigo.descarte)
    motor.ejecutar_hasta_pausa(JugadaMesa(jugador=None))
    jugada, = [c for c in motor.enemigo.descarte if c.instancia not in antes]
    return tipo_basico(jugada)


def test_el_sorteo_penaliza_y_reinicia_con_la_categoria_que_se_jugo():
    motor = mesa()
    assert [turno(motor) for _ in range(3)] == ["buff", "ataque", "buff"]
    assert (motor.ultima_categoria_enemiga, motor.repeticiones_categoria_enemiga) == ("buff", 1)


def test_bloque_tiene_prioridad_sobre_el_sorteo():
    motor = mesa(bloques=["vida_critica"], vida=20)
    assert turno(motor) == "ataque"
    assert motor.ultima_categoria_enemiga == "ataque"
    revelacion = next(paso for paso in motor.pasos if paso["nodo"] == "revelar")
    assert revelacion["motivo_enemigo"] == "Con 20 % de vida o menos, priorizó atacar."


def test_buff_inicial_tiene_prioridad_sobre_la_preferencia_por_rifle():
    motor = mesa(bloques=["buff_inicial"])
    motor.enemigo.config.arma_preferida = "rifle"
    motor.enemigo.mano[0].definicion = motor.enemigo.mano[0].definicion.model_copy(update={"grupo_arma": "rifle"})
    assert turno(motor) == "buff"
    revelacion = next(paso for paso in motor.pasos if paso["nodo"] == "revelar")
    assert revelacion["motivo_enemigo"] == "En el primer turno, priorizó jugar una mejora."


@pytest.mark.parametrize(("cartas_jugador", "tiene_defensa", "esperada"), [
    (["ofensiva"], True, "defensa"),
    (["ofensiva"], False, None),
    (["ofensiva", "utilidad"], True, "ataque"),
    (["utilidad"], True, "ataque"),
])
def test_defensa_obligatoria_contra_un_ultimo_ataque(cartas_jugador, tiene_defensa, esperada):
    motor = mesa(bloques=["defender_ultimo_ataque", "vida_critica"], vida=20)
    motor.jugador.mano = [
        Instancia(carta(f"rival{i}").model_copy(update={"categoria": categoria}), f"rival{i}")
        for i, categoria in enumerate(cartas_jugador)
    ]
    if tiene_defensa:
        defensa = carta("defensa", [accion("AFECTAR_DANO", {
            "objetivo": "propio", "tipo": "recibido", "seleccion": "actual", "operacion": "multiplicar",
            "valor": {"tipo": "fijo", "valor": .5},
        })]).model_copy(update={"categoria": "defensiva"})
        motor.enemigo.mano.append(Instancia(defensa, "d1"))
    motor.ejecutar_hasta_pausa(JugadaMesa(jugador=None))
    assert [tipo_basico(c) for c in motor.enemigo.descarte] == ([esperada] if esperada else [])


@pytest.mark.parametrize("con_buff", [True, False])
def test_buff_inicial_de_segunda_mano_con_jugada_anticipada(con_buff):
    from app.features.shooter.sesiones import Decision, Sesion

    motor = mesa(bloques=["buff_inicial"])
    ataque = motor.enemigo.mano[0].definicion.model_copy(update={"grupo_arma": "rifle"})
    buff = motor.enemigo.mano[1].definicion
    for _ in range(4):
        turno(motor)
    motor.iniciar_mano([], [Instancia(ataque, "nuevo-ataque")] +
                       ([Instancia(buff, "nuevo-buff")] if con_buff else []))
    motor.ejecutar_hasta_pausa()
    sesion = Sesion((), motor)
    assert (motor.mano, motor.turno_en_mano, motor.turno) == (2, 1, 5)
    assert sesion.preparar_rival()["jugada"] == ("nuevo-buff" if con_buff else "nuevo-ataque")
    resultado = sesion.avanzar(Decision(version=0, jugada={"jugador": None}))
    revelacion = next(paso for paso in resultado["pasos"] if paso["nodo"] == "revelar")
    assert revelacion["mano"] == 2 and revelacion["turno_en_mano"] == 1
    motivo = "En el primer turno, priorizó jugar una mejora." if con_buff else "No tenía una mejora jugable"
    assert revelacion["motivo_enemigo"].startswith(motivo)
