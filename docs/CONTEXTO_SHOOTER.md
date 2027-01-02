# Shooter por turnos · Contexto del proyecto

Fuente de diseño: *Shooter_por_turnos.pdf*, 41 páginas. Referencia técnica: rama `SLOP`, revisión [fcd0779](https://github.com/Facundo-Bernard/shooter_turnos_backend/commit/fcd07791ebd9910905dd6ee733e6958612acf0d5). Las páginas citadas corresponden al PDF. Este documento distingue las reglas propuestas del código disponible en esa revisión.

## Qué decide el jugador

Es un *dungeon crawler roguelike* en primera persona. Cada acción de combate, desde apuntar hasta recargar, se juega con una carta. El jugador ve qué categorías tiene el rival, anticipa su decisión y elige en qué orden gastar su mano. El recurso decisivo es la cantidad de acciones que le quedarán cuando el otro agote las suyas.

En plena Primera Guerra Mundial, una piloto reservista abandona su misión para rescatar a su prometido, prisionero en un búnker bajo las trincheras. El descenso retoma el mito de Orfeo. El nombre de la protagonista y el título siguen abiertos. Las referencias visuales combinan retratos ilustrados, equipo militar, criaturas deformadas y pasillos oscuros con luces verdes y rojas. Las láminas y los prototipos son exploraciones de arte (pp. 1–6, 13–18, 41).

## Ciclo de una partida

1. Explorar un piso generado proceduralmente. Tomar una ruta corta al jefe o desviarse para buscar recursos, llaves y eventos.
2. Resolver combates y encuentros narrativos. Ampliar el mazo y obtener pasivas cambia las opciones de los siguientes encuentros.
3. Vencer al jefe del piso, elegido de un conjunto con mazos y estrategias propios. Elegir una de tres cartas especiales. Se puede seguir explorando el piso o descender.
4. Con cinco llaves especiales se habilita la batalla final para rescatar al prometido. El jugador puede postergarla y seguir preparándose.
5. Al morir, elegir entre conservar una llave o trasladar una carta del mazo a la siguiente partida. Volver al primer piso.

El diseño también propone condiciones enemigas rotativas, como un enemigo que explota después de cuatro turnos. Su calendario y balance siguen abiertos (pp. 9, 18, 37–38).

## Combate

**Una mano abarca varios turnos.** Cada participante compromete una carta o pasa. Las decisiones se revelan juntas. El orden técnico de resolución no permite elegir después de conocer la jugada rival (pp. 9–13, 19–24, 38–41).

### Personalidades de enemigos

En **Jugadores**, un perfil de tipo **Enemigo** puede referenciar una personalidad por ID. El simulador la usa al cargar ese perfil como Jugador 2 y dejar activada su elección automática. La mano se reparte con las reglas habituales.

El editor muestra un grafo corto con **sorteo ponderado**, **decisiones Sí/No** y **revisión final**. Cada carta jugable parte de peso 1 y suma los pesos de los selectores coincidentes. La semilla determina el sorteo. En los grafos con sorteo inicial, una decisión puede comprobar también la categoría de la carta propuesta. La primera salida «Sí» reemplaza la propuesta. La revisión comprueba que la carta siga siendo jugable antes de ejecutarla. Sin propuesta válida, el enemigo pasa.

**Ejemplo** empieza con un sorteo que favorece las ofensivas y la carta Combo. Si puede jugar ofensiva, defensiva y Combo, propone Combo. Si puede jugar ofensiva y defensiva pero no Combo, propone la ofensiva. Si las primeras dos decisiones fallaron y salió una defensiva mientras hay una utilidad jugable, propone la utilidad. En los demás casos conserva el sorteo. Podés cambiar pesos y condiciones seleccionando los nodos.

El perfil local **Escopeta balanceada** trae mazo y mano preparada para probar el grafo **Ejemplo · Escopeta balanceada**. El nodo de tendencia aplica el peso de escopeta al extraer opciones del mazo. Al armar una mano balanceada, elige entre las categorías menos representadas que todavía tengan cartas. Con cinco cartas, el mejor equilibrio posible es 2/2/1. El primer turno prioriza un buff jugable. Después sortea entre ataque y defensa si ambos están disponibles. Con exactamente dos cartas, la decisión de cierre prioriza una utilidad o defensa jugable si la otra es un ataque jugable. La revisión final sigue siendo obligatoria.

### Preparar la mano

Entre manos, después de aplicar el premio y antes de repartir, ambos combatientes recuperan todos los cargadores a su capacidad efectiva y quedan sin arma equipada. La primera carta de arma define el arma activa. Se reinician la carta anterior, los efectos temporales y las penalizaciones por repetir categoría. Se conservan vida, ítems, pasivas del perfil, mazo, descarte e historial visible del combate.

- Con Mejor estrategia, el enemigo explora combinaciones de la oferta al armar su mano. Durante el turno aplica sus bloques y recurre a la jugada básica por pesos si ninguno se cumple.
- Aplicar pasivas y condiciones. Generar primero la mano enemiga y luego la del jugador. Son públicos el tamaño del mazo, la cantidad robada, el tamaño de la mano y las categorías de los dorsos. El contenido exacto queda oculto hasta la revelación.
- Los dorsos distinguen ofensiva, defensiva y utilidad. Los consumibles de selección permiten repetir la oferta completa (*Flip*), buscar una carta (*Busca*) o sustituir una por otra del mismo tipo (*Cambia*).
- Si quedan tres cartas y corresponderían cinco, repartir solo tres. Al agotarse el mazo se recicla el cementerio. El diseño contempla manos desiguales.

### Resolver un turno

1. Registrar las decisiones ocultas del enemigo y del jugador. Pasar conserva una carta y deja al rival actuar. Pasar frente a un escudo puede hacerle gastar la defensa en vano. Pasar frente a un ataque puede costar vida.
2. Revelar ambas decisiones. Leer cartas, variables, pasivas y efectos pendientes. Preparar curaciones, defensas y modificadores que afectan ambas jugadas.
3. Recorrer las acciones en orden y comprobar condiciones. El grafo de la p. 22 procesa primero al jugador y luego al enemigo. Distingue acciones elementales, disparos y repetición de cartas. Cada paso puede emitir eventos y activar otros efectos.
4. Si la jugada del jugador 1 deja al rival en cero, cerrar el combate con victoria antes de ejecutar la carta rival. En los demás casos, consolidar el daño pendiente de ambos lados, procesar efectos derivados y descartar las cartas usadas. Consumir usos y retirar los efectos vencidos. Registrar el resultado antes de decidir si continúa el combate.
5. Si alguien murió, resolver el combate. Con ambas manos vacías, cerrar la mano y preparar otra. Si solo una quedó vacía, el otro participante sigue jugando hasta agotar su mano o terminar el combate.

**Ejemplo.** Si quedan dos cartas propias y una rival, y ambos juegan una, queda un turno sin respuesta rival. La pasiva propuesta *Pistolero* transformaría las cartas restantes en disparos. La munición disponible sigue siendo relevante.

### Estado que necesita la resolución

| Ámbito | Datos del diseño |
| --- | --- |
| Combate | ID, fase, mano, turno global y dentro de la mano, grafo, nodo y resultado |
| Combatiente | Vida actual y máxima, resistencia, partes del cuerpo, armas disponibles y equipada, estados y pasivas |
| Arma | Daño base, capacidad, munición, precisión y penetración |
| Cartas | Instancias ordenadas en mazo, mano y descarte, selección actual, carta anterior y modificadores individuales |
| Resolución | Objetivo, disparos, daño por impacto, daño bloqueado y recibido, acciones pendientes y usos restantes |
| Historial | Cartas ejecutadas, eventos y resultados en orden |

La definición de una carta puede usarse en varias instancias con modificadores distintos. La resistencia, la precisión y la penetración se expresan entre 0 y 1 en las tablas de diseño (pp. 23–24).

## Autoría de cartas y efectos

El diseño propone combinar acciones genéricas en orden. Los siguientes identificadores son los del [catálogo del backend](../app/features/shooter/catalogo.py), incluidos los nombres sin tilde donde corresponda. Las cifras del PDF son ejemplos de balance (pp. 6–8, 26–30, 34–38).

| Acción | Qué controla | Ejemplo de diseño |
| --- | --- | --- |
| `AFECTAR_DANO` | Daño base, final o recibido | Mitigar el siguiente ataque |
| `AFECTAR_DISPAROS` | Cantidad de disparos y costo de los adicionales | Dos disparos gratis después de bloquear |
| `AFECTAR_MUNICION` | Munición, capacidad o costo | Recargar antes de vaciar el cargador |
| `AFECTAR_VIDA` | Vida del combatiente | Curación o costo propio de una jugada |
| `AFECTAR_ATRIBUTO` | Atributos como precisión y resistencia | Reducir la resistencia durante el turno |
| `APLICAR_ESTADO` | Efecto referenciado y portador | Debilitar la parte del cuerpo impactada |
| `ALTERAR_CARTA` | Cartas en distintas zonas | Copiar la carta anterior a la mano |
| `CAMBIAR_ARMA` | Arma y alcance del cambio | Equipar pistola antes de disparar |

Una carta define categoría, requisitos, grupo de arma opcional y acciones. Cada acción especifica parámetros, disparador, duración y, cuando corresponde, condición, recurrencia y turnos. **Disparador y duración son independientes.** Por ejemplo, bloquear puede preparar un beneficio que se consume recién en el próximo ataque. Consultar los [momentos y variables](../app/features/shooter/definiciones.py) y los [esquemas de validación](../app/features/shooter/schemas.py) antes de crear contenido.

El rifle, la escopeta y la pistola tienen perfiles de daño y cargador distintos. Normalmente cada disparo consume munición. Las cartas pueden modificar ese costo. Las pasivas de arma se distinguen de las medallas obtenidas durante la partida.

## Exploración y eventos

El generador combina un mapa de probabilidades pintado a mano con pasillos aleatorios. Después se asignan habitaciones y espacios especiales. Cada ruta principal conecta entrada y salida. Los extremos pueden compartir tramos. Las ramas nacen en cruces distintos y pueden reconectar caminos o acabar en callejones. La proximidad por sí sola no abre una pared (pp. 30–32).

| Parámetro del ejemplo | Valor |
| --- | --- |
| Entrada y salida, en columna y fila | Verde (1, 1) y rojo (10, 10), con sorteo y reubicación opcionales |
| Rutas principales | 4 solicitadas |
| Separación | Distancia mínima 2 celdas y 1 celda libre. Rige la restricción más exigente |
| Separación extra | 50 % de añadir una celda si hay lugar |
| Giro y variación | 40 % de giro en pasos libres y 60 % de variación de recorrido |
| Ramas | 20 solicitadas, hasta 3 celdas por rama y 10 % de reconexión |

Los valores son una configuración ilustrativa. El prototipo de recorrido usa unidades cuadradas, avance por distancia y curvas de 90°. El minimapa y el mundo 3D deben compartir las mismas conexiones.

El apartado **Shooter · Mapas** del panel adapta el editor de grilla para guardar heatmaps en `shooter_heatmaps`. Cada plantilla conserva la pintura, las probabilidades y los parámetros de generación. **Generar y jugar** reutiliza la plantilla seleccionada para producir una instancia independiente en `shooter_mapas`. Se guardan los pasajes explícitos y la posición del jugador. La vista jugable actual permite recorrer esa instancia en 2D y retomar el recorrido al recargar su URL.

Cada heatmap puede guardar tipos de habitación con nombre, color, profundidad mínima, probabilidad por celda y máximo por mapa. Una habitación ocupa una celda de ramificación. Su profundidad es la menor cantidad de pasos transitables desde cualquiera de los caminos principales. El mapa generado conserva el nombre y el color de las habitaciones ubicadas para mostrar los mismos tipos durante la exploración.

Después de construir el laberinto, una búsqueda en anchura calcula la profundidad de las celdas de ramificación. El parámetro **Vecinos** guarda un patrón de 3 × 3 con el cuarto en el centro. Cada posición admite presente, ausente o indiferente. Los lados representan pasajes abiertos y las diagonales representan celdas transitables. El patrón se compara en la orientación dibujada. Los tipos con menos celdas elegibles se colocan primero y cada celda admite una habitación.

Con **Unir bloque 2×2**, el tipo requiere cuatro celdas conectadas entre sí, sin incluir entrada o salida. El patrón se evalúa en la celda central del dibujo y sus marcas presentes favorecen el cuadrante que se une. La profundidad cero permite empezar en el camino principal. Al guardar la instancia se abren las paredes interiores del bloque.

**Incluir intersecciones del camino principal** permite ubicar habitaciones simples o 2×2 en celdas azules con tres o más pasajes conectados. La profundidad mínima sigue aplicándose a las ramificaciones. En las intersecciones azules se siguen comprobando el patrón de vecinos, la probabilidad y el máximo por mapa.

La ubicación **Final de pasillo** combina la profundidad mínima con el requisito de un único pasaje hacia el resto del mapa. Todas las celdas de la habitación deben estar en una ramificación. Para un cuarto 2×2, la profundidad se mide en la celda que se usa para evaluar el patrón de vecinos y el límite de un pasaje exterior se evalúa sobre el bloque completo antes de abrir las paredes interiores.

El parámetro **Probabilidad de ensanchar cruces a 2×2** actúa sobre intersecciones con tres o más pasajes, tanto azules como naranjas. Un cruce elegible puede completar un cuadrante 2×2 con celdas transitables y abrir sus conexiones internas. El ensanche hereda el color del cruce y sus celdas quedan reservadas al colocar habitaciones. La plantilla guarda el porcentaje y cada instancia guarda los ensanches que se generaron.

Cambiar ese porcentaje en el editor mantiene el trazado base y los sorteos de los cruces del mapa que se está viendo. Con 0 % se recupera el trazado original. Volver al mismo porcentaje restaura los mismos ensanches.

En un encuentro narrativo, filtrar eventos por sus condiciones de aparición. Si ninguno es elegible, continuar explorando. Si hay candidatos, sortear uno, mostrar el nodo y evaluar la visibilidad de cada opción. Una tercera opción puede permanecer secreta hasta cumplir su requisito. Repetir la evaluación en cada nodo anidado. La decisión terminal determina las acciones, actualiza la partida y registra el evento resuelto (pp. 15–16, 24–25).

## Qué existe en SLOP

El diseño asigna las decisiones al backend y la presentación al cliente. Propone FastAPI, MongoDB y Docker, con Three.js para los pasillos y GSAP para las animaciones. El [router del shooter](../app/features/shooter/router.py) en esta revisión ofrece **administración de contenido y previsualización de efectos**. Todas sus rutas requieren `get_current_admin`. El prefijo es `/api/admin/shooter`.

| Método y ruta relativa | Uso |
| --- | --- |
| GET `/catalogo`, `/momentos`, `/variables` | Consultar acciones, opciones y definiciones para formularios |
| GET y POST `/cartas`, PUT `/cartas/{carta_id}` | Listar, crear y editar cartas |
| GET y POST `/efectos`, PUT `/efectos/{efecto_id}` | Administrar efectos y pasivas |
| POST `/preview` | Simular una secuencia de momentos y observar acciones ejecutadas y estados por paso |

- MongoDB usa `shooter_cartas`, `shooter_efectos` y `shooter_catalogos`. El [arranque](../app/core/lifespan.py) asegura los [catálogos](../app/features/shooter/catalogos_documentos.py).
- Las ediciones envían la versión leída. Ante un 409 hay que recargar antes de reintentar. Una referencia nueva a un estado inexistente puede producir un 422.
- La [simulación](../app/features/shooter/estados.py) devuelve `pasos` y `estados`. El [módulo de mapas](../app/features/shooter/mapas.py) permite recorrer una instancia desde el editor. El combate completo y la progresión de pisos siguen pendientes.
- El editor de grafos de combate, la IA de enemigos, las pruebas de encuentros y la publicación de contenido son objetivos de diseño. El módulo narrativo de CogniJuegos tiene su propio ciclo de vida.

## Bases de arquitectura y programación

Usar el Notion como referencia de diseño. Verificar la rama actual antes de extender el backend. Las fórmulas de balance, cantidades y prototipos del documento son ejemplos o propuestas hasta que exista una decisión explícita. Si dos páginas discrepan, registrar la decisión pendiente y resolverla antes de codificar la regla.

| Responsabilidad | Base para implementar |
| --- | --- |
| Autoría | Reusar `catalogo.py`, `definiciones.py` y `schemas.py` como vocabulario y validación de cartas, acciones, momentos y variables. Mantener la edición y la previsualización en `/api/admin/shooter`. |
| Estado de combate | Mantener en el backend la fase, el turno, las zonas ordenadas de cartas y el estado de cada combatiente. Separar las definiciones de cartas de sus instancias en partida. Mantener ocultas las decisiones hasta la revelación conjunta (pp. 20–24). |
| Resolución | Tomar el grafo del Notion como referencia para las transiciones. Primero comprometer las decisiones, después revelar y ejecutar en el orden previsto, y luego consolidar el daño pendiente de ambos lados. Reusar la semántica de disparadores y duración de `estados.py` donde corresponda. `preview` simula efectos y sirve como referencia para esa parte del futuro motor. |
| Persistencia | Mantener los catálogos y documentos de autoría separados del estado de una partida. Conservar el control de versión del editor. Al diseñar la persistencia de partidas, prever cómo evitar que un reintento aplique dos veces la misma resolución. |
| Cliente | Mostrar las fases, jugadas reveladas y resultados que entregue el backend. Mantener las animaciones fuera del cálculo de reglas. Si se implementan el mapa y los pasillos 3D, usar las mismas conexiones para ambos (pp. 30–32). |

Primer paso propuesto para el juego ejecutable: resolver un combate aislado de punta a punta con manos desiguales, cartas o pases y consolidación del daño. La exploración, los eventos y la progresión pueden integrarse cuando ese flujo tenga un contrato estable.

## Decisiones abiertas

| Tema | Qué falta definir |
| --- | --- |
| Tamaño inicial de mano | La p. 11 propone cinco cartas y la p. 39 sugiere cuatro. Ambas admiten variaciones por condiciones de partida. |
| Pasar | Resolver el caso de pases consecutivos y si se admite pasar cuando el rival ya agotó la mano. |
| Balance | Unificar las fórmulas de las pp. 6–7 y los ejemplos de las pp. 34–38, incluida la munición insuficiente en una ráfaga. |
| Medallas | Elegir si la capacidad pertenece al personaje o al arma y cómo se amplía. |
| Contenido rotativo | Definir cómo conviven la selección aleatoria de jefes por piso y las condiciones diarias. |

El material de presentación para INCAA (pp. 32–34) pertenece al pitch. Al mostrar avances conviene distinguir las funciones jugables del prototipo, la API administrativa y las mecánicas pendientes.
