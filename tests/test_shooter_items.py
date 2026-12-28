"""API administrativa de objetos y validación de sus referencias."""
from copy import deepcopy

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.dependencies import get_current_admin
from app.features.shooter.items import collection
from app.features.shooter.items_acciones import ATRIBUTOS_EFECTIVOS, REGLAS_POR_EVENTO
from app.features.shooter.router import router

pytestmark = pytest.mark.unit


class Cursor:
    def __init__(self, docs):
        self.docs = docs

    def sort(self, *args):
        return self

    def skip(self, n):
        self.docs = self.docs[n:]
        return self

    def limit(self, n):
        self.docs = self.docs[:n]
        return self

    def __aiter__(self):
        async def generar():
            for doc in self.docs:
                yield deepcopy(doc)
        return generar()


class Coleccion:
    def __init__(self):
        self.docs = {}

    def find(self):
        return Cursor(sorted(self.docs.values(), key=lambda d: (d["nombre"], d["_id"])))

    async def insert_one(self, doc):
        self.docs[doc["_id"]] = deepcopy(doc)

    async def find_one(self, filtro, proyeccion=None):
        return self.docs.get(filtro["_id"])

    async def find_one_and_update(self, filtro, update, **kwargs):
        doc = self.docs.get(filtro["_id"])
        if not doc or doc["version"] != filtro["version"]:
            return None
        doc.update(update["$set"])
        doc["version"] += update["$inc"]["version"]
        return deepcopy(doc)


@pytest.fixture
def cliente():
    app = FastAPI()
    app.include_router(router)
    store = Coleccion()
    app.dependency_overrides[collection] = lambda: store
    return app, TestClient(app)


def test_items_requieren_admin(cliente):
    _, client = cliente
    for ruta in ("/items", "/items/acciones"):
        assert client.get("/api/admin/shooter" + ruta).status_code == 401


def test_items_version_y_validacion(cliente, monkeypatch):
    app, client = cliente
    app.dependency_overrides[get_current_admin] = lambda: {"tipo_usuario": 2}
    base = "/api/admin/shooter/items"
    assert len(client.get(base + "/acciones").json()["atributos_efectivos"]) >= 5
    monkeypatch.setitem(ATRIBUTOS_EFECTIVOS, "ATR_TEST", {
        "etiqueta": "Atributo de prueba", "descripcion": "Prueba", "ejecutar": lambda: None,
    })
    monkeypatch.setitem(REGLAS_POR_EVENTO, "REGLA_TEST", {
        "etiqueta": "Regla de prueba", "descripcion": "Prueba", "momento": "inicio", "ejecutar": lambda: None,
    })
    acciones = client.get(base + "/acciones").json()
    assert acciones["atributos_efectivos"][-1]["id"] == "ATR_TEST"
    assert "ejecutar" not in acciones["reglas_por_evento"][0]
    item = {"nombre": "Objeto", "rareza": "Libre", "idacciones": ["ATR_TEST", "REGLA_TEST"]}
    assert client.post(base, json={**item, "idacciones": ["DESCONOCIDA"]}).status_code == 422
    assert client.post(base, json={**item, "idacciones": ["ATR_TEST", "ATR_TEST"]}).status_code == 422
    creado = client.post(base, json=item)
    assert creado.status_code == 201
    doc = creado.json()
    assert doc["version"] == 1
    assert client.get(base).json() == [doc]
    ruta = base + "/" + doc["id"]
    editado = client.put(ruta, json={**item, "nombre": "Editado", "version": 1})
    assert editado.status_code == 200
    assert editado.json()["version"] == 2
    assert client.put(ruta, json={**item, "version": 1}).status_code == 409
    assert client.put(base + "/inexistente", json={**item, "version": 1}).status_code == 404
