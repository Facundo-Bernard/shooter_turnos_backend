"""API administrativa de las cartas del shooter por turnos."""

from uuid import uuid4
import hashlib
import json
import os

from starlette.concurrency import run_in_threadpool
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.core.database import get_database
from app.core.dependencies import get_current_admin

from .armas import collection as coleccion_armas, resultado as arma_respuesta
from .items import Item, ItemEdicion, ItemResultado, collection as coleccion_items, resultado as item_respuesta, nuevo_documento
from .items_acciones import acciones_disponibles
from .grafo_mano import GRAFO_MANO
from .combate_simulador import Combate, CombateSimulador
from .personalidades import obtener_personalidad
from . import sesiones
from .simulacion import CARTAS_RETIRADAS, GRAFO, Motor, Simulacion, simular_mano
from .simulacion_ejemplo import ejemplo
from .simulacion_grafo import OPERACIONES, ValidarGrafo, NuevoGrafo, EdicionGrafo
from .catalogo import ACCIONES, CATEGORIAS, COMPARADORES, DURACIONES
from .catalogos_documentos import COLECCION_CATALOGOS, asegurar_catalogo, insertar_catalogo_actual
from .definiciones import EVENTOS, VARIABLES_CONDICION, VARIABLES_NUMERICAS
from .estados import Preview, simular
from .schemas import Carta, CartaEdicion, CartaResultado, Efecto, EfectoEdicion, EfectoResultado

TAG = "Shooter por turnos - Administración"
router = APIRouter(prefix="/api/admin/shooter", tags=[TAG], dependencies=[Depends(get_current_admin)])


def coleccion(db: AsyncIOMotorDatabase = Depends(get_database)):
    return db["shooter_cartas"]


def coleccion_efectos(db: AsyncIOMotorDatabase = Depends(get_database)):
    return db["shooter_efectos"]


def efecto_respuesta(documento):
    return EfectoResultado(id=documento["_id"], **{k: v for k, v in documento.items() if k != "_id"})


def referencias_de_estado(acciones):
    return {
        (accion["parametros"]["estado_id"], accion["parametros"]["portador"])
        for accion in acciones if accion["accion_id"] == "APLICAR_ESTADO"
    }


async def validar_referencias(acciones, efectos, anteriores=()):
    referencias = referencias_de_estado(accion.model_dump() for accion in acciones)
    ids = {id for id, _ in referencias - referencias_de_estado(anteriores)}
    if ids:
        conocidos = await efectos.count_documents({"_id": {"$in": list(ids)}})
        if conocidos != len(ids):
            raise HTTPException(422, "APLICAR_ESTADO referencia un efecto o pasiva que no existe")


def coleccion_catalogos(db: AsyncIOMotorDatabase = Depends(get_database)):
    return db[COLECCION_CATALOGOS]


async def obtener_documento_catalogo(catalogos, id):
    try:
        documento = await catalogos.find_one({"_id": id})
        if documento is None:
            documento = await asegurar_catalogo(catalogos, id)
    except PyMongoError as error:
        raise HTTPException(503, "Catálogo temporalmente no disponible") from error
    return {"id": documento["_id"], "version": documento["version"], "definiciones": documento["definiciones"]}


@router.get("/momentos")
async def obtener_momentos(catalogos=Depends(coleccion_catalogos)):
    return await obtener_documento_catalogo(catalogos, "momentos")


@router.get("/variables")
async def obtener_variables(catalogos=Depends(coleccion_catalogos)):
    return await obtener_documento_catalogo(catalogos, "variables")


def carta_respuesta(documento):
    return CartaResultado(id=documento["_id"], **{k: v for k, v in documento.items() if k != "_id"})


@router.post("/catalogo/cargar")
async def cargar_catalogo_actual(restaurar: bool = False, db: AsyncIOMotorDatabase = Depends(get_database)):
    if restaurar and not os.environ.get("SHOOTER_LOCAL_PORT"):
        raise HTTPException(403, "La restauración completa está disponible en Docker local")
    try:
        return {"colecciones": await insertar_catalogo_actual(db, restaurar=restaurar)}
    except (PyMongoError, OSError, ValueError) as error:
        raise HTTPException(503, "No se pudo completar la carga. Podés reintentar.") from error


