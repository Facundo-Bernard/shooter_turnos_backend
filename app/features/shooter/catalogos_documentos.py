"""Persistencia de los catálogos incorporados al código del shooter."""

from pymongo.errors import DuplicateKeyError

from .definiciones import MOMENTOS, VARIABLES

COLECCION_CATALOGOS = "shooter_catalogos"
CATALOGOS = {
    "momentos": {"_id": "momentos", "version": 1, "definiciones": MOMENTOS},
    "variables": {"_id": "variables", "version": 1, "definiciones": VARIABLES},
}


async def asegurar_catalogo(coleccion, catalogo_id):
    documento = CATALOGOS[catalogo_id]
    try:
        await coleccion.replace_one({"_id": catalogo_id}, documento, upsert=True)
    except DuplicateKeyError:
        # Dos réplicas pueden intentar crear el mismo documento durante el arranque.
        await coleccion.replace_one({"_id": catalogo_id}, documento)
    return documento


async def asegurar_catalogos(db):
    """Registra las definiciones de esta versión sin tocar las cartas ni las partidas."""
    coleccion = db[COLECCION_CATALOGOS]
    for catalogo_id in CATALOGOS:
        await asegurar_catalogo(coleccion, catalogo_id)
