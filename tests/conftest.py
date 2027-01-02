"""Red de seguridad de la suite: toda ejecución queda aislada en la base de test."""

import os

TEST_DB_NAME = "mayores_actualizaciones_test"

# Debe definirse antes de importar app.*: pydantic-settings prioriza el entorno sobre .env.
os.environ["MONGODB_DB_NAME"] = TEST_DB_NAME
os.environ["MONGO_DB_NAME"] = TEST_DB_NAME
os.environ["MONGO_HOST"] = "localhost"
os.environ["MONGO_ROOT_USER"] = ""
os.environ["MONGO_ROOT_PASSWORD"] = ""
os.environ.setdefault("TZ", "America/Argentina/Buenos_Aires")
os.environ.setdefault("JWT_SECRET", "super_secret_jwt_key_for_testing_123456")

import pytest
import pytest_asyncio

from app.core.config import settings
from app.core.database import (
    close_mongo_connection,
    connect_to_mongo,
    db_instance,
    validate_test_mongodb_config,
)
from app.main import app


def _validate_test_database():
    assert settings.effective_db_name == TEST_DB_NAME, (
        f"La suite debe usar {TEST_DB_NAME}, pero la configuración apunta a "
        f"'{settings.effective_db_name}'."
    )
    return validate_test_mongodb_config(settings.mongodb_connection_url, TEST_DB_NAME)


@pytest.fixture(scope="session", autouse=True)
def db_guard():
    """Falla antes de cualquier test si la configuración no apunta a la base de test local."""
    _validate_test_database()
    yield


@pytest.fixture
def api_app():
    return app


@pytest_asyncio.fixture
async def test_db():
    _validate_test_database()
    await connect_to_mongo()
    db = db_instance.db
    assert db.name == TEST_DB_NAME, f"Conectado a '{db.name}', se esperaba '{TEST_DB_NAME}'."
    yield db
    await close_mongo_connection()
