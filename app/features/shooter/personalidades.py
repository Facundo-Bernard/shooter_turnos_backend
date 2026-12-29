"""Personalidades de selección de cartas y su administración."""

from collections import Counter
from itertools import combinations
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, StringConstraints, field_validator, model_validator
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.database import get_database
from app.core.dependencies import get_current_admin

from .catalogo import CATEGORIAS

COLECCION_PERSONALIDADES = "shooter_personalidades"
Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Categoria = Literal["ofensiva", "defensiva", "utilidad"]
TipoBasico = Literal["buff", "ataque", "defensa"]
PorcentajeEntero = Annotated[int, Field(strict=True, ge=0, le=100)]
Bloque = Literal[
    "defender_ultimo_ataque", "buff_inicial", "vida_baja", "vida_critica", "buff_antes_ataque", "rival_con_buffs",
]
CUOTAS = {"defensivo": {"ataque": 1, "buff": 2, "escudo": 3},
          "ofensivo": {"ataque": 3, "buff": 3, "escudo": 0}}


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


class PesosBasicos(ModeloPersonalidad):
    buff: PorcentajeEntero = 70
    ataque: PorcentajeEntero = 20
    defensa: PorcentajeEntero = 10
    descuento_buff: PorcentajeEntero = 20
    descuento_ataque: PorcentajeEntero = 10
    descuento_defensa: PorcentajeEntero = 10

    @model_validator(mode="after")
    def validar_total(self):
        if self.buff + self.ataque + self.defensa != 100:
            raise ValueError("Los pesos básicos deben sumar 100")
        return self


class EstrategiaPersonalidad(ModeloPersonalidad):
    tendencia: Literal["balanceada", "defensiva", "agresiva"] = "balanceada"
    enfoque: Literal["balanceado", "defensivo", "ofensivo"] | None = None
    mejor_estrategia: bool = False
    bloques: list[Bloque] = Field(default_factory=list, max_length=6)
    pesos_basicos: PesosBasicos = Field(default_factory=PesosBasicos)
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
    estrategia=EstrategiaPersonalidad(enfoque="balanceado", arma_preferida="escopeta", peso_arma=8,
                                     bloques=["buff_inicial", "buff_antes_ataque"]),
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


def tipo_basico(carta) -> TipoBasico | None:
    categoria = carta.definicion.categoria
    if categoria == "ofensiva":
        return "ataque"
    if categoria == "defensiva":
        return "defensa"
    return "buff" if es_buff(carta) else None


def sortear_basica(estrategia, validas, azar, *, ultima: TipoBasico | None, repeticiones: int):
    """Sortea una categoría jugable según la racha recibida y elige una carta de ella."""
    grupos = {"buff": [], "ataque": [], "defensa": []}
    for carta in validas:
        tipo = tipo_basico(carta)
        if tipo is not None:
            grupos[tipo].append(carta)
    tipos = [tipo for tipo, cartas in grupos.items() if cartas]
    if not tipos:
        return None
    if len(tipos) == 1:
        return sortear_carta(None, grupos[tipos[0]], azar)

    configuracion = estrategia.pesos_basicos
    pesos = {tipo: getattr(configuracion, tipo) for tipo in tipos}
    if ultima is not None and repeticiones > 0:
        descuento = min(getattr(configuracion, ultima), repeticiones * getattr(configuracion, f"descuento_{ultima}"))
        restantes = [tipo for tipo in tipos if tipo != ultima]
        if ultima in pesos:
            pesos[ultima] -= descuento
        for tipo in restantes:
            pesos[tipo] += descuento / len(restantes)
    valores = list(pesos.values())
    tipo = azar.choices(tipos, weights=valores, k=1)[0] if any(valores) else azar.choice(tipos)
    return sortear_carta(None, grupos[tipo], azar)


def tipo_de_carta(carta):
    tipo = tipo_basico(carta)
    return "escudo" if tipo == "defensa" else tipo or "otra"


def cuotas_enfoque(estrategia, cantidad):
    if estrategia.enfoque == "balanceado":
        return {categoria: cantidad / 3 for categoria in CATEGORIAS}
    return {tipo: cantidad * parte / 6 for tipo, parte in CUOTAS[estrategia.enfoque].items()}


def clave_enfoque(estrategia):
    return (lambda carta: carta.definicion.categoria) if estrategia.enfoque == "balanceado" else tipo_de_carta


def manos_por_enfoque(estrategia, oferta, cantidad):
    """Entrega todas las manos de la oferta con el menor desvío posible de la cuota."""
    clasificar = clave_enfoque(estrategia)
    cuotas = cuotas_enfoque(estrategia, cantidad)
    mejor, candidatas = float("inf"), []
    for mano in combinations(oferta, cantidad):
        cuenta = Counter(map(clasificar, mano))
        desvio = sum(abs(cuenta[tipo] - cuota) for tipo, cuota in cuotas.items()) + cuenta["otra"]
        if desvio < mejor - 1e-9:
            mejor, candidatas = desvio, []
        if abs(desvio - mejor) < 1e-9:
            candidatas.append(mano)
    return candidatas


