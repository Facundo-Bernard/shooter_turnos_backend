"""Checkout recurrente y sincronización de cobros de Mercado Pago."""

import hashlib
import hmac
import logging
import re
from calendar import monthrange
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from math import isfinite
from typing import Any
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
from fastapi import HTTPException, Request

from app.core.config import settings
from app.core.database import get_database

from .access import nivel_suscripcion
from .schemas import CheckoutRequest
from .service import obtener_config, obtener_plan_visible

logger = logging.getLogger(__name__)
API_URL = "https://api.mercadopago.com"
ID_RECURSO = re.compile(r"[a-zA-Z0-9]{1,80}")
REFERENCIA = "mercado_pago.referencia"
PREAPPROVAL_ID = "mercado_pago.preapproval_id"
ESTADO = "mercado_pago.estado"
ESTADOS = {"pending", "authorized", "paused", "cancelled"}
TEMAS = {"subscription_preapproval", "subscription_authorized_payment", "payment"}


def checkout_disponible() -> bool:
    try:
        url = urlsplit(settings.MERCADO_PAGO_BACK_URL)
    except ValueError:
        return False
    return bool(
        settings.MERCADO_PAGO_ACCESS_TOKEN
        and settings.MERCADO_PAGO_WEBHOOK_SECRET
        and url.scheme == "https"
        and url.hostname
        and url.username is None
    )


async def _solicitar(
    metodo: str, ruta: str, *, datos: dict | None = None, params: dict | None = None
) -> dict:
    if not settings.MERCADO_PAGO_ACCESS_TOKEN:
        raise HTTPException(503, "Mercado Pago no está configurado.")
    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=False) as client:
            response = await client.request(
                metodo,
                API_URL + ruta,
                headers={"Authorization": f"Bearer {settings.MERCADO_PAGO_ACCESS_TOKEN}"},
                json=datos,
                params=params,
            )
        response.raise_for_status()
        result = response.json()
        if not isinstance(result, dict):
            raise ValueError("Respuesta de Mercado Pago inválida")
        return result
    except httpx.HTTPStatusError as exc:
        codigo = exc.response.status_code
        logger.warning("Mercado Pago rechazó %s %s con HTTP %s", metodo, ruta, codigo)
        if metodo == "POST" and codigo in {400, 401, 403, 422, 429}:
            # La API rechazó la creación. Es seguro liberar la reserva.
            raise HTTPException(422, "Mercado Pago no pudo crear la suscripción.") from exc
        raise HTTPException(502, "No pudimos confirmar la respuesta de Mercado Pago.") from exc
    except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
        logger.warning("Mercado Pago: no se pudo conectar para %s %s", metodo, ruta)
        raise HTTPException(503, "No pudimos conectarnos a Mercado Pago. Volvé a intentarlo.") from exc
    except (httpx.RequestError, ValueError) as exc:
        logger.warning("Mercado Pago: error de comunicación en %s %s", metodo, ruta)
        raise HTTPException(502, "No pudimos confirmar la respuesta de Mercado Pago.") from exc


def _fecha(valor: str) -> datetime:
    try:
        fecha = datetime.fromisoformat(valor)
        if fecha.tzinfo is None:
            raise ValueError("Se requiere una zona horaria")
        return fecha
    except (TypeError, ValueError) as exc:
        raise HTTPException(502, "Mercado Pago devolvió una fecha inválida.") from exc


def _fin_periodo(inicio: datetime, meses: int) -> datetime:
    anio, mes = divmod(inicio.month - 1 + meses, 12)
    anio += inicio.year
    mes += 1
    dia = min(inicio.day, monthrange(anio, mes)[1])
    return inicio.replace(year=anio, month=mes, day=dia).astimezone(timezone.utc)


def _id(valor: Any) -> str:
    resultado = str(valor or "")
    if not ID_RECURSO.fullmatch(resultado):
        raise HTTPException(502, "Mercado Pago devolvió un identificador inválido.")
    return resultado


def _enlace_checkout(suscripcion: dict) -> str:
    enlace = suscripcion.get("init_point")
    try:
        url = urlsplit(enlace if isinstance(enlace, str) else "")
    except ValueError as exc:
        raise HTTPException(502, "Mercado Pago devolvió un enlace de pago inválido.") from exc
    if (
        url.scheme != "https"
        or url.hostname not in {
            "www.mercadopago.com.ar",
            "www.mercadopago.com",
            "sandbox.mercadopago.com.ar",
            "sandbox.mercadopago.com",
        }
        or url.username is not None
    ):
        raise HTTPException(502, "Mercado Pago devolvió un enlace de pago inválido.")
    return enlace


