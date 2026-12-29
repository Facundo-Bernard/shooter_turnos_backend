"""Contrato y selección de personalidades sin servicios externos."""

from copy import deepcopy
from random import Random
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError

from app.core.database import get_database
from app.core.dependencies import get_current_admin
from app.features.shooter.personalidades import (
    COLECCION_PERSONALIDADES,
    PERSONALIDAD_EJEMPLO,
    EdicionPersonalidad,
    NuevaPersonalidad,
    crear_personalidad,
    editar_personalidad,
    elegir_con_personalidad,
    obtener_personalidad,
    router,
)


def carta(id, categoria):
    return SimpleNamespace(definicion=SimpleNamespace(id=id, categoria=categoria))


def test_reglas_ordenadas_y_fallback_sin_consumir_azar():
    ofensiva = carta("ataque", "ofensiva")
    defensiva = carta("defensa", "defensiva")
    combo = carta("shooter_pdf_v1_principal_combo", "utilidad")
    azar = Random(45)
    estado = azar.getstate()
    legado = PERSONALIDAD_EJEMPLO.model_copy(update={"sortear_al_inicio": False})
    assert elegir_con_personalidad(legado, [ofensiva, defensiva, combo], azar) is combo
    assert elegir_con_personalidad(legado, [defensiva, ofensiva], azar) is ofensiva
    assert azar.getstate() == estado
    assert elegir_con_personalidad(PERSONALIDAD_EJEMPLO, [], azar) is None


def test_ejemplo_sortea_antes_de_decidir_y_puede_reemplazar_la_propuesta():
    defensiva = carta("defensa", "defensiva")
    utilidad = carta("recarga", "utilidad")

    class SorteoDefensivo:
        def choices(self, validas, *, weights, k):
            assert k == 1
            return [defensiva]

    personalidad = PERSONALIDAD_EJEMPLO
    assert elegir_con_personalidad(personalidad, [defensiva, utilidad], SorteoDefensivo()) is utilidad
    assert elegir_con_personalidad(personalidad, [defensiva], SorteoDefensivo()) is defensiva
    assert elegir_con_personalidad(personalidad, [], SorteoDefensivo()) is None


def test_sorteo_pesos_aditivos_y_semilla():
    personalidad = NuevaPersonalidad.model_validate({
        "nombre": "Prueba",
        "pesos": [
            {"selector": {"tipo": "categoria", "valor": "ofensiva"}, "peso": 4},
            {"selector": {"tipo": "carta", "valor": "a"}, "peso": 2},
        ],
    })
    cartas = [carta("a", "ofensiva"), carta("b", "defensiva")]
    referencia = Random(4)
    azar = Random(4)
    esperadas = [referencia.choices(cartas, weights=[7, 1], k=1)[0] for _ in range(20)]
    assert [elegir_con_personalidad(personalidad, cartas, azar) for _ in range(20)] == esperadas


@pytest.mark.parametrize("peso", [-1, 101, float("nan"), float("inf")])
def test_rechaza_pesos_invalidos(peso):
    with pytest.raises(ValidationError):
        NuevaPersonalidad.model_validate({
            "nombre": "Prueba",
            "pesos": [{"selector": {"tipo": "categoria", "valor": "ofensiva"}, "peso": peso}],
        })


def test_rechaza_categoria_inexistente():
    with pytest.raises(ValidationError):
        NuevaPersonalidad.model_validate({
            "nombre": "Prueba",
            "reglas": [{"requiere_categorias": ["ofensiva"],
                        "elegir": {"tipo": "categoria", "valor": "otra"}}],
        })


class ColeccionMemoria:
    def __init__(self):
        self.documentos = {}

    def find(self):
        return CursorMemoria(list(self.documentos.values()))

    async def find_one(self, filtro, proyeccion=None):
        doc = self.documentos.get(filtro["_id"])
        return deepcopy(doc) if doc else None

    async def insert_one(self, doc):
        if doc["_id"] in self.documentos:
            raise DuplicateKeyError("duplicado")
        self.documentos[doc["_id"]] = deepcopy(doc)

    async def find_one_and_update(self, filtro, cambio, **kwargs):
        doc = self.documentos.get(filtro["_id"])
        if doc is None or doc["version"] != filtro["version"]:
            return None
        doc.update(cambio["$set"])
        doc["version"] += cambio["$inc"]["version"]
        return deepcopy(doc)


