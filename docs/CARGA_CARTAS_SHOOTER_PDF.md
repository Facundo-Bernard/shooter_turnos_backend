# Cargar cartas desde el PDF del shooter

La semilla toma `Shooter_por_turnos.pdf` (41 páginas). El PDF no se necesita para ejecutar la carga; las definiciones están en `scripts/data/shooter_pdf.json`. El archivo conserva páginas, perfil, notas, compatibilidad con el simulador y SHA-256 de la fuente. No se cambian reglas del motor.

## Qué se carga

- Perfil `principal` (predeterminado): 23 de las 25 cartas de las páginas 6–7, tres armas y el efecto de Escudo gambito. Las dos restantes necesitan una decisión explícita; con ambas opciones se cargan las 25.
- Perfil `respaldo`: 23 de las 33 cartas de las páginas 34–37. Los nombres llevan `Respaldo ·` y los IDs tienen otro prefijo para no mezclar balances.
- Perfil `todos`: 46 cartas definidas, o 48 al resolver las dos del perfil principal. Las 12 definiciones inicialmente pendientes están inventariadas abajo; no se insertan cartas con acciones vacías o efectos inventados.

Las estadísticas de armas son las de las páginas 6–7: rifle 10 de daño y 10 balas; escopeta 100 y 3; pistola 30 y 6. Las cartas del respaldo fijan el daño por disparo indicado en ese apartado. El disparo consume munición: por ejemplo, cuatro disparos pedidos con un cargador de tres solo ejecutan tres, como indica el límite general del PDF.

## Validar sin escribir

Desde la raíz del repositorio, con el backend local levantado:

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --dry-run
```

Sin `--apply` no se abre ninguna conexión a Mongo. Para validar ambos perfiles, agregar `--perfil todos`. Se validan modelos, IDs y referencias antes de cualquier escritura.

## Cargar el catálogo principal

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --apply --uri mongodb://mongo:27017 --database cognijuegos_shooter_local
```

La base debe indicarse explícitamente. Para una URI con credenciales, utilizar `SHOOTER_SEED_MONGO_URI` dentro del entorno del proceso en lugar de incluirla en el historial de comandos. También se admite `SHOOTER_SEED_MONGO_DB` como base destino.

La carga solo inserta IDs estables mediante `$setOnInsert`. Al repetirla no duplica contenido ni altera versiones o ediciones del administrador. Si un documento existente difiere de la semilla, se informa y se conserva. Una falla puede dejar una carga parcial: volver a ejecutar completa lo faltante sin reescribir lo ya creado.

## Completar las dos decisiones del catálogo principal

- `--remedir-base actual|maxima|faltante`: el PDF dice +50% HP, pero no especifica la base. La opción seleccionada queda escrita en la descripción de la carta.
- `--cambio-apurado dos-disparos|dano-doble`: el PDF dice daño básico ×2 sin aclarar cantidad de balas. La primera opción consume dos disparos normales; la segunda consume uno con daño doble. Ambas cambian al rifle antes de disparar.

Por ejemplo, **si se decide** usar la vida máxima para Remedir y dos disparos para Cambio apurado:

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --apply --uri mongodb://mongo:27017 --database cognijuegos_shooter_local --remedir-base maxima --cambio-apurado dos-disparos --estricto
```

`--estricto` aborta antes de conectar si quedan cartas sin definición para ese perfil. Cambiar una opción después de cargar no sobrescribe una carta existente: se conserva la edición y se informa la diferencia.

## Probar una mano

Después de cargar, abrir el panel, entrar a Simulador y pulsar **Usar mis catálogos**. El archivo de datos también incluye `escenario_prueba`: cinco cartas por lado, con rifle, defensas y recarga. Es una composición de prueba del script, no un mazo inicial canónico; el PDF no fija su composición ni sus cantidades.

Para exportarlo desde el contenedor:

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --escenario /tmp/mano_pdf.json
docker cp cognijuegos-shooter-local-backend-1:/tmp/mano_pdf.json ./mano_pdf.json
```

El JSON sirve como solicitud para `POST /api/admin/shooter/simulador` con una sesión de administrador. Utiliza los valores iniciales predeterminados del simulador; el PDF no define una vida inicial. No se escribe nada en la base al exportarlo.

