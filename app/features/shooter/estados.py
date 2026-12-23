"""Simulación del ciclo de vida de efectos a partir de eventos del combate."""

from operator import eq, ge, gt, le, lt, ne
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import Field, field_validator

from .definiciones import EVENTOS
from .schemas import AccionCarta, CantidadPositiva, CartaGuardada, EfectoResultado, Modelo, Texto

OPERADORES = dict(igual=eq, distinto=ne, mayor=gt, mayor_o_igual=ge, menor=lt, menor_o_igual=le)
VENTANAS_SIGUIENTES = {"siguiente_carta": "jugada", "siguiente_turno": "turno", "siguiente_ataque": "ataque"}


class EventoPreview(Modelo):
    momento: Texto
    mano: int = Field(ge=0)
    turno: int = Field(ge=0)
    jugada: int = Field(ge=0)
    ataque: int = Field(ge=0)
    variables: dict[str, object] = Field(default_factory=dict)

    @field_validator("momento")
    @classmethod
    def validar_momento(cls, momento):
        if momento not in EVENTOS:
            raise ValueError("Momento fuera del catálogo")
        return momento


class Origen(Modelo):
    tipo: Literal["carta", "efecto", "pasiva"]
    id: Texto
    accion: int = Field(ge=0)
    estado_padre: Texto | None = None


class EstadoAplicado(Modelo):
    id: Texto
    nombre: Texto
    descripcion: str
    imagen: str
    origen: Origen
    objetivo: str = "propio"
    portador: str = "combatiente"
    ventana: EventoPreview
    inicio: EventoPreview | None = None
    estado: Literal["pendiente", "activo"] = "pendiente"
    usos_restantes: CantidadPositiva | None = None
    accion: AccionCarta
    referencia: EfectoResultado | None = None


class Preview(Modelo):
    carta: CartaGuardada | None = None
    secuencia: list[EventoPreview] = Field(min_length=1, max_length=100)
    estados: list[EstadoAplicado] = Field(default_factory=list)
    pasivas: list[Texto] = Field(default_factory=list, max_length=50)


def cumple(condicion, variables):
    if condicion is None:
        return True
    valor = variables.get(condicion.variable)
    tipo = type(condicion.valor)
    tipos_validos = (int, float) if tipo is float else (tipo,)
    if type(valor) not in tipos_validos:
        return False
    try:
        return OPERADORES[condicion.comparador](valor, condicion.valor)
    except TypeError:
        return False


def aplicar_acciones(origen, acciones, evento, catalogo, *, padre=None, parametros=None):
    """Crea snapshots a partir de una carta o una definición reusable."""
    parametros = parametros or {}
    return [
        EstadoAplicado(
            id=uuid4().hex, nombre=origen.nombre, descripcion=origen.descripcion,
            imagen=origen.arte if isinstance(origen, CartaGuardada) else origen.imagen,
            origen=Origen(tipo="carta" if isinstance(origen, CartaGuardada) else origen.tipo,
                          id=origen.id, accion=indice, estado_padre=padre),
            objetivo=parametros.get("objetivo", "propio"), portador=parametros.get("portador", "combatiente"),
            ventana=evento.model_copy(update={"variables": {}}),
            usos_restantes=parametros.get("usos", 1 if accion.duracion == "proximo_uso" else None),
            accion=accion.model_copy(deep=True), referencia=catalogo.get(accion.parametros.get("estado_id")),
        )
        for indice, accion in enumerate(acciones)
    ]


def vencido(estado, evento):
    duracion = estado.accion.duracion
    eje = VENTANAS_SIGUIENTES.get(duracion, duracion)
    if eje in ("mano", "turno", "jugada", "ataque"):
        limite = getattr(estado.ventana, eje) + int(duracion in VENTANAS_SIGUIENTES)
        return getattr(evento, eje) > limite
    if duracion == "n_turnos":
        return evento.turno >= estado.ventana.turno + estado.accion.turnos
    return False


