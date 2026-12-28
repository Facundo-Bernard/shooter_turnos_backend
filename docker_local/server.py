"""Arranque aislado del editor para el Compose de desarrollo local."""

import json
import logging
import os
import secrets
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse

from app.core.config import settings
from app.core.database import close_mongo_connection, connect_to_mongo, get_database
from app.core.security import create_access_token, decode_access_token
from app.features.shooter.catalogos_documentos import asegurar_catalogos, insertar_catalogo_actual
from app.main import app as api

logger = logging.getLogger("uvicorn.error")
puerto = int(os.environ.get("SHOOTER_LOCAL_PORT", "8098"))
hosts_locales = {f"{host}:{puerto}" for host in ("127.0.0.1", "localhost")}
duracion_sesion = timedelta(hours=8)
operador = {
    "id": 900001,
    "tipo_usuario": 2,
    "name": "Editor local",
    "email": "shooter@localhost",
}


def clave_firma_local() -> str:
    archivo = Path.home() / ".shooter-jwt-secret"
    try:
        descriptor = os.open(archivo, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="ascii") as salida:
            clave = secrets.token_urlsafe(48)
            salida.write(clave)
            return clave
    except FileExistsError:
        return archivo.read_text(encoding="ascii").strip()


@asynccontextmanager
async def lifespan(_app):
    settings.JWT_SECRET = clave_firma_local()
    settings.JWT_SECRET_FALLBACK = None
    await connect_to_mongo()
    try:
        db = get_database()
        if await db.shooter_cartas.find_one({}, {"_id": 1}) is None or await db.shooter_armas.find_one({}, {"_id": 1}) is None:
            await insertar_catalogo_actual(db, incluir_items=False)
            logger.info("Catálogo inicial del Shooter cargado")
        await asegurar_catalogos(db)
        logger.info("Panel local: http://127.0.0.1:%d/admin/juegos", puerto)
        yield
    finally:
        await close_mongo_connection()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def iniciar_sesion_local(request: Request, call_next):
    ruta = request.url.path
    es_panel = ruta == "/admin" or (
        ruta.startswith("/admin/") and (not Path(ruta).suffix or ruta.endswith(".html"))
    )
    # Solo navegaciones de primer nivel del navegador en el puerto local de Compose.
    if not (
        es_panel
        and request.method == "GET"
        and request.headers.get("host") in hosts_locales
        and request.headers.get("sec-fetch-mode") == "navigate"
        and request.headers.get("sec-fetch-dest") == "document"
        and request.headers.get("sec-fetch-site") in {"none", "same-origin"}
    ):
        return await call_next(request)

    token = request.cookies.get("access_token")
    identidad = decode_access_token(token) if token else None
    if ruta != "/admin/login" and identidad and identidad.get("id") == operador["id"]:
        return await call_next(request)

    destino = "/admin/juegos" if ruta == "/admin/login" else ruta
    if request.url.query and ruta != "/admin/login":
        destino += "?" + request.url.query
    destino_js = json.dumps(destino).replace("<", "\\u003c")
    token = create_access_token(operador, expires_delta=duracion_sesion)
    sesion = json.dumps({
        "user": operador["name"],
        "email": operador["email"],
        "tipoUsuario": operador["tipo_usuario"],
        "token": token,
    })
    response = HTMLResponse(
        "<!doctype html><meta charset=utf-8><title>Editor local</title><script>"
        f"try {{ localStorage.setItem('asistodo_operador_session', {json.dumps(sesion)}); }} catch {{}}"
        f"location.replace({destino_js});</script>",
        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY"},
    )
    response.set_cookie(
        "access_token", token, max_age=int(duracion_sesion.total_seconds()), httponly=True, samesite="strict"
    )
    return response


app.mount("/", api)
