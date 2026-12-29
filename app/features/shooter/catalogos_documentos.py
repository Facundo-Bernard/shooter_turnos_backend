"""Persistencia de los catálogos incorporados al código del shooter."""

from hashlib import sha256
import json
from pathlib import Path

from pymongo.errors import DuplicateKeyError

from .definiciones import MOMENTOS, VARIABLES
from .items import resultado as validar_item
from .schemas import Carta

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


async def corregir_alcance_de_cartas_base(coleccion):
    """Actualiza las acciones base que aún tienen el alcance erróneo de la semilla."""
    for id, indice, operacion, descripcion_anterior, descripcion in (
        ("carga_plus", 0, "sumar",
         "Aumenta en 2 la capacidad del cargador durante el resto de la mano; no añade munición.",
         "Aumenta en 2 la capacidad de todos tus cargadores durante el resto de la mano."),
        ("magia_blanca", 1, "restar",
         "Aumenta el daño propio un 50 % y reduce la capacidad del cargador en 2 durante la mano.",
         "Aumenta el daño propio un 50 % y reduce en 2 la capacidad de todos tus cargadores durante la mano."),
    ):
        accion = f"acciones.{indice}"
        filtro = {
            "_id": f"shooter_pdf_v1_principal_{id}",
            f"{accion}.accion_id": "AFECTAR_MUNICION",
            f"{accion}.duracion": "mano",
            f"{accion}.disparador": "AL_EJECUTAR_CARTA",
            f"{accion}.parametros.arma": "activa",
            f"{accion}.parametros.atributo": "capacidad",
            f"{accion}.parametros.operacion": operacion,
            f"{accion}.parametros.valor.tipo": "fijo",
            f"{accion}.parametros.valor.valor": 2,
            f"{accion}.parametros.limite": "normal",
        }
        # Solo reemplazar la descripción cuando sigue siendo la original.
        cambio = {"$set": {f"{accion}.parametros.arma": "todas", "descripcion": descripcion}, "$inc": {"version": 1}}
        actualizado = await coleccion.update_one({**filtro, "descripcion": descripcion_anterior}, cambio)
        if not actualizado.matched_count:
            del cambio["$set"]["descripcion"]
            await coleccion.update_one(filtro, cambio)


async def corregir_recarga_rapida(coleccion):
    """Migra la acción original de la carta principal sin alterar copias ni otras acciones."""
    prefijo = "acciones.1"
    filtro = {
        "_id": "shooter_pdf_v1_principal_recarga_rapida",
        f"{prefijo}.accion_id": "AFECTAR_DISPAROS",
        f"{prefijo}.disparador": "ANTES_DE_ATACAR",
        f"{prefijo}.duracion": "siguiente_ataque",
        f"{prefijo}.parametros.objetivo": "propio",
        f"{prefijo}.parametros.seleccion": "actual",
        f"{prefijo}.parametros.operacion": "fijar",
        f"{prefijo}.parametros.cantidad.tipo": "fijo",
        f"{prefijo}.parametros.cantidad.valor": 2,
        f"{prefijo}.parametros.costo_extra": "normal",
    }
    operacion = f"{prefijo}.parametros.operacion"
    descripcion_anterior = "Recarga el arma. El próximo ataque dispara 2 veces con un 50 % de probabilidad de acierto."
    descripcion = (
        "Llena el cargador del arma equipada. Tu próximo ataque multiplica por 2 "
        "su cantidad total de disparos y tiene un 50 % de probabilidad de acierto por disparo."
    )
    actualizado = await coleccion.update_one(
        {**filtro, "descripcion": descripcion_anterior},
        {"$set": {operacion: "multiplicar", "descripcion": descripcion}, "$inc": {"version": 1}},
    )
    if not actualizado.matched_count:
        await coleccion.update_one(filtro, {"$set": {operacion: "multiplicar"}, "$inc": {"version": 1}})


def normalizar_acciones(valor):
    if isinstance(valor, list):
        return [normalizar_acciones(item) for item in valor]
    if isinstance(valor, dict):
        return {k: normalizar_acciones(v) for k, v in valor.items()
                if v is not None and not (k == "recurrente" and v is False)}
    if isinstance(valor, float) and valor.is_integer():
        return int(valor)
    return valor


