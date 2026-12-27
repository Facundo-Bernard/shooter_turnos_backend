# Shooter por turnos en Docker

Este entorno levanta el editor de cartas, efectos y pasivas con FastAPI y MongoDB. El panel compilado viene incluido en el repositorio.

## Requisitos

- Docker Desktop en ejecución, o Docker Engine con el plugin Docker Compose. En Windows, usá contenedores Linux.
- Git y acceso al repositorio si lo vas a clonar.
- Internet para descargar las imágenes y las dependencias durante el primer arranque.

Docker se encarga de Python y MongoDB. Para este entorno tampoco necesitás Node.js, un `.env` ni una cuenta del autenticador central.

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

La primera compilación puede demorar unos minutos. Cuando `backend` y `mongo` figuren como `healthy`, buscá la línea **Panel local** en los logs. Abrí la URL completa que aparece ahí. Inicia una sesión de administrador local y te lleva al panel. Elegí **Shooter por turnos** para entrar a **Cartas**, **Efectos y pasivas**, **Acciones**, **Momentos** o **Variables**.

El puerto por defecto es `8098`. Podés comprobar el backend en [127.0.0.1:8098/health](http://127.0.0.1:8098/health). El enlace de acceso es propio de cada arranque. La sesión local se guarda en el navegador durante ocho horas y sigue siendo válida al reiniciar el backend con el mismo volumen `shooter_auth`. Usá siempre `127.0.0.1` y el mismo puerto para recuperar esa sesión. Al vencer, abrí el enlace actual de los logs.

Para iniciar sesión con una cuenta del Autenticador Central en este entorno, configurá `AUTH_SERVICE_URL` con la URL del servicio alcanzable desde Docker y `SHOOTER_CENTRAL_JWT_SECRET` con la clave de verificación correspondiente al entorno de desarrollo. Guardá estos valores en el `.env` local.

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

Este Compose es para desarrollo. El panel se publica solo en tu computadora, MongoDB queda en la red interna de Docker y el enlace de administrador es privado.
