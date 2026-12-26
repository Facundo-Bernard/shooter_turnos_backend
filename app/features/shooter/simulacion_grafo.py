"""La tabla es a la vez la definición publicada y el enrutador de la resolución."""

from dataclasses import dataclass
from typing import Literal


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
    "finalizar_mano": Nodo("AL_FINALIZAR_MANO", "fin_tras_mano", "evento"),
    "fin_tras_mano": decision("¿Terminó el combate al cerrar la mano?", "resultado", "mano_finalizada"),
    "resultado": Nodo("Resultado del combate", tipo="fin"),
    "mano_finalizada": Nodo("Mano finalizada", tipo="fin"),
    "sin_jugadas": Nodo("Sin jugadas válidas", tipo="fin"),
}

GRAFO = {
    "inicio": "iniciar_mano",
    "nodos": [{"id": id, "tipo": n.tipo, "etiqueta": n.etiqueta} for id, n in NODOS.items()],
    "aristas": [
        {"desde": id, "hasta": hasta, "rama": rama}
        for id, n in NODOS.items() for rama, hasta in n.aristas().items()
    ],
}
