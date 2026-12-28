"""Acciones exclusivas del equipamiento."""


def intercambiar(motor, lado, item):
    grupos = [[arma for arma in motor.armas.values() if motor.mismo_tipo_arma(arma, tipo)]
              for tipo in ("rifle", "escopeta")]
    if any(len(grupo) != 1 for grupo in grupos):
        motor.notas.append("El intercambio requiere un rifle y una escopeta identificables")
        return
    rifle, escopeta = (grupo[0] for grupo in grupos)
    lado.cargadores.update({rifle.id: escopeta.balas_base, escopeta.id: rifle.balas_base})


def espacios(motor, lado, item, *, cantidad):
    lado.espacios += cantidad


def expandir(motor, lado, item, *, cantidad):
    lado.expansion += cantidad


def carta_extra(motor, lado, item, *, cantidad):
    lado.tamano_mano = min(10, lado.tamano_mano + cantidad)


def potencia(motor, lado, item, *, dano, vida):
    lado.factor_dano *= 1 + dano / 100
    rival = motor.rival(lado)
    rival.config.vida_maxima *= 1 + vida / 100
    rival.vida *= 1 + vida / 100


def curar(motor, lado, item, actor, *, dano, porcentaje):
    if actor is not lado or lado.vida <= 0:
        return False
    recuperacion = min(lado.config.vida_maxima - lado.vida, dano * porcentaje / 100)
    if recuperacion <= 0:
        return False
    lado.vida += recuperacion
    motor.notas.append(f"Recupera {recuperacion:g} de vida")
    return True


def disparo_extra(motor, lado, item, actor, *, reporte, cantidad):
    if actor is not lado:
        return False
    reporte["ajustes_disparos"].append(dict(nombre=item.nombre, operacion="sumar", valor=cantidad,
                                             antes=lado.disparos, despues=lado.disparos + cantidad))
    lado.disparos += cantidad
    lado.gratis += cantidad
    return True


def diferir(motor, lado, item, actor):
    motor.diferir_disparos = True
    return True


def preferencia(arma):
    def aplicar(motor, lado, item, actor, *, oferta, porcentaje):
        if actor is not lado:
            return False
        pesos = oferta.setdefault("pesos", {})
        pesos[arma] = pesos.get(arma, 100) + porcentaje
        return True
    return aplicar


def garantia(tipo):
    def aplicar(motor, lado, item, actor, *, oferta, cantidad, minimo):
        if actor is not lado:
            return False
        oferta.setdefault(tipo, []).append((cantidad, minimo))
        return True
    return aplicar


def numero(etiqueta, valor, maximo):
    return dict(etiqueta=etiqueta, valor=valor, minimo=1, maximo=maximo)


def accion(etiqueta, descripcion, ejecutar, momento=None, **parametros):
    datos = dict(etiqueta=etiqueta, descripcion=descripcion, ejecutar=ejecutar,
                 parametros=parametros)
    if momento:
        datos["momento"] = momento
    return datos


ATRIBUTOS_EFECTIVOS = {
    "ESPACIOS_EXTRA": accion("Mochila", "Aumenta los espacios para llevar ítems.", espacios,
        cantidad=numero("Espacios adicionales", 2, 16)),
    "EXPANDIR_CARGADORES": accion("Cargador ampliado", "Amplía todos los cargadores durante todo el combate.",
        expandir, cantidad=numero("Balas adicionales", 4, 1000)),
    "INTERCAMBIAR_CARGADORES": accion("Intercambio de cargadores",
        "El rifle y la escopeta intercambian sus capacidades base.", intercambiar),
    "CARTA_EXTRA": accion("Carta extra", "Permite elegir más cartas en cada reparto.", carta_extra,
        cantidad=numero("Cartas adicionales", 1, 5)),
    "POTENCIA_RIESGOSA": accion("Potencia arriesgada",
        "Aumenta el daño base de tus armas y la vida actual y máxima del rival.", potencia,
        dano=numero("Daño adicional (%)", 50, 1000), vida=numero("Vida adicional (%)", 50, 1000)),
}
REGLAS_POR_EVENTO = {
    "CURAR_POR_DANO": accion("Robo de vida", "Recuperás vida en proporción al daño causado al rival.",
        curar, "AL_CAUSAR_DANO", porcentaje=numero("Curación (%)", 50, 100)),
    "DANO_DIFERIDO": accion("Daño diferido", "Ambos reciben el daño de las armas del rival al cerrar la mano.",
        diferir, "AL_INICIAR_COMBATE"),
    "DISPARO_GRATIS": accion("Disparo adicional", "Suma disparos gratuitos a cada ráfaga.",
        disparo_extra, "AL_PREPARAR_RAFAGA", cantidad=numero("Disparos gratuitos", 1, 100)),
    "OFERTA_RARA": accion("Rareza alta", "Reserva cartas de rareza alta si quedan disponibles.",
        garantia("raras"), "AL_PREPARAR_OFERTA",
        cantidad=numero("Cartas garantizadas", 2, 10), minimo=numero("Estrellas mínimas", 3, 4)),
    "OFERTA_COLOR": accion("A todo color", "Reserva cartas con términos a color en su descripción.",
        garantia("color"), "AL_PREPARAR_OFERTA",
        cantidad=numero("Cartas garantizadas", 3, 10), minimo=numero("Términos mínimos", 3, 100)),
    **{f"PREFERIR_{arma.upper()}": accion(f"Afinidad con {arma}",
        f"Aumenta el peso de las cartas de {arma} en el reparto.", preferencia(arma),
        "AL_PREPARAR_OFERTA", porcentaje=numero("Peso adicional (%)", 30, 1000))
       for arma in ("escopeta", "pistola", "rifle")},
}


def acciones_disponibles():
    """Expone metadatos del registro sin serializar funciones."""
    def listar(registro):
        return [
            {"id": id, **{clave: valor for clave, valor in definicion.items() if clave != "ejecutar"}}
            for id, definicion in registro.items()
        ]

    return {
        "atributos_efectivos": listar(ATRIBUTOS_EFECTIVOS),
        "reglas_por_evento": listar(REGLAS_POR_EVENTO),
    }


def ids_acciones():
    return ATRIBUTOS_EFECTIVOS.keys() | REGLAS_POR_EVENTO.keys()
