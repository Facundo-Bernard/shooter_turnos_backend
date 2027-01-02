from typing import Any, Optional

from fastapi import APIRouter, Depends, Request, Response

from app.core.dependencies import clear_auth_cookie, get_optional_user, set_auth_cookie
from app.core.rate_limit import rate_limit
from app.features.auth.schemas import LoginSistemasRequest, VerificarTokenRequest
from app.features.auth.service import login_sistemas, verificar_token
from app.features.auth.user_sync import format_user_response

router = APIRouter(tags=["Autenticación"])


@router.post(
    "/api/auth/login-sistemas",
    dependencies=[Depends(rate_limit(max_requests=5, window_seconds=60))],
    summary="Iniciar sesión como Operador de Sistemas (Con Rate Limiting y Cookie HttpOnly)"
)
async def endpoint_login_sistemas(
    req: LoginSistemasRequest,
    request: Request,
    response: Response
):
    result = await login_sistemas(req)
    if result.get("token"):
        set_auth_cookie(response, request, result["token"])
    return result


@router.post(
    "/api/auth/logout",
    summary="Cerrar sesión y limpiar cookies protegidas de sesión"
)
async def endpoint_logout(response: Response):
    clear_auth_cookie(response)
    return {"success": True, "message": "Sesión cerrada exitosamente."}


@router.get(
    "/api/auth/session",
    summary="Consultar estado de sesión actual desde cookie protegida o Bearer token (devuelve authenticated=false si no hay sesión)"
)
async def endpoint_check_session(
    current_user: Optional[dict[str, Any]] = Depends(get_optional_user),
):
    return {
        "success": True,
        "authenticated": current_user is not None,
        "user": format_user_response(current_user) if current_user else None,
    }


@router.post("/api/auth/verificar-token", summary="Verificar validez de token JWT y estado activo")
async def endpoint_verificar_token(
    req: VerificarTokenRequest,
    request: Request,
    response: Response,
):
    result = await verificar_token(req)
    if result.get("token"):
        set_auth_cookie(response, request, result["token"])
    return result