async def _sincronizar_suscripcion(suscripcion: dict) -> None:
    referencia = suscripcion.get("external_reference")
    estado = suscripcion.get("status")
    if not isinstance(referencia, str) or estado not in ESTADOS:
        return
    identificador = _id(suscripcion.get("id"))
    version = _fecha(suscripcion.get("last_modified"))
    await get_database()["usuarios"].update_one(
        {
            REFERENCIA: referencia,
            "$and": [
                {"$or": [{PREAPPROVAL_ID: identificador}, {PREAPPROVAL_ID: {"$exists": False}}]},
                {"$or": [
                    {"mercado_pago.version": {"$lte": version}},
                    {"mercado_pago.version": {"$exists": False}},
                ]},
            ],
        },
        {"$set": {PREAPPROVAL_ID: identificador, ESTADO: estado, "mercado_pago.version": version}},
    )


async def _reanudar_checkout(user: dict, checkout: dict) -> str | None:
    identificador = checkout.get("preapproval_id")
    if identificador:
        suscripcion = await _solicitar("GET", f"/preapproval/{_id(identificador)}")
    else:
        # Una respuesta perdida puede haber creado la suscripción. Buscar su referencia antes de cobrar.
        creado = checkout["creado_en"]
        if creado.tzinfo is None:
            creado = creado.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - creado < timedelta(seconds=15):
            raise HTTPException(409, "Tu solicitud de suscripción está en curso. Intentá en unos segundos.")
        respuesta = await _solicitar(
            "GET", "/preapproval/search", params={"payer_email": user["email"], "limit": 50}
        )
        suscripcion = next(
            (item for item in respuesta.get("results", [])
             if item.get("external_reference") == checkout["referencia"]),
            None,
        )
        if suscripcion is None:
            raise HTTPException(409, "La solicitud anterior sigue sin confirmación. Contactá a soporte.")
        suscripcion = await _solicitar("GET", f"/preapproval/{_id(suscripcion.get('id'))}")
    if suscripcion.get("external_reference") != checkout["referencia"]:
        raise HTTPException(502, "Mercado Pago devolvió una suscripción que no coincide.")
    await _sincronizar_suscripcion(suscripcion)
    if suscripcion["status"] == "cancelled":
        return None
    if suscripcion["status"] != "pending":
        raise HTTPException(409, "Ya tenés una suscripción de Mercado Pago vinculada a tu cuenta.")
    return _enlace_checkout(suscripcion)


async def iniciar_checkout(user: dict, req: CheckoutRequest) -> str:
    if not checkout_disponible():
        raise HTTPException(503, "El pago con Mercado Pago todavía no está disponible.")
    if not user.get("email"):
        raise HTTPException(422, "Tu cuenta necesita un correo para iniciar la suscripción.")

    plan = await obtener_plan_visible(req.codigo)
    config = await obtener_config()
    anual = req.periodo == "anual"
    precio = plan.precio_anual if anual else plan.precio
    if (
        not plan.habilitado
        or (anual and not config.anual_habilitado)
        or precio.monto is None
        or not isfinite(precio.monto)
        or precio.monto <= 0
        or precio.moneda != "ARS"
    ):
        raise HTTPException(422, "El plan seleccionado no está disponible para ese período.")
    if nivel_suscripcion(user) == "premium":
        raise HTTPException(409, "Tu cuenta ya tiene acceso Premium.")

    anterior = user.get("mercado_pago")
    if anterior and anterior.get("estado") != "cancelled":
        enlace = await _reanudar_checkout(user, anterior)
        if enlace:
            if (
                anterior["codigo"] != req.codigo
                or anterior["periodo"] != req.periodo
                or anterior["monto"] != precio.monto
            ):
                raise HTTPException(409, "Ya hay un checkout pendiente para otro plan o precio.")
            return enlace

    usuarios = get_database()["usuarios"]
    now = datetime.now(timezone.utc)
    referencia = uuid4().hex
    reserva = {
        "referencia": referencia,
        "estado": "creando",
        "codigo": req.codigo,
        "periodo": req.periodo,
        "monto": precio.monto,
        "moneda": precio.moneda,
        "meses": 12 if anual else 1,
        "creado_en": now,
    }
    filtro = {"id": user["id"], "suscripcion": {"$ne": "premium"}, "$or": [
        {"mercado_pago": {"$exists": False}},
        {ESTADO: "cancelled", "mercado_pago.pagado_hasta": {"$exists": False}},
        {ESTADO: "cancelled", "mercado_pago.pagado_hasta": {"$lte": now}},
    ]}
    if not (await usuarios.update_one(filtro, {"$set": {"mercado_pago": reserva}})).matched_count:
        raise HTTPException(409, "Ya existe una solicitud de suscripción para tu cuenta.")
    try:
        suscripcion = await _solicitar(
            "POST",
            "/preapproval",
            datos={
                "reason": plan.nombre,
                "external_reference": referencia,
                "payer_email": user["email"],
                "back_url": settings.MERCADO_PAGO_BACK_URL,
                "status": "pending",
                "auto_recurring": {
                    "frequency": reserva["meses"],
                    "frequency_type": "months",
                    "transaction_amount": precio.monto,
                    "currency_id": precio.moneda,
                },
            },
        )
    except HTTPException as exc:
        if exc.status_code in {422, 503}:
            await usuarios.update_one(
                {REFERENCIA: referencia, ESTADO: "creando"}, {"$unset": {"mercado_pago": ""}}
            )
        raise
    if suscripcion.get("external_reference") != referencia or suscripcion.get("status") != "pending":
        raise HTTPException(502, "Mercado Pago devolvió una suscripción que no coincide.")
    await _sincronizar_suscripcion(suscripcion)
    return _enlace_checkout(suscripcion)


