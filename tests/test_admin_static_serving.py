"""El panel compilado se sirve desde /admin como SPA, sin romper assets ni el fallback."""

from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app, static_admin_dir

pytestmark = pytest.mark.unit

ADMIN_DIR = Path(static_admin_dir)


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_admin_entry_sirve_el_index_y_conserva_query():
    async with _client() as client:
        response = await client.get("/admin?ticket=abc123")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "<shooter-panel></shooter-panel>" in response.text
    assert "/admin/assets/" not in response.text


@pytest.mark.asyncio
async def test_admin_deep_link_cae_al_index():
    async with _client() as client:
        response = await client.get("/admin/login")

    assert response.status_code == 200
    assert "<shooter-panel></shooter-panel>" in response.text


@pytest.mark.asyncio
async def test_admin_sirve_assets_compilados():
    asset = ADMIN_DIR / "grafo-editor" / "editor.js"

    async with _client() as client:
        response = await client.get(f"/admin/grafo-editor/{asset.name}")

    assert response.status_code == 200
    assert "javascript" in response.headers["content-type"]


@pytest.mark.asyncio
async def test_admin_asset_faltante_es_404_y_no_index():
    async with _client() as client:
        response = await client.get("/admin/grafo-editor/no-existe.js")

    assert response.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("ruta", [
    "/admin/test-narrativo.html",
    "/admin/assets/index-C8W0HO4S.js",
    "/admin/economia",
    "/demo-narrativo",
    "/assets/narrative/characters/default.webp",
    "/api/narrative/v2",
    "/api/economy/me",
    "/api/challenges/today",
    "/api/games/attempts",
    "/api/subscriptions/plans",
    "/usuario",
])
async def test_no_se_sirven_los_apartados_retirados(ruta):
    async with _client() as client:
        response = await client.get(ruta)

    assert response.status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("ruta", ["/api/auth/register", "/api/auth/ingresar-codigo", "/api/auth/guest-credential"])
async def test_no_se_aceptan_altas_o_accesos_de_alumnos(ruta):
    async with _client() as client:
        response = await client.post(ruta, json={})

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_pestanas_del_shooter_sirven_el_mismo_panel():
    async with _client() as client:
        panel = await client.get("/admin/juegos?seccion=shooter&tab=variables")
        assert panel.status_code == 200
        assert "<shooter-panel></shooter-panel>" in panel.text
        assert "/admin/grafo-editor/editor.js" in panel.text
        for anterior, destino in (
            ("armas.html", "armas"),
            ("mapas.html", "mapas"),
            ("simulador.html", "simulador"),
            ("explorar.html?mapa=abc", "mapas"),
        ):
            respuesta = await client.get(f"/admin/shooter-{anterior}", follow_redirects=True)
            assert respuesta.status_code == 200
            assert respuesta.url.params["tab"] == destino
            assert respuesta.url.params["seccion"] == "shooter"
            assert respuesta.content == panel.content
            if destino == "mapas" and "explorar" in anterior:
                assert respuesta.url.params["mapa"] == "abc"
