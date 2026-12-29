"""Contenido del ejemplo aislado. Nunca se persiste en las colecciones de autoría."""

from .armas import ArmaResultado
from .schemas import CartaResultado


def ejemplo():
    def carta(id, nombre, categoria, accion_id, **parametros):
        valor = "cantidad" if accion_id == "AFECTAR_DISPAROS" else "valor"
        parametros[valor] = {"tipo": "fijo", "valor": parametros[valor]}
        return CartaResultado(
            id=id, nombre=nombre, categoria=categoria, version=1,
            grupo_arma="rifle" if accion_id == "AFECTAR_DISPAROS" else None,
            descripcion={"tiro":"Dispara una bala con el daño del arma.",
                         "rafaga":"Dispara hasta tres balas, según la munición disponible.",
                         "cura":"Recupera 18 puntos de vida, sin superar la vida máxima.",
                         "defensa":"Reduce a la mitad el daño recibido durante este turno."}[id],
            acciones=[dict(accion_id=accion_id, parametros=parametros,
                           disparador="AL_EJECUTAR_CARTA", duracion="instantanea")],
        )

    arma = ArmaResultado(id="rifle", nombre="Rifle", dano_base=12, balas_base=5, version=1)
    cartas = [
        carta("tiro", "Disparo", "ofensiva", "AFECTAR_DISPAROS", objetivo="propio",
              seleccion="actual", operacion="fijar", cantidad=1, costo_extra="normal"),
        carta("rafaga", "Ráfaga", "ofensiva", "AFECTAR_DISPAROS", objetivo="propio",
              seleccion="actual", operacion="fijar", cantidad=3, costo_extra="normal"),
        carta("cura", "Primeros auxilios", "utilidad", "AFECTAR_VIDA", objetivo="propio",
              operacion="sumar", valor=18, mitigacion="ignorada"),
        carta("defensa", "Cubrirse", "defensiva", "AFECTAR_DANO", objetivo="propio",
              seleccion="actual", tipo="recibido", operacion="multiplicar", valor=0.5),
    ]
    return {
        "configuracion": {
            "ejemplo": True, "semilla": 42,
            "jugador": {"cartas": ["cura", "rafaga", "tiro"], "vida": 70},
            "enemigo": {"cartas": ["tiro", "defensa"], "vida": 80},
        },
        "cartas": cartas, "armas": [arma], "pasivas": [],
    }
