"""Nivel efectivo del jugador, incluidos los periodos cobrados por Mercado Pago."""

from datetime import datetime, timezone
from typing import Any, Literal


def nivel_suscripcion(user: dict[str, Any]) -> Literal["basica", "premium"]:
    if str(user.get("suscripcion", "basica")).lower() == "premium":
        return "premium"
    hasta = (user.get("mercado_pago") or {}).get("pagado_hasta")
    if isinstance(hasta, datetime):
        if hasta.tzinfo is None:
            hasta = hasta.replace(tzinfo=timezone.utc)
        if hasta > datetime.now(timezone.utc):
            return "premium"
    return "basica"
