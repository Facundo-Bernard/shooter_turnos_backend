"""Ciclo de vida de la API de Shooter por turnos."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from pymongo.errors import PyMongoError

from app.core.database import close_mongo_connection, connect_to_mongo, get_database
from app.features.shooter.catalogos_documentos import asegurar_catalogos

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect_to_mongo()
    try:
        try:
            await asegurar_catalogos(get_database())
        except PyMongoError:
            logger.warning("No se pudieron registrar los catálogos del shooter al arrancar.", exc_info=True)
        yield
    finally:
        await close_mongo_connection()
