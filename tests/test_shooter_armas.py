import io
from unittest.mock import AsyncMock, MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.core.dependencies import get_current_admin
from app.features.shooter.armas import collection, router
from app.features.shooter.imagenes_armas import directorio_imagenes_armas
from app.main import app as api


def test_armas_admin_and_upload():
    app = FastAPI()
    app.include_router(router)
    store = MagicMock()
    store.insert_one = AsyncMock()
    store.find_one_and_update = AsyncMock()
    store.find_one = AsyncMock(return_value={"_id": "a"})
    app.dependency_overrides[collection] = lambda: store
    client = TestClient(app)
    assert client.post("/api/admin/shooter/armas", json={}).status_code == 401
    assert client.get("/api/admin/shooter/armas/a").status_code == 401
    app.dependency_overrides[get_current_admin] = lambda: {"tipo_usuario": 2}
    url = "/api/admin/shooter/armas"
    data = {"nombre": "Rifle", "dano_base": 10, "balas_base": 10}
    assert client.post(url, json={**data, "balas_base": 0}).status_code == 422
    result = client.post(url, json=data)
    assert result.status_code == 201 and result.json()["version"] == 1
    store.find_one.return_value = {"_id": "a", **data, "version": 2}
    vigente = client.get(url + "/a")
    assert vigente.status_code == 200
    assert vigente.json() == {"id": "a", **data, "version": 2, "imagen": ""}
    store.find_one.assert_awaited_once_with({"_id": "a"})
    store.find_one_and_update.return_value = None
    assert client.put(url + "/a", json={**data, "version": 1}).status_code == 409
    store.find_one.return_value = None
    assert client.get(url + "/a").status_code == 404
    assert client.put(url + "/a", json={**data, "version": 1}).status_code == 404
    assert client.post(url + "/upload-imagen", files={"file": ("bad.png", b"bad")}).status_code == 400
    buffer = io.BytesIO()
    Image.new("RGB", (1000, 500), "red").save(buffer, "PNG")
    response = client.post(url + "/upload-imagen", files={"file": ("rifle.png", buffer.getvalue(), "image/png")})
    assert response.status_code == 200
    image = response.json()
    path = directorio_imagenes_armas / image["filename"]
    try:
        assert image["dimensions"] == "600x300"
        assert image["url"] == f"/assets/shooter/armas/{path.name}"
        static = TestClient(api)
        for url_imagen in (image["url"], f"/assets/narrative/armas/{path.name}"):
            servido = static.get(url_imagen)
            assert servido.status_code == 200
            assert servido.content == path.read_bytes()
        with Image.open(path) as saved:
            assert saved.format == "WEBP"
    finally:
        path.unlink(missing_ok=True)
