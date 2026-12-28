"""Catálogo administrativo de objetos independientes del catálogo de cartas."""

from typing import Annotated
from uuid import uuid4

from fastapi import Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, StrictInt, model_validator

from app.core.database import get_database

from .items_acciones import ids_acciones, ATRIBUTOS_EFECTIVOS, REGLAS_POR_EVENTO

Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]


class Item(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nombre: Texto
    descripcion: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    rareza: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] = ""
    imagen: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2048)] = ""
    idacciones: list[Texto] = Field(default_factory=list, max_length=50)

    parametros: dict[str, dict[str, StrictInt]] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validar_parametros(self):
        if self.parametros.keys() - set(self.idacciones):
            raise ValueError("Hay parámetros de acciones no seleccionadas")
        for id in self.idacciones:
            accion = ATRIBUTOS_EFECTIVOS.get(id) or REGLAS_POR_EVENTO[id]
            campos = accion.get("parametros", {})
            valores = self.parametros.get(id, {})
            if valores.keys() - campos.keys():
                raise ValueError(f"Parámetro desconocido para {id}")
            for clave, campo in campos.items():
                valor = valores.get(clave, campo["valor"])
                if not campo["minimo"] <= valor <= campo["maximo"]:
                    raise ValueError(f"{id}: {clave} fuera de rango")
                self.parametros.setdefault(id, {})[clave] = valor
        return self

    @field_validator("rareza")
    @classmethod
    def quitar_marcador_de_rareza(cls, rareza):
        return "" if rareza.casefold() == "por definir" else rareza

    @field_validator("idacciones")
    @classmethod
    def validar_acciones(cls, ids):
        if len(ids) != len(set(ids)):
            raise ValueError("No se pueden repetir acciones")
        if set(ids) - ids_acciones():
            raise ValueError("El objeto referencia acciones fuera del registro")
        return ids


class ItemEdicion(Item):
    version: Annotated[int, Field(strict=True, ge=1)]


class ItemResultado(ItemEdicion):
    id: str


def collection(db=Depends(get_database)):
    return db["shooter_items"]


def resultado(doc):
    return ItemResultado(id=doc["_id"], **{k: v for k, v in doc.items() if k != "_id"})


def nuevo_documento(item):
    return {"_id": uuid4().hex, **item.model_dump(), "version": 1}
