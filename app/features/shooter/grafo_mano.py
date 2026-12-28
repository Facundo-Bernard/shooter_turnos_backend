"""Ciclo de mano del PDF (p. 20). El turno se ejecuta como subgrafo."""

from .simulacion_grafo import Nodo, decision


INICIO_MANO = "inicio_combate"
NODOS_MANO = {
    INICIO_MANO: Nodo("Inicio del combate", "pasivas_iniciales"),
    "pasivas_iniciales": Nodo("Aplicar pasivas y condiciones", "atributos_items", "evento"),
    "atributos_items": Nodo("Aplicar atributos efectivos de ítems", "reglas_items", "evento"),
    "reglas_items": Nodo("Revisar reglas por evento de ítems", "reparto_enemigo", "evento"),
    "reparto_enemigo": Nodo("Generar mano enemiga", "reparto_jugador"),
    "reparto_jugador": Nodo("Generar mano del jugador", "modificar_mano"),
    "modificar_mano": Nodo("Modificar mano mediante objetos", "turno"),
    "turno": Nodo("Decisiones, revelación y resolución del turno", "fin_combate", "subgrafo"),
    "fin_combate": decision("¿Alguien murió?", "resultado", "manos_vacias"),
    "manos_vacias": decision("¿Ambas manos vacías?", "fin_mano", "turno"),
    "fin_mano": Nodo("Fin de mano: vencer buffos y ajustar munición", "fin_tras_mano", "subgrafo"),
    "fin_tras_mano": decision("¿Terminó el combate al cerrar la mano?", "resultado", "reparto_enemigo"),
    "resultado": Nodo("Resultado del combate", tipo="fin"),
}

GRAFO_MANO = {
    "inicio": INICIO_MANO,
    "nodos": [
        {"id": id, "operacion": id, "tipo": nodo.tipo, "etiqueta": nodo.etiqueta}
        for id, nodo in NODOS_MANO.items()
    ],
    "aristas": [
        {"desde": id, "hasta": destino, "rama": rama}
        for id, nodo in NODOS_MANO.items() for rama, destino in nodo.aristas().items()
    ],
}
