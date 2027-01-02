"""Límite de intentos por IP para el ingreso de operadores."""

import asyncio
import time
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException, Request, status

from app.core.security import decode_access_token

class RateLimiter:
    """Ventana deslizante con reloj inyectable para pruebas deterministas."""

    def __init__(self) -> None:
        self._hits: Dict[str, List[float]] = {}
        self._lock = asyncio.Lock()

    async def allow(self, key: str, limit: int, window: int, now: Optional[float] = None) -> Tuple[bool, int]:
        """Devuelve (permitido, segundos_para_reintentar)."""
        momento = time.monotonic() if now is None else now
        async with self._lock:
            inicio = momento - window
            hits = [t for t in self._hits.get(key, []) if t > inicio]
            if len(hits) >= limit:
                retry = max(1, int(hits[0] + window - momento) + 1)
                self._hits[key] = hits
                return False, retry
            hits.append(momento)
            self._hits[key] = hits
            if len(self._hits) > 10_000:
                self._purgar(inicio)
            return True, 0

    def reset(self) -> None:
        self._hits.clear()

    def _purgar(self, inicio: float) -> None:
        vacios = [k for k, v in self._hits.items() if not v or v[-1] <= inicio]
        for k in vacios:
            self._hits.pop(k, None)


rate_limiter = RateLimiter()


def _ip_cliente(request: Request) -> str:
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else "desconocido"


def _es_admin(request: Request) -> bool:
    auth_header = request.headers.get("Authorization")
    token = None
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1]
    elif request.cookies.get("access_token"):
        token = request.cookies.get("access_token")

    if not token:
        return False
    payload = decode_access_token(token)
    if not payload:
        return False
    return payload.get("tipoUsuario") == 2 or payload.get("rol") == 2


def rate_limit(max_requests: int = 5, window_seconds: int = 60):
    """Dependencia de FastAPI para limitar por IP y endpoint (login anti-fuerza bruta)."""

    async def dependency(request: Request):
        if _es_admin(request):
            return
        clave = f"{request.url.path}:{_ip_cliente(request)}"
        permitido, reintento = await rate_limiter.allow(clave, max_requests, window_seconds)
        if not permitido:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Demasiados intentos. Por favor espera {reintento} segundos "
                    "antes de reintentar."
                ),
                headers={"Retry-After": str(reintento)},
            )

    return dependency
