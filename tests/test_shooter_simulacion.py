"""Resolución observable de una mano, sin persistencia ni servicios externos."""
from copy import deepcopy

import pytest
from pydantic import ValidationError

from app.features.shooter.armas import ArmaResultado
from app.features.shooter.schemas import CartaResultado, EfectoResultado
from app.features.shooter.simulacion import GRAFO, JugadaMesa, Motor, Simulacion, simular_mano

pytestmark = pytest.mark.unit


def accion(tipo, parametros, *, momento="AL_EJECUTAR_CARTA", duracion="instantanea", **extra):
    return {"accion_id": tipo, "parametros": parametros, "disparador": momento,
            "duracion": duracion, **extra}


def vida(cantidad, *, objetivo="rival", operacion="restar", **extra):
    return accion("AFECTAR_VIDA", {
        "objetivo": objetivo, "operacion": operacion,
        "valor": {"tipo": "fijo", "valor": float(cantidad)}, "mitigacion": "ignorada",
    }, **extra)


def tiros(cantidad=1, **extra):
    return accion("AFECTAR_DISPAROS", {
        "objetivo": "propio", "seleccion": "actual", "operacion": "sumar",
        "cantidad": {"tipo": "fijo", "valor": float(cantidad)}, "costo_extra": "normal",
    }, **extra)


def carta(id="ataque", acciones=None, **extra):
    return CartaResultado(id=id, nombre=id, categoria="ofensiva", version=1,
                          acciones=acciones or [vida(10)], **extra)


def arma(id="rifle", dano=10, capacidad=5):
    return ArmaResultado(id=id, nombre=id, dano_base=dano, balas_base=capacidad, version=1)


def config(jugador=None, enemigo=None, **extra):
    return Simulacion.model_validate({
        "semilla": 41,
        "jugador": {"cartas": ["ataque"], "arma_id": "rifle", **(jugador or {})},
        "enemigo": {"cartas": ["ataque"], "arma_id": "rifle", **(enemigo or {})},
        **extra,
    })


def ejecutar(solicitud=None, cartas=None, armas=None, efectos=None):
    return simular_mano(solicitud or config(), cartas or {"ataque": carta()},
                        armas or {"rifle": arma()}, efectos or {})


def nodos(resultado, turno=None):
    return [paso["nodo"] for paso in resultado["pasos"] if turno is None or paso["turno"] == turno]


def test_una_mano_aplica_dano_a_ambos_y_no_reparte_otra():
    resultado = ejecutar()
    assert resultado["resultado"] == "mano_finalizada"
    assert resultado["turnos"] == 1
    for lado in ("jugador", "enemigo"):
        assert resultado["inicial"][lado]["vida"] == 100
        assert resultado["final"][lado]["vida"] == 90
        assert resultado["final"][lado]["mano"] == []
        assert len(resultado["final"][lado]["descarte"]) == 1
    assert nodos(resultado).count("finalizar_mano") == 1
    assert "mano_finalizada" == nodos(resultado)[-1]


def test_buff_de_dano_de_mano_sigue_al_combatiente_si_cambia_de_arma():
    mejora = accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "final", "seleccion": "todas",
        "operacion": "multiplicar", "valor": {"tipo": "fijo", "valor": 1.2},
    }, duracion="mano")
    cambio = accion("CAMBIAR_ARMA", {
        "objetivo": "propio", "arma_destino": "especifica", "arma_id": "pistola",
        "alcance": "equipada",
    })
    cartas = {
        "buff": carta("buff", [mejora]),
        "cambio": carta("cambio", [cambio]),
        "disparo": carta("disparo", [tiros()]),
    }
    resultado = ejecutar(
        config(jugador={"cartas": ["buff", "disparo", "cambio", "disparo"]},
               enemigo={"cartas": ["disparo"]}),
        cartas, {"rifle": arma(), "pistola": arma("pistola", dano=30)},
    )

    cierres = [paso["estado"] for paso in resultado["pasos"] if paso["nodo"] == "limpiar"]
    assert cierres[1]["enemigo"]["vida"] == pytest.approx(88)
    assert cierres[2]["jugador"]["arma_id"] == "pistola"
    assert cierres[2]["jugador"]["arma_activa"]["dano_base"] == 30
    assert cierres[2]["jugador"]["municion_por_arma"] == {"rifle": 4, "pistola": 5}
    assert cierres[2]["jugador"]["modificadores"] == [{
        "nombre": "buff", "descripcion": "", "atributo": "final", "valor": 1.2, "operacion": "multiplicar",
        "duracion": "mano", "arma": None, "carta": None,
    }]
    assert resultado["final"]["enemigo"]["vida"] == pytest.approx(52)
    assert resultado["final"]["jugador"]["vida"] == 90
    assert resultado["final"]["jugador"]["municion_por_arma"] == {"rifle": 4, "pistola": 4}
    assert resultado["final"]["jugador"]["modificadores"] == []


