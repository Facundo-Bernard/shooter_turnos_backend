"""La tabla es a la vez la definición publicada y el enrutador de la resolución."""

from dataclasses import dataclass
from typing import Literal

from pydantic import Field, PrivateAttr, SerializeAsAny, field_validator, model_validator

from .definiciones import EVENTOS
from .schemas import AccionCarta, Condicion, Modelo, Numero, Texto


@dataclass(frozen=True)
class Nodo:
    etiqueta: str
    salidas: str | dict[str, str] | None = None
    tipo: Literal['proceso', 'decision', 'evento', 'subgrafo', 'fin'] = 'proceso'

    def aristas(self):
        if self.salidas is None:
            return {}
        return self.salidas if isinstance(self.salidas, dict) else {None: self.salidas}


def decision(etiqueta, si, no):
    return Nodo(etiqueta, {"Sí": si, "No": no}, "decision")


NODOS = {
    "iniciar_mano": Nodo("AL_INICIAR_MANO", {"Con cartas": "iniciar_turno", "Vacía": "finalizar_mano"}, "evento"),
    "iniciar_turno": Nodo("AL_INICIAR_TURNO", "revelar", "evento"),
    "revelar": Nodo("Cartas reveladas", "definiciones"),
    "definiciones": Nodo("Obtener definiciones de ambas cartas", "estados"),
    "estados": Nodo("Obtener estados, pasivas y efectos pendientes", "contexto"),
    "contexto": Nodo("Construir contexto de resolución", "al_revelar"),
    "al_revelar": Nodo("AL_REVELAR_CARTAS", "aplicables", "evento"),
    "aplicables": Nodo("Identificar acciones y efectos aplicables", "hay_curaciones"),
    "hay_curaciones": decision("¿Existen curaciones?", "curar_jugador", "eventos_curacion"),
    "curar_jugador": Nodo("AFECTAR_VIDA positivo del jugador", "curar_enemigo"),
    "curar_enemigo": Nodo("AFECTAR_VIDA positivo del enemigo", "eventos_curacion"),
    "eventos_curacion": Nodo("Resolver eventos de curación", "defensas", "evento"),
    "defensas": Nodo("Aplicar defensas y modificadores de ambas jugadas", "jugador"),
    "jugador": Nodo("Establecer ejecutor jugador", "seleccionada"),
    "seleccionada": decision("¿Tiene carta seleccionada?", "antes", "es_jugador"),
    "antes": Nodo("ANTES_DE_EJECUTAR_CARTA", "siguiente_accion", "evento"),
    "siguiente_accion": Nodo("Obtener siguiente acción de la carta", "quedan"),
    "quedan": decision("¿Quedan pasos?", "condiciones", "ejecutar"),
    "condiciones": decision("¿Cumple condiciones?", "resolver", "siguiente_accion"),
    "resolver": Nodo("¿Qué corresponde resolver?", {
        "Acción elemental": "elemental", "Disparos": "disparos", "Repetición de carta": "repetir",
    }, "decision"),
    "elemental": Nodo("Ejecutar acción elemental", "eventos"),
    "disparos": Nodo("Subgrafo de disparos", "eventos", "subgrafo"),
    "repetir": Nodo("Resolver carta referenciada", "eventos", "subgrafo"),
    "eventos": Nodo("Procesar eventos generados", "siguiente_accion", "evento"),
    "ejecutar": Nodo("AL_EJECUTAR_CARTA", "registrar", "evento"),
    "registrar": Nodo("Registrar carta ejecutada", "es_jugador"),
    "es_jugador": decision("¿El ejecutor es el jugador?", "enemigo", "consolidar"),
    "enemigo": Nodo("Establecer ejecutor enemigo", "seleccionada"),
    "consolidar": Nodo("Consolidar daños pendientes de ambos", "recibir_dano"),
    "recibir_dano": Nodo("AL_RECIBIR_DAÑO", "consecuencias", "evento"),
    "consecuencias": Nodo("Resolver efectos consecuentes", "descartar", "evento"),
    "descartar": Nodo("Descartar cartas utilizadas", "agotar"),
    "agotar": Nodo("AL_AGOTAR_MANO si corresponde", "finalizar_turno", "evento"),
    "finalizar_turno": Nodo("AL_FINALIZAR_TURNO", "limpiar", "evento"),
    "limpiar": Nodo("Consumir usos y retirar efectos vencidos", "fin_combate"),
    "fin_combate": decision("¿Terminó el combate?", "resultado", "manos_vacias"),
    "manos_vacias": decision("¿Ambas manos vacías?", "finalizar_mano", "siguiente_turno"),
    "siguiente_turno": decision("¿Se puede continuar al siguiente turno?", "iniciar_turno", "sin_jugadas"),
    "finalizar_mano": Nodo("AL_FINALIZAR_MANO", "limpiar_mano", "evento"),
    "limpiar_mano": Nodo("Vencer buffos y ajustar munición", "fin_tras_mano"),
    "fin_tras_mano": decision("¿Terminó el combate al cerrar la mano?", "resultado", "mano_finalizada"),
    "resultado": Nodo("Resultado del combate", tipo="fin"),
    "mano_finalizada": Nodo("Mano finalizada", tipo="fin"),
    "sin_jugadas": Nodo("Sin jugadas válidas", tipo="fin"),
}

