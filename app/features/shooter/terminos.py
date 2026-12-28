"""Coincidencias del glosario compartido con el editor de cartas."""

import json
import re
from pathlib import Path

_GLOSARIO = json.loads(Path(__file__).with_name("glosario.json").read_text(encoding="utf-8"))
_VISIBLES = {clave for clave, termino in _GLOSARIO.items() if termino["mostrar"]}
# El orden de las alternativas da prioridad a las frases completas, como en glosario.js.
_CLAVES = tuple(_GLOSARIO)
_PATRONES = "|".join(f"({termino['patron']})" for termino in _GLOSARIO.values())
_COINCIDENCIA = re.compile(rf"(?<!\w)(?:{_PATRONES})(?!\w)", re.IGNORECASE)
_CODIGO = re.compile(r"\[\[([a-z][a-z0-9-]*)(?:\|[^\[\]\r\n]+)?\]\]")


def contar_terminos(descripcion: str) -> int:
    """Cuenta cada aparición coloreada por defecto, sin preferencias locales del editor."""
    total = 0
    for indice, parte in enumerate(re.split(r"(\[\[.*?\]\])", descripcion.replace("\\n", "\n"), flags=re.S)):
        if indice % 2:
            codigo = _CODIGO.fullmatch(parte)
            if codigo and codigo[1] in _VISIBLES:
                total += 1
        else:
            total += sum(_CLAVES[m.lastindex - 1] in _VISIBLES for m in _COINCIDENCIA.finditer(parte))
    return total