async def actualizar_cartas_del_glosario(coleccion):
    ruta = Path(__file__).resolve().parents[3] / "scripts/data/shooter_pdf.json"
    fichas = {ficha["id"]: ficha for ficha in json.loads(ruta.read_text(encoding="utf-8"))["cartas"]
              if "revision_glosario" in ficha}
    async for carta in coleccion.find({"_id": {"$in": list(fichas)}}):
        ficha = fichas[carta["_id"]]
        revision = ficha["revision_glosario"]
        base = Carta.model_validate(ficha["documento"]).model_dump()
        actuales = normalizar_acciones(carta["acciones"])
        nuevas = normalizar_acciones(base["acciones"])
        huella = sha256(json.dumps(actuales, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        descripcion_original = carta.get("descripcion", "") == revision["descripcion"]
        if actuales != nuevas and huella != revision["huella_acciones"]:
            continue
        cambios = {}
        if actuales != nuevas:
            cambios["acciones"] = base["acciones"]
        if descripcion_original and carta["descripcion"] != base["descripcion"]:
            cambios["descripcion"] = base["descripcion"]
        if cambios:
            await coleccion.update_one({"_id": carta["_id"], "version": carta["version"]},
                                       {"$set": cambios, "$inc": {"version": 1}})


async def asegurar_catalogos(db):
    """Registra las definiciones y actualiza las acciones base conocidas."""
    from .jugadores import asegurar_enemigo_ejemplo

    coleccion = db[COLECCION_CATALOGOS]
    for catalogo_id in CATALOGOS:
        await asegurar_catalogo(coleccion, catalogo_id)
    await corregir_alcance_de_cartas_base(db["shooter_cartas"])
    await corregir_recarga_rapida(db["shooter_cartas"])
    await actualizar_cartas_del_glosario(db["shooter_cartas"])
    await asegurar_enemigo_ejemplo(db)


def leer_catalogo_actual():
    """Lee y valida la copia local antes de cualquier escritura."""
    ruta = Path(__file__).resolve().parents[3] / "scripts/data/shooter_catalogo_actual.json"
    datos = json.loads(ruta.read_text(encoding="utf-8"))
    colecciones = ("shooter_armas", "shooter_efectos", "shooter_cartas", "shooter_grafos",
                   "shooter_catalogos", "shooter_heatmaps", "shooter_mapas", "shooter_items",
                   "shooter_personalidades", "shooter_jugadores")
    if set(datos) != set(colecciones):
        raise ValueError("Colecciones de catálogo inválidas")
    for nombre in colecciones:
        documentos = datos[nombre]
        if not isinstance(documentos, list) or any(not isinstance(d.get("_id"), str) for d in documentos):
            raise ValueError("Identificadores de catálogo inválidos")
    ids_items = set()
    for documento in datos["shooter_items"]:
        item = validar_item(documento)
        if not item.id or item.id in ids_items:
            raise ValueError(f"ID de ítem inicial vacío o duplicado: {item.id}")
        ids_items.add(item.id)
    return datos


async def insertar_catalogo_actual(db, *, restaurar=False, incluir_items=True):
    """Aplica la copia local del Shooter y agrega los ítems que falten."""
    datos = leer_catalogo_actual()
    if not incluir_items:
        datos.pop("shooter_items")
    resumen = {}
    for nombre, documentos in datos.items():
        if restaurar and nombre != "shooter_items":
            for documento in documentos:
                await db[nombre].replace_one({"_id": documento["_id"]}, documento, upsert=True)
            eliminados = 0
            if nombre not in {"shooter_personalidades", "shooter_jugadores"}:
                resultado = await db[nombre].delete_many({"_id": {"$nin": [d["_id"] for d in documentos]}})
                eliminados = resultado.deleted_count
            resumen[nombre] = {"restaurados": len(documentos), "eliminados": eliminados}
            continue
        insertados = 0
        for documento in documentos:
            resultado = await db[nombre].update_one(
                {"_id": documento["_id"]}, {"$setOnInsert": documento}, upsert=True
            )
            insertados += int(resultado.upserted_id is not None)
        resumen[nombre] = {"insertados": insertados, "existentes": len(documentos) - insertados}
    return resumen