@router.get("/catalogo")
async def obtener_catalogo():
    return {
        "acciones": ACCIONES,
        "categorias": CATEGORIAS,
        "eventos": EVENTOS,
        "duraciones": DURACIONES,
        "comparadores": COMPARADORES,
        "variables_numericas": VARIABLES_NUMERICAS,
        "variables_condicion": VARIABLES_CONDICION,
    }


@router.get("/cartas", response_model=list[CartaResultado])
async def listar_cartas(
    skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=100), cartas=Depends(coleccion),
    solo_jugables: bool = False,
):
    filtro = {"_id": {"$nin": sorted(CARTAS_RETIRADAS)}} if solo_jugables else {}
    cursor = (cartas.find(filtro) if solo_jugables else cartas.find()).sort([("nombre", 1), ("_id", 1)]).skip(skip).limit(limit)
    return [carta_respuesta(documento) async for documento in cursor]


@router.post("/cartas", response_model=CartaResultado, status_code=201)
async def crear_carta(carta: Carta, cartas=Depends(coleccion), efectos=Depends(coleccion_efectos)):
    await validar_referencias(carta.acciones, efectos)
    documento = {"_id": uuid4().hex, **carta.model_dump(), "version": 1}
    await cartas.insert_one(documento)
    return carta_respuesta(documento)


