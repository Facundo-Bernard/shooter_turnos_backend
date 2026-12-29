"""Explora jugadas enemigas con el grafo de combate y un rival de prueba que pasa."""

from copy import copy
from dataclasses import replace
from random import Random

from .simulacion import JugadaMesa

MAX_RAMAS = 1200


def copiar_rama(actual):
    """Solo se bifurca antes de repartir o revelar. Las definiciones son de solo lectura."""
    rama = copy(actual)
    rama.restantes = actual.restantes.copy()
    rama.jugadas = actual.jugadas.copy()
    rama.pasos = actual.pasos[-1:]
    rama.azar = Random(0)
    rama.azar.setstate(actual.azar.getstate())
    rama.buffs = copy(actual.buffs)
    efectos = {}
    rama.buffs.entradas = []
    for buff in actual.buffs.entradas:
        clave = id(buff.efecto)
        if clave not in efectos:
            efectos[clave] = buff.efecto.model_copy()
        rama.buffs.entradas.append(replace(buff, efecto=efectos[clave]))
    rama.lados = [copy(lado) for lado in actual.lados]
    rama.jugador, rama.enemigo = rama.lados
    for lado in rama.lados:
        lado.config = lado.config.model_copy()
        lado.buffs = rama.buffs
        lado.mano = lado.mano.copy()
        lado.descarte = lado.descarte.copy()
        lado.historial = lado.historial.copy()
        lado.balas = lado.balas.copy()
    if actual.actor is not None:
        rama.actor = getattr(rama, actual.actor.nombre)
    # Los efectos de cada ítem deben apuntar al combatiente de esta rama.
    rama.reglas_items = {
        evento: [(getattr(rama, portador.nombre), item, regla, params)
                 for portador, item, regla, params in reglas]
        for evento, reglas in actual.reglas_items.items()
    }
    return rama


def proyectar_mano(motor, manos):
    catalogo = (*motor.cartas.values(), *motor.efectos.values(), *motor.armas.values())
    # Dos copias consecutivas dejan el mismo orden al jugar cualquiera de ellas.
    # Si una regla consulta la instancia o hay un modificador dirigido, sí se distinguen.
    duplicadas = any(len({c.definicion.id for c in mano}) < len(mano) for mano in manos)
    podar = duplicadas and not any(
        ".carta_seleccionada" in texto or ".carta_anterior" in texto
        for texto in (obj.model_dump_json() for obj in (*catalogo, motor.grafo))
    )

    mejor_mano, mejor_dano = manos[0], -1
    # Repartir presupuesto entre las manos evita consumirlo en permutaciones de una sola.
    por_mano = max(1, MAX_RAMAS // len(manos))
    for mano in manos:
        estado = copiar_rama(motor)
        estado.solicitud = estado.solicitud.model_copy(update={"interactiva": True})
        estado.jugadas.clear()
        estado.dano_proyectado = 0
        estado.iniciar_mano([], mano)
        restantes = max(len(mano), por_mano)

        def buscar(actual):
            nonlocal restantes, mejor_mano, mejor_dano
            if actual.resultado != "esperando_jugadas":
                if actual.dano_proyectado > mejor_dano:
                    mejor_mano, mejor_dano = mano, actual.dano_proyectado
                return

            validas = actual.cartas_validas(actual.enemigo)
            if not validas:
                actual.cerrar_mano_bloqueada()
                buscar(actual)
                return
            candidatas = actual.candidatas_enemigo(validas)
            omitidas = set()
            if podar and not any(buff.carta for buff in actual.buffs.entradas):
                cartas = actual.enemigo.mano
                omitidas = {b.instancia for a, b in zip(cartas, cartas[1:])
                            if a.definicion is b.definicion and a in candidatas}
            for indice, carta in enumerate(candidatas):
                if carta.instancia in omitidas:
                    continue
                if restantes <= 0:
                    break
                restantes -= 1
                # La última alternativa ya no tiene ramas hermanas que proteger.
                rama = actual if indice == len(candidatas) - 1 or not restantes else copiar_rama(actual)
                try:
                    rama.ejecutar_hasta_pausa(JugadaMesa(jugador=None, enemigo=carta.instancia, enemigo_automatico=False))
                    buscar(rama)
                except ValueError:
                    continue

        try:
            estado.ejecutar_hasta_pausa()
            buscar(estado)
        except ValueError:
            # Una secuencia incompatible con el grafo no invalida el reparto real.
            continue
    return list(mejor_mano)
