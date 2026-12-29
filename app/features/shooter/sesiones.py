"""Sesiones interactivas en memoria de un único proceso de simulación."""
from copy import copy, deepcopy
from dataclasses import dataclass, field
from threading import Lock
from time import monotonic
from uuid import uuid4

from fastapi import HTTPException
from pydantic import Field

from .combate_simulador import Combate, SeleccionMano
from .schemas import Modelo, Texto
from .simulacion import JugadaMesa, Motor

ESPERAS = {"esperando_mano": "mano", "esperando_item": "item", "esperando_jugadas": "jugada"}
TTL = 1800
MAX_SESIONES = 64


class Decision(Modelo):
    version: int = Field(ge=0, strict=True)
    mano: SeleccionMano | None = None
    item: Texto | None = None
    jugada: JugadaMesa | None = None


@dataclass
class Sesion:
    propietario: tuple
    partida: Combate | Motor
    version: int = 0
    desde: int = 0
    actividad: float = field(default_factory=monotonic)
    bloqueo: Lock = field(default_factory=Lock)
    anterior: tuple | None = None

    def preparar_rival(self):
        # Guardar la elección y el azar posterior. Solo se consumen al confirmar en automático.
        if self.partida.resultado == "esperando_mano":
            combate = self.partida
            if combate.reparto_preparado is None:
                ensayo = copy(combate)
                ensayo.azar = copy(combate.azar)
                notas = []
                cartas = ensayo.elegir_mano_enemiga(notas)
                combate.reparto_preparado = (cartas, notas, ensayo.azar.getstate())
            return {"mano": [c.instancia for c in combate.reparto_preparado[0]]}
        if self.partida.resultado == "esperando_jugadas":
            motor = self.partida.motor if isinstance(self.partida, Combate) else self.partida
            if motor.jugada_preparada is None:
                ensayo = copy(motor)
                ensayo.azar = copy(motor.azar)
                carta = ensayo.elegir_automatica(ensayo.cartas_validas(ensayo.enemigo))
                motor.jugada_preparada = (carta, ensayo.motivo_enemigo, ensayo.azar.getstate())
            carta = motor.jugada_preparada[0]
            return {"jugada": carta.instancia if carta else None}
        raise HTTPException(422, "La mesa está esperando un ítem.")

    def preparar_delta(self, resultado):
        # La confirmación sustituye la última vista provisional del reparto.
        resultado["desde"] = self.desde
        self.desde += len(resultado["pasos"]) - int(resultado["resultado"] in ("esperando_mano", "esperando_item"))
        resultado["version"] = self.version

    def avanzar(self, decision):
        if self.anterior and decision == self.anterior[0]:
            return self.anterior[1]
        if decision.version != self.version:
            raise HTTPException(409, "La mesa ya avanzó. Revisá el turno vigente.")
        campo = ESPERAS[self.partida.resultado]
        if decision.model_fields_set != {"version", campo} or getattr(decision, campo) is None:
            raise HTTPException(422, "La decisión no corresponde a esta fase.")

        # Copia transaccional sin el recorrido. Los catálogos de la sesión son de solo lectura.
        completa = isinstance(self.partida, Combate)
        motor = self.partida.motor if completa else self.partida
        comunes = (motor.grafo, motor.cartas, motor.armas, motor.efectos, motor.personalidad,
                   *motor.cartas.values(), *motor.armas.values(), *motor.efectos.values())
        memo = {id(obj): obj for obj in comunes}
        memo[id(self.partida.pasos)] = []
        memo[id(motor.pasos)] = motor.pasos[-1:]
        partida = deepcopy(self.partida, memo)
        if decision.jugada and not decision.jugada.enemigo_automatico:
            (partida.motor if completa else partida).jugada_preparada = None
        if completa:
            lista = {"mano": "selecciones_mano", "item": "selecciones_items", "jugada": "jugadas"}[campo]
            getattr(partida.solicitud, lista).append(getattr(decision, campo))
            resultado = partida.ejecutar()
        else:
            inicio = len(partida.pasos)
            resultado = partida.resolver_mesa(None, decision.jugada)
            resultado["pasos"] = partida.pasos[inicio:]
        resultado.pop("inicial")
        self.partida = partida
        self.version += 1
        self.preparar_delta(resultado)
        self.anterior = (decision, resultado)
        self.actividad = monotonic()
        return resultado


_sesiones = {}
_guardia = Lock()


def propietario(admin):
    return (str(admin.get("_id", admin.get("id", ""))), admin.get("email"))


def buscar(clave, admin):
    with _guardia:
        sesion = _sesiones.get(clave)
        if not sesion or sesion.propietario != propietario(admin):
            raise HTTPException(410, "La sesión terminó. Iniciá otra partida.")
        return sesion


def crear(partida, admin):
    resultado = partida.ejecutar()
    sesion = Sesion(propietario(admin), partida)
    sesion.preparar_delta(resultado)
    resultado["sesion"] = None
    if resultado["resultado"] in ESPERAS:
        with _guardia:
            for clave, otra in list(_sesiones.items()):
                if not otra.bloqueo.locked() and monotonic() - otra.actividad > TTL:
                    del _sesiones[clave]
            if len(_sesiones) >= MAX_SESIONES:
                raise HTTPException(503, "Hay demasiadas mesas activas.")
            clave = uuid4().hex
            _sesiones[clave] = sesion
            resultado["sesion"] = clave
    return resultado


def preparar_rival(clave, admin, version):
    sesion = buscar(clave, admin)
    with sesion.bloqueo:
        buscar(clave, admin)
        if monotonic() - sesion.actividad > TTL:
            liberar(clave)
            raise HTTPException(410, "La sesión venció. Iniciá otra partida.")
        if version != sesion.version:
            raise HTTPException(409, "La mesa ya avanzó.")
        try:
            return sesion.preparar_rival()
        except ValueError as error:
            raise HTTPException(422, str(error)) from error


def avanzar(clave, admin, decision):
    sesion = buscar(clave, admin)
    with sesion.bloqueo:
        buscar(clave, admin)
        if monotonic() - sesion.actividad > TTL:
            liberar(clave)
            raise HTTPException(410, "La sesión venció. Iniciá otra partida.")
        try:
            resultado = sesion.avanzar(decision)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        resultado["sesion"] = clave
        if resultado["resultado"] not in ESPERAS:
            liberar(clave)
            resultado["sesion"] = None
        return resultado


def liberar(clave):
    with _guardia:
        _sesiones.pop(clave, None)


def compactar(delta):
    """Cada tramo es autónomo. Solo se omiten fotos consecutivas idénticas."""
    pasos = []
    anterior = None
    for paso in delta["pasos"]:
        estado = paso["estado"]
        if estado == anterior:
            paso = {k: v for k, v in paso.items() if k != "estado"}
        pasos.append(paso)
        anterior = estado
    return {**delta, "pasos": pasos}
