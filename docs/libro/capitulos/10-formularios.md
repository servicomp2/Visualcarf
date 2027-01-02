# Diseñar formularios

Un buen formulario se entiende sin explicación. Aprendemos a colocar controles con precisión y a que el resultado quede limpio.

::: objetivos
- Añadir, mover y estirar controles
- Alinear y repartir con las guías y el menú Formato
- Conectar un control con un campo
- Conocer las propiedades del formulario
- Diseñar pensando en quien lo usa
:::

## Añadir controles

Hay cuatro maneras, y las usarás todas:

1. **Arrastrar** la pieza desde la caja de herramientas hasta su sitio.
2. **Doble clic** en la pieza: aparece en el formulario y luego la mueves.
3. **Arrastrar un campo** desde el explorador: se crea el control adecuado, con su etiqueta y ya conectado.
4. **Arrastrar una tabla entera** desde el explorador: se crea una tabla de datos con sus registros.

La tercera es la más rápida para una ficha. Despliega la tabla en el explorador y ve soltando sus campos.

## Seleccionar, mover y estirar

| Para | Haz esto |
|---|---|
| {{Seleccionar varios|controles, seleccionar varios}} | [[Mayús]] + clic, o dibuja un recuadro a su alrededor |
| Mover | Arrastra, o usa las flechas |
| {{Cambiar de tamaño|controles, cambiar el tamaño}} | Arrastra un tirador, o [[Mayús]] + flechas |
| {{Duplicar|controles, duplicar}} | [[Ctrl+D]] |
| Copiar y pegar, también en otro formulario | [[Ctrl+C]] y [[Ctrl+V]] |
| Eliminar | [[Supr]] |
| Mover con total libertad | Mantén [[Alt]] al arrastrar |

Con varios controles seleccionados, el panel de propiedades cambia todos a la vez. Es la forma de poner el mismo tamaño de letra a diez etiquetas.

## Las guías y la cuadrícula

Al mover un control aparecen líneas que avisan de que está alineado con otro, con un borde o a la misma distancia que sus vecinos. Son las **{{guías de alineación}}**: suéltalo cuando aparezcan y quedará perfecto.

@fig guias | La guía indica que la caja está alineada con el botón por la izquierda. | 74

Los puntos del fondo son la **{{cuadrícula}}**; los controles se ajustan a ella. Su tamaño se cambia en **Configuración > Diseñador** y las dos ayudas se apagan en el menú **Ver**.

@fig config-disenador | Las opciones del diseñador. | 72

## El menú Formato

Cuando ya hay varios controles puestos, selecciónalos y deja que el menú **{{Formato|menús, Formato}}** haga el trabajo.

@fig menu-formato | El menú Formato. Alinear, igualar y repartir se activan al seleccionar varios controles. | 62

- **Alinear**: por un lado o por el centro.
- **Igualar**: el mismo ancho o el mismo alto.
- **Repartir**: la misma separación entre todos.
- **Traer al frente** y **Enviar al fondo**: cuando uno tapa a otro.

Las operaciones toman como referencia un control de la selección. Si el resultado no es el que querías, [[Ctrl+Z]].

## Conectar con los datos

Para que un formulario guarde, tiene que saber **dónde**. Son dos pasos:

1. En el formulario, la propiedad **{{Tabla que edita}}** elige la tabla.
2. En cada control, la propiedad **{{Campo|campo, propiedad}}** elige en qué campo se guarda.

Las fichas que genera VisualCarf ya vienen así. Un control sin campo no se guarda: sirve para mostrar algo, para buscar o para hacer una cuenta.

::: atencion Nombre no es Campo
`txtTelefono` es el **nombre** del control, el que usas en las acciones. `telefono` es el **campo** de la tabla. Se pueden parecer, pero son cosas distintas.
:::

## Poner buenos nombres

Cada control nace con un nombre como `btnBoton`. Cámbialo en cuanto lo pongas. Por costumbre se empieza con tres letras que dicen qué es:

| Prefijo | Control | Prefijo | Control |
|---|---|---|---|
| `txt` | Caja de texto | `lst` | Lista |
| `num` | Número | `tbl` | Tabla de datos |
| `fec` | Fecha | `btn` | Botón |
| `chk` | Casilla | `lbl` | Etiqueta |

Dentro de un mes, `btnGuardar` seguirá diciendo algo; `btnBoton7`, no. Si cambias el nombre más tarde, VisualCarf lo corrige en las acciones y en las fórmulas.

## Las propiedades del formulario

Haz clic en el fondo para verlas.

@fig propiedades-formulario | Las propiedades del formulario. | 46

Las más usadas son el **Título**, el **Tipo de borde**, el **Estado inicial** (normal o maximizada) y dos que deciden cómo se llega a él: **{{Aparece en el menú}}** y **Formulario de inicio**. En el {cap:aspecto} veremos las de la ventana y en el {cap:controles-ref} está la lista completa.

## El orden del tabulador

Quien escribe mucho no usa el ratón: pasa de una casilla a otra con el tabulador. La propiedad **{{Orden de tabulación}}** dice en qué orden. Después de mover controles, ejecuta y recorre el formulario entero con el tabulador: tiene que seguir el orden en que se lee.

## Seis reglas para un formulario limpio

1. **Una tarea por ventana.** Si hace dos cosas, son dos formularios.
2. **De arriba abajo y de izquierda a derecha**, en el orden en que la gente dicta los datos.
3. **Etiqueta encima del control**, siempre igual.
4. **El tamaño habla.** Una caja para un código de cinco letras no mide lo mismo que la de una dirección.
5. **Un solo botón principal**, abajo a la derecha. Lo peligroso, lejos de él.
6. **Espacio.** Lo que va junto se pone junto; lo demás se separa.

::: resumen
- Arrastrar un campo desde el explorador crea el control ya conectado.
- Las guías y el menú Formato dejan todo alineado sin medir.
- **Tabla que edita** en el formulario y **Campo** en cada control: así se guarda.
- Pon nombre a los controles desde el primer día.
:::

::: preguntas
1. Tienes cinco botones de anchos distintos. ¿Cómo los igualas?
2. Un control no guarda lo que se escribe en él. ¿Qué propiedad miras primero?
3. ¿Cómo mueves un control un solo píxel, sin que se pegue a la cuadrícula?
:::

::: ejercicios
1. Haz a mano una ficha de productos, arrastrando los campos desde el explorador. Compárala con la que generó VisualCarf.
2. Coloca tres botones iguales, alineados arriba y con la misma separación, sin usar las guías.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Se seleccionan y **Formato > Igualar ancho**. 2. **Campo**, y después **Tabla que edita** en el formulario. 3. Con [[Alt]] al arrastrar.

**Ejercicio 2.** Selecciona los tres: **Igualar ancho**, **Igualar alto**, **Alinear arriba** y **Repartir en horizontal**.
:::