def es_cura(carta):
    return any(a.accion_id == "AFECTAR_VIDA" and a.parametros["objetivo"] == "propio"
               and a.parametros["operacion"] == "sumar" for a in carta.definicion.acciones)


def aplicar_bloques(estrategia, validas, *, turno, mano, vida, buffs_rival, mano_rival=(), explicar=lambda _: None):
    """La primera regla aplicable limita la selección a cartas jugables."""
    bloques = estrategia.bloques
    if "defender_ultimo_ataque" in bloques and len(mano_rival) == 1 and tipo_basico(mano_rival[0]) == "ataque":
        candidatas = [c for c in validas if tipo_basico(c) == "defensa"]
        accion = "Eligió una defensa" if candidatas else "Pasó porque no tenía una defensa jugable"
        explicar(f"{accion} cuando te quedaba un solo ataque.")
        return candidatas
    if "vida_critica" in bloques and vida <= .2:
        candidatas = [c for c in validas if tipo_de_carta(c) == "ataque"]
        if candidatas:
            explicar("Con 20 % de vida o menos, priorizó atacar.")
            return candidatas
    if "rival_con_buffs" in bloques and buffs_rival > 2:
        candidatas = [c for c in validas if tipo_de_carta(c) == "escudo"]
        if candidatas:
            explicar("Como tenías más de dos mejoras activas, priorizó defenderse.")
            return candidatas
    if "vida_baja" in bloques and vida < .5:
        candidatas = [c for c in validas if es_cura(c) or tipo_de_carta(c) == "escudo"]
        if candidatas:
            explicar("Con menos del 50 % de vida, priorizó curarse o defenderse.")
            return candidatas
    if "buff_inicial" in bloques and turno == 1:
        candidatas = [c for c in validas if es_buff(c)]
        if candidatas:
            explicar("En el primer turno, priorizó jugar una mejora.")
            return candidatas
    if "buff_antes_ataque" in bloques and len(mano) == 2 and any(tipo_de_carta(c) == "ataque" for c in mano):
        candidatas = [c for c in validas if es_buff(c)]
        if candidatas:
            explicar("Le quedaban una mejora y un ataque. Jugó la mejora primero.")
            return candidatas
    return validas


def coincide(selector, instancia):
    definicion = instancia.definicion
    return (definicion.id if selector.tipo == "carta" else definicion.categoria) == selector.valor


def sortear_carta(personalidad, validas, azar, *, arma_preferida=None):
    if not validas:
        return None
    if personalidad is None and arma_preferida is None:
        return azar.choice(validas)
    selectores = personalidad.pesos if personalidad else ()
    pesos = [
        1 + sum(p.peso for p in selectores if coincide(p.selector, carta))
        + (arma_preferida is not None and carta.definicion.grupo_arma == arma_preferida)
        for carta in validas
    ]
    return azar.choices(validas, weights=pesos, k=1)[0]


def elegir_con_personalidad(
    personalidad, validas, azar, *, cartas_en_mano=None, primer_turno=False, ultima=None, repeticiones=0,
    explicar=lambda _: None,
):
    """Sorteo inicial opcional, decisiones Sí/No y revisión final obligatoria."""
    if personalidad is None:
        return azar.choice(validas) if validas else None
    if isinstance(personalidad, dict):
        modelo = Personalidad if "id" in personalidad else NuevaPersonalidad
        personalidad = modelo.model_validate(personalidad)

    estrategia = personalidad.estrategia
    candidatas = validas
    if estrategia and not estrategia.enfoque:
        candidatas = candidatas_estrategia(estrategia, validas, azar, primer_turno=primer_turno)
    def proponer():
        if not candidatas:
            return None
        if estrategia and estrategia.enfoque:
            basica = sortear_basica(estrategia, candidatas, azar, ultima=ultima, repeticiones=repeticiones)
            if basica is not None:
                explicar(f"El sorteo por pesos de la jugada básica eligió la categoría {tipo_basico(basica)}.")
                return basica
        explicar("Salió en el sorteo de cartas jugables con los pesos de la personalidad.")
        return sortear_carta(personalidad, candidatas, azar)

    propuesta = proponer() if personalidad.sortear_al_inicio else None
    categorias = {c.definicion.categoria for c in validas}
    for numero, regla in enumerate(personalidad.reglas, 1):
        if regla.categoria_propuesta and (
            propuesta is None or propuesta.definicion.categoria != regla.categoria_propuesta
        ):
            continue
        if set(regla.requiere_categorias) <= categorias:
            candidata = next((c for c in validas if coincide(regla.elegir, c)), None)
            if candidata is not None:
                propuesta = candidata
                explicar(f"Se cumplió la decisión {numero} del grafo de personalidad y esa regla eligió la carta.")
                break
    if propuesta is None and not personalidad.sortear_al_inicio:
        propuesta = proponer()
    if estrategia and not estrategia.enfoque and estrategia.cierre_ataque_ultimo and cartas_en_mano == 2 and "ofensiva" in categorias:
        preparacion = [c for c in validas if c.definicion.categoria != "ofensiva"]
        if preparacion:
            propuesta = preparacion[0]
            explicar("Le quedaban dos cartas. Preparó la jugada antes de gastar el último ataque.")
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
