from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.rate_limit import rate_limiter
from app.core.security import create_access_token
from app.main import app
from docker_local.server import app as app_local, puerto


@pytest.fixture
def operador(monkeypatch):
    user = {"id": 900001, "name": "Operador de prueba", "email": "admin@example.com",
            "tipo_usuario": 2, "activo": True}
    store = {"usuarios": type("Usuarios", (), {"find_one": AsyncMock(return_value=user)})()}
    monkeypatch.setattr("app.core.dependencies.get_database", lambda: store)
    return user


def test_acceso_por_password_y_cierre_de_sesion(monkeypatch, operador):
    token = create_access_token(operador)
    remote = AsyncMock(return_value={
        "token": token, "user": {**operador, "tipoUsuario": 2},
    })
    sync = AsyncMock(return_value=operador)
    monkeypatch.setattr("app.features.auth.service._post_auth", remote)
    monkeypatch.setattr("app.features.auth.service.sync_local_user_from_auth_service", sync)
    rate_limiter.reset()
    client = TestClient(app, base_url="https://testserver")
    catalogo = "/api/admin/shooter/catalogo"
    assert client.get(catalogo).status_code == 401

    credenciales = {"email": operador["email"], "password": "clave-de-prueba"}
    login = client.post("/api/auth/login-sistemas", json=credenciales)
    assert login.status_code == 200
    remote.assert_awaited_once_with(
        "/auth/login", {**credenciales, "servicio": settings.SERVICE_KEY},
        default_error="Credenciales incorrectas",
    )
    sync.assert_awaited_once()
    assert "httponly" in login.headers["set-cookie"].lower()
    assert "secure" in login.headers["set-cookie"].lower()
    assert client.get(catalogo).status_code == 200
    sesion = client.get("/api/auth/session").json()
    assert sesion["authenticated"] is True
    assert sesion["user"]["id"] == operador["id"]
    assert "codigoAcceso" not in sesion["user"]

    logout = client.post("/api/auth/logout")
    assert logout.status_code == 200
    assert client.get(catalogo).status_code == 401
    assert client.get(catalogo, headers={"Authorization": f"Bearer {token}"}).status_code == 200
    operador["tipo_usuario"] = 1
    assert client.get(catalogo, headers={"Authorization": f"Bearer {token}"}).status_code == 403


def test_acceso_y_retorno_sso(monkeypatch, operador):
    token = create_access_token(operador)

    async def autenticador(endpoint, payload, **kwargs):
        if endpoint == "/auth/sso/consume-ticket":
            assert payload == {"ticket": "ticket-entrada", "servicio": settings.SERVICE_KEY}
            return {"token": token, "user": operador}
        assert endpoint == "/auth/sso/create-ticket"
        assert payload == {"servicio": "autenticador"}
        assert kwargs["headers"] == {"Authorization": f"Bearer {token}"}
        return {"success": True, "ticket": "ticket-retorno", "servicio": "autenticador"}

    monkeypatch.setattr("app.features.sso.service.post_to_auth_service", autenticador)
    monkeypatch.setattr("app.features.sso.service.sync_local_user_from_auth_service", AsyncMock(return_value=operador))
    client = TestClient(app)
    entrada = client.post("/api/auth/sso/canjear-ticket", json={"ticket": "ticket-entrada"})
    assert entrada.status_code == 200
    assert "httponly" in entrada.headers["set-cookie"].lower()
    assert client.get("/api/admin/shooter/catalogo").status_code == 200
    assert client.post("/api/auth/sso/crear-ticket-retorno", json={}).json()["ticket"] == "ticket-retorno"


def test_docker_local_restaura_el_enlace_y_abre_el_catalogo(operador):
    client = TestClient(app_local, base_url=f"http://127.0.0.1:{puerto}")
    acceso = client.get("/admin/juegos?tab=armas", headers={
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
        "sec-fetch-site": "none",
    })
    assert acceso.status_code == 200
    assert 'location.replace("/admin/juegos?tab=armas")' in acceso.text
    assert "httponly" in acceso.headers["set-cookie"].lower()
    assert "<shooter-panel>" in client.get("/admin/juegos?tab=armas").text
    assert client.get("/api/admin/shooter/catalogo").status_code == 200