class CursorMemoria:
    def __init__(self, documentos):
        self.documentos = documentos

    def sort(self, claves):
        return self

    async def __aiter__(self):
        for documento in self.documentos:
            yield deepcopy(documento)


@pytest.mark.asyncio
async def test_ejemplo_virtual_edicion_y_conflicto():
    coleccion = ColeccionMemoria()
    db = {COLECCION_PERSONALIDADES: coleccion}
    ejemplo = await obtener_personalidad(db, "ejemplo")
    assert ejemplo.version == 1
    assert not coleccion.documentos
    edicion = EdicionPersonalidad(nombre="Editada", version=1)
    guardada = await editar_personalidad("ejemplo", edicion, coleccion)
    assert guardada.version == 2
    assert (await obtener_personalidad(db, "ejemplo")).nombre == "Editada"
    with pytest.raises(HTTPException) as error:
        await editar_personalidad("ejemplo", edicion, coleccion)
    assert error.value.status_code == 409
    assert (await obtener_personalidad(db, "ejemplo")).version == 2


@pytest.mark.asyncio
async def test_crear_editar_y_no_encontrado():
    coleccion = ColeccionMemoria()
    creada = await crear_personalidad(NuevaPersonalidad(nombre="Nueva"), coleccion)
    assert creada.version == 1
    editada = await editar_personalidad(creada.id, EdicionPersonalidad(nombre="Cambio", version=1), coleccion)
    assert editada.version == 2
    with pytest.raises(HTTPException) as error:
        await editar_personalidad("inexistente", EdicionPersonalidad(nombre="Cambio", version=1), coleccion)
    assert error.value.status_code == 404


def test_api_personalidades():
    app = FastAPI()
    app.include_router(router)
    coleccion = ColeccionMemoria()
    app.dependency_overrides[get_database] = lambda: {COLECCION_PERSONALIDADES: coleccion}
    app.dependency_overrides[get_current_admin] = lambda: True
    cliente = TestClient(app)
    ruta = "/api/admin/shooter/personalidades"
    assert cliente.get(ruta).json()[0]["id"] == "ejemplo"
    assert cliente.get(f"{ruta}/ausente").status_code == 404
    assert cliente.post(ruta, json={"nombre": ""}).status_code == 422
    creada = cliente.post(ruta, json={"nombre": "Nueva"})
    assert creada.status_code == 201
    assert creada.json()["version"] == 1
    assert cliente.put(f"{ruta}/ejemplo", json={"nombre": "Modificada", "version": 1}).json()["version"] == 2
    assert cliente.put(f"{ruta}/ejemplo", json={"nombre": "Vieja", "version": 1}).status_code == 409


def ficha_estrategia(id, categoria, grupo=None, *, buff=False):
    acciones = [SimpleNamespace(duracion="mano", accion_id="AFECTAR_DANO", parametros={})] if buff else []
    return SimpleNamespace(definicion=SimpleNamespace(
        id=id, categoria=categoria, grupo_arma=grupo, acciones=acciones,
    ))


def test_arma_mano_balanceada_sin_reemplazo_y_favorece_escopeta():
    from collections import Counter
    from app.features.shooter.personalidades import PERSONALIDAD_ESCOPETA, armar_mano

    oferta = [ficha_estrategia("p", "ofensiva", "pistola"), ficha_estrategia("s", "ofensiva", "escopeta")]
    oferta += [ficha_estrategia(str(i), categoria)
               for i, categoria in enumerate(["defensiva"] * 3 + ["utilidad"] * 3)]
    estrategia = PERSONALIDAD_ESCOPETA.estrategia
    muestras = [armar_mano(estrategia, oferta, 5, Random(semilla)) for semilla in range(60)]
    for mano in muestras:
        assert len(set(c.definicion.id for c in mano)) == 5
        assert sorted(Counter(c.definicion.categoria for c in mano).values()) == [1, 2, 2]
    assert sum(m.index(oferta[1]) < m.index(oferta[0]) for m in muestras if all(c in m for c in oferta[:2])) > 15


