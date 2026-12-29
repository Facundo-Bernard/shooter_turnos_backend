"""Perfiles reutilizables de combatientes para el simulador."""

from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field
from pymongo import ReturnDocument

from app.core.database import get_database
from app.core.dependencies import get_current_admin

from .personalidades import obtener_personalidad
from .schemas import Modelo, Texto
from .simulacion import CARTAS_RETIRADAS, Configuracion

router = APIRouter(prefix="/api/admin/shooter/jugadores", tags=["Shooter por turnos - Administración"],
                   dependencies=[Depends(get_current_admin)])


class PerfilJugador(Modelo):
    nombre: Texto
    tipo: Literal["jugador", "enemigo"] = "jugador"
    configuracion: Configuracion


class EdicionJugador(PerfilJugador):
    version: int = Field(strict=True, ge=1)


class JugadorGuardado(EdicionJugador):
    id: str


class PresetMazo(Modelo):
    nombre: Texto
    cartas: list[Texto] = Field(min_length=10, max_length=80)


class PresetMazoGuardado(PresetMazo):
    id: str


def respuesta(documento):
    return JugadorGuardado(id=documento["_id"], **{k: v for k, v in documento.items() if k != "_id"})


def respuesta_preset(documento):
    return PresetMazoGuardado(id=documento["_id"], nombre=documento["nombre"], cartas=documento["cartas"])


async def validar_cartas(cartas, db):
    ids = set(cartas)
    if ids and (ids & CARTAS_RETIRADAS or await db.shooter_cartas.count_documents(
            {"_id": {"$in": list(ids)}}) != len(ids)):
        raise HTTPException(422, "Hay cartas de la mano o del mazo que ya no están disponibles")


async def validar_catalogos(config, db):
    if config.personalidad_id and await obtener_personalidad(db, config.personalidad_id) is None:
        raise HTTPException(422, "La personalidad seleccionada ya no está disponible")
    if config.arma_id:
        arma = await db.shooter_armas.find_one({"_id": config.arma_id}, {"balas_base": 1})
        if arma is None:
            raise HTTPException(422, "El arma inicial ya no está en el catálogo")
        if config.municion is not None and config.municion > arma["balas_base"]:
            raise HTTPException(422, "La munición inicial supera la capacidad del arma")
    await validar_cartas(set(config.cartas) | set(config.mazo or ()), db)
    if config.pasivas and await db.shooter_efectos.count_documents(
            {"_id": {"$in": config.pasivas}, "tipo": "pasiva"}) != len(config.pasivas):
        raise HTTPException(422, "Hay pasivas que ya no están disponibles")


@router.get("/presets-mazo", response_model=list[PresetMazoGuardado])
async def listar_presets_mazo(skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=100), db=Depends(get_database)):
    cursor = db.shooter_presets_mazo.find().sort([("nombre", 1), ("_id", 1)]).skip(skip).limit(limit)
    return [respuesta_preset(documento) async for documento in cursor]


@router.post("/presets-mazo", status_code=201, response_model=PresetMazoGuardado)
async def crear_preset_mazo(preset: PresetMazo, db=Depends(get_database)):
    await validar_cartas(preset.cartas, db)
    documento = {"_id": uuid4().hex, **preset.model_dump()}
    await db.shooter_presets_mazo.insert_one(documento)
    return respuesta_preset(documento)


@router.get("", response_model=list[JugadorGuardado])
async def listar(skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=100), db=Depends(get_database)):
    cursor = db.shooter_jugadores.find().sort([("nombre", 1), ("_id", 1)]).skip(skip).limit(limit)
    return [respuesta(documento) async for documento in cursor]


@router.post("", status_code=201, response_model=JugadorGuardado)
async def crear(perfil: PerfilJugador, db=Depends(get_database)):
    await validar_catalogos(perfil.configuracion, db)
    documento = {"_id": uuid4().hex, "version": 1, **perfil.model_dump()}
    await db.shooter_jugadores.insert_one(documento)
    return respuesta(documento)


@router.put("/{jugador_id}", response_model=JugadorGuardado)
async def editar(jugador_id: str, perfil: EdicionJugador, db=Depends(get_database)):
    await validar_catalogos(perfil.configuracion, db)
    documento = await db.shooter_jugadores.find_one_and_update(
        {"_id": jugador_id, "version": perfil.version},
        {"$set": perfil.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if documento is not None:
        return respuesta(documento)
    if await db.shooter_jugadores.find_one({"_id": jugador_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Perfil no encontrado")
    raise HTTPException(409, "El perfil cambió. Volvé a cargarlo antes de editar")


async def asegurar_enemigo_ejemplo(db):
    """Publica el ejemplo local cuando ya está disponible su catálogo."""
    prefijo = "shooter_pdf_v1_principal_"
    mazo = [prefijo + id for id in (
        "escopeta_desesperado", "escopeta_frenetico", "escopeta_fuerte", "escopeta_rafaga",
        "rifle_basico", "pistola_basico", "defender", "elimina_bala", "escudo_gambito",
        "mitigacion", "combo", "carga_plus", "magia_blanca", "recarga_rapida", "recargar",
    )]
    arma_id = "shooter_pdf_v1_arma_escopeta"
    if await db.shooter_armas.find_one({"_id": arma_id}, {"_id": 1}) is None:
        return
    if await db.shooter_cartas.count_documents({"_id": {"$in": mazo}}) != len(mazo):
        return
    enemigo = PerfilJugador(nombre="Escopeta balanceada", tipo="enemigo",
        configuracion=Configuracion(arma_preferida="escopeta", vida_maxima=180, mazo=mazo,
            cartas=[prefijo + id for id in ("combo", "escopeta_fuerte", "defender", "recarga_rapida", "escopeta_rafaga")],
            personalidad_id="ejemplo-escopeta"))
    await db.shooter_jugadores.update_one({"_id": "ejemplo-enemigo-escopeta"},
        {"$setOnInsert": {"version": 1, **enemigo.model_dump()}}, upsert=True)
