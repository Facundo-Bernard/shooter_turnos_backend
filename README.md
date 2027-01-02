# Shooter por turnos

El panel de administración abre en `/admin`. La API de Shooter usa `/api/admin/shooter` y requiere una cuenta operadora. Los endpoints de sesión y SSO se conservan bajo `/api/auth` para integrarse con el Autenticador Central.

El arranque asegura los catálogos de Shooter. Las imágenes nuevas de armas se sirven desde `/assets/shooter/armas`. Los enlaces guardados con el prefijo anterior siguen sirviendo esos mismos archivos.

[Levantar el editor de Shooter por turnos con Docker](DOCKER_LOCAL.md)

[Diseño del juego y bases de arquitectura de Shooter por turnos](docs/CONTEXTO_SHOOTER.md)