Para comprobar la fuente, ejecutando Python en un entorno con `requirements.txt`:

```sh
python scripts/seed_shooter_pdf.py --verificar-pdf /ruta/Shooter_por_turnos.pdf
```

## Compatibilidad y decisiones de transcripción

Una definición válida para el editor no garantiza que el simulador implemente todas sus selecciones y eventos. `simulador_compatible` marca las cartas que pueden recorrerse con el motor actual; los registros restantes llevan una advertencia en su descripción. No se modifica el motor para ampliar ese soporte en esta carga.

- Disparo medido se ordena como tres disparos seguidos de recarga, dentro de la misma jugada. El PDF indica recargar en ese turno, pero no fija el orden; esta elección de transcripción queda registrada en sus notas.
- Generador copia la definición de la carta anterior, sin copiar sus modificadores individuales; está registrado en sus notas.
- Las cartas iniciales de disparo se identifican como ofensivas para Combo. No se inventa un atributo adicional de tipo de carta.
- Las acciones que dicen “al iniciar” se guardan con `AL_INICIAR_MANO`. El simulador todavía no activa acciones de cartas que aún no fueron seleccionadas.
- No se agregan pasivas, consumibles, enemigos, progresión ni mazos completos: son sistemas distintos a las cartas solicitadas y tienen decisiones abiertas en el PDF.

## Inventario de cartas

