# Contexto para levantar Shooter por turnos

Usar esta guía cuando se pida iniciar el entorno local del editor Shooter por turnos.

## Proyecto y Compose

- Repositorio: `D:\GH\shooter_turnos_backend`, rama `SLOP`.
- Compose local: `D:\GH\shooter_turnos_backend\compose.local.yml`.
- Este Compose levanta FastAPI, MongoDB local y Mongo Express. No requiere `dist/`, MongoDB externo, Node.js ni credenciales del autenticador central.
- El backend se publica en `8098`, Mongo Express en `8081` y MongoDB solo queda accesible dentro de la red Docker.
- Enlace de salud: `http://127.0.0.1:8098/health`.

## Arranque

Desde PowerShell:

```powershell
Set-Location D:\GH\shooter_turnos_backend
docker context use desktop-linux
docker info --format '{{.OSType}} {{.ServerVersion}}'
```

Mongo Express pide una contraseña web. `.env` se ignora en Git. Si falta la variable, generar una contraseña aleatoria y agregarla conservando cualquier otra configuración local:

```powershell
$bytes = [byte[]]::new(24)
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$password = [Convert]::ToHexString($bytes)
if (Test-Path .env) {
    if (-not (Select-String -Path .env -Pattern '^MONGO_EXPRESS_PASSWORD=' -Quiet)) {
        Add-Content .env "MONGO_EXPRESS_PASSWORD=$password"
    }
} else {
    @("MONGO_EXPRESS_USERNAME=admin", "MONGO_EXPRESS_PASSWORD=$password") | Set-Content .env -Encoding ascii
}
```

Luego iniciar los servicios:

```powershell
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml up -d --build --wait
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml ps
Invoke-RestMethod http://127.0.0.1:8098/health
```

Mongo Express se abre en `http://127.0.0.1:8081`. El inicio de sesión web usa `MONGO_EXPRESS_USERNAME` (por defecto `admin`) y `MONGO_EXPRESS_PASSWORD` en el `.env` local, que está ignorado por Git. El password es obligatorio para arrancar este servicio. Para consultar las credenciales locales, ejecutar `Get-Content .env`; no copiar el contenido del archivo a este documento ni a Git.

`docker context use desktop-linux` selecciona el endpoint local de Docker Desktop. No instala Docker ni agrega nada al `PATH`. El ejecutable `docker` puede funcionar aunque Docker Desktop no esté iniciado.

Si `docker info` falla al conectar con `npipe:////./pipe/dockerDesktopLinuxEngine`, primero abrir Docker Desktop y esperar a que arranque el motor Linux. Si el motor está activo pero la sesión de Codex devuelve `permission denied` al pipe, los comandos Docker deben ejecutarse con acceso al motor fuera del sandbox. El acceso se comprobó correctamente con `docker info --format '{{.OSType}} {{.ServerVersion}}'`, que devolvió `linux 29.10.2`.

Si Docker no encuentra la configuración por estar en otra carpeta, pasar siempre la ruta absoluta del Compose, como en los comandos anteriores.

## Abrir el panel

Consultar los logs:

```powershell
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml logs --tail 50 backend
```

Abrir en el navegador la URL completa que aparece después de `Panel local:`. La URL inicia una sesión local de administrador, redirige a `/admin/juegos` y cambia al reiniciar el backend. La sesión dura ocho horas. Mantener privado el enlace de acceso y no copiarlo a documentación persistente.

El panel está en `http://127.0.0.1:8098`; desde `/admin/juegos`, elegir **Shooter por turnos**.

## Verificación y diagnóstico

Cuando el arranque termina, `backend` y `mongo` deben figurar `healthy` en `docker compose ps`, y `/health` debe responder `{"status":"UP"}`. Mongo Express debe figurar `running`; una respuesta HTTP `401 Unauthorized` sin credenciales confirma que la interfaz responde y pide autenticación.

Para inspeccionar fallos:

```powershell
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml logs --tail 100 backend mongo
```

Si `8098` está ocupado, definir `SHOOTER_LOCAL_PORT=8099` en `.env` junto al Compose y repetir el arranque. Si `8081` está ocupado, cambiar el puerto del host en la sección `mongo-express` del Compose. El volumen `cognijuegos-shooter-local_shooter_data` conserva los datos; `down -v` los elimina.

## Detener y reiniciar

```powershell
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml down
docker compose -f D:\GH\shooter_turnos_backend\compose.local.yml up -d --wait
```