def test_escopeta_buff_al_inicio_y_ataque_despues_de_la_penultima_carta():
    from app.features.shooter.personalidades import PERSONALIDAD_ESCOPETA

    ataque = ficha_estrategia("escopeta", "ofensiva", "escopeta")
    defensa = ficha_estrategia("cubrir", "defensiva")
    buff = ficha_estrategia("combo", "utilidad", buff=True)
    from app.features.shooter.personalidades import aplicar_bloques

    def candidatas(validas, mano, turno=2):
        return aplicar_bloques(PERSONALIDAD_ESCOPETA.estrategia, validas,
                               mano=mano, turno=turno, vida=1, buffs_rival=0)

    assert candidatas([ataque, defensa, buff], [ataque, defensa, buff], turno=1) == [buff]
    assert candidatas([ataque, buff], [ataque, buff]) == [buff]
    assert candidatas([ataque, defensa], [ataque, defensa]) == [ataque, defensa]


@pytest.mark.parametrize(("enfoque", "cuotas"), [
    ("defensivo", {"ataque": 1, "buff": 2, "escudo": 3}),
    ("ofensivo", {"ataque": 3, "buff": 3}),
])
def test_enfoques_con_cuota(enfoque, cuotas):
    from collections import Counter

    from app.features.shooter.personalidades import EstrategiaPersonalidad, manos_por_enfoque, tipo_de_carta

    oferta = [ficha_estrategia(f"{tipo}-{i}", tipo, buff=tipo == "utilidad")
              for tipo in ("ofensiva", "defensiva", "utilidad") for i in range(3)]
    manos = manos_por_enfoque(EstrategiaPersonalidad(enfoque=enfoque), oferta, 6)
    assert manos and all(Counter(map(tipo_de_carta, mano)) == cuotas for mano in manos)


def test_bloques_de_vida_y_buffs_del_rival():
    from app.features.shooter.personalidades import EstrategiaPersonalidad, aplicar_bloques

    ataque = ficha_estrategia("ataque", "ofensiva")
    defensa = ficha_estrategia("escudo", "defensiva")
    buff = ficha_estrategia("buff", "utilidad", buff=True)
    mano = [ataque, defensa, buff]
    estrategia = EstrategiaPersonalidad(enfoque="balanceado",
        bloques=["vida_baja", "vida_critica", "rival_con_buffs"])
    assert aplicar_bloques(estrategia, mano, turno=2, mano=mano, vida=.2, buffs_rival=3) == [ataque]
    assert aplicar_bloques(estrategia, mano, turno=2, mano=mano, vida=.49, buffs_rival=0) == [defensa]
    assert aplicar_bloques(estrategia, mano, turno=2, mano=mano, vida=.5, buffs_rival=3) == [defensa]
    assert aplicar_bloques(estrategia, mano, turno=2, mano=mano, vida=.5, buffs_rival=2) == mano


def test_backtracking_prueba_buff_antes_del_ataque_con_el_grafo():
    from app.features.shooter.plan_enemigo import proyectar_mano
    from app.features.shooter.simulacion import Instancia, Motor
    from test_shooter_simulacion import accion, arma, carta, config, tiros

    ataque = Instancia(carta("ataque", [tiros()]), "a")
    buff = Instancia(carta("buff", [accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "base", "seleccion": "actual", "operacion": "multiplicar",
        "valor": {"tipo": "fijo", "valor": 2},
    }, duracion="mano")]).model_copy(update={"categoria": "utilidad"}), "b")
    motor = Motor(config(jugador={"cartas": []}, enemigo={"cartas": []}, interactiva=True),
                  {}, {"rifle": arma()}, {})
    defensa = Instancia(carta("defensa", [accion("AFECTAR_DANO", {
        "objetivo": "propio", "tipo": "recibido", "seleccion": "actual", "operacion": "multiplicar",
        "valor": {"tipo": "fijo", "valor": 0.5},
    })]).model_copy(update={"categoria": "defensiva"}), "d")
    assert proyectar_mano(motor, [(ataque, defensa), (ataque, buff)]) == [ataque, buff]
    assert not motor.enemigo.mano and motor.jugador.vida == 100


