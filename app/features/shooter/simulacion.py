"""Motor de resolución de manos. Toda la memoria mutable pertenece a una simulación."""

from dataclasses import dataclass, field, replace
from math import isfinite
from random import Random
from typing import Annotated, Literal

from pydantic import Field, model_validator

from .armas import ArmaResultado
from .estados import (
    VENTANAS_SIGUIENTES, EstadoAplicado, EventoPreview, aplicar_acciones, corresponde, cumple, vencido,
)
from .items_acciones import ATRIBUTOS_EFECTIVOS, REGLAS_POR_EVENTO
from .schemas import CartaResultado, EfectoResultado, Modelo, Numero, Texto
from .simulacion_grafo import GRAFO, GRAFO_BASE, Grafo

Proporcion = Annotated[Numero, Field(ge=0, le=1)]
DIRECTOS = {"AL_REVELAR_CARTAS", "ANTES_DE_EJECUTAR_CARTA", "AL_EJECUTAR_CARTA"}
from .personalidades import aplicar_bloques, elegir_con_personalidad, sortear_carta, tipo_basico

CARTAS_RETIRADAS = {"shooter_pdf_v1_principal_cambio_calculado"}
LIMITES = {"turnos": 64, "pasos": 4096, "eventos": 4096, "repeticiones": 32, "disparos": 512,
           "estados": 1024, "cartas": 80}


class Configuracion(Modelo):
    cartas: list[Texto] = Field(max_length=20)
    mazo: list[Texto] | None = Field(default=None, min_length=10, max_length=80)
    arma_id: Texto | None = None
    arma_preferida: Literal["rifle", "pistola", "escopeta"] | None = None
    personalidad_id: Texto | None = None
    vida_maxima: Numero = Field(default=100, gt=0)
    vida: Numero | None = Field(default=None, gt=0)
    municion: int | None = Field(default=None, strict=True, ge=0)
    precision: Proporcion = 1
    penetracion: Proporcion = 0
    resistencia: Proporcion = 0
    pasivas: list[Texto] = Field(default_factory=list, max_length=20)
    items: list[Texto] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def validar(self):
        if self.vida is not None and self.vida > self.vida_maxima:
            raise ValueError("La vida supera el máximo")
        if len(set(self.pasivas)) != len(self.pasivas):
            raise ValueError("Hay pasivas repetidas")
        if len(set(self.items)) != len(self.items):
            raise ValueError("Hay ítems repetidos")
        return self


class JugadaMesa(Modelo):
    jugador: Texto | None
    enemigo: Texto | None = None
    enemigo_automatico: bool = Field(default=True, strict=True)


class Simulacion(Modelo):
    jugador: Configuracion
    enemigo: Configuracion
    semilla: int = Field(default=0, strict=True, ge=-(2**53 - 1), le=2**53 - 1)
    decisiones: list[Texto | None] = Field(default_factory=list, max_length=LIMITES["turnos"])
    ejemplo: bool = Field(default=False, strict=True)
    grafo: Grafo | None = None
    interactiva: bool = Field(default=False, strict=True)
    cambio_arma_automatico: bool = Field(default=False, strict=True)
    jugadas: list[JugadaMesa] = Field(default_factory=list, max_length=LIMITES["turnos"])
    firma_catalogo: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")


def operar(base, operacion, valor):
    if operacion == "sumar":
        valor = base + valor
    elif operacion == "restar":
        valor = base - valor
    elif operacion == "multiplicar":
        valor = base * valor
    if not isfinite(valor):
        raise ValueError("El cálculo excede el rango numérico")
    return valor


def cantidad(valor):
    if not float(valor).is_integer():
        raise ValueError("La cantidad de cartas, balas o disparos debe ser entera")
    return max(0, int(valor))


def buscar(catalogo, id, tipo):
    if id not in catalogo:
        raise ValueError(f"{tipo} desconocido: {id}")
    return catalogo[id]


@dataclass
class Instancia:
    definicion: CartaResultado
    instancia: str

    def vista(self):
        c = self.definicion
        return dict(id=c.id, instancia=self.instancia, nombre=c.nombre, categoria=c.categoria,
                    grupo_arma=c.grupo_arma, rareza=c.rareza, descripcion=c.descripcion, arte=c.arte)


@dataclass(eq=False)
class Buff:
    efecto: EstadoAplicado
    portador: str
    objetivo: str
    escucha: bool = True
    atributo: str | None = None
    valor: float | None = None
    arma: str | None = None
    carta: str | None = None
    solo_ataque: bool = False
    grupo: int | None = None

    def vista(self):
        accion = self.efecto.accion
        return dict(nombre=self.efecto.nombre, descripcion=self.efecto.descripcion,
                    atributo=self.atributo, valor=self.valor,
                    operacion=accion.parametros.get("operacion"), duracion=accion.duracion,
                    arma=self.arma, carta=self.carta)


class Buffs:
    """Una colección mutable por combate, compartida por ambos combatientes."""

    def __init__(self):
        self.entradas: list[Buff] = []
        self.siguiente_grupo = 0

    def programar(self, portador, efectos):
        self.siguiente_grupo += 1
        nuevos = [Buff(efecto, portador, portador, grupo=self.siguiente_grupo) for efecto in efectos]
        for buff in nuevos:
            efecto = buff.efecto
            if efecto.accion.duracion == "siguiente_turno":
                self.entradas[:] = [
                    anterior for anterior in self.entradas
                    if not (anterior.portador == portador
                            and anterior.efecto.accion.duracion == "siguiente_turno"
                            and anterior.efecto.origen.tipo == efecto.origen.tipo
                            and anterior.efecto.origen.id == efecto.origen.id
                            and anterior.efecto.origen.accion == efecto.origen.accion)
                ]
            self.entradas.append(buff)
        return nuevos

    def de(self, objetivo):
        return [buff for buff in self.entradas if buff.objetivo == objetivo]

    def escuchas(self, portador):
        return [buff for buff in self.entradas if buff.portador == portador and buff.escucha]

    def retirar(self, buff):
        if buff in self.entradas:
            self.entradas.remove(buff)

    def consumir(self, buff):
        if buff.escucha and buff.efecto.accion.recurrente:
            buff.atributo = None
            buff.valor = None
            buff.solo_ataque = False
        else:
            self.retirar(buff)

    def activos(self, lado, atributo=None, arma=None):
        carta = lado.seleccionada.instancia if lado.seleccionada else None
        return [buff for buff in self.de(lado.nombre)
                if buff.atributo is not None and (atributo is None or buff.atributo == atributo)
                and (not buff.arma or buff.arma == (arma or lado.arma.id))
                and (not buff.carta or buff.carta == carta)]


ORDEN_OPERACIONES = {"fijar": 0, "multiplicar": 1, "sumar": 2, "restar": 2}


def prioridad(buff):
    return ORDEN_OPERACIONES[buff.efecto.accion.parametros["operacion"]]


