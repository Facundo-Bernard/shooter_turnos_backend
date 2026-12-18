"""Catálogo de planes de suscripción y su administración."""

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Request

from app.core.dependencies import get_current_admin, get_current_user
from app.core.rate_limit import rate_limit

from .mercado_pago import (
    TEMAS,
    checkout_disponible,
    iniciar_checkout,
    sincronizar_notificacion,
    validar_notificacion,
)
from .schemas import (
    CatalogoPlanes,
    CheckoutRequest,
    ConfigSuscripcion,
    ConfigSuscripcionUpdate,
    PlanCreateRequest,
    PlanSuscripcion,
    PlanUpdateRequest,
)
from .service import (
    actualizar_config,
    actualizar_plan,
    crear_plan,
    eliminar_plan,
    listar_planes,
    obtener_config,
)

router = APIRouter(tags=["Suscripciones"])
admin_router = APIRouter(tags=["Suscripciones - Administración"])


@router.get(
    "/api/subscription/plans",
    response_model=CatalogoPlanes,
    summary="Listar los planes visibles y si el cobro anual está disponible",
)
async def endpoint_planes_visibles(
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    config = await obtener_config()
    planes = await listar_planes(solo_visibles=True)
    return CatalogoPlanes(
        anual_habilitado=config.anual_habilitado,
        planes=planes,
        checkout_disponible=checkout_disponible(),
    )


@router.post(
    "/api/subscription/checkout",
    dependencies=[Depends(rate_limit(max_requests=10))],
    summary="Iniciar o retomar el checkout de Mercado Pago",
)
async def endpoint_checkout(
    req: CheckoutRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    return {"checkout_url": await iniciar_checkout(current_user, req)}


@router.post("/api/subscription/mercado-pago/webhook", include_in_schema=False)
async def endpoint_mercado_pago(request: Request):
    identificador = validar_notificacion(request)
    try:
        evento = await request.json()
    except ValueError as exc:
        raise HTTPException(400, "Notificación de Mercado Pago inválida.") from exc
    if not isinstance(evento, dict) or not isinstance(evento.get("type"), str):
        raise HTTPException(400, "Notificación de Mercado Pago inválida.")
    tema = evento["type"]
    if tema in TEMAS:
        datos = evento.get("data")
        if not isinstance(datos, dict) or str(datos.get("id", "")).lower() != identificador.lower():
            raise HTTPException(400, "El identificador de la notificación no coincide.")
        await sincronizar_notificacion(tema, identificador)
    return {"received": True}


@admin_router.get(
    "/api/admin/subscription/plans",
    response_model=list[PlanSuscripcion],
    summary="Listar todos los planes de suscripción, incluidos los ocultos (Solo Admin)",
)
async def endpoint_admin_planes(
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await listar_planes(solo_visibles=False)


@admin_router.get(
    "/api/admin/subscription/settings",
    response_model=ConfigSuscripcion,
    summary="Leer la configuración global de suscripciones (Solo Admin)",
)
async def endpoint_admin_config(
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await obtener_config()


@admin_router.put(
    "/api/admin/subscription/settings",
    response_model=ConfigSuscripcion,
    summary="Activar o desactivar las membresías anuales (Solo Admin)",
)
async def endpoint_admin_actualizar_config(
    req: ConfigSuscripcionUpdate,
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await actualizar_config(req)


@admin_router.post(
    "/api/admin/subscription/plans",
    response_model=PlanSuscripcion,
    summary="Crear un plan de suscripción (Solo Admin)",
)
async def endpoint_admin_crear_plan(
    req: PlanCreateRequest,
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await crear_plan(req)


@admin_router.put(
    "/api/admin/subscription/plans/{codigo}",
    response_model=PlanSuscripcion,
    summary="Editar un plan, incluidos los flags de visibilidad y compra (Solo Admin)",
)
async def endpoint_admin_actualizar_plan(
    codigo: str,
    req: PlanUpdateRequest,
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await actualizar_plan(codigo, req)


@admin_router.delete(
    "/api/admin/subscription/plans/{codigo}",
    summary="Eliminar un plan de suscripción (Solo Admin)",
)
async def endpoint_admin_eliminar_plan(
    codigo: str,
    admin: Dict[str, Any] = Depends(get_current_admin),
):
    return await eliminar_plan(codigo)
