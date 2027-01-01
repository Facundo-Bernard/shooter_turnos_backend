"""Catálogo administrativo de armas del shooter."""
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.database import get_database
from app.core.dependencies import get_current_admin
from app.features.narrative.admin.image_service import procesar_y_guardar_imagen_narrativa

router = APIRouter(prefix="/api/admin/shooter/armas", tags=["Shooter por turnos - Administración"],
                   dependencies=[Depends(get_current_admin)])


class Arma(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    dano_base: Annotated[float, Field(gt=0, allow_inf_nan=False)]
    balas_base: Annotated[int, Field(strict=True, gt=0)]
    imagen: Annotated[str, Field(max_length=2048)] = ""


class ArmaEdicion(Arma):
    version: Annotated[int, Field(strict=True, ge=1)]


class ArmaResultado(ArmaEdicion):
    id: str


def collection(db=Depends(get_database)):
    return db["shooter_armas"]


def resultado(doc):
    return ArmaResultado(id=doc["_id"], **{k: v for k, v in doc.items() if k != "_id"})


@router.post("/upload-imagen")
async def subir_imagen(file: UploadFile = File(...)):
    # Mismo procesamiento WebP y almacenamiento que Kings Court.
    return await procesar_y_guardar_imagen_narrativa(file=file, categoria="armas")


@router.get("", response_model=list[ArmaResultado])
async def listar(skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=100), armas=Depends(collection)):
    return [resultado(doc) async for doc in armas.find().sort([("nombre", 1), ("_id", 1)]).skip(skip).limit(limit)]


@router.post("", response_model=ArmaResultado, status_code=201)
async def crear(arma: Arma, armas=Depends(collection)):
    doc = {"_id": uuid4().hex, **arma.model_dump(), "version": 1}
    await armas.insert_one(doc)
    return resultado(doc)


@router.get("/{arma_id}", response_model=ArmaResultado)
async def obtener(arma_id: str, armas=Depends(collection)):
    doc = await armas.find_one({"_id": arma_id})
    if not doc:
        raise HTTPException(404, "Arma inexistente")
    return resultado(doc)


@router.put("/{arma_id}", response_model=ArmaResultado)
async def editar(arma_id: str, arma: ArmaEdicion, armas=Depends(collection)):
    from pymongo import ReturnDocument
    doc = await armas.find_one_and_update(
        {"_id": arma_id, "version": arma.version},
        {"$set": arma.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if doc:
        return resultado(doc)
    if not await armas.find_one({"_id": arma_id}):
        raise HTTPException(404, "Arma inexistente")
    raise HTTPException(409, "El arma cambió. Recargá antes de guardar.")