@dataclass
class Combatiente:
    nombre: str
    config: Configuracion
    arma: ArmaResultado
    mano: list[Instancia]
    buffs: Buffs
    vida: float = field(init=False)
    balas: dict[str, int] = field(init=False)
    descarte: list[Instancia] = field(default_factory=list)
    historial: list[Instancia] = field(default_factory=list)
    seleccionada: Instancia | None = None
    arma_mostrada: bool = False
    arma_previa: ArmaResultado | None = None
    restaurar: ArmaResultado | None = None
    jugada: int = 0
    ataque: int = 0
    pendiente: float = 0
    recibido: float = 0
    bloqueado: float = 0
    impacto: bool = False
    disparos: int = 0
    gratis: int = 0
    anteriores: int = 0
    espacios: int = 4
    tamano_mano: int = 5
    cargadores: dict[str, int] = field(default_factory=dict)
    expansion: int = 0
    factor_dano: float = 1
    diferido: float = 0

    def capacidad_base(self, arma):
        return self.cargadores.get(arma.id, arma.balas_base) + self.expansion

    def __post_init__(self):
        self.vida = self.config.vida or self.config.vida_maxima
        balas = self.config.municion
        if balas is not None and balas > self.arma.balas_base:
            raise ValueError(f"La munición de {self.nombre} supera la capacidad del arma")
        self.balas = {self.arma.id: self.arma.balas_base if balas is None else balas}

    @property
    def municion(self):
        return self.balas[self.arma.id]

    def ajustar(self, atributo, base, arma=None, *, consumir=False):
        # Consultar el estado para el panel o una condición nunca consume una bonificación.
        for buff in sorted(self.buffs.activos(self, atributo, arma), key=prioridad):
            base = operar(base, buff.efecto.accion.parametros["operacion"], buff.valor)
            if consumir and buff.efecto.accion.duracion == "proximo_uso":
                self.buffs.consumir(buff)
        return max(0, base)

    def atributo(self, nombre, arma=None, *, consumir=False):
        return min(1, self.ajustar(nombre, getattr(self.config, nombre, 0), arma, consumir=consumir))

    def capacidad(self, arma):
        return cantidad(self.ajustar("capacidad", self.capacidad_base(arma), arma.id))

    def estado_arma_activa(self, arma=None):
        arma = arma or self.arma
        return dict(dano_base=arma.dano_base * self.factor_dano, capacidad_maxima=self.capacidad_base(arma),
                    capacidad_efectiva=self.capacidad(arma), municion_actual=self.balas.get(arma.id, self.capacidad_base(arma)),
                    precision=self.atributo("precision", arma.id), penetracion=self.atributo("penetracion", arma.id))

    def vista(self):
        activa = self.estado_arma_activa()
        efectos = self.buffs.de(self.nombre)
        return dict(
            vida=self.vida, vida_maxima=self.config.vida_maxima, municion=activa["municion_actual"],
            capacidad=activa["capacidad_efectiva"], arma_id=self.arma.id, arma_nombre=self.arma.nombre,
            arma_activa=activa, arma_mostrada=self.arma_mostrada, municion_por_arma=dict(self.balas),
            dano_diferido=self.diferido, dano_pendiente=self.pendiente, mano=[c.vista() for c in self.mano],
            descarte=[c.vista() for c in self.descarte],
            seleccionada=self.seleccionada.vista() if self.seleccionada else None,
            estados=list(dict.fromkeys(buff.efecto.nombre for buff in efectos if buff.escucha)),
            modificadores=[buff.vista() for buff in efectos if buff.atributo is not None],
            buffs=[{**buff.vista(), "estado": "activo" if buff.atributo is not None else buff.efecto.estado,
                    "disparador": buff.efecto.accion.disparador, "grupo": buff.grupo,
                    "tipo_buff": "temporal" if buff.efecto.accion.duracion == "siguiente_turno" else "stackeable"
                    if buff.efecto.accion.duracion in ("mano", "siguiente_ataque", "siguiente_carta", "proximo_uso") else None,
                    "accion": buff.efecto.accion.accion_id, "atributo_pendiente": buff.efecto.accion.parametros.get("atributo")}
                   for buff in efectos],
            resistencia=self.atributo("resistencia"), precision=activa["precision"],
            penetracion=activa["penetracion"], mitigacion=self.atributo("mitigacion"),
        )