def test_equipamiento_automatico_usa_el_cargador_de_cada_arma_y_conserva_vida():
    cartas = {tipo: carta(tipo, [tiros()], grupo_arma=tipo) for tipo in ("pistola", "escopeta", "rifle")}
    armas = {"rifle": arma(), "pistola": arma("Pistola", dano=30, capacidad=6),
             "escopeta": arma("Escopeta", dano=100, capacidad=3)}
    resultado = ejecutar(config(
        jugador={"cartas": ["pistola", "escopeta", "rifle", "pistola"], "municion": 2, "vida": 63},
        enemigo={"cartas": [], "vida_maxima": 300}, cambio_arma_automatico=True,
    ), cartas, armas)
    assert resultado["final"]["enemigo"]["vida"] == 130
    assert resultado["final"]["jugador"]["vida"] == 63
    assert resultado["final"]["jugador"]["arma_nombre"] == "Pistola"
    assert resultado["final"]["jugador"]["municion_por_arma"] == {"rifle": 1, "Pistola": 4, "Escopeta": 2}
    assert resultado["final"]["jugador"]["descarte"][0]["grupo_arma"] == "pistola"


def test_modo_manual_permite_turno_del_rival_si_solo_quedan_cartas_rojas():
    cartas = {"pistola": carta("pistola", [tiros()], grupo_arma="pistola"), "ataque": carta()}
    solicitud = config(jugador={"cartas": ["pistola"]}, enemigo={"cartas": ["ataque"]}, interactiva=True)
    inicial = ejecutar(solicitud, cartas)
    assert inicial["disponibles"]["jugador"] == []
    assert inicial["final"]["jugador"]["mano"][0]["grupo_arma"] == "pistola"
    resultado = ejecutar(config(jugador={"cartas": ["pistola"]}, enemigo={"cartas": ["ataque"]}, interactiva=True,
                               jugadas=[{"jugador": None}]), cartas)
    assert resultado["resultado"] == "mano_finalizada"
    assert resultado["final"]["jugador"]["vida"] == 90
    assert resultado["final"]["enemigo"]["vida"] == 100


def test_dano_simultaneo_se_consolida_despues_de_ambos_ejecutores():
    resultado = ejecutar(config(jugador={"vida": 10}, enemigo={"vida": 10}))
    assert resultado["resultado"] == "empate"
    assert resultado["final"]["jugador"]["vida"] == 0
    assert resultado["final"]["enemigo"]["vida"] == 0
    pasos = resultado["pasos"]
    consolidar = next(i for i, paso in enumerate(pasos) if paso["nodo"] == "consolidar")
    registros = [(i, paso["actor"]) for i, paso in enumerate(pasos) if paso["nodo"] == "registrar"]
    assert [actor for _, actor in registros] == ["jugador", "enemigo"]
    assert all(i < consolidar for i, _ in registros)
    assert any(paso["estado"]["jugador"]["dano_pendiente"] > 0
               and paso["estado"]["enemigo"]["dano_pendiente"] > 0
               and paso["estado"]["jugador"]["vida"] == 10
               and paso["estado"]["enemigo"]["vida"] == 10 for paso in pasos[:consolidar])


