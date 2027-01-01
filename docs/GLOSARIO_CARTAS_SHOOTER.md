# Glosario de cartas del Shooter

Las cartas usan una línea por acción. La primera línea se resuelve primero. Cada línea indica qué cambia, a quién afecta y cuándo se aplica. La descripción, el catálogo, las pruebas y el historial del simulador deben expresar la misma regla.

## Grilla de términos

| Término | Regla |
| --- | --- |
| **Dispara N veces** | N es la cantidad de disparos que solicita la carta antes de los modificadores. Con munición para menos disparos, salen los que alcance a pagar el cargador. Si la ráfaga queda vacía, se informa «Ataque vacío». |
| **Dispara N veces más / menos** | Suma o resta N a la cantidad de disparos solicitados. El resultado tiene un mínimo de cero. La capacidad del cargador se conserva. |
| **Dispara N veces gratis** / **Disparos gratuitos** | Esos disparos salen con costo cero, incluso si el cargador está vacío o se agota durante la ráfaga. Los disparos normales siguen su límite de munición. |
| **Suma N / resta N** | Agrega o quita N unidades de la variable indicada. La descripción debe nombrar la variable y su unidad cuando haga falta. |
| **Multiplica por N / duplica** | Multiplica la variable indicada por N. Los multiplicadores stackeables se encadenan. Recarga rápida ×2 y Combo ×2 dan ×4 en disparos solicitados. |
| **Fija en N** | Reemplaza la variable por N. En una misma variable, el motor aplica las fijaciones, luego los multiplicadores y finalmente las sumas y restas. |
| **Stackeable** | Puede quedar pendiente hasta su disparador o seguir activo durante la ventana indicada. Cada copia compatible se acumula. El texto indica si dura hasta el próximo ataque o durante el resto de la mano. |
| **Temporal** | Solo vale en el turno indicado. Los efectos que dicen «turno siguiente» vencen al cerrarlo aunque nadie juegue la carta que los activa. Reaplicar la misma acción temporal reemplaza su instancia anterior. |
| **Este turno / turno siguiente** | «Este turno» es el de la jugada que aplica el efecto. «Turno siguiente» es el turno inmediatamente posterior dentro de la misma mano. |
| **Próximo ataque** | Primera ráfaga propia que produce al menos un disparo real. Una ráfaga vacía conserva los buffs pendientes. Un disparo fallido cuenta como disparo real. |
| **Resto de la mano** | Desde que se aplica el efecto hasta el cierre de esa mano. Los buffs pendientes y temporales también vencen al cerrar la mano. Las pasivas base siguen disponibles. |
| **Carta rival revelada** | Carta que el rival comprometió y reveló en el turno indicado. Si pasó, la condición «si es ofensiva» no se cumple. |
| **Daño base** | Valor de referencia del arma o ataque. Un modificador del daño base se aplica en esa etapa del cálculo. |
| **Daño final por impacto** | Daño de cada impacto después de aplicar los modificadores del atacante y antes de la defensa del blanco. Los textos de las cartas expresan el daño por impacto en esta etapa, salvo que nombren explícitamente el daño base. |
| **Daño causado** | En el historial, muestra el daño después de aplicar la defensa del rival. La vida al inicio y al cierre se muestra por separado. |
| **Precisión del X % por disparo** | Cada disparo tiene su propia tirada de acierto. Un fallo consume el costo normal de munición del disparo. |
| **Bloquea** | Anula el daño indicado dentro de la ventana de la carta. La carta debe indicar qué daño cubre. |
| **Reduce el daño / mitiga** | Reduce el valor indicado. La descripción precisa si modifica el daño base, el daño final o el daño recibido. |
| **Capacidad del cargador / munición** | La capacidad es el máximo efectivo. La munición son las balas disponibles. Un aumento de capacidad agrega espacio. «Dispara N veces menos» modifica la ráfaga. |
| **Llena el cargador** | Repone la munición hasta la capacidad efectiva del arma indicada. Si la carta solo dice «arma equipada», afecta el arma equipada al ejecutar esa línea. |
| **Equipo automático** | El tipo de arma de la carta determina el arma usada al revelarla. Las cartas vigentes describen sus acciones sin agregar un paso de cambio manual. |

## Códigos y colores del panel

Cada entrada incluye el booleano `mostrar`. Con `true` se resaltan sus coincidencias y aparece la definición al pasar el cursor o enfocar. Con `false` el texto permanece visible sin resaltado. El selector **Glosario** está en la barra superior del Shooter y guarda la selección en el navegador. La selección inicial activa Disparos gratuitos, Stackeable, Temporal, Multiplicar, Resto de la mano, Bloquear y Llenar el cargador. Las descripciones se centran y cada oración ocupa una línea.

La colección [glosario.js](../frontend/shooter/src/compartido/glosario/glosario.js) define el identificador, el color, los sinónimos y la explicación de cada término. En el simulador se usa la misma colección para las cartas en mano, las ofertas, el historial, los buffs y las descripciones del editor de grafos.

| Sintaxis | Qué se muestra |
| --- | --- |
| `[[stackeable]]` | La etiqueta habitual «Stackeable» con su color y definición. |
| `[[gratuito|2 disparos gratis]]` | «2 disparos gratis» con el color y la definición de los disparos gratuitos. |
| `[[dano-base|daño base del rifle]]` | El texto exacto con el color y la definición de daño base. |

El texto plano del catálogo también funciona. El simulador reconoce las frases y las convierte a los mismos códigos al mostrarlas. Para una frase que pueda tener más de un significado, el código explícito especifica el término deseado. Un código desconocido se conserva como texto. Los saltos de línea se mantienen.

## Aplicación a las cartas

| Carta | Texto y efecto |
| --- | --- |
| **Vaciar el cargador (P)** | Dispara 6 veces con el 50 % del daño base de la pistola por impacto. El límite normal de munición sigue vigente. |
| **Disparo medido (P)** | Primera línea: dispara 3 veces con el daño base de la pistola por impacto. Segunda línea: llena el cargador de la pistola, incluso si la primera acción quedó vacía. |
| **Gambito** | Temporal. Solo en el turno siguiente, si el rival revela una carta ofensiva, duplica el daño final por impacto del primer ataque propio. |
| **Elimina bala / Mitigación** | Temporales. Solo en el turno siguiente, si el rival revela una ofensiva, se le resta un disparo o se reduce a la mitad su daño base por impacto, respectivamente. |
| **Magia blanca** | Stackeable. Aumenta un 50 % el daño final por impacto y hace que los ataques disparen 2 veces menos durante el resto de la mano. Cada efecto ocupa su línea. |
| **Escudo gambito** | Bloquea los disparos del turno. La segunda línea concede 2 disparos gratuitos, stackeables, para el próximo ataque propio si se produjo un bloqueo. |
| **Recarga rápida** | Llena el cargador del arma equipada en la primera línea. La segunda duplica los disparos del próximo ataque y la tercera fija su precisión en 50 %. |
| **Carga plus** | Stackeable. Aumenta en 2 la capacidad de todos los cargadores durante el resto de la mano. |
| **Desenfundado (P) / Disparo desesperado (S)** | Usan el arma de su tipo mediante el equipamiento automático. La acción de la carta es el disparo. |

## Pendientes de diseño

- **Remedir.** Definir si el 50 % de curación usa vida máxima, actual o faltante.
- **Cambio apurado (R).** Definir si resuelve dos disparos normales o uno con daño doble.
- **Cambio calculado.** Queda fuera del flujo automático mientras dependa de buscar cartas de cambio manual.
