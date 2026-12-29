"""Reproduce un combate visual sin escribir en los catálogos."""

from random import Random
from typing import Literal

from pydantic import Field

from .terminos import contar_terminos
from .grafo_mano import INICIO_MANO, NODOS_MANO
from .schemas import Modelo, Texto
from .personalidades import armar_mano, clave_enfoque, cuotas_enfoque, manos_por_enfoque, peso_arma, sortear_carta
from .plan_enemigo import proyectar_mano
from .simulacion import CARTAS_RETIRADAS, LIMITES, Instancia, Motor, Simulacion

TAMANO_MANO = 5
TAMANO_OFERTA = 10
TAMANO_OFERTA_ITEMS = 3
FINALES = {"victoria", "derrota", "empate"}


class SeleccionMano(Modelo):
    jugador: list[Texto] = Field(min_length=TAMANO_MANO, max_length=TAMANO_OFERTA)
    enemigo: list[Texto] | None = Field(default=None, min_length=TAMANO_MANO, max_length=TAMANO_OFERTA)


class CombateSimulador(Simulacion):
    modo_juego: Literal["normal", "cambio", "items"] = "normal"
    selecciones_mano: list[SeleccionMano] = Field(default_factory=list, max_length=LIMITES["turnos"])
    selecciones_items: list[Texto] = Field(default_factory=list, max_length=LIMITES["turnos"])


def elegir_cartas(oferta, ids, cantidad=TAMANO_MANO):
    por_id = {carta.instancia: carta for carta in oferta}
    if len(ids) != cantidad or len(set(ids)) != cantidad or not set(ids) <= por_id.keys():
        numero = "cinco" if cantidad == 5 else "seis" if cantidad == 6 else str(cantidad)
        raise ValueError(f"Elegí {numero} cartas distintas de la oferta vigente")
    return [por_id[id] for id in ids]


