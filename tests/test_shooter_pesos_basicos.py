"""Pesos por tipo básico y descuento por racha."""

from random import Random
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.features.shooter.personalidades import (
    EstrategiaPersonalidad,
    NuevaPersonalidad,
    PesosBasicos,
    elegir_con_personalidad,
    sortear_basica,
    tipo_basico,
)


def carta(categoria, *, buff=False):
    acciones = [SimpleNamespace(duracion="mano", accion_id="AFECTAR_DANO", parametros={})] if buff else []
    return SimpleNamespace(definicion=SimpleNamespace(categoria=categoria, acciones=acciones))


class SorteoConPesos:
    def __init__(self, tipos, pesos):
        self.tipos = tipos
        self.pesos = pesos

    def choices(self, tipos, *, weights, k):
        assert tipos == self.tipos
        assert weights == self.pesos
        assert k == 1
        return [tipos[weights.index(max(weights))]]

    def choice(self, cartas):
        return cartas[0]


@pytest.mark.parametrize("cambio", [
    {"buff": 69},
    {"buff": 70.0},
    {"descuento_buff": True},
    {"descuento_ataque": -1},
    {"descuento_defensa": 101},
])
def test_pesos_basicos_rechazan_valores_invalidos(cambio):
    with pytest.raises(ValidationError):
        PesosBasicos(**cambio)


@pytest.mark.parametrize(("ultima", "repeticiones", "pesos"), [
    (None, 0, [70, 20, 10]),
    ("buff", 1, [50, 30, 20]),
    ("buff", 2, [30, 40, 30]),
    ("buff", 4, [0, 55, 45]),
    ("ataque", 1, [75, 10, 15]),
    ("defensa", 1, [75, 25, 0]),
    (None, 4, [70, 20, 10]),
])
def test_racha_recibida_penaliza_solo_el_ultimo_tipo(ultima, repeticiones, pesos):
    tipos = ["buff", "ataque", "defensa"]
    validas = [carta("utilidad", buff=True), carta("ofensiva"), carta("defensiva")]
    elegida = sortear_basica(EstrategiaPersonalidad(), validas, SorteoConPesos(tipos, pesos),
                            ultima=ultima, repeticiones=repeticiones)
    assert tipo_basico(elegida) == tipos[pesos.index(max(pesos))]


def test_redistribuye_solo_entre_tipos_jugables_y_omite_utilidades_sin_buff():
    buff, ataque, utilidad = carta("utilidad", buff=True), carta("ofensiva"), carta("utilidad")
    estrategia = EstrategiaPersonalidad(pesos_basicos=PesosBasicos(
        buff=80, ataque=10, defensa=10, descuento_buff=25,
    ))
    azar = SorteoConPesos(["buff", "ataque"], [30, 60])
    assert sortear_basica(estrategia, [buff, ataque, utilidad], azar, ultima="buff", repeticiones=2) is ataque
    assert sortear_basica(estrategia, [buff, utilidad], Random(1), ultima="buff", repeticiones=4) is buff
    assert sortear_basica(estrategia, [utilidad], Random(1), ultima=None, repeticiones=0) is None


def test_el_descuento_persiste_hasta_jugar_otro_tipo_aunque_el_anterior_se_agote():
    ataque, defensa = carta("ofensiva"), carta("defensiva")
    azar = SorteoConPesos(["ataque", "defensa"], [30, 20])
    assert sortear_basica(EstrategiaPersonalidad(), [ataque, defensa], azar,
                         ultima="buff", repeticiones=1) is ataque


def test_categorias_presentes_con_peso_cero_tienen_respaldo():
    estrategia = EstrategiaPersonalidad(pesos_basicos=PesosBasicos(buff=100, ataque=0, defensa=0))
    ataque, defensa = carta("ofensiva"), carta("defensiva")
    assert sortear_basica(estrategia, [ataque, defensa], Random(1), ultima=None, repeticiones=0) is ataque


def test_sorteo_basico_es_propuesta_del_grafo_y_respalda_utilidades():
    personalidad = NuevaPersonalidad.model_validate({
        "nombre": "Con enfoque",
        "estrategia": {"enfoque": "balanceado"},
        "sortear_al_inicio": True,
        "reglas": [{
            "requiere_categorias": ["utilidad"],
            "categoria_propuesta": "ofensiva",
            "elegir": {"tipo": "categoria", "valor": "utilidad"},
        }],
    })
    ataque, buff, utilidad = carta("ofensiva"), carta("utilidad", buff=True), carta("utilidad")
    azar = SorteoConPesos(["buff", "ataque"], [30, 60])
    assert elegir_con_personalidad(personalidad, [ataque, buff], azar, ultima="buff", repeticiones=2) is buff
    assert elegir_con_personalidad(personalidad, [utilidad], Random(1)) is utilidad