def test_orden_del_grafo_respeta_cierre_y_eventos_del_turno():
    recorrido = nodos(ejecutar())
    esperados = ["hay_curaciones", "eventos_curacion", "defensas", "consolidar",
                 "recibir_dano", "descartar", "agotar", "finalizar_turno", "limpiar"]
    assert [recorrido.index(nodo) for nodo in esperados] == sorted(recorrido.index(nodo) for nodo in esperados)
    assert recorrido.index("limpiar") < recorrido.index("finalizar_mano")


def test_curaciones_se_resuelven_antes_del_dano_sin_duplicarse():
    cartas = {"cura": carta("cura", [vida(20, objetivo="propio", operacion="sumar")]),
              "ataque": carta()}
    resultado = ejecutar(config(jugador={"cartas": ["cura"], "vida": 50}), cartas)
    assert resultado["final"]["jugador"]["vida"] == 60
    assert resultado["final"]["enemigo"]["vida"] == 100
    pasos = resultado["pasos"]
    cura = next(paso for paso in pasos if paso["nodo"] == "curar_jugador")
    assert cura["estado"]["jugador"]["vida"] == 70


def test_manos_desiguales_siguen_hasta_agotar_ambas():
    resultado = ejecutar(config(jugador={"cartas": ["ataque", "ataque", "ataque"]}))
    assert resultado["turnos"] == 3
    assert resultado["final"]["enemigo"]["vida"] == 70
    assert resultado["final"]["jugador"]["vida"] == 90
    assert len(resultado["final"]["jugador"]["descarte"]) == 3
    assert len(resultado["final"]["enemigo"]["descarte"]) == 1
    instancias = [c["instancia"] for c in resultado["final"]["jugador"]["descarte"]]
    assert len(set(instancias)) == 3
    eventos_agotar = [evento for paso in resultado["pasos"] for evento in paso["eventos"]
                      if evento == "AL_AGOTAR_MANO"]
    assert len(eventos_agotar) == 2


def test_pase_conserva_carta_y_no_bloquea_una_mano_desigual():
    resultado = ejecutar(config(decisiones=[None, "ataque"]))
    assert resultado["turnos"] == 2
    assert resultado["resultado"] == "mano_finalizada"
    assert resultado["final"]["jugador"]["vida"] == 90
    assert resultado["final"]["enemigo"]["vida"] == 90


def test_semilla_reproduce_la_traza_y_el_rival_no_elije_cartas_invalidas():
    requisito = {"variable": "propio.vida_actual", "comparador": "mayor", "valor": 200.0}
    cartas = {"ataque": carta(), "alternativa": carta("alternativa", [vida(3)]),
              "bloqueada": carta("bloqueada", requisitos=[requisito])}
    solicitud = config(jugador={"cartas": ["ataque"] * 3},
                       enemigo={"cartas": ["ataque", "alternativa", "bloqueada"]})
    primero = ejecutar(solicitud, cartas)
    segundo = ejecutar(solicitud, cartas)
    assert primero == segundo
    assert all(c["id"] != "bloqueada" for c in primero["final"]["enemigo"]["descarte"])
    assert any(c["id"] == "bloqueada" for c in primero["final"]["enemigo"]["mano"])


def test_sin_jugadas_validas_finaliza_sin_bucle():
    requisito = {"variable": "propio.vida_actual", "comparador": "mayor", "valor": 200.0}
    resultado = ejecutar(cartas={"ataque": carta(requisitos=[requisito])})
    assert resultado["resultado"] == "sin_jugadas"
    assert resultado["turnos"] <= 1
    assert resultado["final"]["jugador"]["vida"] == 100


def test_disparos_consumen_municion_y_respetan_la_cantidad_disponible():
    resultado = ejecutar(config(jugador={"municion": 2}, enemigo={"cartas": []}),
                         {"ataque": carta(acciones=[tiros(4)])})
    assert resultado["final"]["jugador"]["municion"] == 0
    assert resultado["final"]["enemigo"]["vida"] == 80
    assert "disparos" in nodos(resultado)