def corresponde(estado, evento):
    eje = VENTANAS_SIGUIENTES.get(estado.accion.duracion)
    return estado.accion.disparador == evento.momento and (
        eje is None or getattr(evento, eje) == getattr(estado.ventana, eje) + 1
    )


def procesar_evento(estados, evento, catalogo, nuevos_ids=()):
    visibles = []
    ejecutadas = []
    pendientes = [(estado, frozenset(), estado.id in nuevos_ids) for estado in estados]
    while pendientes:
        estado, cadena, nuevo = pendientes.pop(0)
        if vencido(estado, evento) or (
            not nuevo and estado.accion.duracion == "hasta_otro_cambio" and evento.momento == "AL_CAMBIAR_ARMA"
        ):
            continue
        accion = estado.accion
        variables = {**evento.variables, "efecto.usos_restantes": estado.usos_restantes}
        coincide = corresponde(estado, evento)
        emitir = ((estado.estado == "pendiente" or accion.recurrente)
                  and coincide and cumple(accion.condicion, variables))
        if emitir:
            ejecutadas.append(estado)
        if accion.duracion == "instantanea":
            conserva = not emitir and not (coincide and nuevo)
        else:
            conserva = not emitir or estado.usos_restantes != 1
        if conserva and (evento.momento != "AL_FINALIZAR_COMBATE" or accion.duracion == "permanente"):
            if emitir:
                estado = estado.model_copy(update={
                    "estado": "activo",
                    "inicio": estado.inicio or evento.model_copy(update={"variables": {}}),
                    "usos_restantes": None if estado.usos_restantes is None else estado.usos_restantes - 1,
                })
            visibles.append(estado)

        referencia = estado.referencia
        if not emitir or accion.accion_id != "APLICAR_ESTADO" or referencia is None:
            continue
        parametros = accion.parametros

        def corresponde_referencia(anterior):
            return (anterior.origen.tipo != "carta" and anterior.origen.id == referencia.id
                    and anterior.objetivo == parametros["objetivo"] and anterior.portador == parametros["portador"])

        operacion = parametros["operacion"]
        acumulacion = parametros["acumulacion"]
        if operacion == "quitar" or (operacion != "renovar" and acumulacion == "ignorar" and (
            any(corresponde_referencia(anterior) for anterior in visibles)
            or any(corresponde_referencia(anterior) for anterior, _, _ in pendientes)
        )):
            if operacion == "quitar":
                visibles = [anterior for anterior in visibles if not corresponde_referencia(anterior)]
                pendientes = [(anterior, ruta, reciente) for anterior, ruta, reciente in pendientes if not corresponde_referencia(anterior)]
            continue
        if referencia.id in cadena:
            continue
        if operacion == "renovar" or acumulacion in ("renovar", "reemplazar"):
            visibles = [anterior for anterior in visibles if not corresponde_referencia(anterior)]
            pendientes = [(anterior, ruta, reciente) for anterior, ruta, reciente in pendientes if not corresponde_referencia(anterior)]
        nuevos = aplicar_acciones(referencia, referencia.acciones, evento, catalogo, padre=estado.id, parametros=parametros)
        pendientes[:0] = [(hijo, cadena | {referencia.id}, True) for hijo in nuevos]
    return visibles, ejecutadas


def simular(preview, catalogo):
    estados = list(preview.estados)
    primer_evento = preview.secuencia[0]
    if preview.carta and all(cumple(condicion, primer_evento.variables) for condicion in preview.carta.requisitos):
        estados.extend(aplicar_acciones(preview.carta, preview.carta.acciones, primer_evento, catalogo))
    for id in preview.pasivas:
        pasiva = catalogo[id]
        estados.extend(aplicar_acciones(pasiva, pasiva.acciones, primer_evento, catalogo))
    pasos = []
    nuevos_ids = {estado.id for estado in estados[len(preview.estados):]}
    for evento in preview.secuencia:
        estados, ejecutadas = procesar_evento(estados, evento, catalogo, nuevos_ids)
        nuevos_ids.clear()
        pasos.append({"momento": evento.momento, "ejecutadas": ejecutadas, "estados": estados})
    return {"pasos": pasos, "estados": estados}
