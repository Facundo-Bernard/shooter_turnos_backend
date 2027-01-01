# Plan de componentes de Shooter y las herramientas narrativas

Este plan continúa la [mejora del administrador](PLAN_MEJORA_SHOOTER.md) una vez aplicado Bootstrap. La prioridad es reutilizar comportamiento y reducir los puentes entre React, el DOM y las llamadas HTTP. Las firmas propuestas sirven para la siguiente implementación.

## Componentes compartidos

Ampliar las piezas que ya se usan en el editor. Los editores conservan el borrador, la selección y el envío. Los componentes compartidos reciben datos y callbacks y renderizan el HTML de Bootstrap.

| Pieza | Props propuestas | Primer uso |
| --- | --- | --- |
| `Panel` | `as`, `className`, `children` y atributos HTML | Marco de Armas e Ítems. Componer título, acciones y contenido como hijos. |
| `Boton` | `type='button'`, `principal=false`, `disabled`, `onClick`, `children` y atributos del botón | Guardar Armas o Ítems. El formulario calcula si el botón está habilitado y presenta el estado de guardado. |
| `Tabla` | `nombre`, `children` | Variables y Acciones. Mantener `caption`, `thead` y `tbody` explícitos en el llamador, con un contenedor que permita desplazamiento horizontal. |
| `Campo` | `id`, `titulo`, `ayuda`, `error`, `children` | Nombre de Arma y título de Carta. Asociar etiqueta, ayuda y error por ID; `Entrada` y `Selector` reciben los atributos del control. |
| `EstadoVista` | `estado: 'cargando' \| 'vacio' \| 'error'`, `mensaje`, `onReintentar?` | Listados de Armas y Cartas. El llamador decide cuándo mostrar el estado y cómo reintentar. |

[Panel, Boton y Tabla existentes](../frontend/shooter/src/compartido/ui/Panel.jsx), [Campo y controles existentes](../frontend/shooter/src/compartido/autoria/CamposShooter.jsx), [tabla de Variables](../frontend/shooter/src/vistas/catalogos/CatalogosShooter.jsx).

Ejemplo de composición para el editor de Armas. El formulario calcula `descripcionNombre` a partir de los mensajes visibles para referenciarlos en el control.

```jsx
<Panel as="form" onSubmit={guardar} aria-labelledby="titulo-arma">
  <h2 id="titulo-arma">Editar arma</h2>
  <Campo id="arma-nombre" titulo="Nombre" error={errores.nombre}>
    <Entrada
      id="arma-nombre"
      value={borrador.nombre}
      onChange={evento => cambiarNombre(evento.target.value)}
      aria-invalid={errores.nombre ? true : undefined}
      aria-describedby={descripcionNombre}
    />
  </Campo>
  <Boton type="submit" principal disabled={guardando}>Guardar</Boton>
</Panel>
```

Reservar las piezas de dominio para sus vistas. `EditorCarta` y `DiagramaNodos` ya reciben datos y callbacks. Mantener las columnas, los campos de esquema y el lienzo en sus respectivos módulos. Extraer un componente compartido cuando dos vistas necesiten el mismo comportamiento y puedan llamar a la misma interfaz sin reglas propias de otra sección.

## Orden de extracción y verificación