def test_sin_municion_no_hay_dano_por_disparos():
    resultado = ejecutar(config(jugador={"municion": 0}, enemigo={"cartas": []}),
                         {"ataque": carta(acciones=[tiros(1)])})
    assert resultado["final"]["enemigo"]["vida"] == 100
    assert resultado["final"]["jugador"]["municion"] == 0


def test_precision_cero_consume_municion_pero_no_dana():
    resultado = ejecutar(config(jugador={"precision": 0}, enemigo={"cartas": []}),
                         {"ataque": carta(acciones=[tiros(2)])})
    assert resultado["final"]["enemigo"]["vida"] == 100
    assert resultado["final"]["jugador"]["municion"] == 3


def test_defensa_enemiga_se_prepara_antes_del_ataque_del_jugador():
    defensa = accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "recibido", "seleccion": "actual", "operacion": "restar",
        "valor": {"tipo": "fijo", "valor": 6.0},
    }, duracion="turno")
    cartas = {"ataque": carta(acciones=[tiros(1)]), "defensa": carta("defensa", [defensa])}
    resultado = ejecutar(config(enemigo={"cartas": ["defensa"]}), cartas)
    assert resultado["final"]["enemigo"]["vida"] == 96


def test_simulacion_no_muta_definiciones_ni_solicitud():
    cartas, armas, solicitud = {"ataque": carta()}, {"rifle": arma()}, config()
    anteriores = deepcopy((cartas, armas, solicitud))
    resultado = ejecutar(solicitud, cartas, armas)
    assert (cartas, armas, solicitud) == anteriores
    resultado["inicial"]["jugador"]["vida"] = 1
    assert resultado["final"]["jugador"]["vida"] == 90
    assert resultado["pasos"][-1]["estado"]["jugador"]["vida"] == 90


@pytest.mark.parametrize("cambio", [
    {"jugador": {"cartas": ["desconocida"]}},
    {"jugador": {"arma_id": "desconocida"}},
    {"jugador": {"pasivas": ["desconocida"]}},
])
def test_referencias_desconocidas_no_se_ignoran(cambio):
    with pytest.raises(ValueError):
        ejecutar(config(**cambio))


@pytest.mark.parametrize("campo,valor", [("vida", -1), ("vida_maxima", 0), ("municion", -1),
                                          ("precision", 1.1), ("resistencia", -0.1)])
def test_configuracion_invalida_se_rechaza(campo, valor):
    with pytest.raises((ValidationError, ValueError)):
        ejecutar(config(jugador={campo: valor}))


def test_grafo_tiene_destinos_validos_y_recorre_unicamente_nodos_declarados():
    ids = {nodo["id"] for nodo in GRAFO["nodos"]}
    assert GRAFO["inicio"] in ids
    assert len(ids) == len(GRAFO["nodos"])
    for arista in GRAFO["aristas"]:
        assert arista["desde"] in ids and arista["hasta"] in ids
    resultado = ejecutar()
    assert set(nodos(resultado)) <= ids
    aristas = {(arista["desde"], arista["hasta"]) for arista in GRAFO["aristas"]}
    recorrido = nodos(resultado)
    assert all((desde, hasta) in aristas for desde, hasta in zip(recorrido, recorrido[1:]))


def test_pasiva_recurrente_respeta_los_momentos_de_inicio_de_turno():
    pasiva = EfectoResultado(id="regenerar", nombre="Regenerar", version=1, tipo="pasiva",
                            acciones=[vida(5, objetivo="propio", operacion="sumar",
                                           momento="AL_INICIAR_TURNO", duracion="mano", recurrente=True)])
    solicitud = config(jugador={"cartas": ["ataque", "ataque"], "vida": 50, "pasivas": ["regenerar"]},
                       enemigo={"cartas": []})
    resultado = ejecutar(solicitud, efectos={"regenerar": pasiva})
    assert resultado["turnos"] == 2
    assert resultado["final"]["jugador"]["vida"] == 60


