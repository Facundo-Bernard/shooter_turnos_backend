"""Explora jugadas enemigas con el grafo de combate y un rival de prueba que pasa."""

from copy import deepcopy

from .simulacion import JugadaMesa

MAX_RAMAS = 1200


def proyectar_mano(motor, manos):
    # Los catálogos y el grafo se leen durante la resolución. Solo se copia el estado mutable.
    compartidos = {id(objeto): objeto for objeto in (motor.grafo, motor.cartas, motor.armas, motor.efectos)}

    def copiar(estado):
        return deepcopy(estado, {**compartidos, id(estado.pasos): estado.pasos[-1:]})

    mejor_mano, mejor_plan, mejor_dano = manos[0], (), -1
    # Repartir presupuesto entre las manos evita consumirlo en permutaciones de una sola.
    por_mano = max(1, MAX_RAMAS // len(manos))
    for mano in manos:
        estado = copiar(motor)
        estado.dano_proyectado = 0
        estado.iniciar_mano([], mano)
        restantes = max(len(mano), por_mano)

        def buscar(actual, plan):
            nonlocal restantes, mejor_mano, mejor_plan, mejor_dano
            if actual.resultado != "esperando_jugadas":
                if actual.dano_proyectado > mejor_dano:
                    mejor_mano, mejor_plan, mejor_dano = mano, plan, actual.dano_proyectado
                return

            validas = actual.cartas_validas(actual.enemigo)
            if not validas:
                actual.cerrar_mano_bloqueada()
                buscar(actual, plan)
                return
            candidatas = actual.candidatas_enemigo(validas)
            for carta in candidatas:
                if restantes <= 0:
                    break
                restantes -= 1
                rama = copiar(actual)
                try:
                    rama.ejecutar_hasta_pausa(JugadaMesa(jugador=None, enemigo=carta.instancia, enemigo_automatico=False))
                    buscar(rama, (*plan, carta.instancia))
                except ValueError:
                    continue

        try:
            estado.ejecutar_hasta_pausa()
            buscar(estado, ())
        except ValueError:
            # Una secuencia incompatible con el grafo no invalida el reparto real.
            continue
    return list(mejor_mano), mejor_plan