| Perfil | Carta | Páginas | Motor de una mano |
| --- | --- | --- | --- |
| principal | Disparo básico (R) | 6 | Recorrido verificado |
| principal | Disparo de cadera (R) | 6 | Recorrido verificado |
| principal | Disparo apuntado (R) | 6 | Recorrido verificado |
| principal | Disparo fuerte (S) | 6 | Recorrido verificado |
| principal | Disparo ráfaga (S) | 6 | Recorrido verificado |
| principal | Disparo frenético (S) | 7 | Recorrido verificado |
| principal | Disparo desesperado (S) | 7 | Recorrido verificado |
| principal | Disparo básico (P) | 7 | Recorrido verificado |
| principal | Disparo medido (P) | 7 | Recorrido verificado |
| principal | Vaciar el cargador (P) | 7 | Recorrido verificado |
| principal | Desenfundado (P) | 7 | Recorrido verificado |
| principal | Defender | 7, 26 | Recorrido verificado |
| principal | Mitigación | 7, 26 | Requiere soporte adicional |
| principal | Elimina bala | 7, 26 | Requiere soporte adicional |
| principal | Escudo gambito | 7, 26, 27 | Recorrido verificado |
| principal | Combo | 7, 26 | Recorrido verificado |
| principal | Hechizo | 7, 26 | Recorrido verificado |
| principal | Magia blanca | 7, 27 | Recorrido verificado |
| principal | Recargar | 7, 12, 27 | Recorrido verificado |
| principal | Recarga rápida | 7, 27, 28 | Recorrido verificado |
| principal | Carga plus | 7, 27 | Recorrido verificado |
| principal | Gambito | 7, 26 | Requiere soporte adicional |
| principal | Cambio calculado | 7, 28 | Requiere soporte adicional |
| respaldo | Respaldo · Ráfaga (R) | 34 | Recorrido verificado |
| respaldo | Respaldo · Desde la cadera (R) | 34 | Recorrido verificado |
| respaldo | Respaldo · Balas FMJ (R) | 34 | Recorrido verificado |
| respaldo | Respaldo · Disparo rápido (P) | 35 | Recorrido verificado |
| respaldo | Respaldo · Disparo concentrado (P) | 35 | Recorrido verificado |
| respaldo | Respaldo · Recarga rápida (P) | 35 | Recorrido verificado |
| respaldo | Respaldo · Cambio táctico (P) | 35 | Recorrido verificado |
| respaldo | Respaldo · Vaciar el cargador (P) | 35, 36 | Recorrido verificado |
| respaldo | Respaldo · Tiro de gracia (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · Tiro de culata (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · Cambio rápido (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · A lo loco (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · Tiro relajado (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · Recarga rápida (S) | 36 | Recorrido verificado |
| respaldo | Respaldo · Disparo cargado (R) | 34 | Requiere soporte adicional |
| respaldo | Respaldo · Recarga rápida (R) | 34 | Recorrido verificado |
| respaldo | Respaldo · Generador | 28, 37 | Recorrido verificado |
| respaldo | Respaldo · Incrementa el daño base de la carta siguiente en 10 | 37 | Recorrido verificado |
| respaldo | Respaldo · Incremento corrupto | 37 | Requiere soporte adicional |
| respaldo | Respaldo · Disparo extra | 26, 37 | Recorrido verificado |
| respaldo | Respaldo · Cantidad corrupta | 37 | Requiere soporte adicional |
| respaldo | Respaldo · Daño corrupto | 37 | Requiere soporte adicional |
| respaldo | Respaldo · Recarga | 37 | Recorrido verificado |

## Definiciones pendientes

| Perfil | Carta | Páginas | Decisión o soporte faltante |
| --- | --- | --- | --- |
| principal | Cambio apurado (R) | 6 | La expresión daño básico × 2 no aclara si son dos disparos o un disparo con daño doble; tampoco indica consumo de balas. |
| principal | Remedir | 7, 27 | El 50% de HP no especifica si se calcula sobre vida actual, máxima o faltante. No se elige una base sin una decisión de diseño. |
| respaldo | Recarga potente (R) | 34 | Solo se especifica +2 al daño de la carta siguiente; falta confirmar si la carta también recarga y cuánto. |
| respaldo | Cambio rápido (R) | 34, 35 | No se define el alcance de todas las cartas en juego: mano propia, ambas manos, mazos o cartas en resolución. |
| respaldo | Balas envenenadas (R) | 35 | El texto dice cada carta ejecutada y también 5 de daño por turno; faltan el disparador definitivo y la duración del veneno. |
| respaldo | Usando recámara (P) | 35 | Requiere comprobar el grupo de arma de la próxima carta. Esa variable no está en el catálogo de condiciones actual. |
| respaldo | Ataque preciso (P) | 35 | Requiere seleccionar y comprobar extremidades; el modelo de objetivo corporal del combate está pendiente. |
| respaldo | Disparo FMJ (P) | 36 | El -20 de resistencia no aclara unidad; las variables del documento usan proporciones de 0 a 1. No se convierte silenciosamente a -0,20. |
| respaldo | A quemarropa (S) | 36 | Debilitado debe afectar solo a la parte impactada en el próximo ataque. Falta el modelo de partes y su selección. |
| respaldo | Mejoras | 37 | El +4 a todo el daño no especifica duración ni momento de activación. |
| respaldo | Repetidor | 28, 37 | El respaldo dice copiar la carta anterior; la tabla de acciones propone volver a resolverla. Falta elegir la semántica. |
| respaldo | Granada | 27, 37 | La tabla ubica el daño de 30 en el turno siguiente; el respaldo ubica allí el +10% recibido por las partes. Falta resolver el momento del daño y el modelo corporal. |

SHA-256 de la fuente: `4ee2bb877d0a77edb17d6faac2d9754e580006120140ebaded4a04e7d4ff86c2`.

## Descripciones de las 25 cartas principales

Las 23 definiciones principales y las dos fichas pendientes tienen textos funcionales breves en `descripcion`. Al resolver Remedir o Cambio apurado, el script ajusta su descripción a la interpretación elegida. La fuente, páginas y decisiones siguen en los metadatos de la semilla, sin ocupar el texto visible de la carta.

Para actualizar **únicamente** las descripciones principales que ya existan en la base, conservando acciones y demás campos:

```sh
docker compose -f compose.local.yml exec -T backend python scripts/seed_shooter_pdf.py --apply --actualizar-descripciones --uri mongodb://mongo:27017 --database cognijuegos_shooter_local
```

Esta opción no inserta cartas ausentes. Informa actualizaciones, textos sin cambios, IDs ausentes y conflictos de versión. Cada actualización incrementa la versión con un filtro sobre la versión leída, para no pisar una edición concurrente.
