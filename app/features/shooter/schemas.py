"""Validación de cartas y referencias a datos del combate."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, StringConstraints, TypeAdapter, field_validator, model_validator

from .catalogo import (
    ACCIONES, CATEGORIAS, COMPARADORES, DURACIONES,
)
from .definiciones import EVENTOS, VARIABLES_CONDICION, VARIABLES_NUMERICAS_COMPATIBLES

Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
CantidadPositiva = Annotated[int, Field(strict=True, gt=0, le=1000)]
Numero = Annotated[FiniteFloat, Field(strict=True)]
DEFINICIONES = {accion["id"]: accion for accion in ACCIONES}


class Modelo(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ValorFijo(Modelo):
    tipo: Literal["fijo"]
    valor: Numero


class ValorVariable(Modelo):
    tipo: Literal["variable"]
    variable: Texto
    factor: Numero = 1

    @model_validator(mode="after")
    def validar_variable(self):
        if self.variable not in VARIABLES_NUMERICAS_COMPATIBLES:
            raise ValueError("La variable debe estar en el catálogo numérico")
        return self


Valor = Annotated[ValorFijo | ValorVariable, Field(discriminator="tipo")]


class Condicion(Modelo):
    variable: Texto
    comparador: Texto
    valor: Texto | Numero | bool

    @model_validator(mode="after")
    def validar_condicion(self):
        tipo = VARIABLES_CONDICION.get(self.variable)
        tipos = {"numero": float, "texto": str, "booleano": bool}
        if tipo is None or type(self.valor) is not tipos[tipo]:
            raise ValueError("La condición debe usar una variable permitida y un valor del mismo tipo")
        if self.variable.endswith(".categoria") and self.valor not in CATEGORIAS:
            raise ValueError("El valor debe ser una categoría del catálogo")
        if self.comparador not in COMPARADORES or (
            tipo != "numero" and self.comparador not in ("igual", "distinto")
        ):
            raise ValueError("Comparador no permitido para la variable")
        return self


def validar_parametro(campo, valor):
    tipo = campo["tipo"]
    if tipo == "valor":
        return VALIDAR_VALOR.validate_python(valor).model_dump()
    if tipo == "seleccion" and valor in campo["opciones"]:
        return valor
    if tipo == "texto" and isinstance(valor, str) and 0 < len(valor.strip()) <= 160:
        return valor.strip().casefold() if campo["id"] == "filtro_arma" else valor.strip()
    if tipo == "entero" and type(valor) is int and 0 < valor <= 1000:
        return valor
    if tipo == "booleano" and type(valor) is bool:
        return valor
    raise ValueError(f"Parámetro inválido: {campo['etiqueta']}")

VALIDAR_VALOR = TypeAdapter(Valor)


def coincide(reglas, parametros):
    return any(
        all(
            parametros.get(clave) in valor if isinstance(valor, tuple) else parametros.get(clave) == valor
            for clave, valor in regla.items()
        )
        for regla in reglas
    )


class AccionCarta(Modelo):
    accion_id: Texto
    parametros: dict[str, object]
    disparador: Texto
    duracion: Texto
    turnos: CantidadPositiva | None = None
    recurrente: bool = False
    condicion: Condicion | None = None

    @model_validator(mode="after")
    def validar_accion(self):
        definicion = DEFINICIONES.get(self.accion_id)
        if definicion is None:
            raise ValueError("Acción fuera del catálogo")
        if self.disparador not in EVENTOS or self.duracion not in DURACIONES:
            raise ValueError("Disparador o duración fuera del catálogo")
        if (self.duracion == "n_turnos") != (self.turnos is not None):
            raise ValueError("Indicá el número de turnos solo para la duración por N turnos")

        habilitados = {
            campo["id"]: campo
            for campo in definicion["campos"]
            if not campo["depende_de"] or coincide(campo["depende_de"], self.parametros)
        }
        if self.parametros.keys() - habilitados.keys():
            raise ValueError("La acción contiene parámetros que no le corresponden")
        for clave, campo in habilitados.items():
            if clave in self.parametros:
                self.parametros[clave] = validar_parametro(campo, self.parametros[clave])
            elif campo["requerido"] or coincide(campo["requerido_en"], self.parametros):
                raise ValueError(f"Falta el parámetro: {campo['etiqueta']}")
        return self


class Carta(Modelo):
    nombre: Texto
    descripcion: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    arte: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2048)] = ""
    categoria: Texto
    rareza: Annotated[int, Field(strict=True, ge=1, le=4)] | None = None
    grupo_arma: Texto | None = None
    requisitos: list[Condicion] = Field(default_factory=list, max_length=20)
    acciones: list[AccionCarta] = Field(min_length=1, max_length=50)

    @field_validator("grupo_arma")
    @classmethod
    def normalizar_grupo(cls, grupo):
        return grupo.casefold() if grupo is not None else None

    @field_validator("categoria")
    @classmethod
    def validar_categoria(cls, categoria):
        if categoria not in CATEGORIAS:
            raise ValueError("La categoría debe estar en el catálogo")
        return categoria


class CartaGuardada(Carta):
    id: str


class CartaEdicion(Carta):
    version: Annotated[int, Field(strict=True, ge=1)]


class CartaResultado(CartaGuardada):
    version: int

class Efecto(Modelo):
    nombre: Texto
    descripcion: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    imagen: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2048)] = ""
    tipo: Literal["efecto", "pasiva"] = "efecto"
    acciones: list[AccionCarta] = Field(min_length=1, max_length=50)


class EfectoEdicion(Efecto):
    version: Annotated[int, Field(strict=True, ge=1)]


class EfectoResultado(EfectoEdicion):
    id: Texto