def test_mano_vacia_no_inicia_otro_reparto():
    resultado = ejecutar(config(jugador={"cartas": []}, enemigo={"cartas": []}))
    assert resultado["resultado"] == "mano_finalizada"
    assert resultado["turnos"] == 0
    assert resultado["final"]["jugador"]["mano"] == []
    assert resultado["final"]["enemigo"]["mano"] == []


def test_repeticion_recursiva_se_interrumpe_con_error_explicito():
    repetir = accion("ALTERAR_CARTA", {
        "objetivo": "propio", "operacion": "repetir", "seleccion": "actual",
        "cantidad": {"tipo": "fijo", "valor": 1.0}, "conservar_modificadores": True,
    })
    with pytest.raises(ValueError):
        ejecutar(config(enemigo={"cartas": []}), {"ataque": carta(acciones=[repetir])})


def test_el_rival_cambia_su_orden_entre_distintas_semillas():
    cartas = {"ataque": carta(), "suave": carta("suave", [vida(1)]),
              "medio": carta("medio", [vida(2)])}
    ordenes = set()
    for semilla in range(12):
        resultado = ejecutar(config(jugador={"cartas": ["ataque"] * 3},
                                    enemigo={"cartas": ["ataque", "suave", "medio"]},
                                    semilla=semilla), cartas)
        ordenes.add(tuple(c["id"] for c in resultado["final"]["enemigo"]["descarte"]))
    assert len(ordenes) > 1


def test_estado_referenciado_inexistente_no_se_omite_silenciosamente():
    aplicar = accion("APLICAR_ESTADO", {
        "objetivo": "propio", "portador": "combatiente", "estado_id": "no-existe",
        "operacion": "aplicar", "acumulacion": "sumar",
    })
    with pytest.raises(ValueError):
        ejecutar(config(enemigo={"cartas": []}), {"ataque": carta(acciones=[aplicar])})


def test_defensa_de_proximo_uso_se_consume_con_el_primer_disparo():
    defensa = accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "recibido", "seleccion": "actual", "operacion": "restar",
        "valor": {"tipo": "fijo", "valor": 6.0},
    }, momento="ANTES_DE_RECIBIR_DAÑO", duracion="proximo_uso")
    cartas = {"ataque": carta(acciones=[tiros(2)]), "defensa": carta("defensa", [defensa])}
    resultado = ejecutar(config(enemigo={"cartas": ["defensa"]}), cartas)
    assert resultado["final"]["enemigo"]["vida"] == 86


def test_recurrente_directa_se_rechaza_en_vez_de_ejecutarse_una_sola_vez():
    with pytest.raises(ValueError, match="recurrentes"):
        ejecutar(config(enemigo={"cartas": []}),
                 {"ataque": carta(acciones=[vida(10, recurrente=True)])})


def test_modificador_condicional_tras_disparo_se_rechaza_sin_perder_la_rafaga():
    condicion = {"variable": "propio.vida_actual", "comparador": "mayor", "valor": 200.0}
    with pytest.raises(ValueError, match="condicional"):
        ejecutar(config(enemigo={"cartas": []}),
                 {"ataque": carta(acciones=[tiros(), tiros(condicion=condicion)])})


