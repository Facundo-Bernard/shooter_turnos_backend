"""Personalidades de selección de cartas y su administración."""

from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, StringConstraints, field_validator
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.database import get_database
from app.core.dependencies import get_current_admin

from .catalogo import CATEGORIAS

COLECCION_PERSONALIDADES = "shooter_personalidades"
Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Categoria = Literal["ofensiva", "defensiva", "utilidad"]


class ModeloPersonalidad(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Selector(ModeloPersonalidad):
    tipo: Literal["carta", "categoria"]
    valor: Texto

    @field_validator("valor")
    @classmethod
    def validar_selector(cls, valor, info):
        if info.data.get("tipo") == "categoria" and valor not in CATEGORIAS:
            raise ValueError("La categoría debe estar en el catálogo")
        return valor


class ReglaPersonalidad(ModeloPersonalidad):
    requiere_categorias: list[Categoria] = Field(min_length=1, max_length=len(CATEGORIAS))
    elegir: Selector
    categoria_propuesta: Categoria | None = None


class PesoPersonalidad(ModeloPersonalidad):
    selector: Selector
    peso: Annotated[FiniteFloat, Field(strict=True, ge=0, le=100)]


class EstrategiaPersonalidad(ModeloPersonalidad):
    tendencia: Literal["balanceada", "defensiva", "agresiva"] = "balanceada"
    arma_preferida: Literal["rifle", "pistola", "escopeta"] | None = None
    peso_arma: Annotated[FiniteFloat, Field(strict=True, ge=0, le=100)] = 0
    buff_primero: bool = True
    cierre_ataque_ultimo: bool = True


class NuevaPersonalidad(ModeloPersonalidad):
    nombre: Texto
    estrategia: EstrategiaPersonalidad | None = None
    sortear_al_inicio: bool = Field(default=False, strict=True)
    reglas: list[ReglaPersonalidad] = Field(default_factory=list, max_length=100)
    pesos: list[PesoPersonalidad] = Field(default_factory=list, max_length=100)


class EdicionPersonalidad(NuevaPersonalidad):
    version: Annotated[int, Field(strict=True, ge=1)]


class Personalidad(EdicionPersonalidad):
    id: Texto


PERSONALIDAD_EJEMPLO = Personalidad(
    id="ejemplo",
    version=1,
    nombre="Ejemplo",
    sortear_al_inicio=True,
    reglas=[
        ReglaPersonalidad(
            requiere_categorias=["ofensiva", "defensiva"],
            elegir=Selector(tipo="carta", valor="shooter_pdf_v1_principal_combo"),
        ),
        ReglaPersonalidad(
            requiere_categorias=["ofensiva", "defensiva"],
            elegir=Selector(tipo="categoria", valor="ofensiva"),
        ),
        ReglaPersonalidad(
            requiere_categorias=["utilidad"],
            categoria_propuesta="defensiva",
            elegir=Selector(tipo="categoria", valor="utilidad"),
        ),
    ],
    pesos=[
        PesoPersonalidad(selector=Selector(tipo="categoria", valor="ofensiva"), peso=2),
        PesoPersonalidad(selector=Selector(tipo="carta", valor="shooter_pdf_v1_principal_combo"), peso=3),
    ],
)


PERSONALIDAD_ESCOPETA = Personalidad(
    id="ejemplo-escopeta", version=1, nombre="Ejemplo · Escopeta balanceada",
    sortear_al_inicio=True,
    estrategia=EstrategiaPersonalidad(arma_preferida="escopeta", peso_arma=8),
)
EJEMPLOS = {p.id: p for p in (PERSONALIDAD_EJEMPLO, PERSONALIDAD_ESCOPETA)}


def peso_arma(estrategia, carta):
    return estrategia.peso_arma if estrategia.arma_preferida and carta.definicion.grupo_arma == estrategia.arma_preferida else 0


def armar_mano(estrategia, oferta, cantidad, azar):
    """Reparte sin reemplazo y ajusta el balance a las categorías disponibles."""
    disponibles = list(oferta)
    mano = []
    categorias = {categoria: 0 for categoria in CATEGORIAS}
    preferida = {"defensiva": "defensiva", "agresiva": "ofensiva"}.get(estrategia.tendencia)
    for _ in range(cantidad):
        candidatas = disponibles
        if estrategia.tendencia == "balanceada":
            minimo = min(categorias[c.definicion.categoria] for c in disponibles)
            candidatas = [c for c in disponibles if categorias[c.definicion.categoria] == minimo]
        pesos = [1 + peso_arma(estrategia, c) + 4 * (c.definicion.categoria == preferida) for c in candidatas]
        carta = azar.choices(candidatas, weights=pesos, k=1)[0]
        mano.append(carta)
        disponibles.remove(carta)
        categorias[carta.definicion.categoria] += 1
    return mano


def es_buff(carta):
    return carta.definicion.categoria == "utilidad" and any(
        a.duracion != "instantanea" and a.accion_id in {
            "AFECTAR_ATRIBUTO", "AFECTAR_DANO", "AFECTAR_DISPAROS", "AFECTAR_MUNICION", "APLICAR_ESTADO",
        } and a.parametros.get("objetivo", "propio") == "propio"
        for a in carta.definicion.acciones
    )


def candidatas_estrategia(estrategia, validas, azar, *, primer_turno):
    if estrategia.buff_primero and primer_turno:
        buffs = [c for c in validas if es_buff(c)]
        if buffs:
            return buffs
    ataque_y_defensa = [c for c in validas if c.definicion.categoria in {"ofensiva", "defensiva"}]
    preferida = {"defensiva": "defensiva", "agresiva": "ofensiva"}.get(estrategia.tendencia)
    if estrategia.tendencia == "balanceada":
        opciones = sorted({c.definicion.categoria for c in ataque_y_defensa})
        if len(opciones) > 1:
            preferida = azar.choice(opciones)
    favoritas = [c for c in ataque_y_defensa if c.definicion.categoria == preferida]
    return favoritas or ataque_y_defensa or validas


def coincide(selector, instancia):
    definicion = instancia.definicion
    return (definicion.id if selector.tipo == "carta" else definicion.categoria) == selector.valor


def sortear_carta(personalidad, validas, azar):
    if not validas:
        return None
    pesos = [
        1 + sum(p.peso for p in personalidad.pesos if coincide(p.selector, carta))
        + (peso_arma(personalidad.estrategia, carta) if personalidad.estrategia else 0)
        for carta in validas
    ]
    return azar.choices(validas, weights=pesos, k=1)[0]


def elegir_con_personalidad(personalidad, validas, azar, *, cartas_en_mano=None, primer_turno=False):
    """Sorteo inicial opcional, decisiones Sí/No y revisión final obligatoria."""
    if personalidad is None:
        return azar.choice(validas) if validas else None
    if isinstance(personalidad, dict):
        modelo = Personalidad if "id" in personalidad else NuevaPersonalidad
        personalidad = modelo.model_validate(personalidad)

    estrategia = personalidad.estrategia
    candidatas = validas
    if estrategia:
        candidatas = candidatas_estrategia(estrategia, validas, azar, primer_turno=primer_turno)
    propuesta = sortear_carta(personalidad, candidatas, azar) if personalidad.sortear_al_inicio else None
    categorias = {c.definicion.categoria for c in validas}
    for regla in personalidad.reglas:
        if regla.categoria_propuesta and (
            propuesta is None or propuesta.definicion.categoria != regla.categoria_propuesta
        ):
            continue
        if set(regla.requiere_categorias) <= categorias:
            candidata = next((c for c in validas if coincide(regla.elegir, c)), None)
            if candidata is not None:
                propuesta = candidata
                break
    if propuesta is None and not personalidad.sortear_al_inicio:
        propuesta = sortear_carta(personalidad, candidatas, azar)
    if estrategia and estrategia.cierre_ataque_ultimo and cartas_en_mano == 2 and "ofensiva" in categorias:
        preparacion = [c for c in validas if c.definicion.categoria != "ofensiva"]
        if preparacion:
            propuesta = preparacion[0]
    return propuesta if any(c is propuesta for c in validas) else None


def personalidad_respuesta(documento):
    return Personalidad(id=documento["_id"], **{k: v for k, v in documento.items() if k != "_id"})


async def obtener_personalidad(db, id):
    """Obtiene una definición guardada o el ejemplo virtual si aún no se editó."""
    if not id:
        return None
    documento = await db[COLECCION_PERSONALIDADES].find_one({"_id": id})
    if documento is not None:
        return personalidad_respuesta(documento)
    return EJEMPLOS[id].model_copy(deep=True) if id in EJEMPLOS else None


router = APIRouter(
    prefix="/api/admin/shooter/personalidades",
    tags=["Shooter por turnos - Personalidades"],
    dependencies=[Depends(get_current_admin)],
)


def coleccion(db=Depends(get_database)):
    return db[COLECCION_PERSONALIDADES]


@router.get("", response_model=list[Personalidad])
async def listar_personalidades(personalidades=Depends(coleccion)):
    documentos = [personalidad_respuesta(d) async for d in personalidades.find().sort([("nombre", 1), ("_id", 1)])]
    guardados = {p.id for p in documentos}
    return [p.model_copy(deep=True) for id, p in EJEMPLOS.items() if id not in guardados] + documentos


@router.get("/{personalidad_id}", response_model=Personalidad)
async def leer_personalidad(personalidad_id: str, db=Depends(get_database)):
    personalidad = await obtener_personalidad(db, personalidad_id)
    if personalidad is None:
        raise HTTPException(404, "Personalidad no encontrada")
    return personalidad


@router.post("", response_model=Personalidad, status_code=201)
async def crear_personalidad(solicitud: NuevaPersonalidad, personalidades=Depends(coleccion)):
    documento = {"_id": uuid4().hex, **solicitud.model_dump(), "version": 1}
    await personalidades.insert_one(documento)
    return personalidad_respuesta(documento)


@router.put("/{personalidad_id}", response_model=Personalidad)
async def editar_personalidad(
    personalidad_id: str, solicitud: EdicionPersonalidad, personalidades=Depends(coleccion),
):
    documento = await personalidades.find_one_and_update(
        {"_id": personalidad_id, "version": solicitud.version},
        {"$set": solicitud.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if documento is not None:
        return personalidad_respuesta(documento)

    # La primera edición materializa el ejemplo virtual. Una inserción concurrente
    # gana y las restantes reciben el mismo conflicto que cualquier edición vieja.
    if personalidad_id in EJEMPLOS and solicitud.version == 1:
        documento = {"_id": personalidad_id, **solicitud.model_dump(exclude={"version"}), "version": 2}
        try:
            await personalidades.insert_one(documento)
        except DuplicateKeyError:
            pass
        else:
            return personalidad_respuesta(documento)

    if await personalidades.find_one({"_id": personalidad_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Personalidad no encontrada")
    raise HTTPException(409, "La personalidad cambió desde que la abriste. Volvé a cargarla.")
