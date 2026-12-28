# Simulador administrativo del shooter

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

Los assets compilados se guardan en `app/static/admin/grafo-editor`; Docker no necesita Node ni las dependencias de desarrollo para servirlos. El dashboard de administración monta `<shooter-panel>` cuando se elige Shooter. El componente vive en `frontend/shooter/src/main.jsx` y administra sus pestañas. Si se vuelve a generar el dashboard desde el repositorio del frontend, conservar ese punto de montaje y las referencias al CSS, JavaScript y sesión del Shooter en el HTML de entrada.

## Mesa visual por turnos

En **Simulador**, preparar las manos o pulsar **Cargar ejemplo** y después **Iniciar mesa**. La mesa muestra nombre, categoría y descripción de cada carta, vida, arma, munición y descarte. Arrastrar una carta a la zona de su participante o seleccionarla con clic/teclado. **Resolver turno** confirma y resuelve las dos decisiones juntas. Se puede pasar sin consumir cartas. La mano termina al vaciar ambas manos o terminar el combate.

**Usar mis catálogos** carga las cartas y armas guardadas. Al entrar prepara hasta cinco cartas por participante, priorizando ataques compatibles, defensa y recarga; al refrescar conserva las cartas y valores configurados que siguen vigentes. No crea registros. Si la base está vacía, cargar primero el contenido con `scripts/seed_shooter_pdf.py` según `docs/CARGA_CARTAS_SHOOTER_PDF.md` o crear contenido en el panel. La mesa exige al menos una carta. Las solicitudes vencen a los 15 segundos y la paginación repetida se rechaza para permitir reintentar sin quedar cargando indefinidamente.

**Jugador 2 automático (al azar)** permite delegar la elección al backend. Se puede cambiar el modo entre turnos; las decisiones anteriores no cambian. La traza del grafo sigue disponible para inspeccionar las operaciones de la mesa.

El modo interactivo del mismo `POST /simulador` añade `interactiva: true` y `jugadas`, una lista de `{jugador: instancia|null, enemigo: instancia|null, enemigo_automatico: boolean}`. Los IDs son **instancias** de la mano, no IDs de definición. Así se pueden distinguir dos copias iguales. Sin esos campos, la API anterior mantiene su funcionamiento.

El backend se detiene antes de revelar el próximo turno y devuelve `resultado: esperando_jugadas`, el estado actual y las instancias disponibles para cada participante. Cada solicitud reproduce la configuración y las jugadas confirmadas con la misma semilla. No se guarda una partida ni se calcula daño en el frontend. Repetir una solicitud no gasta cartas dos veces. `firma_catalogo` impide continuar con definiciones que hayan cambiado: un 409 pide iniciar otra mesa. Modificar la configuración o el grafo también reinicia la mesa visible.

El arrastre utiliza eventos de puntero, con una copia visual que sigue el cursor o el dedo. Las zonas rechazan cartas ajenas y el servidor valida nuevamente pertenencia, requisitos y cartas ya gastadas. El clic y el teclado sirven como alternativa al arrastre.

En **Preparación**, **Cambio automático de arma** viene activado en los dos modos del panel. Al revelar una carta con tipo de arma, el motor equipa el arma correspondiente antes de resolver las acciones. Las instrucciones de `CAMBIAR_ARMA` de las cartas quedan para el modo manual. En manual, las cartas incompatibles aparecen en rojo, salvo que incluyan un cambio propio. Si un participante no tiene jugadas válidas, el otro puede actuar sin esperar una elección. Un arma se identifica por su ID o por el nombre que coincide con el `grupo_arma` de la carta. Si el tipo no identifica un arma de forma inequívoca, la carta no se ofrece como jugada válida.

El estado se conserva por combate en el backend. La vida y los modificadores generales pertenecen al combatiente. Cada arma lleva su propio cargador y fija el daño base de su ráfaga. La traza expone `arma_activa` y `municion_por_arma`; las condiciones leen las mismas estadísticas. El próximo inicio toma el valor de la casilla. Cambiarla durante una simulación descarta esa sesión de prueba.

## Combate completo

**Simulador completo** juega varias manos hasta victoria, derrota o empate. Cada mano empieza con diez instancias sorteadas por participante y requiere elegir cinco. Se usa el mazo del catálogo cargado. Las instancias no elegidas vuelven a su mazo y las usadas van al descarte. Si el mazo no alcanza para la siguiente oferta, se recicla el descarte. Cuando ninguno puede jugar, se descartan las cartas restantes y el motor cierra la mano antes de volver a repartir. La vida, el arma equipada, la munición y los efectos que aún están vigentes siguen en el mismo combate.

Los diagramas de mano y turno aparecen juntos debajo de la mesa. El grafo de la mano organiza el reparto y vuelve a invocar el grafo de turno. El editor de turno conserva sus controles de edición y guardado. El paso de objetos del grafo de mano se recorre sin consumibles en el simulador.

`GET /simulador/grafo-mano` devuelve el diagrama de mano. `POST /simulador/combate` recibe los mismos parámetros del turno más `selecciones_mano`, una lista de `{jugador: [instancia, ...], enemigo: [instancia, ...] | null}`. `null` delega el reparto rival al azar. La respuesta `esperando_mano` entrega ambas ofertas. Cada solicitud reproduce las decisiones confirmadas con la misma semilla y firma de catálogo. La traza identifica los pasos del grafo de mano con `grafo: "mano"`.
