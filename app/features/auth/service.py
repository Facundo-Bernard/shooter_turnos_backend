"""Casos de uso de autenticación delegados al microservicio central."""

from typing import Any, Dict, Optional

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.features.auth.central_client import post_to_auth_service
from app.features.auth.schemas import LoginSistemasRequest, VerificarTokenRequest
from app.features.auth.user_sync import _normalize_role, format_user_response, sync_local_user_from_auth_service


async def _post_auth(
    endpoint: str,
    payload: Dict[str, Any],
    *,
    default_error: str,
    fixed_error_status: Optional[int] = None,
) -> Dict[str, Any]:
    return await post_to_auth_service(
        endpoint,
        payload,
        default_error=default_error,
        client_cls=httpx.AsyncClient,
        fixed_error_status=fixed_error_status,
        base_url=settings.AUTH_SERVICE_URL,
    )


async def _finalize_auth_response(
    data: Dict[str, Any],
    default_message: str,
    *,
    token_fallback: Optional[str] = None,
    **extra: Any,
) -> Dict[str, Any]:
    remote_user = data.get("user") if isinstance(data.get("user"), dict) else {}
    local_user = await sync_local_user_from_auth_service(remote_user)
    token = data.get("token") if token_fallback is None else (data.get("token") or token_fallback)
    return {
        "success": True,
        "message": default_message,
        "token": token,
        "user": format_user_response(local_user),
        **extra,
    }


async def login_sistemas(req: LoginSistemasRequest) -> Dict[str, Any]:
    """Autentica al operador de sistemas delegando en el microservicio central."""
    data = await _post_auth(
        "/auth/login",
        {"email": req.email.lower().strip(), "password": req.password, "servicio": settings.SERVICE_KEY},
        default_error="Credenciales incorrectas",
    )
    remote_user = data.get("user") if isinstance(data.get("user"), dict) else {}
    if _normalize_role(remote_user) != 2:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acceso denegado: Se requieren permisos de Operador de Sistemas",
        )
    return await _finalize_auth_response(data, "Inicio de sesión exitoso")


async def verificar_token(req: VerificarTokenRequest) -> Dict[str, Any]:
    """Verifica la validez de un token JWT contra el microservicio central."""
    data = await _post_auth(
        "/auth/validar-acceso",
        {"token": req.token, "servicio": settings.SERVICE_KEY},
        default_error="Token inválido o expirado",
        fixed_error_status=status.HTTP_401_UNAUTHORIZED,
    )
    if not data.get("allowed"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=data.get("message") or "Token inválido o no autorizado para el servicio.",
        )
    return await _finalize_auth_response(
        data, "Token verificado con éxito", token_fallback=req.token, valid=True
    )
