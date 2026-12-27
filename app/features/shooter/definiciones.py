"""Definiciones de momentos y variables del shooter por turnos."""

MOMENTOS = [
    {"id": id, "etiqueta": etiqueta, "descripcion": descripcion}
    for id, etiqueta, descripcion in (
        ("AL_INICIAR_COMBATE", "Al iniciar combate", "Se crea el enfrentamiento."),
        ("AL_INICIAR_MANO", "Al iniciar mano", "Se confirma el comienzo de una mano."),
        ("AL_ROBAR_CARTA", "Al robar carta", "Una carta ingresa en la mano."),
        ("AL_INICIAR_TURNO", "Al iniciar turno", "Comienza un turno."),
        ("AL_REVELAR_CARTAS", "Al revelar cartas", "Se confirman las decisiones de ambos participantes."),
        ("ANTES_DE_EJECUTAR_CARTA", "Antes de ejecutar carta", "Se prepara la resolución de una carta."),
        ("AL_EJECUTAR_CARTA", "Al ejecutar carta", "Se utiliza una carta."),
        ("ANTES_DE_ATACAR", "Antes de atacar", "Se calculan las características del ataque."),
        ("AL_DISPARAR", "Al disparar", "Se registra un disparo del juego."),
        ("AL_IMPACTAR", "Al impactar", "Un disparo acierta."),
        ("ANTES_DE_RECIBIR_DAÑO", "Antes de recibir daño", "Se calculan defensas y mitigaciones."),
        ("AL_RECIBIR_DAÑO", "Al recibir daño", "Se registra el daño efectivo."),
        ("AL_BLOQUEAR", "Al bloquear", "Se bloquea un ataque."),
        ("AL_RECARGAR", "Al recargar", "Una recarga modifica la munición."),
        ("AL_CAMBIAR_ARMA", "Al cambiar arma", "Se equipa otra arma del juego."),
        ("AL_AGOTAR_MUNICION", "Al agotar munición", "El cargador queda vacío."),
        ("AL_AGOTAR_MANO", "Al agotar mano", "Un participante se queda sin cartas."),
        ("AL_FINALIZAR_TURNO", "Al finalizar turno", "Termina de resolverse el turno."),
        ("AL_FINALIZAR_MANO", "Al finalizar mano", "Ambos participantes agotan sus manos."),
        ("AL_FINALIZAR_COMBATE", "Al finalizar combate", "Se determina el resultado del enfrentamiento."),
    )
]


def variable(id, grupo, etiqueta, tipo, descripcion, ejemplo, *, anulable=False):
    return {
        "id": id,
        "grupo": grupo,
        "etiqueta": etiqueta,
        "tipo": tipo,
        "anulable": anulable,
        "descripcion": descripcion,
        "ejemplo": ejemplo,
    }


VARIABLES_COMBATE = (
    variable("combate.id", "Combate", "Identificador", "texto", "Identificador del encuentro.", "combate_001"),
    variable("combate.fase", "Combate", "Fase actual", "enumeracion", "Fase vigente del encuentro.", "SELECCION_CARTA"),
    variable("combate.numero_mano", "Combate", "Número de mano", "entero", "Número de la mano activa.", 2),
    variable("combate.numero_turno", "Combate", "Número de turno", "entero", "Turno acumulado del combate.", 7),
    variable("combate.turno_en_mano", "Combate", "Turno dentro de la mano", "entero", "Turno de la mano activa.", 3),
    variable("combate.grafo_id", "Combate", "Grafo activo", "texto", "Identificador del grafo de combate.", "combate_estandar"),
    variable("combate.nodo_id", "Combate", "Nodo actual", "texto", "Identificador del nodo vigente.", "esperar_jugador"),
    variable("combate.resultado", "Combate", "Resultado", "enumeracion", "Estado del resultado del encuentro.", "EN_CURSO"),
)