@router.put("/cartas/{carta_id}", response_model=CartaResultado)
async def editar_carta(carta_id: str, carta: CartaEdicion, cartas=Depends(coleccion), efectos=Depends(coleccion_efectos)):
    if any(accion.accion_id == "APLICAR_ESTADO" for accion in carta.acciones):
        anterior = await cartas.find_one({"_id": carta_id, "version": carta.version}, {"acciones": 1})
        if anterior is not None:
            await validar_referencias(carta.acciones, efectos, anterior["acciones"])
    documento = await cartas.find_one_and_update(
        {"_id": carta_id, "version": carta.version},
        {"$set": carta.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if documento is not None:
        return carta_respuesta(documento)
    if await cartas.find_one({"_id": carta_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Carta no encontrada")
    raise HTTPException(409, "La carta cambió desde que la abriste. Volvé a cargarla.")

@router.get("/items/acciones")
async def acciones_items():
    return acciones_disponibles()


@router.get("/items", response_model=list[ItemResultado])
async def listar_items(skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=100), items=Depends(coleccion_items)):
    return [item_respuesta(doc) async for doc in items.find().sort([("nombre", 1), ("_id", 1)]).skip(skip).limit(limit)]


@router.post("/items", response_model=ItemResultado, status_code=201)
async def crear_item(item: Item, items=Depends(coleccion_items)):
    doc = nuevo_documento(item)
    await items.insert_one(doc)
    return item_respuesta(doc)


@router.put("/items/{item_id}", response_model=ItemResultado)
async def editar_item(item_id: str, item: ItemEdicion, items=Depends(coleccion_items)):
    doc = await items.find_one_and_update(
        {"_id": item_id, "version": item.version},
        {"$set": item.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if doc is not None:
        return item_respuesta(doc)
    if await items.find_one({"_id": item_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Objeto no encontrado")
    raise HTTPException(409, "El objeto cambió desde que lo abriste. Volvé a cargarlo.")


@router.get("/efectos", response_model=list[EfectoResultado])
async def listar_efectos(efectos=Depends(coleccion_efectos)):
    return [efecto_respuesta(documento) async for documento in efectos.find().sort([("nombre", 1), ("_id", 1)])]


@router.post("/efectos", response_model=EfectoResultado, status_code=201)
async def crear_efecto(efecto: Efecto, efectos=Depends(coleccion_efectos)):
    await validar_referencias(efecto.acciones, efectos)
    documento = {"_id": uuid4().hex, **efecto.model_dump(), "version": 1}
    await efectos.insert_one(documento)
    return efecto_respuesta(documento)


@router.put("/efectos/{efecto_id}", response_model=EfectoResultado)
async def editar_efecto(efecto_id: str, efecto: EfectoEdicion, efectos=Depends(coleccion_efectos)):
    await validar_referencias(efecto.acciones, efectos)
    documento = await efectos.find_one_and_update(
        {"_id": efecto_id, "version": efecto.version},
        {"$set": efecto.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if documento is not None:
        return efecto_respuesta(documento)
    if await efectos.find_one({"_id": efecto_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Efecto no encontrado")
    raise HTTPException(409, "El efecto cambió desde que lo abriste. Volvé a cargarlo.")


@router.post("/preview")
async def previsualizar(preview: Preview, efectos=Depends(coleccion_efectos)):
    catalogo = {
        documento["_id"]: efecto_respuesta(documento)
        async for documento in efectos.find()
    }
    for id in preview.pasivas:
        if id not in catalogo or catalogo[id].tipo != "pasiva":
            raise HTTPException(422, f"Pasiva desconocida: {id}")
    return simular(preview, catalogo)


@router.get("/simulador/grafo")
async def grafo_simulador():
    return GRAFO


@router.get("/simulador/grafo-mano")
async def grafo_mano_simulador():
    return GRAFO_MANO


@router.get("/simulador/ejemplo")
async def ejemplo_simulador():
    return ejemplo()


@router.post("/simulador")
async def ejecutar_simulador(
    solicitud: Simulacion, cartas=Depends(coleccion), armas=Depends(coleccion_armas),
    efectos=Depends(coleccion_efectos),
):
    return await resolver_simulador(solicitud, cartas, armas, efectos)


@router.post("/simulador/combate")
async def ejecutar_simulador_completo(
    solicitud: CombateSimulador, cartas=Depends(coleccion), armas=Depends(coleccion_armas),
    efectos=Depends(coleccion_efectos),
):
    return await resolver_simulador(solicitud, cartas, armas, efectos)


@router.post("/simulador/sesiones")
async def iniciar_sesion(solicitud: Simulacion | CombateSimulador, admin=Depends(get_current_admin),
                         cartas=Depends(coleccion), armas=Depends(coleccion_armas), efectos=Depends(coleccion_efectos)):
    if not solicitud.interactiva or solicitud.jugadas or solicitud.decisiones or (
        isinstance(solicitud, CombateSimulador) and (solicitud.selecciones_mano or solicitud.selecciones_items)
    ):
        raise HTTPException(422, "La sesión requiere una mesa interactiva nueva.")
    return await resolver_simulador(solicitud, cartas, armas, efectos, admin=admin)


@router.post("/simulador/sesiones/{clave}/rival")
def preparar_rival(clave: str, version: int = Body(embed=True, ge=0), admin=Depends(get_current_admin)):
    return sesiones.preparar_rival(clave, admin, version)


@router.post("/simulador/sesiones/{clave}")
def avanzar_sesion(clave: str, decision: sesiones.Decision, admin=Depends(get_current_admin)):
    return sesiones.compactar(sesiones.avanzar(clave, admin, decision))


@router.delete("/simulador/sesiones/{clave}")
def cerrar_sesion(clave: str, admin=Depends(get_current_admin)):
    sesion = sesiones.buscar(clave, admin)
    with sesion.bloqueo:
        sesiones.liberar(clave)
    return {"cerrada": True}


async def resolver_simulador(solicitud, cartas, armas, efectos, *, admin=None):
    ids_items = set(solicitud.jugador.items) | set(solicitud.enemigo.items)
    ofrece_items = isinstance(solicitud, CombateSimulador) and solicitud.modo_juego == "items"
    items_simulacion = {}
    if ids_items or ofrece_items:
        items = get_database()["shooter_items"]
        filtro = {} if ofrece_items else {"_id": {"$in": list(ids_items)}}
        try:
            items_simulacion = {d["_id"]: item_respuesta(d) async for d in items.find(filtro)}
        except PyMongoError as error:
            raise HTTPException(503, "Catálogo temporalmente no disponible") from error
        faltantes = ids_items - items_simulacion.keys()
        if faltantes:
            raise HTTPException(422, "Objetos desconocidos: " + ", ".join(sorted(faltantes)))
    if solicitud.ejemplo:
        datos = ejemplo()
        cartas_mano = {c.id: c for c in datos["cartas"]}
        armas_mano = {a.id: a for a in datos["armas"]}
        efectos_mano = {e.id: e for e in datos["pasivas"]}
    else:
        # Se leen una vez, antes de elegir cartas. El motor no consulta ni escribe Mongo.
        try:
            cartas_mano = {d["_id"]: carta_respuesta(d) async for d in cartas.find()}
            armas_mano = {d["_id"]: arma_respuesta(d) async for d in armas.find()}
            efectos_mano = {d["_id"]: efecto_respuesta(d) async for d in efectos.find()}
        except PyMongoError as error:
            raise HTTPException(503, "Catálogo temporalmente no disponible") from error
    personalidad = None
    if solicitud.enemigo.personalidad_id:
        try:
            personalidad = await obtener_personalidad(get_database(), solicitud.enemigo.personalidad_id)
        except PyMongoError as error:
            raise HTTPException(503, "Personalidades temporalmente no disponibles") from error
        if personalidad is None:
            raise HTTPException(422, "La personalidad del enemigo ya no está disponible")
    catalogo_firma = {
        "cartas": {k:v.model_dump() for k,v in cartas_mano.items()},
        "armas": {k:v.model_dump() for k,v in armas_mano.items()},
        "efectos": {k:v.model_dump() for k,v in efectos_mano.items()},
    }
    if items_simulacion:
        catalogo_firma["items"] = {k:v.model_dump() for k,v in items_simulacion.items()}
    if personalidad is not None:
        catalogo_firma["personalidad"] = personalidad.model_dump()
    firma = hashlib.sha256(json.dumps(catalogo_firma, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    if solicitud.firma_catalogo and solicitud.firma_catalogo != firma:
        raise HTTPException(409, "El catálogo cambió. Iniciá otra mesa para usar las definiciones actualizadas.")
    try:
        if admin is not None:
            clase = Combate if isinstance(solicitud, CombateSimulador) else Motor
            partida = clase(solicitud, cartas_mano, armas_mano, efectos_mano, items=items_simulacion, personalidad=personalidad)
            resultado = sesiones.compactar(await run_in_threadpool(sesiones.crear, partida, admin))
        elif isinstance(solicitud, CombateSimulador):
            resultado = Combate(solicitud, cartas_mano, armas_mano, efectos_mano, items=items_simulacion, personalidad=personalidad).ejecutar()
        else:
            resultado = simular_mano(solicitud, cartas_mano, armas_mano, efectos_mano, items=items_simulacion, personalidad=personalidad)
        resultado["firma_catalogo"] = firma
        resultado["personalidad_enemigo"] = personalidad.nombre if personalidad else None
        return resultado
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@router.get("/simulador/operaciones")
async def operaciones_simulador():
    return list(OPERACIONES.values())


@router.post("/simulador/validar")
async def validar_grafo_simulador(solicitud: ValidarGrafo):
    return {"valido": True}


def coleccion_grafos(db=Depends(get_database)):
    return db["shooter_grafos"]


def grafo_respuesta(documento):
    return {"id": documento["_id"], **{k: v for k, v in documento.items() if k != "_id"}}


@router.get("/simulador/grafos")
async def listar_grafos_simulador(grafos=Depends(coleccion_grafos)):
    return [grafo_respuesta(d) async for d in grafos.find().sort([("nombre", 1), ("_id", 1)])]


@router.post("/simulador/grafos", status_code=201)
async def crear_grafo_simulador(solicitud: NuevoGrafo, grafos=Depends(coleccion_grafos)):
    documento = {"_id": uuid4().hex, **solicitud.model_dump(), "version": 1}
    await grafos.insert_one(documento)
    return grafo_respuesta(documento)


@router.put("/simulador/grafos/{grafo_id}")
async def editar_grafo_simulador(grafo_id: str, solicitud: EdicionGrafo, grafos=Depends(coleccion_grafos)):
    documento = await grafos.find_one_and_update(
        {"_id": grafo_id, "version": solicitud.version},
        {"$set": solicitud.model_dump(exclude={"version"}), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if documento is not None:
        return grafo_respuesta(documento)
    if await grafos.find_one({"_id": grafo_id}, {"_id": 1}) is None:
        raise HTTPException(404, "Grafo no encontrado")
    raise HTTPException(409, "El grafo cambió desde que lo abriste. Volvé a cargarlo antes de guardar.")