def test_mano_preparada_usa_pesos_sin_ejecutar_backtracking(monkeypatch):
    from app.features.shooter import plan_enemigo
    monkeypatch.setattr(plan_enemigo, "proyectar_mano", lambda *_: pytest.fail("La mano ya está repartida"))
    from app.features.shooter.personalidades import EstrategiaPersonalidad
    from app.features.shooter.simulacion import simular_mano
    from test_shooter_simulacion import arma, carta, config, tiros

    ataque = carta("ataque", [tiros()])
    personalidad = NuevaPersonalidad(nombre="Planificador",
        estrategia=EstrategiaPersonalidad(enfoque="balanceado", mejor_estrategia=True))
    resultado = simular_mano(config(jugador={"cartas": []}), {"ataque": ataque}, {"rifle": arma()}, {},
                               personalidad=personalidad)
    revelacion = next(paso for paso in resultado["pasos"] if paso["nodo"] == "revelar")
    assert "sorteo por pesos" in revelacion["motivo_enemigo"]


def test_backtracking_poda_copias_contiguas(monkeypatch):
    from app.features.shooter.plan_enemigo import proyectar_mano
    from app.features.shooter.simulacion import Instancia, Motor
    from test_shooter_simulacion import arma, carta, config, tiros

    ataque = carta("ataque", [tiros()])
    mano = tuple(Instancia(ataque, str(i)) for i in range(3))
    motor = Motor(config(jugador={"cartas": []}, enemigo={"cartas": []}), {"ataque": ataque}, {"rifle": arma()}, {})
    original = Motor.ejecutar_hasta_pausa
    ramas = []

    def contar(self, jugada=None, **kwargs):
        if jugada:
            ramas.append(jugada)
        return original(self, jugada, **kwargs)

    monkeypatch.setattr(Motor, "ejecutar_hasta_pausa", contar)
    assert proyectar_mano(motor, [mano]) == list(mano)
    assert len(ramas) == 3


def test_sesion_proyecta_solo_en_el_reparto(monkeypatch):
    from app.features.shooter import combate_simulador, sesiones
    from app.features.shooter.personalidades import EstrategiaPersonalidad
    from test_shooter_simulacion import arma, carta, tiros

    personalidad = NuevaPersonalidad(nombre="Planificador",
        estrategia=EstrategiaPersonalidad(enfoque="balanceado", mejor_estrategia=True))
    cartas = {str(i): carta(str(i), [tiros()], grupo_arma="rifle") for i in range(10)}
    config = combate_simulador.CombateSimulador(jugador={"cartas": []}, enemigo={"cartas": []}, interactiva=True)
    partida = combate_simulador.Combate(config, cartas, {"rifle": arma(dano=1)}, {}, personalidad=personalidad)
    llamadas = []
    original = combate_simulador.proyectar_mano

    def contar(motor, manos):
        llamadas.append(motor.mano)
        return original(motor, manos)

    monkeypatch.setattr(combate_simulador, "proyectar_mano", contar)
    delta = sesiones.crear(partida, {})
    sesion = delta["sesion"]
    try:
        for mano in (1, 2):
            assert delta["resultado"] == "esperando_mano"
            assert llamadas == list(range(1, mano))
            ids = [c["instancia"] for c in delta["ofertas"]["jugador"][:5]]
            delta = sesiones.avanzar(sesion, {}, sesiones.Decision(version=delta["version"], mano={"jugador": ids}))
            while delta["resultado"] == "esperando_jugadas":
                id = delta["disponibles"]["jugador"][0]
                delta = sesiones.avanzar(sesion, {}, sesiones.Decision(version=delta["version"], jugada={"jugador": id}))
                revelacion = next(p for p in delta["pasos"] if p["nodo"] == "revelar")
                assert "sorteo por pesos" in revelacion["motivo_enemigo"]
            assert llamadas == list(range(1, mano + 1))
    finally:
        sesiones.liberar(sesion)