DATOS_COMBATIENTE = (
    ("vida_actual", "Vida actual", "numero", "Vida disponible del combatiente.", 150),
    ("vida_maxima", "Vida máxima", "numero", "Límite actual de vida.", 200),
    ("vida_faltante", "Vida faltante", "numero", "Diferencia entre la vida máxima y la actual.", 50),
    ("resistencia", "Resistencia", "decimal", "Proporción de resistencia entre 0 y 1.", 0.15),
    ("armas_disponibles", "Armas disponibles", "lista", "Identificadores de las instancias disponibles.", ["rifle", "pistola", "escopeta"]),
    ("partes_del_cuerpo", "Partes del cuerpo", "lista", "Partes del combatiente modeladas por el juego.", ["torso", "extremidades"]),
    ("estados_activos", "Estados activos", "lista", "Estados aplicados al combatiente.", ["envenenado"]),
    ("pasivas", "Pasivas", "lista", "Identificadores de efectos pasivos.", ["pistolero"]),
)
DATOS_CARTAS = (
    ("mazo", "Mazo", "lista", "Instancias de cartas ordenadas en el mazo.", ["carta_001"]),
    ("mano", "Mano", "lista", "Instancias de cartas ordenadas en la mano.", ["carta_002"]),
    ("cementerio", "Cementerio", "lista", "Instancias de cartas ordenadas en el descarte.", ["carta_003"]),
    ("cartas_en_mano", "Cantidad en mano", "entero", "Número de cartas en la mano.", 4),
)


def variables_por_combatiente():
    for lado, participante in (("propio", "Propio"), ("rival", "Rival")):
        for id, etiqueta, tipo, descripcion, ejemplo in DATOS_COMBATIENTE:
            yield variable(f"{lado}.{id}", "Combatientes", f"{participante} · {etiqueta}", tipo, descripcion, ejemplo)
        yield variable(f"{lado}.arma_equipada", "Combatientes", f"{participante} · Arma equipada", "texto",
                       "Identificador de la instancia equipada.", "rifle", anulable=True)
        for id, etiqueta, tipo, descripcion, ejemplo in DATOS_CARTAS:
            yield variable(f"{lado}.{id}", "Cartas", f"{participante} · {etiqueta}", tipo, descripcion, ejemplo)
        for id, etiqueta, descripcion in (
            ("carta_seleccionada", "Carta seleccionada", "Identificador de la instancia seleccionada."),
            ("carta_anterior", "Carta anterior", "Identificador de la jugada anterior en el historial."),
        ):
            yield variable(f"{lado}.{id}", "Cartas", f"{participante} · {etiqueta}", "texto",
                           descripcion, "carta_001", anulable=True)


VARIABLES_ARMAS = (
    variable("arma_activa.dano_base", "Armas", "Daño base", "numero", "Daño base del arma activa.", 10),
    variable("arma_activa.capacidad_maxima", "Armas", "Capacidad máxima", "entero", "Capacidad máxima configurada.", 10),
    variable("arma_activa.capacidad_efectiva", "Armas", "Capacidad efectiva", "entero", "Capacidad actual después de los modificadores.", 12),
    variable("arma_activa.municion_actual", "Armas", "Munición actual", "entero", "Munición disponible en el arma activa.", 6),
    variable("arma_activa.costo_disparo", "Armas", "Costo por disparo", "entero", "Munición que consume un disparo.", 1),
    variable("arma_activa.precision", "Armas", "Precisión", "decimal", "Proporción de acierto entre 0 y 1.", 1),
    variable("arma_activa.penetracion", "Armas", "Penetración", "decimal", "Proporción de penetración entre 0 y 1.", 0),
)

VARIABLES_CARTAS = (
    variable("carta_actual.modificadores", "Cartas", "Modificadores individuales", "lista",
             "Modificadores asociados a la instancia de carta.", ["aumento_dano"]),
    variable("carta_actual.disparos", "Cartas", "Disparos de la carta actual", "entero",
             "Cantidad de disparos configurados para la carta.", 6),
    *(
        variable(f"{id}.categoria", "Cartas", f"{etiqueta} · Categoría", "enumeracion",
                 "Categoría de la carta en ese momento del combate.", "ofensiva")
        for id, etiqueta in (
            ("carta_actual", "Carta actual"), ("carta_anterior", "Carta anterior"),
            ("carta_siguiente", "Carta siguiente"), ("carta_siguiente_rival", "Siguiente carta rival"),
            ("carta_actual_rival", "Carta rival revelada"),
        )
    ),
    variable("carta_actual.tipo", "Cartas", "Tipo de carta actual", "texto", "Tipo específico de la carta actual.", "disparo"),
    variable("carta_siguiente.tipo", "Cartas", "Tipo de carta siguiente", "texto", "Tipo específico de la próxima carta.", "disparo"),
)

