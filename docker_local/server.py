"""Arranque aislado del editor para el Compose de desarrollo local."""

import json
import logging
import os
import secrets
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse

from app.core.config import settings
from app.core.database import close_mongo_connection, connect_to_mongo, get_database
from app.core.security import create_access_token
from app.features.shooter.catalogos_documentos import asegurar_catalogos
from app.main import app as api

logger = logging.getLogger("uvicorn.error")
puerto = int(os.environ.get("SHOOTER_LOCAL_PORT", "8098"))
clave_local = secrets.token_urlsafe(24)
operador = {
    "id": 900001,
    "tipo_usuario": 2,
    "name": "Editor local",
    "email": "shooter@localhost",
}


@asynccontextmanager
async def lifespan(_app):
    settings.JWT_SECRET = secrets.token_urlsafe(48)
    settings.JWT_SECRET_FALLBACK = None
    await connect_to_mongo()
    try:
        await asegurar_catalogos(get_database())
        logger.info("Panel local: http://127.0.0.1:%d/acceso-local/%s", puerto, clave_local)
        yield
    finally:
        await close_mongo_connection()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/acceso-local/{codigo}", include_in_schema=False)
async def acceso_local(request: Request, codigo: str):
    if request.url.hostname not in ("127.0.0.1", "localhost") or not secrets.compare_digest(
        codigo.encode("utf-8"), clave_local.encode("ascii")
    ):
        raise HTTPException(404)

    token = create_access_token(operador, expires_delta=timedelta(hours=8))
    sesion = json.dumps({
        "user": operador["name"],
        "email": operador["email"],
        "tipoUsuario": operador["tipo_usuario"],
        "token": token,
    })
    return HTMLResponse(
        "<!doctype html><meta charset=utf-8><title>Editor local</title><script>"
        f"localStorage.setItem('asistodo_operador_session', {json.dumps(sesion)});"
        "location.replace('/admin/juegos');</script>",
        headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"},
    )


app.mount("/", api)