class Motor:
    def __init__(self, solicitud, cartas, armas, efectos, *, items=None, personalidad=None):
        self.solicitud = solicitud
        self.cartas, self.armas, self.efectos = cartas, armas, efectos
        self.azar = Random(solicitud.semilla)
        self.restantes = LIMITES.copy()
        self.mano = 1
        self.turno = 0
        self.turno_en_mano = 0
        self.personalidad = personalidad
        self.jugada_preparada = None
        self.ultima_categoria_enemiga = None
        self.repeticiones_categoria_enemiga = 0
        self.dano_proyectado = None
        self.grafo = solicitud.grafo or GRAFO_BASE
        self.nodo = self.grafo.inicio
        self.resultado = None
        self.jugadas = dict(enumerate(solicitud.jugadas, start=1))
        self.actor = None
        self.pasos = []
        self.profundidad = 0
        self.eventos = []
        self.notas = []
        self.rafagas = []
        self.dano_infligido = {}
        self.lados = []
        self.buffs = Buffs()
        for nombre in ("jugador", "enemigo"):
            config = getattr(solicitud, nombre)
            if not armas:
                raise ValueError("El catálogo necesita al menos un arma")
            arma = buscar(armas, config.arma_id, "Arma") if config.arma_id else armas[sorted(armas)[0]]
            mano = [self.crear(id) for id in config.cartas]
            lado = Combatiente(nombre, config.model_copy(), arma, mano, self.buffs)
            self.lados.append(lado)
            for id in config.pasivas:
                pasiva = buscar(efectos, id, "Efecto")
                if pasiva.tipo != "pasiva":
                    raise ValueError(f"No es una pasiva: {id}")
                self.buffs.programar(lado.nombre, self.estados_de(lado, pasiva))
        self.jugador, self.enemigo = self.lados
        self.items_equipados = {
            lado.nombre: [buscar(items or {}, id, "Ítem") for id in getattr(solicitud, lado.nombre).items]
            for lado in self.lados
        }
        self.reglas_items = {}
        self.diferir_disparos = False

    def aplicar_atributos_items(self):
        for lado in self.lados:
            for item in self.items_equipados[lado.nombre]:
                self.aplicar_atributos_item(lado, item)

            if len(self.items_equipados[lado.nombre]) > lado.espacios:
                raise ValueError(f"{lado.nombre} tiene solo {lado.espacios} espacios de ítems")
            if lado.expansion or lado.cargadores:
                capacidad = lado.capacidad_base(lado.arma)
                if lado.config.municion is None or lado.municion == lado.arma.balas_base:
                    lado.balas[lado.arma.id] = capacidad
                else:
                    lado.balas[lado.arma.id] = min(lado.municion, capacidad)

    def aplicar_atributos_item(self, lado, item):
        for id in item.idacciones:
            accion = ATRIBUTOS_EFECTIVOS.get(id)
            if accion is not None:
                accion["ejecutar"](self, lado, item, **item.parametros.get(id, {}))
                self.notas.append(f"{lado.nombre} · {item.nombre} · {accion['etiqueta']}")

    def revisar_reglas_items(self):
        for lado in self.lados:
            for item in self.items_equipados[lado.nombre]:
                self.registrar_reglas_item(lado, item)
        if "AL_INICIAR_COMBATE" in self.reglas_items:
            self.emitir("AL_INICIAR_COMBATE")

    def registrar_reglas_item(self, lado, item, *, activar_inicio=False):
        for id in item.idacciones:
            regla = REGLAS_POR_EVENTO.get(id)
            if regla is not None:
                momento = regla["momento"]
                parametros = item.parametros.get(id, {})
                self.reglas_items.setdefault(momento, []).append((lado, item, regla, parametros))
                self.notas.append(f"{lado.nombre} · {item.nombre} · {momento}")
                if activar_inicio and momento == "AL_INICIAR_COMBATE":
                    self.activar_regla_item(lado, item, regla, parametros, None)

    def equipar_item(self, lado, item):
        equipados = self.items_equipados[lado.nombre]
        if len(equipados) >= lado.espacios:
            raise ValueError(f"{lado.nombre} tiene solo {lado.espacios} espacios de ítems")
        if any(equipado.id == item.id for equipado in equipados):
            raise ValueError(f"Ya está equipado: {item.nombre}")
        capacidades = {id: lado.capacidad(self.armas[id]) for id in lado.balas}
        equipados.append(item)
        self.notas.append(f"{lado.nombre} equipa {item.nombre}")
        self.aplicar_atributos_item(lado, item)
        for id, anterior in capacidades.items():
            capacidad = lado.capacidad(self.armas[id])
            if capacidad < anterior:
                lado.balas[id] = min(lado.balas[id], capacidad)
        self.registrar_reglas_item(lado, item, activar_inicio=True)

    def consumir(self, recurso, n=1):
        self.restantes[recurso] -= n
        if self.restantes[recurso] < 0:
            raise ValueError(f"Se superó el límite de {recurso} de la simulación")

    def crear(self, id):
        self.consumir("cartas")
        return Instancia(buscar(self.cartas, id, "ID de carta"), f"c{LIMITES['cartas'] - self.restantes['cartas']}")

    def rival(self, lado):
        return self.enemigo if lado is self.jugador else self.jugador

    def objetivo(self, lado, p):
        return self.rival(lado) if p.get("objetivo") == "rival" else lado

    def foto(self):
        return {lado.nombre: lado.vista() for lado in self.lados}

    def ventana(self, lado, momento="AL_INICIAR_MANO"):
        return EventoPreview(momento=momento, mano=self.mano, turno=max(self.turno, 1),
                             jugada=lado.jugada, ataque=lado.ataque)

    def estados_de(self, lado, origen, padre=None, parametros=None):
        self.consumir("estados", len(origen.acciones))
        return aplicar_acciones(origen, origen.acciones, self.ventana(lado), self.efectos,
                                 padre=padre, parametros=parametros)

    def variables(self, lado, actual=None, usos=None, arma=None):
        c = actual or lado.seleccionada
        a = arma or lado.arma
        activa = lado.estado_arma_activa(a)
        base = lado.ajustar("base", activa["dano_base"], a.id)
        final = lado.ajustar("final", base, a.id)
        variables = {
            "combate.id": f"simulacion_{self.solicitud.semilla}", "combate.numero_mano": self.mano,
            "combate.numero_turno": self.turno, "combate.turno_en_mano": self.turno_en_mano,
            "combate.grafo_id": "simulador_mano", "combate.nodo_id": self.nodo,
            "combate.fase": "SELECCION_CARTA" if self.grafo.nodo(self.nodo).operacion == "revelar" else "RESOLUCION",
            "combate.resultado": self.resultado or "EN_CURSO",
            **{f"arma_activa.{clave}": valor for clave, valor in activa.items()},
            "arma_activa.costo_disparo": cantidad(lado.ajustar("costo", 1, a.id)),
            "carta_actual.disparos": lado.disparos, "ataque.cantidad_disparos": lado.disparos,
            "ataque.dano_base": base, "ataque.dano_final": final, "ataque.dano_por_disparo": final,
            "ataque.dano_recibido": lado.recibido, "ataque.dano_bloqueado": lado.bloqueado,
            "ataque.bloqueado": lado.bloqueado > 0, "ataque.impacto": lado.impacto, "ataque.tipo": "disparo",
            "efecto.usos_restantes": usos,
        }
        for prefijo, participante in (("propio", lado), ("rival", self.rival(lado))):
            elegida = c if participante is lado else participante.seleccionada
            anterior = participante.historial[-1] if participante.historial else None
            siguiente = next((x for x in participante.mano if x is not elegida), None)
            variables.update({
                f"{prefijo}.vida_actual": participante.vida, f"{prefijo}.vida_maxima": participante.config.vida_maxima,
                f"{prefijo}.vida_faltante": participante.config.vida_maxima - participante.vida,
                f"{prefijo}.resistencia": participante.atributo("resistencia"),
                f"{prefijo}.arma_equipada": a.id if participante is lado else participante.arma.id,
                f"{prefijo}.cartas_en_mano": len(participante.mano),
                f"{prefijo}.carta_seleccionada": elegida.instancia if elegida else None,
                f"{prefijo}.carta_anterior": anterior.instancia if anterior else None,
            })
            if siguiente:
                clave = "carta_siguiente" if participante is lado else "carta_siguiente_rival"
                variables[f"{clave}.categoria"] = siguiente.definicion.categoria
            if participante is not lado and elegida:
                variables["carta_actual_rival.categoria"] = elegida.definicion.categoria
            if participante is lado:
                for clave, carta in (("carta_actual", c), ("carta_anterior", anterior), ("carta_siguiente", siguiente)):
                    if carta:
                        variables[f"{clave}.categoria"] = carta.definicion.categoria
                        variables[f"{clave}.tipo"] = carta.definicion.acciones[0].accion_id
        return variables

    def valor(self, lado, estado, clave="valor"):
        dato = estado.accion.parametros[clave]
        if dato["tipo"] == "fijo":
            return dato["valor"]
        valor = self.variables(lado, usos=estado.usos_restantes).get(dato["variable"])
        if valor is None:
            raise ValueError(f"Variable sin valor en este paso: {dato['variable']}")
        return operar(valor, "multiplicar", dato["factor"])

    def cumple(self, lado, estado):
        return estado.accion.condicion is None or cumple(
            estado.accion.condicion, self.variables(lado, usos=estado.usos_restantes))

    @staticmethod
    def mismo_tipo_arma(arma, grupo):
        return grupo in (arma.id.casefold(), arma.nombre.casefold())

    def arma_para_carta(self, lado, carta):
        grupo = carta.definicion.grupo_arma
        if not grupo and not lado.config.arma_id and not lado.arma_mostrada:
            if any(es_accion_directa(a) and es_accion_de_tiro(a) for a in carta.definicion.acciones):
                return None
        if not grupo or self.mismo_tipo_arma(lado.arma, grupo):
            return lado.arma
        if lado.config.arma_id and not self.solicitud.cambio_arma_automatico:
            if any(a.accion_id == "CAMBIAR_ARMA" and a.parametros["objetivo"] == "propio"
                   for a in carta.definicion.acciones):
                return lado.arma
            return None
        por_id = self.armas.get(grupo)
        if por_id:
            return por_id
        candidatas = [arma for arma in self.armas.values() if self.mismo_tipo_arma(arma, grupo)]
        return candidatas[0] if len(candidatas) == 1 else None

    def cartas_validas(self, lado):
        validas = []
        for carta in lado.mano:
            if carta.definicion.id in CARTAS_RETIRADAS:
                continue
            arma = self.arma_para_carta(lado, carta)
            if arma is not None and all(cumple(req, self.variables(lado, carta, arma=arma))
                                       for req in carta.definicion.requisitos):
                validas.append(carta)
        return validas

    def explicar_decision_enemiga(self, motivo):
        self.motivo_enemigo = motivo

    def candidatas_enemigo(self, validas):
        estrategia = self.personalidad.estrategia if self.personalidad else None
        if not estrategia or not estrategia.enfoque or not estrategia.bloques:
            return validas
        lado = self.enemigo
        buffs_rival = {buff.grupo if buff.grupo is not None else buff
                       for buff in self.buffs.de("jugador")
                       if buff.portador == "jugador" and buff.atributo is not None}
        return aplicar_bloques(estrategia, validas, turno=self.turno_en_mano, mano=lado.mano,
                               vida=lado.vida / lado.config.vida_maxima, buffs_rival=len(buffs_rival),
                               mano_rival=self.jugador.mano, explicar=self.explicar_decision_enemiga)

    def elegir_automatica(self, validas):
        lado = self.enemigo
        self.motivo_enemigo = "Pasó porque no tenía cartas jugables."
        candidatas = self.candidatas_enemigo(validas)
        if candidatas is not validas:
            return sortear_carta(self.personalidad, candidatas, self.azar)
        if self.personalidad is not None:
            carta = elegir_con_personalidad(
                self.personalidad, validas, self.azar,
                cartas_en_mano=len(lado.mano), primer_turno=self.turno_en_mano == 1,
                ultima=self.ultima_categoria_enemiga, repeticiones=self.repeticiones_categoria_enemiga,
                explicar=self.explicar_decision_enemiga,
            )
            estrategia = self.personalidad.estrategia
            if validas and self.turno_en_mano == 1 and estrategia and estrategia.enfoque and "buff_inicial" in estrategia.bloques:
                self.motivo_enemigo = f"No tenía una mejora jugable al iniciar la mano. {self.motivo_enemigo}"
            return carta
        if validas:
            self.motivo_enemigo = "Sin personalidad asignada, sorteó entre las cartas jugables."
        return sortear_carta(None, validas, self.azar)

    def elegir(self, lado):
        validas = self.cartas_validas(lado)
        jugada = self.jugadas[self.turno] if self.solicitud.interactiva else None
        if lado is self.enemigo and (jugada is None or jugada.enemigo_automatico):
            if self.jugada_preparada is not None:
                carta, self.motivo_enemigo, azar = self.jugada_preparada
                self.jugada_preparada = None
                self.azar.setstate(azar)
                return carta
            return self.elegir_automatica(validas)
        if jugada is not None:
            if lado is self.enemigo:
                self.motivo_enemigo = "La jugada se eligió manualmente."
            return self.elegir_instancia(lado, getattr(jugada, lado.nombre), validas)
        if self.turno > len(self.solicitud.decisiones):
            return validas[0] if validas else None
        id = self.solicitud.decisiones[self.turno - 1]
        if id is None:
            return None
        elegida = next((c for c in validas if c.definicion.id == id), None)
        if not elegida:
            if not validas and any(c.definicion.id == id for c in lado.mano):
                return None
            raise ValueError(f"Turno {self.turno}: la carta {id} no está en mano o no cumple los requisitos")
        return elegida

    def elegir_instancia(self, lado, id, validas):
        if id is None:
            return None
        carta = next((c for c in validas if c.instancia == id), None)
        if carta is None:
            raise ValueError(f"Turno {self.turno}: la carta elegida por {lado.nombre} no pertenece a su mano o no cumple los requisitos")
        return carta

    def emitir(self, momento, lado=None):
        """Los eventos globales alcanzan a ambos. Los de un arma, daño o carta tienen dueño."""
        self.consumir("eventos")
        self.eventos.append(momento)
        self.profundidad += 1
        if self.profundidad > 24:
            raise ValueError("Ciclo de eventos en los efectos de la mano")
        for portador in self.lados if lado is None else [lado]:
            if not self.buffs.entradas:
                break
            evento = self.ventana(portador, momento)
            self.limpiar(portador, evento)
            grupos = set()
            for buff in self.buffs.escuchas(portador.nombre):
                if buff in self.buffs.entradas:
                    self.activar(portador, buff, evento, grupos)
        self.activar_items(momento, lado)
        self.profundidad -= 1

    def activar_items(self, momento, lado, **contexto):
        for portador, item, regla, parametros in self.reglas_items.get(momento, ()):
            self.activar_regla_item(portador, item, regla, parametros, lado, **contexto)

    def activar_regla_item(self, portador, item, regla, parametros, actor, **contexto):
        if regla["ejecutar"](self, portador, item, actor, **parametros, **contexto):
            if regla["momento"] not in self.eventos:
                self.eventos.append(regla["momento"])
            etiqueta = regla["etiqueta"]
            detalle = item.nombre if etiqueta == item.nombre else f"{item.nombre} · {etiqueta}"
            self.notas.append(f"{portador.nombre} · {detalle}")

    def activar(self, lado, buff, evento, grupos):
        estado = buff.efecto
        accion = estado.accion
        if not corresponde(estado, evento) or (estado.estado == "activo" and not accion.recurrente):
            return
        if not self.cumple(lado, estado):
            return
        estado.estado = "activo"
        if estado.usos_restantes == 1 or accion.duracion == "instantanea":
            buff.escucha = False
        elif estado.usos_restantes is not None:
            estado.usos_restantes -= 1
        grupo = buff.grupo if buff.grupo is not None else buff
        if grupo not in grupos:
            grupos.add(grupo)
            self.notas.append(f"{lado.nombre} activa {estado.nombre}")
        self.aplicar(lado, estado, evento.momento)
        if not buff.escucha and buff.atributo is None:
            self.buffs.retirar(buff)

    def limpiar(self, lado, evento, cierre=False):
        for buff in list(self.buffs.entradas):
            if buff.portador != lado.nombre:
                continue
            duracion = buff.efecto.accion.duracion
            if (vencido(buff.efecto, evento)
                    or cierre and duracion in ("instantanea", "jugada", "ataque")
                    or evento.momento == "AL_CAMBIAR_ARMA" and duracion == "hasta_otro_cambio"):
                self.buffs.retirar(buff)

    def cerrar_buffs_de_mano(self):
        for buff in list(self.buffs.entradas):
            origen = buff.efecto.origen
            if buff.escucha and origen.tipo == "pasiva" and origen.estado_padre is None:
                self.buffs.consumir(buff)
            else:
                self.notas.append(f"Vence {buff.efecto.nombre} · fin de mano")
                self.buffs.retirar(buff)

    def aplicar_estado(self, lado, estado, momento):
        p = estado.accion.parametros
        referencia = buscar(self.efectos, p["estado_id"], "Estado")
        if p["portador"] != "combatiente" or "intensidad" in p:
            raise ValueError("APLICAR_ESTADO admite portador combatiente sin intensidad personalizada")
        existentes = [buff for buff in self.buffs.de(lado.nombre)
                      if buff.efecto.origen.estado_padre is not None and buff.efecto.origen.id == referencia.id]
        if p["operacion"] in ("quitar", "renovar") or p["acumulacion"] in ("renovar", "reemplazar"):
            for buff in existentes:
                self.buffs.retirar(buff)
        elif existentes and p["acumulacion"] == "ignorar":
            return
        if p["operacion"] == "quitar":
            return
        if self.profundidad > 24:
            raise ValueError("Ciclo de referencias entre estados")
        self.profundidad += 1
        hijos = self.buffs.programar(lado.nombre, self.estados_de(lado, referencia, estado.id, p))
        grupos = set()
        for hijo in hijos:
            if hijo in self.buffs.entradas:
                self.activar(lado, hijo, self.ventana(lado, momento), grupos)
        self.profundidad -= 1

    def modificar(self, lado, estado, atributo, valor, arma=None, *, portador=None, solo_ataque=False):
        p = estado.accion.parametros
        seleccion = p.get("seleccion", "actual")
        carta = None
        if seleccion == "siguiente":
            if p.get("entidad") in ("arma", "combatiente"):
                raise ValueError("La selección siguiente requiere una carta")
            siguiente = next((c for c in lado.mano if c is not lado.seleccionada), None)
            if not siguiente:
                self.notas.append("No hay una carta siguiente")
                return
            carta = siguiente.instancia
        elif seleccion not in ("actual", "todas"):
            raise ValueError(f"Selección no admitida para {estado.accion.accion_id}: {seleccion}")
        if p.get("entidad") == "arma" and seleccion == "actual":
            arma = lado.arma.id
        if p.get("entidad") == "parte_del_cuerpo":
            raise ValueError("La mano aislada no tiene un modelo de partes del cuerpo")
        carta_del_turno = (portador is not None and portador is not lado
                           and estado.accion.duracion == "siguiente_turno")
        if (p.get("entidad") == "carta" or solo_ataque or carta_del_turno) and seleccion == "actual":
            if not lado.seleccionada:
                self.notas.append("No hay carta seleccionada que modificar")
                return
            carta = lado.seleccionada.instancia
        buff = next((b for b in self.buffs.entradas if b.efecto is estado and b.atributo is None), None)
        if buff is None:
            buff = Buff(estado, (portador or lado).nombre, lado.nombre, escucha=False)
            self.buffs.entradas.append(buff)
        buff.objetivo = lado.nombre
        buff.atributo, buff.valor, buff.arma, buff.carta = atributo, valor, arma, carta
        buff.solo_ataque = solo_ataque

    def cambiar_arma(self, lado, p):
        if p["arma_destino"] == "especifica":
            nueva = buscar(self.armas, p["arma_id"], "Arma")
        elif p["arma_destino"] == "anterior" and lado.arma_previa:
            nueva = lado.arma_previa
        elif p["arma_destino"] == "aleatoria" and len(self.armas) > 1:
            id = self.azar.choice(sorted(set(self.armas) - {lado.arma.id}))
            nueva = self.armas[id]
        else:
            raise ValueError("CAMBIAR_ARMA requiere un destino disponible y sin elección interactiva")
        self.equipar(lado, nueva, temporal=p["alcance"] == "jugada")
        self.emitir("AL_CAMBIAR_ARMA", lado)

    def equipar(self, lado, nueva, *, temporal=False):
        anterior = lado.arma if lado.config.arma_id or lado.arma_mostrada else None
        if temporal and anterior is not None:
            lado.restaurar = lado.restaurar or anterior
        else:
            lado.restaurar = None
        lado.arma_previa, lado.arma = anterior, nueva
        lado.arma_mostrada = True
        lado.balas.setdefault(nueva.id, lado.capacidad_base(nueva))

    def equipar_por_carta(self, lado, carta):
        primera = not lado.config.arma_id and not lado.arma_mostrada and carta.definicion.grupo_arma
        if lado.config.arma_id and not self.solicitud.cambio_arma_automatico:
            return False
        arma = self.arma_para_carta(lado, carta)
        if arma is None:
            raise ValueError(f"No se pudo identificar el arma de {carta.definicion.nombre}")
        if arma.id == lado.arma.id and not primera:
            return False
        self.equipar(lado, arma)
        self.notas.append(f"{lado.nombre} equipa {arma.nombre}")
        return True

    def municion(self, lado, estado, valor):
        p = estado.accion.parametros
        armas = [lado.arma]
        alcance, atributo = p["arma"], p["atributo"]
        if alcance == "especifica":
            armas = [buscar(self.armas, p["arma_id"], "Arma")]
        elif alcance == "todas":
            armas = [self.armas[id] for id in sorted(self.armas)]

        if atributo != "municion":
            # La capacidad y el costo son modificadores del combatiente. Sin ID abarcan todo su arsenal.
            arma_id = None if alcance == "todas" else armas[0].id
            self.modificar(lado, estado, atributo, valor, arma_id)
            if atributo == "costo" or p["limite"] != "normal":
                return

        for arma in armas:
            antes = lado.balas.setdefault(arma.id, lado.capacidad_base(arma))
            if atributo == "municion":
                lado.balas[arma.id] = cantidad(operar(antes, p["operacion"], valor))
            if p["limite"] == "normal":
                lado.balas[arma.id] = min(lado.balas[arma.id], lado.capacidad(arma))
            if lado.balas[arma.id] > antes:
                self.emitir("AL_RECARGAR", lado)
            elif antes and not lado.balas[arma.id]:
                self.emitir("AL_AGOTAR_MUNICION", lado)

    def dano(self, origen, destino, bruto, mitigar=True, *, arma_origen=None):
        if mitigar:
            self.emitir("ANTES_DE_RECIBIR_DAÑO", destino)
            resistencia = max(0, destino.atributo("resistencia", consumir=True)
                              - origen.atributo("penetracion", arma_origen, consumir=True))
            neto = destino.ajustar("recibido", bruto, consumir=True) * (1 - resistencia)
            neto *= 1 - destino.atributo("mitigacion", consumir=True)
        else:
            neto = bruto
        destino.bloqueado = max(0, bruto - neto)
        if arma_origen is not None and self.diferir_disparos:
            destino.diferido = operar(destino.diferido, "sumar", neto)
        else:
            destino.pendiente = operar(destino.pendiente, "sumar", neto)
            if neto and origen is not destino:
                self.activar_items("AL_CAUSAR_DANO", origen, dano=neto)
        if destino.bloqueado:
            self.emitir("AL_BLOQUEAR", destino)
        if neto:
            self.dano_infligido[origen.nombre] = operar(self.dano_infligido.get(origen.nombre, 0), "sumar", neto)
        return neto

    def rafaga(self, lado):
        arma = lado.arma
        reporte = dict(actor=lado.nombre, arma=arma.nombre, arma_id=arma.id,
                       capacidad=lado.capacidad(arma), municion_antes=lado.municion,
                       municion_despues=lado.municion, disparos_base=lado.disparos,
                       solicitados=lado.disparos, ajustes_disparos=[], balas=[])
        self.rafagas.append(reporte)
        grupo = lado.seleccionada.definicion.grupo_arma if lado.seleccionada else None
        if grupo and not self.mismo_tipo_arma(arma, grupo):
            reporte["motivo"] = "El arma no coincide con la carta"
            self.notas.append(f"{arma.nombre} no coincide con el tipo de la carta: {grupo}")
            return
        if not lado.disparos:
            reporte["motivo"] = "Ataque vacío"
            self.notas.append("Ataque vacío · 0 disparos")
            return

        costo_inicial = cantidad(lado.ajustar("costo", 1, arma.id))
        if lado.municion < costo_inicial and not lado.gratis:
            # Solo vale preparar un ataque sin balas si un efecto puede habilitar un disparo.
            puede_habilitar = any(
                portador is lado for portador, *_ in self.reglas_items.get("AL_PREPARAR_RAFAGA", ())
            ) or any(
                buff.efecto.accion.disparador == "ANTES_DE_ATACAR"
                and (buff.efecto.accion.accion_id in ("AFECTAR_MUNICION", "APLICAR_ESTADO", "CAMBIAR_ARMA", "ALTERAR_CARTA")
                     or buff.efecto.accion.parametros.get("costo_extra") == "gratuito")
                for buff in self.buffs.escuchas(lado.nombre)
            )
            if not puede_habilitar:
                reporte["motivo"] = "Munición insuficiente"
                self.notas.append("Ataque vacío · 0 disparos · munición insuficiente")
                return

        antes = list(self.buffs.entradas)
        antes_ataque = {buff: replace(buff, efecto=buff.efecto.model_copy())
                        for buff in antes if buff.portador == lado.nombre
                        and buff.efecto.accion.duracion == "siguiente_ataque"
                        and buff.efecto.ventana.ataque == lado.ataque}
        lado.ataque += 1
        self.emitir("ANTES_DE_ATACAR", lado)
        arma = lado.arma
        reporte.update(arma=arma.nombre, arma_id=arma.id, capacidad=lado.capacidad(arma),
                       municion_antes=lado.municion)
        hechos = aciertos = 0
        total = lado.disparos
        efectos = sorted(self.buffs.activos(lado, "disparos", arma.id), key=prioridad)
        for buff in efectos:
            parametros = buff.efecto.accion.parametros
            siguiente = cantidad(operar(total, parametros["operacion"], buff.valor))
            reporte["ajustes_disparos"].append(dict(nombre=buff.efecto.nombre,
                operacion=parametros["operacion"], valor=buff.valor, antes=total, despues=siguiente))
            if parametros["costo_extra"] == "gratuito":
                lado.gratis += max(0, siguiente - total)
            lado.gratis = min(lado.gratis, siguiente)
            total = siguiente
        lado.disparos = total
        if total:
            self.activar_items("AL_PREPARAR_RAFAGA", lado, reporte=reporte)
            total = lado.disparos
        reporte["solicitados"] = total
        indice = 0
        normales = total - lado.gratis
        while indice < total:
            costo = 0 if indice >= total - lado.gratis else cantidad(lado.ajustar("costo", 1, arma.id))
            if lado.balas[arma.id] < costo:
                reporte["motivo"] = "Munición insuficiente"
                self.notas.append("Munición insuficiente")
                if indice < normales < total:
                    indice = normales
                    continue
                break
            self.consumir("disparos")
            if not hechos:
                for buff in efectos:
                    if buff.efecto.accion.duracion == "proximo_uso":
                        self.buffs.consumir(buff)
            if indice < normales:
                lado.ajustar("costo", 1, arma.id, consumir=True)
            lado.balas[arma.id] -= costo
            hechos += 1
            self.emitir("AL_DISPARAR", lado)
            if costo and not lado.balas[arma.id]:
                self.emitir("AL_AGOTAR_MUNICION", lado)
            lado.impacto = self.azar.random() < lado.atributo("precision", arma.id, consumir=True)
            impacto = lado.impacto
            bruto = neto = 0
            if impacto:
                aciertos += 1
                self.emitir("AL_IMPACTAR", lado)
                base = lado.ajustar("base", arma.dano_base * lado.factor_dano, arma.id, consumir=True)
                bruto = lado.ajustar("final", base, arma.id, consumir=True)
                neto = self.dano(lado, self.rival(lado), bruto, arma_origen=arma.id)
            reporte["balas"].append(dict(impacto=impacto, costo=costo, dano_bruto=bruto, dano_neto=neto))
            indice += 1
        reporte["municion_despues"] = lado.balas[arma.id]
        if not hechos:
            lado.ataque -= 1
            # Una ráfaga vacía no consume los efectos reservados para el próximo ataque.
            actuales = set(self.buffs.entradas)
            originales = {buff.efecto.id for buff in antes_ataque}
            nuevas = [buff for buff in self.buffs.entradas if buff not in antes and buff.efecto.id not in originales]
            self.buffs.entradas[:] = [
                antes_ataque.get(buff, buff) for buff in antes if buff in actuales or buff in antes_ataque
            ] + nuevas
            reporte.setdefault("motivo", "Ataque vacío")
            self.notas.append("Ataque vacío · 0 disparos")
        grupos_consumidos = set()
        for buff in list(self.buffs.entradas):
            if buff.portador != lado.nombre:
                continue
            if (buff.solo_ataque or buff.atributo is not None and buff.efecto.accion.duracion == "ataque"
                    or hechos and buff.efecto.accion.duracion == "siguiente_ataque"
                    and buff.efecto.ventana.ataque + 1 <= lado.ataque):
                grupo = buff.grupo if buff.grupo is not None else buff
                if hechos and grupo not in grupos_consumidos:
                    grupos_consumidos.add(grupo)
                    self.notas.append(f"Se consume {buff.efecto.nombre} · fin del ataque")
                if buff.efecto.accion.duracion == "siguiente_ataque":
                    self.buffs.retirar(buff)
                else:
                    self.buffs.consumir(buff)
        self.notas.append(f"{hechos} disparos de {total} · {aciertos} impactos")

    def aplicar(self, lado, estado, momento=None):
        a = estado.accion
        p = a.parametros
        destino = self.objetivo(lado, p)
        tipo = a.accion_id
        if tipo == "APLICAR_ESTADO":
            self.aplicar_estado(destino, estado, momento or a.disparador)
        elif tipo == "CAMBIAR_ARMA":
            if not self.solicitud.cambio_arma_automatico or estado.origen.tipo != "carta":
                self.cambiar_arma(destino, p)
        elif tipo == "ALTERAR_CARTA":
            self.alterar(lado, destino, estado)
        elif tipo == "AFECTAR_DISPAROS":
            valor = self.valor(lado, estado, "cantidad")
            if momento == "ANTES_DE_ATACAR" and p["seleccion"] == "actual" and destino is lado:
                self.modificar(lado, estado, "disparos", valor, solo_ataque=True)
            elif p["seleccion"] != "actual" or destino is not lado:
                self.modificar(destino, estado, "disparos", valor, portador=lado)
            else:
                antes = lado.disparos
                lado.disparos = cantidad(operar(antes, p["operacion"], valor))
                if p["costo_extra"] == "gratuito":
                    lado.gratis += max(0, lado.disparos - antes)
                lado.gratis = min(lado.gratis, lado.disparos)
        elif tipo == "AFECTAR_MUNICION":
            if p["arma"] == "activa" and not (lado.config.arma_id or lado.arma_mostrada):
                self.notas.append("No hay arma equipada para modificar la munición")
                return
            self.municion(lado, estado, self.valor(lado, estado))
        elif tipo == "AFECTAR_VIDA":
            actual = destino.vida
            nueva = operar(actual, p["operacion"], self.valor(lado, estado))
            if nueva >= actual:
                destino.vida = min(destino.config.vida_maxima, nueva)
                self.notas.append(f"{destino.nombre} recupera {destino.vida - actual:g} de vida")
            else:
                self.dano(lado, destino, actual - nueva, p["mitigacion"] == "aplicable")
        elif tipo in ("AFECTAR_DANO", "AFECTAR_ATRIBUTO"):
            self.modificar(destino, estado, p.get("tipo") or p["atributo"], self.valor(lado, estado),
                           portador=lado, solo_ataque=momento == "ANTES_DE_ATACAR" and a.duracion == "siguiente_turno")
        else:
            raise ValueError(f"Acción sin resolución: {tipo}")

    def alterar(self, lado, destino, estado):
        p = estado.accion.parametros
        op = p["operacion"]
        n = cantidad(self.valor(lado, estado, "cantidad"))
        if n > LIMITES["cartas"]:
            raise ValueError("Se superó el límite de cartas en ALTERAR_CARTA")
        if any(campo in p for campo in ("filtro", "filtro_arma", "filtro_accion")):
            raise ValueError("Los filtros de ALTERAR_CARTA no se admiten en la mano aislada")
        if op == "crear" and p["destino"] == "mano":
            destino.mano.extend(self.crear(p["carta_id"]) for _ in range(n))
            return
        if p["seleccion"] == "anterior" and p.get("origen", "historial") in ("historial", "descarte"):
            zona = destino.historial if p.get("origen") != "descarte" else destino.descarte
            carta = zona[-1] if zona else None
        elif p["seleccion"] == "actual" and p.get("origen", "resolucion") == "resolucion":
            carta = destino.seleccionada
        elif p["seleccion"] == "siguiente" and p.get("origen", "mano") == "mano":
            carta = next((c for c in destino.mano if c is not destino.seleccionada), None)
        else:
            raise ValueError("ALTERAR_CARTA requiere actual en resolución, anterior en historial o siguiente en mano")
        if carta is None:
            self.notas.append("No hay una carta de referencia")
            return
        if op == "repetir" and p.get("destino", "resolucion") == "resolucion":
            for _ in range(n):
                self.repetir(destino, carta)
        elif op == "copiar" and p["destino"] == "mano":
            for _ in range(n):
                copia = self.crear(carta.definicion.id)
                destino.mano.append(copia)
                if p["conservar_modificadores"]:
                    self.buffs.entradas.extend([
                        replace(buff, escucha=False, carta=copia.instancia)
                        for buff in self.buffs.de(destino.nombre)
                        if buff.atributo is not None and buff.carta == carta.instancia
                    ])
        elif op == "quitar" and p["seleccion"] == "siguiente" and n == 1:
            destino.mano.remove(carta)
        else:
            raise ValueError(f"ALTERAR_CARTA no admite esa combinación de operación y zona: {op}")

    def repetir(self, lado, carta):
        self.consumir("repeticiones")
        if carta is lado.seleccionada:
            raise ValueError("Repetición recursiva de la carta actual")
        if self.arma_para_carta(lado, carta) is None:
            self.notas.append(f"{carta.definicion.nombre} no tiene un arma válida para repetirla")
            return
        anterior, disparos, gratis = lado.seleccionada, lado.disparos, lado.gratis
        lado.seleccionada, lado.disparos, lado.gratis = carta, 0, 0
        self.notas.append(f"Se repite {carta.definicion.nombre}")
        if self.equipar_por_carta(lado, carta):
            self.emitir("AL_CAMBIAR_ARMA", lado)
        acciones = self.preparar(lado, carta)
        self.emitir("ANTES_DE_EJECUTAR_CARTA", lado)
        for i, estado in enumerate(acciones):
            if self.cumple(lado, estado):
                self.aplicar(lado, estado)
            if es_tiro(estado) and not any(map(es_tiro, acciones[i + 1:])):
                self.rafaga(lado)
        self.emitir("AL_EJECUTAR_CARTA", lado)
        lado.historial.append(carta)
        lado.seleccionada, lado.disparos, lado.gratis = anterior, disparos, gratis

    def preparar(self, lado, carta):
        """Separar los pasos de la jugada de los efectos que esperan un evento."""
        directas, pendientes = [], []
        for estado in self.estados_de(lado, carta.definicion):
            accion = estado.accion
            if es_accion_directa(accion):
                if accion.recurrente:
                    raise ValueError("Para acciones directas recurrentes usá una pasiva o un estado referenciado")
                if es_tiro(estado) and accion.condicion and any(map(es_tiro, directas)):
                    raise ValueError("No se admite un modificador condicional después de otro paso de disparos")
                directas.append(estado)
            else:
                pendientes.append(estado)
        if pendientes:
            self.buffs.programar(lado.nombre, pendientes)
        return directas

    def clasificar(self):
        self.curas = []
        self.defensas = []
        for lado in self.lados:
            pasos = []
            for estado in self.acciones[lado.nombre]:
                a = estado.accion
                p = a.parametros
                positivo = False
                if a.accion_id == "AFECTAR_VIDA" and self.cumple(lado, estado):
                    vida = self.objetivo(lado, p).vida
                    positivo = operar(vida, p["operacion"], self.valor(lado, estado)) > vida
                if positivo:
                    self.curas.append((lado, estado))
                elif (a.accion_id == "AFECTAR_DANO" and p["tipo"] == "recibido"
                      or a.accion_id == "AFECTAR_ATRIBUTO" and p["atributo"] in ("resistencia", "mitigacion")
                      or a.accion_id == "AFECTAR_DISPAROS" and p["objetivo"] == "rival"
                      or a.disparador == "AL_REVELAR_CARTAS" and not es_tiro(estado)):
                    self.defensas.append((lado, estado))
                else:
                    pasos.append(estado)
            self.acciones[lado.nombre] = pasos

    def consolidar(self, lados=None):
        afectados = []
        for lado in self.lados if lados is None else lados:
            if lado.pendiente > 0:
                lado.recibido = min(lado.vida, lado.pendiente)
                lado.vida -= lado.recibido
                lado.pendiente = 0
                if lado.recibido:
                    afectados.append(lado)
                    self.notas.append(f"{lado.nombre} recibe {lado.recibido:g} de daño")
        return afectados

    def consecuencias(self):
        # Las represalias pueden generar otra ronda simultánea. El presupuesto limita los ciclos.
        while afectados := self.consolidar():
            for lado in afectados:
                self.emitir("AL_RECIBIR_DAÑO", lado)

    def ejecutar_nodo(self, definicion=None):
        """Cada operación devuelve su salida; el grafo editado determina el destino."""
        definicion = definicion or self.grafo.nodo(self.nodo)
        nodo = definicion.operacion
        actor = self.actor
        if nodo in ("paso", "condicion", "accion", "evento"):
            p = definicion.parametros
            if nodo == "paso":
                return
            lado = self.jugador if p.actor == "jugador" else self.enemigo
            if nodo == "condicion":
                return cumple(p.condicion, self.variables(lado))
            if nodo == "evento":
                self.emitir(p.momento, None if p.actor == "ambos" else lado)
            else:
                origen = CartaResultado(id="nodo_" + definicion.id, nombre=definicion.etiqueta,
                                        categoria="utilidad", version=1, acciones=[p.accion])
                estado = self.estados_de(lado, origen)[0]
                if self.cumple(lado, estado):
                    self.aplicar(lado, estado)
                    if es_tiro(estado):
                        self.rafaga(lado)
            return
        if nodo == "iniciar_mano":
            self.emitir("AL_INICIAR_MANO")
            return "Con cartas" if any(l.mano for l in self.lados) else "Vacía"
        if nodo == "iniciar_turno":
            self.consumir("turnos")
            self.turno += 1
            self.turno_en_mano += 1
            for lado in self.lados:
                lado.anteriores = len(lado.mano)
                lado.recibido = lado.bloqueado = lado.disparos = lado.gratis = 0
                lado.impacto = False
            self.emitir("AL_INICIAR_TURNO")
        elif nodo == "revelar":
            # No se publica ninguna decisión hasta que ambas se hayan comprometido.
            jugadas = [self.elegir(lado) for lado in self.lados]
            self.hubo_jugada = any(jugadas)
            carta_enemiga = jugadas[1]
            if carta_enemiga is not None:
                categoria = tipo_basico(carta_enemiga)
                if categoria is None:
                    self.repeticiones_categoria_enemiga = 0
                elif categoria == self.ultima_categoria_enemiga:
                    self.repeticiones_categoria_enemiga += 1
                else:
                    self.repeticiones_categoria_enemiga = 1
                self.ultima_categoria_enemiga = categoria
            for lado, carta in zip(self.lados, jugadas):
                lado.seleccionada = carta
                if carta:
                    lado.jugada += 1
                self.notas.append(f"{lado.nombre} · {carta.definicion.nombre if carta else 'pasa'}")
            cambios = [lado for lado, carta in zip(self.lados, jugadas) if carta and self.equipar_por_carta(lado, carta)]
            for lado, carta in zip(self.lados, jugadas):
                if carta and (lado.config.arma_id or carta.definicion.grupo_arma):
                    lado.arma_mostrada = True
            for lado in cambios:
                self.emitir("AL_CAMBIAR_ARMA", lado)
        elif nodo == "definiciones":
            self.acciones = {}
            for lado in self.lados:
                carta = lado.seleccionada
                self.acciones[lado.nombre] = self.preparar(lado, carta) if carta else []
                if carta:
                    self.notas.append(f"{carta.definicion.nombre} v{carta.definicion.version}")
        elif nodo == "estados":
            for lado in self.lados:
                self.limpiar(lado, self.ventana(lado))
                self.notas.append(f"{lado.nombre} · {len(self.buffs.de(lado.nombre))} efectos")
        elif nodo == "contexto":
            self.notas.append(f"Mano {self.mano} · turno {self.turno}")
        elif nodo == "al_revelar":
            self.emitir("AL_REVELAR_CARTAS")
        elif nodo == "aplicables":
            self.clasificar()
            self.notas.append(f"{len(self.curas)} curaciones · {len(self.defensas)} defensas y modificadores")
        elif nodo == "hay_curaciones":
            return bool(self.curas)
        elif nodo in ("curar_jugador", "curar_enemigo"):
            self.actor = self.jugador if nodo == "curar_jugador" else self.enemigo
            for lado, estado in self.curas:
                if lado is self.actor:
                    self.aplicar(lado, estado)
        elif nodo == "eventos_curacion":
            self.actor = None
            self.notas.append(f"{len(self.curas)} curaciones procesadas")
        elif nodo == "defensas":
            for lado, estado in self.defensas:
                if self.cumple(lado, estado):
                    self.aplicar(lado, estado)
                    self.notas.append(f"{lado.nombre} · {estado.accion.accion_id}")
        elif nodo in ("jugador", "enemigo"):
            self.actor = self.jugador if nodo == "jugador" else self.enemigo
            self.cola = self.acciones[nodo]
        elif nodo == "seleccionada":
            return actor.seleccionada is not None
        elif nodo == "antes":
            self.emitir("ANTES_DE_EJECUTAR_CARTA", actor)
        elif nodo == "siguiente_accion":
            self.actual = self.cola.pop(0) if self.cola else None
            self.notas.append(self.actual.accion.accion_id if self.actual else "Sin pasos pendientes")
        elif nodo == "quedan":
            return self.actual is not None
        elif nodo == "condiciones":
            return self.cumple(actor, self.actual)
        elif nodo == "resolver":
            a = self.actual.accion
            if es_tiro(self.actual) and not any(map(es_tiro, self.cola)):
                return "Disparos"
            if a.accion_id == "ALTERAR_CARTA" and a.parametros["operacion"] == "repetir":
                return "Repetición de carta"
            return "Acción elemental"
        elif nodo in ("elemental", "disparos", "repetir"):
            self.notas.append(self.actual.accion.accion_id)
            self.aplicar(actor, self.actual)
            if nodo == "disparos":
                self.rafaga(actor)
        elif nodo == "eventos":
            self.notas.append(f"{len(self.pasos[-1]['eventos'])} eventos procesados")
        elif nodo == "ejecutar":
            self.emitir("AL_EJECUTAR_CARTA", actor)
        elif nodo == "registrar":
            actor.historial.append(actor.seleccionada)
            self.notas.append(actor.seleccionada.definicion.nombre)
        elif nodo == "es_jugador":
            if actor is self.jugador and self.jugador.vida > 0 and self.enemigo.pendiente >= self.enemigo.vida:
                self.consolidar((self.enemigo,))
                if actor.seleccionada:
                    actor.mano.remove(actor.seleccionada)
                    actor.descarte.append(actor.seleccionada)
                    actor.seleccionada = None
                self.resultado = "victoria"
                self.notas.append("Victoria del jugador 1: el rival cayó antes de ejecutar su carta")
                return "Victoria inmediata"
            return actor is self.jugador
        elif nodo == "consolidar":
            self.actor = None
            self.afectados = self.consolidar()
        elif nodo == "recibir_dano":
            for lado in self.afectados:
                self.emitir("AL_RECIBIR_DAÑO", lado)
        elif nodo == "consecuencias":
            self.consecuencias()
        elif nodo == "descartar":
            for lado in self.lados:
                if lado.seleccionada:
                    lado.mano.remove(lado.seleccionada)
                    lado.descarte.append(lado.seleccionada)
                    lado.seleccionada = None
        elif nodo == "agotar":
            for lado in self.lados:
                if lado.anteriores and not lado.mano:
                    self.notas.append(f"{lado.nombre} agotó su mano")
                    self.emitir("AL_AGOTAR_MANO", lado)
            self.consecuencias()
        elif nodo == "finalizar_turno":
            self.emitir("AL_FINALIZAR_TURNO")
            self.consecuencias()
        elif nodo == "limpiar":
            for lado in self.lados:
                if lado.restaurar:
                    lado.arma, lado.restaurar = lado.restaurar, None
                siguiente = self.ventana(lado).model_copy(update={"turno": self.turno + 1})
                self.limpiar(lado, siguiente, cierre=True)
        elif nodo in ("fin_combate", "fin_tras_mano"):
            return any(lado.vida <= 0 for lado in self.lados)
        elif nodo == "manos_vacias":
            if not any(lado.mano for lado in self.lados):
                return True
            if not self.solicitud.interactiva or any(self.cartas_validas(lado) for lado in self.lados):
                return False
            self.descartar_inutilizables()
            return True
        elif nodo == "siguiente_turno":
            return self.solicitud.interactiva or self.hubo_jugada or self.turno <= len(self.solicitud.decisiones)
        elif nodo == "finalizar_mano":
            self.emitir("AL_FINALIZAR_MANO")
            for lado in self.lados:
                if lado.diferido:
                    lado.pendiente = operar(lado.pendiente, "sumar", lado.diferido)
                    self.activar_items("AL_CAUSAR_DANO", self.rival(lado), dano=lado.diferido)
                    lado.diferido = 0
            self.consecuencias()
            siguiente = self.grafo.siguiente(self.nodo, None)
            # Los grafos guardados antes de agregar el nodo limpian en el propio cierre.
            if self.grafo.nodo(siguiente).operacion != "limpiar_mano":
                self.cerrar_buffs_de_mano()
        elif nodo == "limpiar_mano":
            self.cerrar_buffs_de_mano()
        elif nodo == "resultado":
            self.resultado = "victoria" if self.jugador.vida else "derrota" if self.enemigo.vida else "empate"
            self.notas.append(self.resultado)
        elif nodo in ("mano_finalizada", "sin_jugadas"):
            self.resultado = nodo
        else:
            raise RuntimeError(f"Nodo sin ejecución: {nodo}")

    def avanzar(self):
        nodo = self.grafo.nodo(self.nodo)
        self.consumir("pasos")
        self.notas, self.eventos = [], []
        self.rafagas, self.dano_infligido = [], {}
        try:
            rama = self.ejecutar_nodo(nodo)
        except (AttributeError, KeyError, IndexError) as error:
            raise ValueError(f"El nodo {nodo.etiqueta} ({nodo.id}) requiere un paso previo de preparación del combate") from error
        if isinstance(rama, bool):
            rama = "Sí" if rama else "No"
        if self.dano_proyectado is not None:
            self.dano_proyectado += self.dano_infligido.get("enemigo", 0)
            self.pasos[:] = [{"eventos": self.eventos}]
            self.nodo = self.grafo.siguiente(self.nodo, rama) if self.resultado is None else None
            return
        detalle_combate = {}
        if nodo.operacion == "revelar":
            detalle_combate["motivo_enemigo"] = self.motivo_enemigo
        if self.rafagas:
            detalle_combate["rafagas"] = self.rafagas
        if self.dano_infligido:
            detalle_combate["dano_infligido"] = self.dano_infligido
        self.pasos.append(dict(
            **detalle_combate, nodo=self.nodo, mano=self.mano, turno=self.turno, turno_en_mano=self.turno_en_mano, actor=self.actor.nombre if self.actor else None,
            detalle=" · ".join(self.notas) or nodo.etiqueta, rama=rama, eventos=self.eventos, estado=self.foto(),
        ))
        self.nodo = self.grafo.siguiente(self.nodo, rama) if self.resultado is None else None

    def preparar_siguiente_mano(self):
        """Después del premio, antes de sortear ofertas o planificar la mano rival."""
        if self.nodo is not None or self.resultado != "mano_finalizada":
            raise ValueError("La mano anterior debe finalizar antes de iniciar otra")
        self.mano += 1
        self.resultado = "esperando_mano"
        self.turno_en_mano = 0
        self.ultima_categoria_enemiga = None
        self.repeticiones_categoria_enemiga = 0
        for lado in self.lados:
            lado.pendiente = lado.recibido = lado.bloqueado = 0
            lado.disparos = lado.gratis = lado.anteriores = 0
            lado.impacto = False
            lado.historial.clear()
            lado.jugada = lado.ataque = 0
            lado.arma_previa = lado.restaurar = lado.seleccionada = None
            lado.arma_mostrada = False
            lado.config.arma_id = None
            # Referencia interna neutra, igual que al crear un combatiente sin arma.
            lado.arma = self.armas[sorted(self.armas)[0]]
            lado.balas = {arma.id: lado.capacidad(arma) for arma in self.armas.values()}

    def iniciar_mano(self, jugador: list[Instancia], enemigo: list[Instancia]):
        """El motor aislado no pasa por el reparto del simulador completo."""
        if self.pasos and self.resultado != "esperando_mano":
            self.preparar_siguiente_mano()
        self.nodo = self.grafo.inicio
        self.resultado = self.actor = None
        self.turno_en_mano = 0
        self.notas, self.eventos = [], []
        for atributo in ("hubo_jugada", "acciones", "curas", "defensas", "cola", "actual", "afectados"):
            vars(self).pop(atributo, None)
        for lado, cartas in zip(self.lados, (jugador, enemigo)):
            lado.mano = list(cartas)

    def cerrar_mano_bloqueada(self):
        """Descartar las cartas restantes y seguir el cierre configurado en el grafo."""
        if self.resultado != "esperando_jugadas" or any(self.cartas_validas(lado) for lado in self.lados):
            raise ValueError("Solo se puede cerrar una mano bloqueada durante la elección")
        cierres = [n.id for n in self.grafo.nodos if n.operacion == "finalizar_mano"]
        if len(cierres) > 1:
            cierres = list({
                self.grafo.siguiente(n.id, "Sí")
                for n in self.grafo.nodos if n.operacion == "manos_vacias"
            }.intersection(cierres))
        if len(cierres) != 1:
            raise ValueError("El grafo de turno requiere un cierre de mano identificable")
        self.descartar_inutilizables()
        self.nodo = cierres[0]
        self.resultado = None
        return self.ejecutar_hasta_pausa()

    def descartar_inutilizables(self):
        for lado in self.lados:
            if lado.mano:
                self.notas.append(f"{lado.nombre} descarta {len(lado.mano)} cartas sin jugada válida")
                lado.descarte.extend(lado.mano)
                lado.mano.clear()

    def ejecutar_hasta_pausa(self, jugada: JugadaMesa | None = None, *, por_turno: bool = False):
        """Avanzar hasta una elección, el siguiente turno o el final del grafo."""
        if jugada is not None:
            if self.resultado != "esperando_jugadas":
                raise ValueError("La mesa no está esperando una jugada")
            for lado in self.lados:
                if lado is self.jugador or not jugada.enemigo_automatico:
                    self.elegir_instancia(lado, getattr(jugada, lado.nombre), self.cartas_validas(lado))
            self.jugadas[self.turno] = jugada
            self.resultado = None

        while self.nodo:
            nodo = self.grafo.nodo(self.nodo)
            if self.solicitud.interactiva and nodo.operacion == "revelar":
                if self.turno_en_mano < 1:
                    raise ValueError("La mesa necesita iniciar el turno antes de revelar las cartas")
                if self.turno not in self.jugadas:
                    self.resultado = "esperando_jugadas"
                    break
            self.avanzar()
            if (por_turno and self.turno_en_mano and self.nodo
                    and self.grafo.nodo(self.nodo).operacion == "iniciar_turno"):
                return "turno_resuelto"
        return self.resultado

    def ejecutar(self):
        self.aplicar_atributos_items()
        self.revisar_reglas_items()
        inicial = self.foto()
        return self.resolver_mesa(inicial)

    def resolver_mesa(self, inicial, jugada=None):
        self.ejecutar_hasta_pausa(jugada)
        return dict(semilla=self.solicitud.semilla, resultado=self.resultado, turnos=self.turno, turno_en_mano=self.turno_en_mano,
                    inicial=inicial, pasos=self.pasos, final=self.foto(),
                    disponibles={lado.nombre: [c.instancia for c in self.cartas_validas(lado)]
                                 for lado in self.lados} if self.resultado == "esperando_jugadas" else {})


def es_tiro(estado):
    return es_accion_de_tiro(estado.accion)


def es_accion_de_tiro(accion):
    return (accion.accion_id == "AFECTAR_DISPAROS" and accion.parametros["objetivo"] == "propio"
            and accion.parametros["seleccion"] == "actual")


def es_accion_directa(accion):
    return accion.disparador in DIRECTOS and accion.duracion not in VENTANAS_SIGUIENTES


def simular_mano(solicitud: Simulacion, cartas: dict[str, CartaResultado], armas: dict[str, ArmaResultado],
                 efectos: dict[str, EfectoResultado], *, items=None, personalidad=None) -> dict:
    return Motor(solicitud, cartas, armas, efectos, items=items, personalidad=personalidad).ejecutar()