def test_motor_continua_entre_manos_sin_reiniciar_el_combate():
    mejora = accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "final", "seleccion": "todas",
        "operacion": "multiplicar", "valor": {"tipo": "fijo", "valor": 2.0},
    }, duracion="combate")
    cambio = accion("CAMBIAR_ARMA", {
        "objetivo": "propio", "arma_destino": "especifica", "arma_id": "pistola",
        "alcance": "equipada",
    })
    pasiva = EfectoResultado(id="regenerar", nombre="Regenerar", version=1, tipo="pasiva",
                            acciones=[vida(5, objetivo="propio", operacion="sumar",
                                           momento="AL_INICIAR_MANO", duracion="combate", recurrente=True)])
    solicitud = config(jugador={"cartas": [], "vida": 50, "pasivas": ["regenerar"]},
                       enemigo={"cartas": []}, interactiva=True)
    motor = Motor(solicitud, {"mejora": carta("mejora", [mejora, cambio]), "tiro": carta("tiro", [tiros()])},
                  {"rifle": arma(), "pistola": arma("pistola", dano=20)}, {"regenerar": pasiva})
    mejora = motor.crear("mejora")
    tiro = motor.crear("tiro")
    motor.iniciar_mano([mejora, tiro], [])
    assert motor.ejecutar_hasta_pausa(por_turno=True) == "esperando_jugadas"

    with pytest.raises(ValueError, match="la carta elegida"):
        motor.ejecutar_hasta_pausa(JugadaMesa(jugador="inexistente"), por_turno=True)
    assert motor.ejecutar_hasta_pausa(JugadaMesa(jugador=mejora.instancia), por_turno=True) == "turno_resuelto"
    assert motor.turno == 1
    assert motor.ejecutar_hasta_pausa(por_turno=True) == "esperando_jugadas"
    assert motor.turno == 2
    assert motor.ejecutar_hasta_pausa(JugadaMesa(jugador=tiro.instancia), por_turno=True) == "mano_finalizada"
    assert motor.enemigo.vida == 60
    assert motor.jugador.vida == 55
    assert motor.jugador.municion == 4
    azar = motor.azar.getstate()

    tiro = motor.crear("tiro")
    motor.iniciar_mano([tiro], [])
    assert (motor.mano, motor.turno, motor.turno_en_mano) == (2, 2, 0)
    assert motor.azar.getstate() == azar
    assert motor.ejecutar_hasta_pausa(por_turno=True) == "esperando_jugadas"
    assert (motor.turno, motor.turno_en_mano) == (3, 1)
    assert motor.ejecutar_hasta_pausa(JugadaMesa(jugador=tiro.instancia), por_turno=True) == "mano_finalizada"
    assert motor.enemigo.vida == 20
    assert motor.jugador.vida == 60
    assert motor.jugador.arma.id == "pistola"
    assert motor.jugador.municion == 3
    assert len(solicitud.jugadas) == 0


@pytest.mark.parametrize(("vida_enemigo", "resultado"), [(100, "mano_finalizada"), (10, "victoria")])
def test_motor_cierra_mano_bloqueada_y_evalua_el_efecto_de_cierre(vida_enemigo, resultado):
    requisito = {"variable": "propio.vida_actual", "comparador": "mayor", "valor": 200.0}
    pasiva = EfectoResultado(id="cierre", nombre="Cierre", version=1, tipo="pasiva",
                            acciones=[vida(10, momento="AL_FINALIZAR_MANO")])
    solicitud = config(jugador={"pasivas": ["cierre"]}, enemigo={"vida": vida_enemigo}, interactiva=True)
    cartas = {"ataque": carta(requisitos=[requisito]), "valida": carta("valida")}
    motor = Motor(solicitud, cartas, {"rifle": arma()}, {"cierre": pasiva})

    assert motor.ejecutar_hasta_pausa() == "esperando_jugadas"
    assert motor.cerrar_mano_bloqueada() == resultado
    assert motor.enemigo.vida == vida_enemigo - 10
    assert not motor.jugadas
    for lado in motor.lados:
        assert not lado.mano
        assert len(lado.descarte) == 1
    assert sum("AL_FINALIZAR_MANO" in paso["eventos"] for paso in motor.pasos) == 1
    with pytest.raises(ValueError, match="mano bloqueada"):
        motor.cerrar_mano_bloqueada()
    if resultado == "mano_finalizada":
        motor.iniciar_mano([], [motor.crear("valida")])
        assert motor.ejecutar_hasta_pausa() == "esperando_jugadas"
        assert motor.turno == 2
        assert motor.ejecutar_hasta_pausa(JugadaMesa(jugador=None)) == "mano_finalizada"
        assert set(motor.jugadas) == {2}
