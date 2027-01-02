import jwt
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from app.core.config import settings

GUEST_CREDENTIAL_TYPE = "guest"

def create_access_token(user: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """
    Genera un token JWT HMAC-SHA256 con los mismos claims
    que producía JwtService.java en Spring Boot.
    """
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=settings.JWT_EXPIRATION_DAYS)

    claims = {
        "sub": str(user.get("id")),
        "id": user.get("id"),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "black": bool(user.get("black", False)),
        "tipoUsuario": int(user.get("tipo_usuario", 1)),
        "rol": int(user.get("tipo_usuario", 1)),
        "activo": bool(user.get("activo", True)),
        "servicios": user.get("servicios", {"cognijuegos": True}),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp())
    }

    token = jwt.encode(claims, settings.JWT_SECRET, algorithm="HS256")
    return token

def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Decodifica y valida la firma y expiración de un token JWT estrictamente desde variables de entorno."""
    if not token or not isinstance(token, str):
        return None
    token_clean = token.strip()
    keys_to_try = [settings.JWT_SECRET]
    if getattr(settings, "JWT_SECRET_FALLBACK", None):
        keys_to_try.append(settings.JWT_SECRET_FALLBACK)

    for secret in keys_to_try:
        if not secret:
            continue
        try:
            payload = jwt.decode(token_clean, secret, algorithms=["HS256"])
            if payload.get("typ") == GUEST_CREDENTIAL_TYPE:
                continue
            return payload
        except jwt.ExpiredSignatureError:
            return None
        except jwt.InvalidTokenError:
            continue
    return None
