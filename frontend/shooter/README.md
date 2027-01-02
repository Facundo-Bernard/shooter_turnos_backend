# Panel de Shooter

`/admin` abre directamente el panel de Shooter por Turnos. Vite compila su JavaScript y CSS para que FastAPI los sirva desde `app/static/admin/grafo-editor`. El panel usa la sesión local de Docker o permite ingresar como operador, también por SSO.

| Carpeta | Qué contiene |
| --- | --- |
| [`src/layout`](src/layout) | Cabecera, navegación visible, montaje de las vistas y acción de cargar catálogos. |
| [`src/router`](src/router) | Pestañas, URL `/admin/juegos?seccion=shooter&tab=…`, historial y registro de vistas visitadas. |
| [`src/vistas`](src/vistas) | Armas, catálogos, ítems, jugadores, mapas y simulador. Cada vista conserva sus formularios, componentes, estilos y lógica. Simulador agrupa la mesa y el editor de grafos en sus propias carpetas. |
| [`src/compartido`](src/compartido) | Cliente HTTP, componentes comunes, glosario, dibujo de grafos y utilidades de autoría que usan varias vistas. |

Para cambiar una pantalla, empezá por el archivo con el nombre de la vista. Los catálogos comparten una vista para Cartas, Efectos, Acciones, Momentos y Variables. El panel mantiene montadas las vistas visitadas para conservar borradores y la sesión del simulador. La exploración se monta por ID de mapa.

Desde `frontend/shooter`:

```sh
npm ci
npm run lint
npm test
npm run build
```
