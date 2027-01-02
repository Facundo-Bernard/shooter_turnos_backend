import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.lifespan import lifespan
from app.core.security_middleware import AbsoluteSecurityMiddleware
from app.core.spa_static import SPAStaticFiles
from app.features.auth.router import router as auth_router
from app.features.shooter.router import router as shooter_admin_router
from app.features.shooter.armas import router as armas_router
from app.features.shooter.imagenes_armas import directorio_imagenes_armas
from app.features.shooter.jugadores import router as jugadores_router
from app.features.shooter.personalidades import router as personalidades_router
from app.features.shooter.mapas import router as mapas_router
from app.features.sso.router import router as sso_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("AppMain")

openapi_tags = [
    {"name": "Estado"},
    {"name": "Autenticación"},
    {"name": "Autenticación - SSO"},
    {"name": "Shooter por turnos - Administración"},
    {"name": "Shooter por turnos - Mapas"},
    {"name": "Shooter por turnos - Personalidades"},
]

app = FastAPI(
    title="Shooter por turnos API",
    description="API de administración y simulación de Shooter por turnos",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    openapi_tags=openapi_tags,
    lifespan=lifespan,
)

# DIRECTIVA DE SEGURIDAD ABSOLUTA — REGLA SUPREMA INQUEBRANTABLE (Middleware perimetral y fail-closed)
app.add_middleware(AbsoluteSecurityMiddleware)

# Configuración de CORS estricta (Solo orígenes autorizados)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


# Manejador de excepciones HTTP estándar con sanitización de información
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    msg = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "detail": exc.detail, "message": msg},
    )


# DIRECTIVA DE SEGURIDAD ABSOLUTA (FAIL-CLOSED):
# Interceptor global para excepciones no controladas. Nunca expone stack traces ni detalles del servidor.
@app.exception_handler(Exception)
async def global_fail_closed_exception_handler(request: Request, exc: Exception):
    logger.error(f"Error interno no controlado en {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(status_code=500, content={"success": False, "detail": "Solicitud no permitida."})


for _router in (
    auth_router,
    sso_router,
    shooter_admin_router,
    mapas_router,
    armas_router,
    jugadores_router,
    personalidades_router,
):
    app.include_router(_router)


@app.get("/", tags=["Estado"])
async def root():
    return {"status": "online", "service": "Shooter por turnos API (FastAPI + MongoDB)", "version": "2.0.0"}


@app.get("/health", tags=["Estado"])
@app.get("/actuator/health", tags=["Estado"])
async def health_check():
    return {"status": "UP"}


# Panel de administración de Shooter por turnos.
static_admin_dir = os.path.join(os.path.dirname(__file__), "static", "admin")
os.makedirs(static_admin_dir, exist_ok=True)


@app.get("/admin", include_in_schema=False)
async def admin_panel():
    index_path = os.path.join(static_admin_dir, "index.html")
    if not os.path.exists(index_path):
        return RedirectResponse(url=f"{settings.AUTH_SERVICE_URL.rstrip('/')}/")
    return FileResponse(index_path)


app.mount("/admin", SPAStaticFiles(directory=static_admin_dir, html=True), name="admin")

# Las armas existentes pueden tener guardada la URL antigua en MongoDB.
directorio_imagenes_armas.mkdir(parents=True, exist_ok=True)
for media_path in ("/assets/shooter/armas", "/assets/narrative/armas"):
    app.mount(media_path, StaticFiles(directory=directorio_imagenes_armas))


if __name__ == "__main__":
    import uvicorn

    app_dir = os.path.dirname(os.path.abspath(__file__))
    uvicorn.run(
        "app.main:app", host=settings.HOST, port=settings.PORT, reload=True, reload_dirs=[app_dir],
        reload_excludes=[os.path.join(app_dir, "static"), "*.log"],
    )
