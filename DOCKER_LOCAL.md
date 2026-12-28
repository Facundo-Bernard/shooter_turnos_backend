# Shooter por turnos en Docker

Este entorno levanta el editor de cartas, efectos y pasivas con FastAPI y MongoDB. El panel compilado viene incluido en el repositorio.

## Requisitos

- Docker Desktop en ejecución, o Docker Engine con el plugin Docker Compose. En Windows, usá contenedores Linux.
- Git y acceso al repositorio si lo vas a clonar.
- Internet para descargar las imágenes y las dependencias durante el primer arranque.

Docker se encarga de Python y MongoDB. Para este entorno tampoco necesitás Node.js ni una cuenta del Autenticador Central. Configurá `MONGO_EXPRESS_PASSWORD` en el `.env` local para el visor de MongoDB.

## Levantar y entrar al panel

Si vas a clonar el proyecto, usá la versión de `SLOP` que incluye `compose.local.yml`.

```sh
git clone --branch SLOP https://github.com/Facundo-Bernard/shooter_turnos_backend.git
cd shooter_turnos_backend
```

Desde la carpeta del backend, ejecutá:

```sh
docker compose -f compose.local.yml up -d --build --wait
docker compose -f compose.local.yml ps
docker compose -f compose.local.yml logs --tail 50 backend
```

Cuando `backend` y `mongo` figuren como `healthy`, abrí el [panel local](http://127.0.0.1:8098/admin/juegos) o el [simulador](http://127.0.0.1:8098/admin/shooter-simulador.html). Al abrir la página en el navegador se inicia una sesión de administrador local y se conserva la dirección que abriste. Los editores y el simulador usan las mismas pantallas y API que el entorno alojado, con los datos del MongoDB de Docker.

El puerto por defecto es `8098`. Podés comprobar el backend en [127.0.0.1:8098/health](http://127.0.0.1:8098/health). La sesión local dura ocho horas y se renueva al volver a abrir el panel. El volumen `shooter_auth` conserva su clave de firma entre reinicios.

## Cargar los ítems de ejemplo

La carga opcional del catálogo local incluye los ítems de `scripts/data/shooter_catalogo_actual.json`. Para previsualizar la carga, ejecutá el mismo comando con `--dry-run` y sin `--apply`.

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --catalogo-actual --apply --uri mongodb://mongo:27017 --database cognijuegos_shooter_local
```

Los ítems se insertan por ID. Si ya existen, la carga conserva sus ediciones, también en el modo de restauración del catálogo.

## Detener y volver a levantar

```sh
docker compose -f compose.local.yml down
docker compose -f compose.local.yml up -d --wait
```

Las cartas y las pasivas quedan en el volumen `cognijuegos-shooter-local_shooter_data`. Usá `down` sin `-v` para conservarlo. Cada computadora empieza con sus propios datos y los catálogos se crean al arrancar.

## Si algo falla

- Si `docker compose` no conecta, abrí Docker Desktop y esperá a que inicie el motor.
- Si el puerto `8098` está ocupado, creá un `.env` junto a `compose.local.yml` con una línea como `SHOOTER_LOCAL_PORT=8099`. Volvé a ejecutar `up` y usá el nuevo enlace de los logs.
- Si un servicio no llega a `healthy`, revisá `docker compose -f compose.local.yml logs --tail 100 backend mongo` para ver el error.

Este Compose es para desarrollo. Mantiene el panel en `127.0.0.1` y MongoDB en la red de Docker. En un entorno alojado, iniciá `app.main:app` con la configuración de MongoDB y del Autenticador Central de ese entorno. El inicio automático existe únicamente en `docker_local.server:app`.
