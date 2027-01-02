"""Plantillas de probabilidad e instancias navegables del editor Shooter."""

from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool, StringConstraints, model_validator
from pymongo import ReturnDocument

from app.core.database import get_database
from app.core.dependencies import get_current_admin

router = APIRouter(prefix="/api/admin/shooter", tags=["Shooter por turnos - Mapas"],
                   dependencies=[Depends(get_current_admin)])

Celda = Annotated[int, Field(strict=True, ge=0, lt=2500)]
Porcentaje = Annotated[int, Field(strict=True, ge=0, le=100)]
Id = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{32}$")]
MAX_TIPOS_HABITACION = 20
FormaVecinos = Literal["callejon", "recta", "esquina", "t", "cruce"]
MarcaVecino = StrictBool | None
FilaVecinos = tuple[MarcaVecino, MarcaVecino, MarcaVecino]
PatronVecinos = tuple[FilaVecinos, tuple[MarcaVecino, Literal[True], MarcaVecino], FilaVecinos]


class TipoHabitacion(BaseModel):
    nombre: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    color: Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
    profundidad_minima: int = Field(strict=True, ge=0, le=2499)
    ubicacion: Literal["profundidad", "final_pasillo"] = "profundidad"
    probabilidad: Porcentaje
    maximo: int = Field(strict=True, ge=0, le=2500)
    intersecciones: Literal["permitidas", "solo", "excluidas"] = "permitidas"
    incluir_intersecciones_principales: bool = False
    vecinos: list[FormaVecinos] | None = Field(default=None, max_length=5)
    patron_vecinos: PatronVecinos | None = None
    unir_2x2: bool = False

    @model_validator(mode="after")
    def validar_profundidad(self):
        if self.profundidad_minima == 0 and not self.unir_2x2:
            raise ValueError("La profundidad cero requiere un bloque 2×2")
        return self

    def formas_permitidas(self):
        if self.vecinos is not None:
            return self.vecinos
        if self.intersecciones == "solo":
            return ["t", "cruce"]
        if self.intersecciones == "excluidas":
            return ["callejon", "recta", "esquina"]
        return []


class UbicacionHabitacion(BaseModel):
    celda: Celda
    tipo: int = Field(strict=True, ge=0, lt=MAX_TIPOS_HABITACION)
    celdas: tuple[Celda, Celda, Celda, Celda] | None = None


class EnsancheCruce(BaseModel):
    celda: Celda
    celdas: tuple[Celda, Celda, Celda, Celda]


class ParametrosMapa(BaseModel):
    whitePaths: int = Field(ge=1, le=8)
    separation: int = Field(ge=1, le=6)
    variation: Porcentaje
    branches: Porcentaje
    branchLength: int = Field(ge=2, le=30)
    reconnect: Porcentaje
    intersecciones2x2: Porcentaje = 0
    gap: int = Field(ge=0, le=6)
    spread: Porcentaje
    turns: Porcentaje
    autoPoints: bool
    relocate: bool


class Heatmap(BaseModel):
    nombre: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    lado: int = Field(ge=8, le=50)
    tonos: list[Literal[0, 5, 20, 100]] = Field(max_length=2500)
    gris_oscuro: Porcentaje
    gris_claro: Porcentaje
    extremos: tuple[Celda, Celda] | None = None
    parametros: ParametrosMapa
    tipos_habitacion: list[TipoHabitacion] = Field(default_factory=list, max_length=MAX_TIPOS_HABITACION)

    @model_validator(mode="after")
    def validar_grilla(self):
        if len(self.tonos) != self.lado**2:
            raise ValueError("La grilla no coincide con el tamaño del heatmap")
        if self.extremos is not None:
            entrada, salida = self.extremos
            if entrada == salida or max(entrada, salida) >= self.lado**2:
                raise ValueError("Los extremos deben ser celdas distintas de la grilla")
        return self