GRAFO = {
    "inicio": "iniciar_mano",
    "nodos": [{"id": id, "operacion": id, "tipo": n.tipo, "etiqueta": n.etiqueta} for id, n in NODOS.items()],
    "aristas": [
        {"desde": id, "hasta": hasta, "rama": rama}
        for id, n in NODOS.items() for rama, hasta in n.aristas().items()
    ],
}


class AccionNodo(Modelo):
    actor: Literal["jugador", "enemigo"]
    accion: AccionCarta


class CondicionNodo(Modelo):
    actor: Literal["jugador", "enemigo"]
    condicion: Condicion


class EventoNodo(Modelo):
    actor: Literal["jugador", "enemigo", "ambos"]
    momento: Texto

    @field_validator("momento")
    @classmethod
    def validar_momento(cls, valor):
        if valor not in EVENTOS:
            raise ValueError(f"Momento desconocido: {valor}")
        return valor


OPERACIONES = {
    id: dict(id=id, etiqueta=n.etiqueta, tipo=n.tipo, salidas=list(n.aristas()))
    for id, n in NODOS.items()
}
for id, etiqueta, tipo, salidas in (
    ("paso", "Paso", "proceso", [None]),
    ("accion", "Ejecutar acción", "proceso", [None]),
    ("condicion", "Evaluar condición", "decision", ["Sí", "No"]),
    ("evento", "Emitir evento", "evento", [None]),
):
    OPERACIONES[id] = dict(id=id, etiqueta=etiqueta, tipo=tipo, salidas=salidas)


class NodoEditable(Modelo):
    id: Texto
    etiqueta: Texto
    operacion: Texto
    tipo: Texto | None = None
    x: Numero | None = Field(default=None, ge=0, le=100000)
    y: Numero | None = Field(default=None, ge=0, le=100000)
    parametros: SerializeAsAny[Modelo] = Field(default_factory=dict, validate_default=True)

    @field_validator("parametros", mode="before")
    @classmethod
    def validar_parametros(cls, valor, info):
        modelos = {"accion": AccionNodo, "condicion": CondicionNodo, "evento": EventoNodo}
        return modelos.get(info.data.get("operacion"), Modelo).model_validate(valor)

    @model_validator(mode="after")
    def validar_tipo(self):
        operacion = OPERACIONES.get(self.operacion)
        if not operacion:
            raise ValueError(f"{self.id}: operación desconocida {self.operacion}")
        if self.tipo and self.tipo != operacion["tipo"]:
            raise ValueError(f"{self.id}: la operación {self.operacion} exige tipo {operacion['tipo']}")
        self.tipo = operacion["tipo"]
        return self


class Arista(Modelo):
    desde: Texto
    hasta: Texto
    rama: Texto | None = None


def alcanzables(inicios, vecinos):
    vistos, pendientes = set(), list(inicios)
    while pendientes:
        id = pendientes.pop()
        if id not in vistos:
            vistos.add(id)
            pendientes.extend(vecinos[id])
    return vistos


class Grafo(Modelo):
    inicio: Texto
    nodos: list[NodoEditable] = Field(min_length=1, max_length=250)
    aristas: list[Arista] = Field(max_length=750)
    _por_id: dict[str, NodoEditable] = PrivateAttr()
    _rutas: dict[str, dict[str | None, str]] = PrivateAttr()

    @model_validator(mode="after")
    def compilar(self):
        self._por_id = {n.id: n for n in self.nodos}
        if len(self._por_id) != len(self.nodos):
            raise ValueError("Cada nodo necesita un identificador único")
        if self.inicio not in self._por_id:
            raise ValueError("El nodo inicial no existe")
        self._rutas = {id: {} for id in self._por_id}
        inversas = {id: [] for id in self._por_id}
        for a in self.aristas:
            if a.desde not in self._rutas or a.hasta not in self._rutas:
                raise ValueError(f"La conexión {a.desde} → {a.hasta} referencia un nodo inexistente")
            if a.rama in self._rutas[a.desde]:
                raise ValueError(f"{a.desde}: salida repetida {a.rama or 'sin etiqueta'}")
            self._rutas[a.desde][a.rama] = a.hasta
            inversas[a.hasta].append(a.desde)
        for n in self.nodos:
            salidas = OPERACIONES[n.operacion]["salidas"]
            if set(salidas) != self._rutas[n.id].keys():
                esperadas = ", ".join(s or "sin etiqueta" for s in salidas) or "ninguna"
                raise ValueError(f"{n.etiqueta} ({n.id}): salidas requeridas: {esperadas}")
        visitables = alcanzables([self.inicio], {id: rutas.values() for id, rutas in self._rutas.items()})
        finales = [n.id for n in self.nodos if n.tipo == "fin"]
        atrapados = visitables - alcanzables(finales, inversas)
        if atrapados:
            raise ValueError(f"Sin camino a un nodo final desde: {', '.join(sorted(atrapados))}")
        return self

    def nodo(self, id):
        return self._por_id[id]

    def siguiente(self, id, rama):
        return self._rutas[id].get(rama)


GRAFO_BASE = Grafo.model_validate(GRAFO)


class ValidarGrafo(Modelo):
    grafo: Grafo


class NuevoGrafo(ValidarGrafo):
    nombre: Texto


class EdicionGrafo(NuevoGrafo):
    version: int = Field(strict=True, ge=1)
