# Simulador administrativo de una mano

El panel usa las rutas de administración bajo `/api/admin/shooter`. Cada solicitud se resuelve en memoria, sin escribir en Mongo ni preparar una segunda mano. El resultado incluye el estado inicial y final y una traza de nodos con rama, turno, ejecutor, eventos y estado después de cada paso. El panel permite revisar la ejecución ya calculada.

- `GET /simulador/grafo` devuelve los nodos y las mismas aristas que recorre el motor.
- `GET /simulador/ejemplo` devuelve cartas, armas, pasivas y una configuración lista para enviar. Con `ejemplo: true` se usan exclusivamente las definiciones de demostración del servidor.
- `POST /simulador` recibe `jugador`, `enemigo`, `semilla` y, opcionalmente, `decisiones`. Cada lado requiere `arma_id` y `cartas`, una lista ordenada de hasta 20 IDs. Las copias tienen instancias distintas. Se pueden indicar `vida`, `vida_maxima`, `municion`, `precision`, `penetracion`, `resistencia` y `pasivas`. Los valores predeterminados son 100 de vida máxima, vida y cargador completos, precisión 1 y penetración y resistencia 0.

## Criterios de esta simulación

La misma semilla reproduce la misma ejecución con las mismas definiciones y configuración. El enemigo sortea entre instancias que cumplen los requisitos antes de revelar ambas decisiones. El jugador usa la primera válida o el ID indicado para ese turno en `decisiones`. Un valor `null` conserva la carta y pasa. Si ninguno puede jugar y se agotó el plan, la traza termina en `sin_jugadas`.

Las curaciones directas positivas y las defensas se preparan antes de ejecutar primero al jugador y después al enemigo. El daño pendiente se descuenta a ambos antes de procesar represalias. Si ambos mueren se informa `empate`. Una mano vacía de un solo lado permite al otro continuar. Cuando se vacían ambas se procesa `AL_FINALIZAR_MANO` y se vuelve a evaluar la muerte.

Para disparar se usa `AFECTAR_DISPAROS` propio con selección actual y operación sumar o fijar sobre una cantidad inicial de cero. La categoría por sí sola no dispara. Los modificadores directos de cantidad se agrupan en una ráfaga en el último paso de disparos. Cada disparo cuesta por defecto una bala, consume munición incluso si falla e interrumpe la ráfaga si falta munición. Se aplica el daño recibido modificado por impacto, multiplicado por uno menos la resistencia neta y por uno menos la mitigación. La penetración resta resistencia hasta cero. Son criterios del simulador para cuestiones de balance abiertas.

## Alcance y límites

- Se admiten estados sobre combatientes sin intensidad personalizada, armas con destino resoluble sin interacción y operaciones de carta acotadas a crear o copiar a mano, repetir en resolución y quitar la siguiente. Las combinaciones no implementadas que llegan a estos gestores devuelven un error de validación.
- Se rechazan los modificadores condicionales de cantidad de disparos después de otro paso directo de disparos y las acciones directas recurrentes de una carta. Para efectos recurrentes usar una pasiva o un estado referenciado.
- El presupuesto por solicitud es de 64 turnos, 4096 pasos, 4096 eventos, 512 disparos, 32 repeticiones, 1024 acciones convertidas en estados y 80 instancias de cartas. El límite de profundidad para eventos encadenados es 24. El exceso devuelve HTTP 422 y descarta la ejecución.


## Editor de nodos (React y SVG)

El editor utiliza React 19 y SVG, como el diagrama de Kings Court: posición automática por recorrido BFS, tarjetas de nodo seleccionables y conexiones curvas. El componente adaptado está en `frontend/shooter/src/DiagramaNodos.jsx`; el formulario de autoría está en `main.jsx`. El modelo de datos es específico del combate y no reutiliza hablantes, afinidades ni decisiones narrativas.

Se pueden crear grafos, agregar o eliminar nodos, editar IDs y etiquetas, cambiar la raíz, elegir operaciones, configurar condiciones y acciones del catálogo y conectar las salidas. Deshacer y rehacer conservan hasta 40 ediciones. Las coordenadas son opcionales. El panel guarda los grafos en `shooter_grafos`, con versión y conflicto HTTP 409. Cargar un grafo actualizado permite recuperar una edición concurrente; nunca se reintenta una escritura automáticamente.

El POST de simulación acepta `grafo` opcional. El servidor valida IDs, destinos, salidas y caminos a un final, y ejecuta ese mismo grafo, conservando los límites de pasos. El ID de un nodo es independiente de su `operacion`. Las operaciones propias de combate se conservan; además existen `paso`, `condicion`, `accion` y `evento`. Las dependencias de preparación del motor siguen aplicando: reordenar una operación antes de su preparación devuelve un error de validación en lugar de ejecutar parcialmente un combate.

Rutas adicionales: GET `/simulador/operaciones`, POST `/simulador/validar`, GET/POST `/simulador/grafos` y PUT `/simulador/grafos/{id}`. Todas requieren administrador.

Para reconstruir los assets del editor:

```sh
cd frontend/shooter
npm ci
npm run build
npm run lint
```

Los assets compilados se guardan en `app/static/admin/grafo-editor`; Docker no necesita Node ni las dependencias de desarrollo para servirlos.