def validar_notificacion(request: Request) -> str:
    secreto = settings.MERCADO_PAGO_WEBHOOK_SECRET
    if not secreto:
        raise HTTPException(503, "Webhook de Mercado Pago sin configurar.")
    identificador = request.query_params.get("data.id", "")
    request_id = request.headers.get("x-request-id", "")
    firma = dict(
        parte.strip().split("=", 1)
        for parte in request.headers.get("x-signature", "").split(",")
        if "=" in parte
    )
    ts = firma.get("ts", "")
    v1 = firma.get("v1", "")
    if not (
        ID_RECURSO.fullmatch(identificador) and request_id and ts.isascii() and ts.isdigit()
        and re.fullmatch(r"[0-9a-f]{64}", v1)
    ):
        raise HTTPException(401, "Firma de Mercado Pago inválida.")
    mensaje = f"id:{identificador.lower()};request-id:{request_id};ts:{ts};"
    esperada = hmac.new(secreto.encode(), mensaje.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(esperada, v1):
        raise HTTPException(401, "Firma de Mercado Pago inválida.")
    return identificador


async def _sincronizar_cobro(identificador: str) -> None:
    cobro = await _solicitar("GET", f"/authorized_payments/{identificador}")
    preapproval = _id(cobro.get("preapproval_id"))
    usuarios = get_database()["usuarios"]
    user = await usuarios.find_one({PREAPPROVAL_ID: preapproval}, {"mercado_pago": 1})
    if user is None:
        suscripcion = await _solicitar("GET", f"/preapproval/{preapproval}")
        await _sincronizar_suscripcion(suscripcion)
        user = await usuarios.find_one({PREAPPROVAL_ID: preapproval}, {"mercado_pago": 1})
    if user is None:
        return
    checkout = user["mercado_pago"]
    pago_id = (cobro.get("payment") or {}).get("id")
    if not pago_id:
        return
    pago_id = _id(pago_id)
    pago = await _solicitar("GET", f"/v1/payments/{pago_id}")
    if pago.get("status") in {"refunded", "charged_back"}:
        await _revocar_pago(pago_id)
        return
    if pago.get("status") != "approved":
        return
    try:
        importe = Decimal(str(pago.get("transaction_amount")))
    except InvalidOperation as exc:
        raise HTTPException(502, "Mercado Pago devolvió un importe inválido.") from exc
    if pago.get("currency_id") != checkout["moneda"] or importe != Decimal(str(checkout["monto"])):
        logger.warning("El cobro %s no coincide con las condiciones del checkout", identificador)
        return
    inicio = _fecha(cobro.get("debit_date"))
    vence = _fin_periodo(inicio, checkout["meses"])
    actualizado_en = _fecha(pago.get("date_last_updated"))
    await usuarios.update_one(
        {
            "_id": user["_id"],
            REFERENCIA: checkout["referencia"],
            PREAPPROVAL_ID: preapproval,
            "mercado_pago.pagos_revocados": {"$ne": pago_id},
            "$or": [
                {"mercado_pago.periodo_desde": {"$exists": False}},
                {"mercado_pago.periodo_desde": {"$lt": inicio}},
                {"mercado_pago.periodo_desde": inicio, "mercado_pago.pago_version": {"$lt": actualizado_en}},
            ],
        },
        {"$set": {
            "mercado_pago.pago_id": pago_id,
            "mercado_pago.pago_version": actualizado_en,
            "mercado_pago.periodo_desde": inicio,
            "mercado_pago.pagado_hasta": vence,
        }},
    )


async def _revocar_pago(pago_id: str) -> None:
    await get_database()["usuarios"].update_one(
        {"mercado_pago.pago_id": pago_id},
        {
            "$unset": {"mercado_pago.pagado_hasta": ""},
            "$addToSet": {"mercado_pago.pagos_revocados": pago_id},
        },
    )


async def sincronizar_notificacion(tema: str, identificador: str) -> None:
    if tema == "subscription_preapproval":
        await _sincronizar_suscripcion(await _solicitar("GET", f"/preapproval/{identificador}"))
    elif tema == "subscription_authorized_payment":
        await _sincronizar_cobro(identificador)
    elif tema == "payment":
        pago = await _solicitar("GET", f"/v1/payments/{identificador}")
        if pago.get("status") in {"refunded", "charged_back"}:
            await _revocar_pago(identificador)
