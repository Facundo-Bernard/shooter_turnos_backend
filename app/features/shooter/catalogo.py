"""Contrato de autoría de las acciones configurables del shooter."""

def campo(id, etiqueta, tipo="texto", opciones=(), *, requerido=True, depende_de=(), requerido_en=()):
    return dict(id=id, etiqueta=etiqueta, tipo=tipo, opciones=opciones,
                requerido=requerido, depende_de=depende_de, requerido_en=requerido_en)


def seleccion(id, etiqueta, *opciones):
    return campo(id, etiqueta, "seleccion", opciones)


def referencia(id, etiqueta, **depende_de):
    return campo(id, etiqueta, depende_de=(depende_de,))


def accion(id, etiqueta, descripcion, *campos):
    return dict(id=id, etiqueta=etiqueta, descripcion=descripcion, campos=campos)


OBJETIVO = seleccion("objetivo", "Objetivo", "propio", "rival")
CARTA = seleccion("seleccion", "Selección", "actual", "anterior", "siguiente", "todas")
OPERACION = seleccion("operacion", "Operación", "sumar", "restar", "multiplicar", "fijar")
VALOR = campo("valor", "Valor", "valor")
ENTIDADES = ("combatiente", "arma", "carta", "parte_del_cuerpo")
ZONAS = ("mano", "mazo", "descarte", "historial", "resolucion")

CATEGORIAS = ("ofensiva", "defensiva", "utilidad")
IDS_ACCIONES = (
    "AFECTAR_DANO", "AFECTAR_DISPAROS", "AFECTAR_MUNICION", "AFECTAR_VIDA",
    "AFECTAR_ATRIBUTO", "APLICAR_ESTADO", "ALTERAR_CARTA", "CAMBIAR_ARMA",
)

ACCIONES = [
    accion("AFECTAR_DANO", "Afectar daño", "Modifica el daño base, final o recibido.", OBJETIVO,
           seleccion("tipo", "Tipo de daño", "base", "final", "recibido"),
           seleccion("seleccion", "Selección", *CARTA["opciones"], "parte_del_cuerpo"),
           referencia("parte_id", "Parte del cuerpo", seleccion="parte_del_cuerpo"), OPERACION, VALOR),
    accion("AFECTAR_DISPAROS", "Afectar disparos", "Ajusta la cantidad de disparos de una carta.", OBJETIVO, CARTA, OPERACION,
           campo("cantidad", "Cantidad", "valor"),
           seleccion("costo_extra", "Costo de disparos extra", "normal", "gratuito")),
    accion("AFECTAR_MUNICION", "Afectar munición", "Ajusta la munición, la capacidad o el costo de disparo.",
           seleccion("arma", "Arma", "activa", "especifica", "todas"),
           referencia("arma_id", "ID de arma", arma="especifica"),
           seleccion("atributo", "Atributo", "municion", "capacidad", "costo"),
           OPERACION, VALOR, seleccion("limite", "Límite", "normal", "permitir_exceso")),
    accion("AFECTAR_VIDA", "Afectar vida", "Recupera, resta o fija la vida de un combatiente.", OBJETIVO,
           seleccion("operacion", "Operación", "sumar", "restar", "fijar"),
           VALOR, seleccion("mitigacion", "Mitigación", "aplicable", "ignorada")),
    accion("AFECTAR_ATRIBUTO", "Afectar atributo", "Ajusta una estadística de la entidad elegida.", OBJETIVO,
           seleccion("entidad", "Entidad", *ENTIDADES),
           seleccion("atributo", "Atributo", "precision", "penetracion", "resistencia", "mitigacion"),
           OPERACION, VALOR, seleccion("seleccion", "Selección", "actual", "siguiente", "especifica", "todas"),
           referencia("entidad_id", "ID de entidad", seleccion="especifica")),
    accion("APLICAR_ESTADO", "Aplicar estado", "Aplica, quita o renueva un estado reutilizable.", OBJETIVO,
           seleccion("portador", "Portador", *ENTIDADES),
           campo("estado_id", "ID de estado"),
           seleccion("operacion", "Operación", "aplicar", "quitar", "renovar"),
           campo("intensidad", "Intensidad", "valor", requerido=False),
           seleccion("acumulacion", "Acumulación", "sumar", "reemplazar", "renovar", "ignorar"),
           campo("usos", "Usos", "entero", requerido=False)),
    accion("ALTERAR_CARTA", "Alterar carta", "Cambia qué carta existe, dónde está o cuál se resuelve.", OBJETIVO,
           seleccion("operacion", "Operación", "crear", "copiar", "repetir", "transformar", "mover", "quitar", "intercambiar"),
           seleccion("seleccion", "Selección", "actual", "anterior", "siguiente", "elegida", "aleatoria", "todas"),
           campo("origen", "Origen", "seleccion", ZONAS, requerido=False,
                 depende_de=({"operacion": ("copiar", "repetir", "transformar", "mover", "quitar", "intercambiar")},),
                 requerido_en=({"operacion": ("mover", "intercambiar")},)),
           campo("destino", "Destino", "seleccion", ZONAS, requerido=False,
                 depende_de=({"operacion": ("crear", "copiar", "repetir", "transformar", "mover", "intercambiar")},),
                 requerido_en=({"operacion": ("crear", "copiar", "mover", "intercambiar")},)),
           campo("modo_transformacion", "Destino de transformación", "seleccion", ("fija", "aleatoria"),
                 depende_de=({"operacion": "transformar"},)),
           campo("carta_id", "ID de carta",
                 depende_de=({"operacion": "crear"}, {"operacion": "transformar", "modo_transformacion": "fija"})),
           campo("filtro_arma", "Arma o grupo de la carta de destino", requerido=False,
                 depende_de=({"operacion": "transformar", "modo_transformacion": "aleatoria"},)),
           campo("filtro", "Categoría del filtro", "seleccion", CATEGORIAS, requerido=False),
           campo("filtro_accion", "Acción que debe contener la carta", "seleccion", IDS_ACCIONES, requerido=False),
           campo("cantidad", "Cantidad", "valor"), campo("conservar_modificadores", "Conservar modificadores", "booleano")),
    accion("CAMBIAR_ARMA", "Cambiar arma", "Cambia el arma para la jugada o mantiene el cambio como equipamiento.", OBJETIVO,
           seleccion("arma_destino", "Arma destino", "especifica", "anterior", "elegida", "aleatoria"),
           referencia("arma_id", "ID de arma", arma_destino="especifica"),
           seleccion("alcance", "Alcance", "jugada", "equipada")),
]


DURACIONES = (
    "instantanea", "jugada", "siguiente_carta", "siguiente_ataque", "siguiente_turno",
    "turno", "mano", "combate", "permanente", "hasta_otro_cambio", "proximo_uso", "n_turnos",
)
COMPARADORES = ("igual", "distinto", "mayor", "mayor_o_igual", "menor", "menor_o_igual")