class Combate:
    def __init__(self, solicitud, cartas, armas, efectos, *, items=None, personalidad=None):
        self.solicitud = solicitud
        opciones = {"interactiva": True, "jugadas": []}
        if solicitud.modo_juego == "cambio":
            from .cartas_cambio import cartas_cambio

            cartas = {**cartas, **cartas_cambio(armas)}
            opciones["cambio_arma_automatico"] = False
        config = solicitud.model_copy(update={
            lado: getattr(solicitud, lado).model_copy(update={"cartas": []})
            for lado in ("jugador", "enemigo")
        } | opciones)
        self.motor = Motor(config, cartas, armas, efectos, items=items, personalidad=personalidad)
        if personalidad and personalidad.estrategia and personalidad.estrategia.enfoque in {"defensivo", "ofensivo"}:
            self.motor.enemigo.tamano_mano = 6
        self.azar = Random(solicitud.semilla)
        self.azar_items = Random(solicitud.semilla)
        self.items = items or {}
        ids = sorted(set(cartas) - CARTAS_RETIRADAS)
        if solicitud.ejemplo and ids and len(ids) < TAMANO_OFERTA:
            # El ejemplo aislado contiene cuatro definiciones que pueden repetirse como instancias.
            ids *= (TAMANO_OFERTA + len(ids) - 1) // len(ids)
        self.mazos = {}
        for lado in self.motor.lados:
            mazo = lado.config.mazo or ids
            if len(mazo) < TAMANO_OFERTA:
                raise ValueError("El mazo necesita al menos diez cartas. Cargá más cartas en el catálogo o usá el ejemplo.")
            if any(id not in cartas or id in CARTAS_RETIRADAS for id in mazo):
                raise ValueError(f"El mazo de {lado.nombre} contiene cartas que ya no están disponibles")
            self.mazos[lado.nombre] = [Instancia(cartas[id], f"{lado.nombre}-{i}") for i, id in enumerate(mazo)]
        self.ofertas = {}
        self.oferta_items = []
        self.pasos = []
        self.turnos_recibidos = 0
        self.items_recibidos = 0
        self.resultado = None
        self.bloqueada = False
        self.nodo = INICIO_MANO
        self.reparto_preparado = None

    def sortear(self, mazo, lado):
        reglas = {}
        self.motor.activar_items("AL_PREPARAR_OFERTA", lado, oferta=reglas)
        oferta = []
        disponibles = list(mazo)
        if self.solicitud.modo_juego == "cambio":
            cambios = [c for c in mazo if any(
                a.accion_id == "CAMBIAR_ARMA" and a.parametros["objetivo"] == "propio"
                and a.parametros["arma_destino"] == "especifica"
                and a.parametros["arma_id"] in self.motor.armas
                and (not (lado.config.arma_id or lado.arma_mostrada) or a.parametros["arma_id"] != lado.arma.id)
                for a in c.definicion.acciones
            )]
            if cambios:
                cambio = self.azar.choice(cambios)
                oferta.append(cambio)
                disponibles.remove(cambio)
        estrategia = self.motor.personalidad.estrategia if lado is self.motor.enemigo and self.motor.personalidad else None
        if estrategia and not estrategia.enfoque and not reglas and self.solicitud.modo_juego != "cambio":
            return armar_mano(estrategia, disponibles, TAMANO_OFERTA, self.azar)
        if not reglas and not (estrategia and (estrategia.enfoque or estrategia.peso_arma and estrategia.arma_preferida)):
            oferta.extend(self.azar.sample(disponibles, TAMANO_OFERTA - len(oferta)))
            if self.solicitud.modo_juego == "cambio":
                self.azar.shuffle(oferta)
            return oferta
        pesos = reglas.get("pesos", {})

        def completar(cantidad, cumple):
            faltan = cantidad - sum(cumple(c) for c in oferta)
            candidatas = [c for c in disponibles if cumple(c)]
            for _ in range(min(faltan, len(candidatas), TAMANO_OFERTA - len(oferta))):
                pesos_cartas = [pesos.get(c.definicion.grupo_arma, 100) * (1 + peso_arma(estrategia, c) if estrategia else 1)
                                for c in candidatas]
                elegida = self.azar.choices(candidatas, weights=pesos_cartas)[0]
                oferta.append(elegida)
                disponibles.remove(elegida)
                candidatas.remove(elegida)

        for cantidad, minimo in sorted(reglas.get("raras", []), key=lambda r: -r[1]):
            completar(cantidad, lambda c: (c.definicion.rareza or 0) >= minimo)
        if "color" in reglas:
            colores = {c.instancia: contar_terminos(c.definicion.descripcion) for c in mazo}
            for cantidad, minimo in sorted(reglas["color"], key=lambda r: -r[1]):
                completar(cantidad, lambda c: colores[c.instancia] >= minimo)
        if estrategia and estrategia.enfoque:
            clasificar = clave_enfoque(estrategia)
            cuotas = cuotas_enfoque(estrategia, lado.tamano_mano)
            for grupo, cuota in cuotas.items():
                completar(int(cuota), lambda c: clasificar(c) == grupo)
        completar(TAMANO_OFERTA, lambda c: True)
        self.azar.shuffle(oferta)
        return oferta

    def repartir(self, nombre):
        mazo = self.mazos[nombre]
        lado = getattr(self.motor, nombre)
        if len(mazo) < TAMANO_OFERTA:
            mazo.extend(lado.descarte)
            lado.descarte.clear()
        if len(mazo) < TAMANO_OFERTA:
            raise ValueError(f"El mazo de {nombre} quedó con menos de diez cartas disponibles")
        self.motor.notas, self.motor.eventos = [], []
        oferta = self.sortear(mazo, lado)
        ids = {carta.instancia for carta in oferta}
        mazo[:] = [carta for carta in mazo if carta.instancia not in ids]
        return oferta

    def elegir_mano_enemiga(self, notas_reparto):
        oferta_rival = self.ofertas["enemigo"]
        cantidad_rival = self.motor.enemigo.tamano_mano
        personalidad = self.motor.personalidad
        estrategia = personalidad.estrategia if personalidad else None
        preferida = self.motor.enemigo.config.arma_preferida
        if estrategia and estrategia.enfoque:
            manos = manos_por_enfoque(estrategia, oferta_rival, cantidad_rival)
            self.azar.shuffle(manos)
            if preferida:
                manos.sort(key=lambda mano: sum(c.definicion.grupo_arma == preferida for c in mano), reverse=True)
            if estrategia.mejor_estrategia:
                enemigo = proyectar_mano(self.motor, manos)
                notas_reparto.append("El enemigo comparó combinaciones del reparto para maximizar el daño proyectado")
            else:
                enemigo = list(manos[0])
        elif estrategia:
            if preferida:
                estrategia = estrategia.model_copy(update={"arma_preferida": preferida, "peso_arma": 1})
            enemigo = armar_mano(estrategia, oferta_rival, cantidad_rival, self.azar)
        elif preferida:
            disponibles = list(oferta_rival)
            enemigo = []
            for _ in range(cantidad_rival):
                carta = sortear_carta(None, disponibles, self.azar, arma_preferida=preferida)
                enemigo.append(carta)
                disponibles.remove(carta)
        else:
            enemigo = self.azar.sample(oferta_rival, cantidad_rival)
        return enemigo

    def confirmar_ofertas(self, jugador, enemigo):
        for nombre, mano in (("jugador", jugador), ("enemigo", enemigo)):
            elegidas = {carta.instancia for carta in mano}
            self.mazos[nombre].extend(carta for carta in self.ofertas[nombre] if carta.instancia not in elegidas)

    def resolver_oferta_items(self):
        if self.solicitud.modo_juego != "items":
            return
        jugador = self.motor.jugador
        equipados = {item.id for item in self.motor.items_equipados[jugador.nombre]}
        if len(equipados) >= jugador.espacios:
            return
        candidatos = sorted(id for id, item in self.items.items() if item.idacciones and id not in equipados)
        if not candidatos:
            return
        oferta = [item["id"] for item in self.oferta_items] or self.azar_items.sample(candidatos, min(TAMANO_OFERTA_ITEMS, len(candidatos)))
        if self.items_recibidos == len(self.solicitud.selecciones_items):
            self.oferta_items = [self.items[id].model_dump() for id in oferta]
            self.resultado = "esperando_item"
            return
        id = self.solicitud.selecciones_items[self.items_recibidos]
        if id not in oferta:
            raise ValueError("Elegí un ítem de la oferta vigente")
        self.motor.equipar_item(jugador, self.items[id])
        self.items_recibidos += 1
        self.oferta_items = []

    def registrar(self, rama, detalle=None, eventos=(), *, provisional=False):
        nodo = NODOS_MANO[self.nodo]
        if not provisional:
            self.motor.consumir("pasos")
        self.pasos.append(dict(grafo="mano", nodo=self.nodo, mano=self.motor.mano,
                               turno=self.motor.turno, rama=rama, actor=None, eventos=list(eventos),
                               detalle=detalle or nodo.etiqueta, estado=self.motor.foto()))
        if not provisional:
            self.nodo = nodo.aristas()[rama] if nodo.salidas is not None else None

    def registrar_reparto(self, notas, espera=None):
        detalle = " · ".join([espera or NODOS_MANO[self.nodo].etiqueta, *notas])
        eventos = ["AL_PREPARAR_OFERTA"] if notas else []
        self.registrar(None, detalle, eventos, provisional=bool(espera))

    def resolver_turno(self):
        motor = self.motor
        inicio = len(motor.pasos)
        if motor.resultado != "esperando_jugadas":
            self.resultado = motor.ejecutar_hasta_pausa(por_turno=True)
        else:
            self.resultado = motor.resultado
        if self.resultado == "esperando_jugadas":
            if not any(motor.cartas_validas(lado) for lado in motor.lados):
                self.bloqueada = True
                self.resultado = motor.cerrar_mano_bloqueada()
            elif self.turnos_recibidos < len(self.solicitud.jugadas):
                jugada = self.solicitud.jugadas[self.turnos_recibidos]
                self.turnos_recibidos += 1
                self.resultado = motor.ejecutar_hasta_pausa(jugada, por_turno=True)
        self.pasos.extend(motor.pasos[inicio:])

    def ejecutar(self):
        inicial = self.motor.foto()
        while self.nodo:
            if self.nodo in ("atributos_items", "reglas_items"):
                self.motor.notas, self.motor.eventos = [], []
                if self.nodo == "atributos_items":
                    self.motor.aplicar_atributos_items()
                else:
                    self.motor.revisar_reglas_items()
                self.registrar(None, " · ".join(self.motor.notas), self.motor.eventos)
                continue
            if self.nodo == "reparto_enemigo":
                self.ofertas = {"enemigo": self.repartir("enemigo")}
                self.registrar_reparto(self.motor.notas)
                continue
            elif self.nodo == "reparto_jugador":
                if "jugador" not in self.ofertas:
                    self.ofertas["jugador"] = self.repartir("jugador")
                if self.motor.mano > len(self.solicitud.selecciones_mano):
                    self.resultado = "esperando_mano"
                    mensaje = f"Elegir {self.motor.jugador.tamano_mano} cartas para la mano {self.motor.mano}"
                    self.registrar_reparto(self.motor.notas, mensaje)
                    break
                seleccion = self.solicitud.selecciones_mano[self.motor.mano - 1]
                jugador = elegir_cartas(self.ofertas["jugador"], seleccion.jugador, self.motor.jugador.tamano_mano)
                notas_reparto = list(self.motor.notas)
                if seleccion.enemigo is not None:
                    enemigo = elegir_cartas(self.ofertas["enemigo"], seleccion.enemigo, self.motor.enemigo.tamano_mano)
                elif self.reparto_preparado is not None:
                    enemigo, notas, azar = self.reparto_preparado
                    notas_reparto.extend(notas)
                    self.azar.setstate(azar)
                else:
                    enemigo = self.elegir_mano_enemiga(notas_reparto)
                self.reparto_preparado = None
                self.confirmar_ofertas(jugador, enemigo)
                self.motor.iniciar_mano(jugador, enemigo)
                self.registrar_reparto(notas_reparto)
                self.ofertas = {}
                self.bloqueada = False
                continue
            elif self.nodo == "turno":
                self.resolver_turno()
                if self.resultado == "esperando_jugadas":
                    break
                if self.resultado not in FINALES | {"turno_resuelto", "mano_finalizada"}:
                    raise ValueError("El grafo de turno debe volver al inicio del turno o cerrar la mano o el combate")
            elif self.nodo in {"fin_combate", "fin_tras_mano"}:
                cierre = self.nodo == "fin_tras_mano"
                termino = self.resultado in FINALES
                if cierre and not termino:
                    self.motor.notas, self.motor.eventos = [], []
                    self.resultado = "mano_finalizada"
                    self.resolver_oferta_items()
                    if self.resultado == "esperando_item":
                        self.registrar("No", " · ".join(self.motor.notas), provisional=True)
                        break
                    self.registrar("No", " · ".join(self.motor.notas), self.motor.eventos)
                    self.motor.preparar_siguiente_mano()
                else:
                    self.registrar("Sí" if termino else "No")
                continue
            elif self.nodo == "manos_vacias":
                self.registrar("Sí" if self.resultado == "mano_finalizada" else "No")
                continue
            elif self.nodo == "fin_mano" and self.bloqueada:
                self.registrar(None, "Ambos jugadores quedaron sin jugadas válidas. Se descartaron las cartas restantes.")
                continue
            self.registrar(None)

        if self.turnos_recibidos != len(self.solicitud.jugadas):
            raise ValueError("Hay jugadas fuera de la fase de turno vigente")
        confirmadas = self.motor.mano - int(self.resultado == "esperando_mano")
        if len(self.solicitud.selecciones_mano) != confirmadas:
            raise ValueError("Hay selecciones fuera de la fase de reparto vigente")
        if self.items_recibidos != len(self.solicitud.selecciones_items):
            raise ValueError("Hay selecciones de ítems fuera de la fase vigente")
        return dict(
            semilla=self.solicitud.semilla, resultado=self.resultado, numero_mano=self.motor.mano,
            turnos=self.motor.turno, turno_en_mano=self.motor.turno_en_mano, turnos_resueltos=self.turnos_recibidos, pasos=self.pasos,
            inicial=inicial, final=self.motor.foto(), mano_anterior_bloqueada=self.bloqueada,
            cantidades_mano={lado.nombre: lado.tamano_mano for lado in self.motor.lados},
            ofertas={lado: [c.vista() for c in oferta] for lado, oferta in self.ofertas.items()},
            oferta_items=self.oferta_items,
            disponibles={lado.nombre: [c.instancia for c in self.motor.cartas_validas(lado)]
                         for lado in self.motor.lados} if self.resultado == "esperando_jugadas" else {},
        )