VARIABLES_RESOLUCION = (
    variable("ataque.dano_base", "Resolución", "Daño base del ataque", "numero", "Daño inicial antes de los modificadores.", 10),
    variable("ataque.dano_final", "Resolución", "Daño final del ataque", "numero", "Daño resultante tras los modificadores.", 30),
    variable("ataque.cantidad_disparos", "Resolución", "Cantidad de disparos", "entero", "Disparos de la acción en resolución.", 6),
    variable("ataque.dano_por_disparo", "Resolución", "Daño por disparo", "numero", "Daño calculado para un disparo.", 5),
    variable("ataque.dano_recibido", "Resolución", "Daño recibido", "numero", "Daño registrado como recibido.", 30),
    variable("ataque.dano_bloqueado", "Resolución", "Daño bloqueado", "numero", "Daño registrado como bloqueado.", 10),
    variable("ataque.objetivo", "Resolución", "Objetivo seleccionado", "objeto", "Objetivo del combate seleccionado para la acción.",
             {"parte_id": "torso"}, anulable=True),
    variable("ataque.tipo", "Resolución", "Tipo de ataque", "texto", "Tipo del ataque en resolución.", "disparo"),
    variable("ataque.bloqueado", "Resolución", "Ataque bloqueado", "booleano", "Indica si el ataque fue bloqueado.", False),
    variable("ataque.impacto", "Resolución", "Impacto registrado", "booleano", "Indica si se registró un impacto.", True),
)

VARIABLES_EFECTOS_HISTORIAL = (
    variable("efectos.activos", "Efectos", "Efectos activos", "lista", "Efectos actualmente vigentes.", ["magia_blanca"]),
    variable("efectos.pendientes", "Efectos", "Efectos pendientes", "lista", "Efectos programados para un momento posterior.", ["siguiente_ataque"]),
    variable("efectos.acciones_pendientes", "Efectos", "Acciones pendientes", "lista", "Acciones pendientes de ejecución.", ["afectar_vida"]),
    variable("efecto.usos_restantes", "Efectos", "Usos restantes", "entero", "Usos disponibles del efecto evaluado.", 1, anulable=True),
    variable("historial.cartas_ejecutadas", "Historial", "Cartas ejecutadas", "lista", "Cartas resueltas en orden.", ["recargar", "defender"]),
    variable("historial.eventos", "Historial", "Eventos ocurridos", "lista", "Eventos del encuentro ordenados cronológicamente.", ["AL_BLOQUEAR"]),
    variable("historial.resultados", "Historial", "Resultados anteriores", "lista", "Resultados registrados en orden.", [20]),
)

VARIABLES = [
    *VARIABLES_COMBATE, *variables_por_combatiente(), *VARIABLES_ARMAS,
    *VARIABLES_CARTAS, *VARIABLES_RESOLUCION, *VARIABLES_EFECTOS_HISTORIAL,
]

EVENTOS = tuple(moment["id"] for moment in MOMENTOS)
TIPOS_NUMERICOS = {"entero", "numero", "decimal"}
TIPOS_CONDICION = {
    **dict.fromkeys(TIPOS_NUMERICOS, "numero"),
    "texto": "texto",
    "enumeracion": "texto",
    "booleano": "booleano",
}
VARIABLES_NUMERICAS = tuple(
    definicion["id"]
    for definicion in VARIABLES
    if definicion["tipo"] in TIPOS_NUMERICOS and not definicion["anulable"]
)
# La primera versión permitía guardar esta referencia, aunque su valor puede faltar.
VARIABLES_NUMERICAS_COMPATIBLES = (*VARIABLES_NUMERICAS, "efecto.usos_restantes")
VARIABLES_CONDICION = {
    definicion["id"]: TIPOS_CONDICION[definicion["tipo"]]
    for definicion in VARIABLES
    if definicion["tipo"] in TIPOS_CONDICION
}