| Prioridad | Cambio | Criterio de cierre |
| --- | --- | --- |
| 1 · Armas y cliente HTTP | Dividir Armas en `ArmasContenido` para carga y guardado, y un formulario controlado con `borrador`, `errores`, `guardando`, `onChange`, `onSubmit` y `onCancel`. Retirar el montaje `armasControlador` cuando React sea dueño de la lista y del formulario. Llevar sus llamadas al cliente de `api.js` con soporte para `FormData`, `AbortSignal` y errores con código HTTP. | Crear, editar, subir imagen y paginar. Un reintento tras un guardado fallido reutiliza la imagen ya subida. Un `409` conserva el borrador. Cambiar o quitar el archivo libera su URL temporal. |
| 2 · Cartas, efectos e ítems | Reutilizar el marco y los estados de vista. Mantener `EditorCarta` con su API de borrador y `CamposShooter` como origen de los controles de esquema. Mantener las peticiones de cada sección en su contenedor. | Validar y editar una carta con acciones ordenadas, un efecto y un ítem. El `422` queda asociado al campo correspondiente y se distinguen carga, vacío y error. |
| 3 · Mapas | Pasar la plantilla y sus ajustes a estado React. Usar `LienzoMapa({plantilla, herramienta, zoom, onPintar})` como límite propuesto. La ref del lienzo maneja dibujo y puntero. Extraer persistencia a `api.js` y generación a funciones que admitan una semilla fija. Sustituir `.stat strong`, `[data-p]` e IDs de métricas cuando se migre su renderizado. | Guardar un heatmap, generar una instancia y reanudarla con `?tab=mapas&mapa=…`. Verificar pasajes recíprocos y salida alcanzable con una semilla fija. |
| 4 · Simulador | Conservar el estado de sesión en `sesionMesa.js`. Levantar configuración y traza al contenedor común. Proponer `Preparacion({configuracion, onChange, onIniciar})` y controlar el grafo con `DiagramaNodos({grafo, seleccionado, onSeleccionar, activo, visitados})`. Migrar por tramo desde `simuladorControlador`, retirando sus selectores, portales y puentes de `window` al sustituir cada consumidor. Mantener la liberación de sesión con `keepalive`. | Un replay con semilla fija conserva la secuencia de nodos y el resultado. Ir a otra pestaña y volver conserva la mesa. Probar Mano, Combate, rival manual y automático, cierre y reintento. |

[Armas](../frontend/shooter/src/vistas/armas/Armas.jsx), [cliente HTTP](../frontend/shooter/src/compartido/datos/api.js), [estado del editor de mapas](../frontend/shooter/src/vistas/mapas/useMapa.js), [diagrama](../frontend/shooter/src/compartido/grafos/DiagramaNodos.jsx), [montaje del simulador](../frontend/shooter/src/main.jsx), [estado de sesión](../frontend/shooter/src/vistas/simulador/mesa/sesionMesa.js).

En cada entrega correr `npm run lint`, `npm test` y `npm run build` en `frontend/shooter`. Revisar la vista a 1440 y 390 px, recorrerla con teclado y comprobar la entrada por URL y Atrás. Antes de retirar un selector o global, verificar sus referencias en fuente, incluidos el montaje y los artefactos que se vuelven a compilar.

## Herramientas narrativas

Aplicar el mismo orden en el banco de pruebas y la demo pública. Ambos ya comparten Bootstrap, el tema y los estilos narrativos comunes. Para los renderizadores, empezar con bloques pequeños que devuelvan HTML a partir de datos explícitos.

| Pieza propuesta | Entradas | Criterio de cierre |
| --- | --- | --- |
| Barra de estado | `motor`, `fase`, `mes`, `estado` | Mostrar el mismo estado en ambas herramientas con el vocabulario del servidor. |
| Opción narrativa | `id`, `texto`, `disponible`, `motivo`, `accion` | Mantener los datos escapados, la etiqueta accesible y una sola activación por clic. Usar un identificador de interacción y reservar `.card` para la presentación. |
| Recursos y afinidad | `items`, cada uno con `id`, `etiqueta`, `valor`, `limite` y `variacion` si corresponde | Reusar la presentación sin compartir solicitudes ni el estado de sesión entre el banco de pruebas y el invitado público. |

[Banco narrativo](../app/static/admin/test-narrativo.html), [demo narrativa](../app/static/demo-narrativo.html).

## Shell de la Torre de Control

El repositorio contiene el HTML de entrada, los archivos compilados del shell general y la fuente de `<shooter-panel>`. La fuente del shell vive en el repositorio del frontend de la Torre. Su migración requiere ese repositorio para reconstruir las entradas moderna y legacy y actualizar las referencias del HTML. Conservar el montaje del componente, la navegación `/admin/juegos?seccion=shooter&tab=…` y el contrato de sesión. Verificar acceso directo, recarga y regreso desde el shell después de actualizar su build.

[Entrada del administrador](../app/static/admin/index.html), [contrato de montaje](SIMULADOR_MANO.md), [pruebas de rutas y estáticos](../tests/test_admin_static_serving.py).
