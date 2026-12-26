"""El simulador administra escenarios aislados y mantiene el acceso de operador."""
from copy import deepcopy
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_admin
from app.features.shooter.armas import collection as coleccion_armas
from app.features.shooter.router import coleccion, coleccion_efectos, router

pytestmark = pytest.mark.unit


class Cursor:
    def __init__(self, documentos):
        self.documentos = deepcopy(documentos)

    def sort(self, *args, **kwargs):
        return self

    def skip(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def __aiter__(self):
        async def generar():
            for documento in self.documentos:
                yield documento
        return generar()


@pytest.fixture
def cliente_simulador():
    app = FastAPI()
    app.include_router(router)
    stores = []
    for dependency in (coleccion, coleccion_efectos, coleccion_armas):
        store = MagicMock()
        store.find.side_effect = lambda *args, **kwargs: Cursor([])
        store.find_one = AsyncMock(return_value=None)
        stores.append(store)
        def override(value):
            def obtener():
                return value
            return obtener
        app.dependency_overrides[dependency] = override(store)
    return app, TestClient(app), stores


def test_grafo_ejemplo_y_ejecucion_requieren_admin(cliente_simulador):
    _, client, _ = cliente_simulador
    for ruta in ("/grafo", "/ejemplo"):
        assert client.get("/api/admin/shooter/simulador" + ruta).status_code == 401
    assert client.post("/api/admin/shooter/simulador", json={}).status_code == 401


def test_ejemplo_se_puede_ejecutar_sin_leer_ni_mutar_catalogos(cliente_simulador):
    app, client, stores = cliente_simulador
    app.dependency_overrides[get_current_admin] = lambda: {"tipo_usuario": 2}
    ejemplo = client.get("/api/admin/shooter/simulador/ejemplo")
    assert ejemplo.status_code == 200
    body = ejemplo.json()
    assert body["cartas"] and body["armas"]
    assert body["configuracion"]["ejemplo"] is True
    response = client.post("/api/admin/shooter/simulador", json=body["configuracion"])
    assert response.status_code == 200, response.text
    assert response.json()["pasos"]
    assert response.json()["turnos"] >= 1
    for store in stores:
        store.find.assert_not_called()
        store.find_one.assert_not_called()
        store.insert_one.assert_not_called()
        store.update_one.assert_not_called()
        store.find_one_and_update.assert_not_called()


def test_endpoint_grafo_tiene_inicio_y_conexiones_validas(cliente_simulador):
    app, client, _ = cliente_simulador
    app.dependency_overrides[get_current_admin] = lambda: {"tipo_usuario": 2}
    response = client.get("/api/admin/shooter/simulador/grafo")
    assert response.status_code == 200
    grafo = response.json()
    ids = {nodo["id"] for nodo in grafo["nodos"]}
    assert grafo["inicio"] in ids
    assert all(arista["desde"] in ids and arista["hasta"] in ids for arista in grafo["aristas"])


def test_catalogo_inexistente_devuelve_error_422(cliente_simulador):
    app, client, stores = cliente_simulador
    app.dependency_overrides[get_current_admin] = lambda: {"tipo_usuario": 2}
    body = {"semilla": 1, "jugador": {"cartas": ["no-existe"], "arma_id": "no-existe"},
            "enemigo": {"cartas": [], "arma_id": "no-existe"}}
    response = client.post("/api/admin/shooter/simulador", json=body)
    assert response.status_code == 422, response.text
    assert isinstance(response.json()["detail"], str)
    for store in stores:
        store.insert_one.assert_not_called()
        store.update_one.assert_not_called()