class NuevoMapa(BaseModel):
    heatmap_id: Id
    entrada: Celda
    salida: Celda
    pasajes: list[tuple[Celda, Celda]] = Field(min_length=1, max_length=4900)
    camino_principal: list[Celda] | None = Field(default=None, max_length=2500)
    habitaciones: list[UbicacionHabitacion] = Field(default_factory=list, max_length=2500)
    ensanches: list[EnsancheCruce] = Field(default_factory=list, max_length=625)


class Movimiento(BaseModel):
    destino: Celda
    version: int = Field(ge=1)


def respuesta(documento):
    return {"id": documento["_id"], **{k: v for k, v in documento.items() if k != "_id"}}


def validar_mapa(mapa: NuevoMapa, heatmap: Heatmap):
    lado = heatmap.lado
    chance = {0: 0, 5: heatmap.gris_oscuro, 20: heatmap.gris_claro, 100: 100}
    vecinos: dict[int, set[int]] = {}
    for a, b in mapa.pasajes:
        if max(a, b) >= lado**2 or not (chance[heatmap.tonos[a]] and chance[heatmap.tonos[b]]):
            raise HTTPException(422, "El mapa contiene un pasaje fuera del heatmap o sobre una celda bloqueada")
        distancia = abs(a % lado - b % lado) + abs(a // lado - b // lado)
        if distancia != 1 or b in vecinos.get(a, ()):
            raise HTTPException(422, "Cada pasaje debe unir dos celdas vecinas y aparecer una sola vez")
        vecinos.setdefault(a, set()).add(b)
        vecinos.setdefault(b, set()).add(a)

    pendientes = [mapa.entrada]
    visitadas = {mapa.entrada}
    for celda in pendientes:
        for otra in vecinos.get(celda, ()):
            if otra not in visitadas:
                visitadas.add(otra)
                pendientes.append(otra)
    if mapa.entrada == mapa.salida or mapa.salida not in visitadas or len(visitadas) != len(vecinos):
        raise HTTPException(422, "El mapa debe conectar la entrada y la salida con todos sus pasajes")
    return vecinos


def distancias_desde(origenes, vecinos, permitidas):
    pendientes = list(origenes)
    distancias = dict.fromkeys(pendientes, 0)
    for celda in pendientes:
        for otra in vecinos[celda]:
            if otra in permitidas and otra not in distancias:
                distancias[otra] = distancias[celda] + 1
                pendientes.append(otra)
    return distancias


def forma_vecinos(celda: int, lado: int, pasajes: set[int]) -> FormaVecinos | None:
    columna = celda % lado
    salidas = [
        dx
        for otra in pasajes
        if abs(dx := otra % lado - columna) + abs(otra // lado - celda // lado) == 1
    ]
    if len(salidas) == 2:
        return "recta" if sum(salidas) == 0 else "esquina"
    return {1: "callejon", 3: "t", 4: "cruce"}.get(len(salidas))


def cumple_patron(celda: int, lado: int, vecinos: dict[int, set[int]], patron: PatronVecinos) -> bool:
    fila, columna = divmod(celda, lado)
    for dy, marcas in enumerate(patron, start=-1):
        for dx, marca in enumerate(marcas, start=-1):
            if marca is None or (dx == 0 and dy == 0):
                continue
            x, y = columna + dx, fila + dy
            otra = y * lado + x
            conexiones = vecinos if dx and dy else vecinos[celda]
            presente = 0 <= x < lado and 0 <= y < lado and otra in conexiones
            if presente != marca:
                return False
    return True


def validar_ensanches(mapa: NuevoMapa, heatmap: Heatmap, vecinos):
    if mapa.ensanches and not heatmap.parametros.intersecciones2x2:
        raise HTTPException(422, "La plantilla no permite ensanchar intersecciones")
    lado = heatmap.lado
    ocupadas = set()
    for ensanche in mapa.ensanches:
        a, b, c, d = sorted(ensanche.celdas)
        bloque = {a, b, c, d}
        if (a % lado == lado - 1 or (b, c, d) != (a + 1, a + lado, a + lado + 1)
                or ensanche.celda not in bloque or bloque & {mapa.entrada, mapa.salida}
                or not bloque <= vecinos.keys() or bloque & ocupadas
                or len(vecinos[ensanche.celda]) < 3
                or any(fin not in vecinos[inicio] for inicio, fin in ((a, b), (a, c), (b, d), (c, d)))):
            raise HTTPException(422, "El cruce ensanchado debe ocupar un bloque 2×2 libre y abierto por dentro")
        ocupadas.update(bloque)
    return ocupadas


def resolver_habitaciones(mapa: NuevoMapa, heatmap: Heatmap, vecinos, ocupadas=None):
    if mapa.camino_principal is None and not (mapa.habitaciones or mapa.ensanches):
        return []
    camino = set(mapa.camino_principal or [])
    if not {mapa.entrada, mapa.salida} <= camino <= vecinos.keys() or len(
        distancias_desde([mapa.entrada], vecinos, camino)
    ) != len(camino):
        raise HTTPException(422, "El camino principal debe ser continuo y conectar la entrada con la salida")

    distancias = distancias_desde(camino, vecinos, vecinos)
    ocupadas = set(ocupadas or ())
    tipos = heatmap.tipos_habitacion
    cantidades = [0] * len(tipos)
    habitaciones = []
    for ubicacion in mapa.habitaciones:
        celda, indice = ubicacion.celda, ubicacion.tipo
        if indice >= len(tipos) or celda in ocupadas or celda not in distancias:
            raise HTTPException(422, "La habitación debe tener un tipo válido y una celda transitable única")
        tipo = tipos[indice]
        final_pasillo = tipo.ubicacion == "final_pasillo"
        interseccion_principal = (not final_pasillo and tipo.incluir_intersecciones_principales and celda in camino
                                 and celda not in {mapa.entrada, mapa.salida} and len(vecinos[celda]) >= 3)
        bloque = set(ubicacion.celdas or ())
        if tipo.unir_2x2:
            lado = heatmap.lado
            esquina = min(bloque, default=lado**2)
            if (esquina % lado == lado - 1
                    or bloque != {esquina, esquina + 1, esquina + lado, esquina + lado + 1}
                    or celda not in bloque or not bloque <= vecinos.keys()
                    or bloque & {mapa.entrada, mapa.salida} or bloque & ocupadas
                    or len(distancias_desde([celda], vecinos, bloque)) != 4):
                raise HTTPException(422, "El cuarto grande debe ocupar un bloque 2×2 conectado y libre")
        elif ubicacion.celdas is not None or (celda in camino and not interseccion_principal):
            raise HTTPException(422, "El cuarto simple requiere una ramificación o una intersección principal habilitada")
        profundidad = distancias[celda]
        if final_pasillo:
            huella = bloque or {celda}
            conexiones_exteriores = sum(len(vecinos[interior] - huella) for interior in huella)
            if huella & camino or conexiones_exteriores != 1:
                raise HTTPException(422, "La habitación al final de un pasillo requiere una sola conexión exterior y estar fuera del camino principal")
        if ((profundidad < tipo.profundidad_minima and not interseccion_principal)
                or tipo.probabilidad == 0 or cantidades[indice] >= tipo.maximo):
            raise HTTPException(422, "La habitación no cumple las reglas de aparición de su tipo")
        if tipo.patron_vecinos is not None:
            cumple_vecinos = cumple_patron(celda, heatmap.lado, vecinos, tipo.patron_vecinos)
        else:
            formas = tipo.formas_permitidas()
            cumple_vecinos = not formas or forma_vecinos(celda, heatmap.lado, vecinos[celda]) in formas
        if not cumple_vecinos:
            raise HTTPException(422, "La habitación no cumple la regla de vecinos de su tipo")
        cantidades[indice] += 1
        ocupadas.update(bloque or {celda})
        habitacion = {"celda": celda, "tipo": indice, "nombre": tipo.nombre,
                      "color": tipo.color, "profundidad": profundidad}
        if bloque:
            habitacion["celdas"] = sorted(bloque)
        habitaciones.append(habitacion)
    return habitaciones


@router.get("/heatmaps")
async def listar_heatmaps(db=Depends(get_database)):
    cursor = db.shooter_heatmaps.find({}, {"nombre": 1, "lado": 1}).sort([("nombre", 1), ("_id", 1)])
    return [respuesta(documento) async for documento in cursor]


@router.post("/heatmaps", status_code=201)
async def guardar_heatmap(heatmap: Heatmap, db=Depends(get_database)):
    documento = {"_id": uuid4().hex, **heatmap.model_dump(mode="json")}
    await db.shooter_heatmaps.insert_one(documento)
    return respuesta(documento)


@router.get("/heatmaps/{heatmap_id}")
async def cargar_heatmap(heatmap_id: Id, db=Depends(get_database)):
    documento = await db.shooter_heatmaps.find_one({"_id": heatmap_id})
    if documento is None:
        raise HTTPException(404, "Heatmap no encontrado")
    return respuesta(documento)


@router.post("/mapas", status_code=201)
async def crear_mapa(mapa: NuevoMapa, db=Depends(get_database)):
    origen = await cargar_heatmap(mapa.heatmap_id, db)
    heatmap = Heatmap.model_validate(origen)
    vecinos = validar_mapa(mapa, heatmap)
    ocupadas = validar_ensanches(mapa, heatmap, vecinos)
    habitaciones = resolver_habitaciones(mapa, heatmap, vecinos, ocupadas)
    documento = {"_id": uuid4().hex, **mapa.model_dump(mode="json", exclude={"habitaciones"}, exclude_none=True),
                 "habitaciones": habitaciones,
                 "lado": heatmap.lado, "nombre": heatmap.nombre, "posicion": mapa.entrada, "version": 1}
    # Validar el patrón sobre el laberinto original antes de abrir los pasos interiores.
    for habitacion in habitaciones:
        if "celdas" not in habitacion:
            continue
        a, b, c, d = habitacion["celdas"]
        documento["pasajes"].extend([origen, destino] for origen, destino in ((a, b), (a, c), (b, d), (c, d))
                                     if destino not in vecinos[origen])
    await db.shooter_mapas.insert_one(documento)
    return respuesta(documento)


@router.get("/mapas/{mapa_id}")
async def cargar_mapa(mapa_id: Id, db=Depends(get_database)):
    documento = await db.shooter_mapas.find_one({"_id": mapa_id})
    if documento is None:
        raise HTTPException(404, "Instancia de mapa no encontrada")
    return respuesta(documento)


@router.post("/mapas/{mapa_id}/movimientos")
async def mover(mapa_id: Id, movimiento: Movimiento, db=Depends(get_database)):
    mapa = await cargar_mapa(mapa_id, db)
    if mapa["version"] != movimiento.version:
        raise HTTPException(409, "La posición cambió. Volvé a cargar la instancia")
    actual, destino = mapa["posicion"], movimiento.destino
    if actual == mapa["salida"] or not any((a, b) in ((actual, destino), (destino, actual)) for a, b in mapa["pasajes"]):
        raise HTTPException(422, "No hay un movimiento disponible hacia esa celda")
    actualizado = await db.shooter_mapas.find_one_and_update(
        {"_id": mapa_id, "version": movimiento.version},
        {"$set": {"posicion": destino}, "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if actualizado is None:
        raise HTTPException(409, "La posición cambió. Volvé a cargar la instancia")
    return {"posicion": actualizado["posicion"], "version": actualizado["version"]}
