# CONTEXTO LEVANTAR 2

## Objetivo

Clonar la rama `SLOP` del backend y levantar el editor local de Shooter por turnos. El arranque usa `compose.local.yml`, que incluye FastAPI y MongoDB. El panel compilado ya está incluido en el repositorio.

## Qué se necesitó

- Git con acceso al repositorio `Facundo-Bernard/shooter_turnos_backend`.
- Docker Desktop activo con contenedores Linux y Docker Compose disponible.
- Conexión a Internet para descargar el repositorio, las imágenes y las dependencias durante la primera compilación.
- El puerto local `8098` disponible, o un puerto alternativo configurado en `.env`.

No se usaron credenciales del autenticador central, una instancia externa de MongoDB, Node.js ni un archivo `.env` para este arranque.

## Procedimiento

Desde una carpeta de trabajo:

```powershell
git clone --branch SLOP --single-branch https://github.com/Facundo-Bernard/shooter_turnos_backend.git shooter_turnos_backend
Set-Location shooter_turnos_backend
git status --short --branch
docker info --format '{{.OSType}} {{.ServerVersion}}'
docker compose -f compose.local.yml up -d --build --wait
docker compose -f compose.local.yml ps
Invoke-RestMethod http://127.0.0.1:8098/health
docker compose -f compose.local.yml logs --no-color backend
```

En los logs, abrir la URL que aparece después de `Panel local:`. Esa URL inicia una sesión local de administrador y redirige a `/admin/juegos`. Allí se puede elegir Shooter por turnos. El enlace es privado y cambia al reiniciar el backend. La sesión dura ocho horas. Si vence, consultar los logs y abrir el enlace vigente. Evitar publicar la URL de acceso.

## Resultado verificado

En el arranque documentado se clonó `SLOP` en la revisión `3e2a249`. La compilación terminó correctamente, `backend` y `mongo` quedaron `healthy` y `/health` devolvió `{"status":"UP"}`. El backend quedó publicado en `127.0.0.1:8098`. MongoDB quedó dentro de la red de Docker.

El contexto funcional del juego está en `docs/CONTEXTO_SHOOTER.md`. Las instrucciones originales del entorno están en `DOCKER_LOCAL.md`.

## Operación y problemas frecuentes

Para detener los servicios y volver a iniciarlos:

```powershell
docker compose -f compose.local.yml down
docker compose -f compose.local.yml up -d --wait
```

El volumen `cognijuegos-shooter-local_shooter_data` conserva los datos. `down -v` elimina ese volumen y sus datos.

Si Docker no conecta, iniciar Docker Desktop y esperar al motor Linux. Si el puerto está ocupado, crear `.env` junto al Compose con `SHOOTER_LOCAL_PORT=8099` y repetir `up`. Consultar los logs para obtener el enlace actualizado. Si un servicio falla, revisar:

```powershell
docker compose -f compose.local.yml logs --tail 100 backend mongo
```
