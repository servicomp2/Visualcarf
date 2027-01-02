# Aspecto, anclas y ventanas

Una aplicación cuidada inspira confianza. Este capítulo trata de colores, de ventanas que se estiran bien y del tema de toda la aplicación.

::: objetivos
- Cambiar colores, letras y bordes
- Elegir el tema y el color de la aplicación
- Usar las anclas para que todo se adapte
- Decidir cómo se comporta cada ventana
:::

## El tema: un cambio para todo

Antes de pintar nada, entra en **Proyecto > {{Propiedades de la aplicación}}**.

@fig config-aplicacion | El nombre, el icono, la navegación y el tema de tu aplicación. | 78

El **{{Tema|tema, de la aplicación}}** (claro, oscuro o el del sistema) y el **Color principal** se aplican a todos los formularios a la vez. Con el color de tu marca ahí, los botones, las selecciones y los realces lo toman solos.

La regla es simple: **lo que dejas vacío sigue al tema**. Si mañana cambias el color principal, todo cambia con él, menos lo que pintaste a mano.

## El aspecto de un control

En **Propiedades > {{Apariencia}}** están el color de texto y de fondo, la fuente, el tamaño, el borde, las esquinas, la sombra, la opacidad, el relleno y el cursor.

::: consejo Menos es más
Dos tamaños de letra, un color principal y uno para avisar. Antes de añadir un tercero, pregúntate qué información da. Si no da ninguna, sobra.
:::

Cuida el contraste: un gris claro sobre blanco se ve elegante en tu pantalla y es ilegible en una oficina con sol. Y no uses solo el color para decir algo: hay quien no distingue el rojo del verde. Acompáñalo de una palabra.

## Las anclas

Ejecuta un formulario y agranda la ventana. ¿Se queda todo arriba a la izquierda, con un hueco enorme? Se resuelve con las {{anclas}}.

Un ancla es un borde del que el control no se separa. Un control recién puesto está sujeto **arriba y a la izquierda**.

| Anclas | Al agrandar la ventana |
|---|---|
| Arriba, izquierda | No se mueve |
| Abajo, derecha | Sigue a la esquina |
| Arriba, izquierda, derecha | Se **estira** a lo ancho |
| Las cuatro | Se estira en todas direcciones |

::: practica Una ficha que se adapta
1. Abre `frmFacturasFicha`.
2. Selecciona `tblLineas` y marca las **cuatro** anclas.
3. En **Guardar** y **Cancelar** deja **abajo** y **derecha**.
4. En **Eliminar**, **abajo** e **izquierda**.
5. Ejecuta y estira la ventana.
:::

Los formularios que genera VisualCarf ya llevan anclas: mira las suyas y aprenderás cómo se hace.

## La ventana

| Propiedad | Para qué |
|---|---|
| **Tipo de borde** | **Redimensionable**, **Tamaño fijo** o **Sin borde ni título** |
| **Ancho mínimo** y **Alto mínimo** | Que no se pueda encoger hasta tapar los controles |
| **Estado inicial** | Normal o maximizada |
| **Siempre encima** | Una calculadora, un cronómetro |
| **{{Se abre}}** | En su propia ventana o dentro de la que lo abre |
| **{{Bloquea la anterior|ventana, que bloquea la anterior}}** | Hay que cerrarla para seguir con la otra |
| **Icono** y **Barra de título** | Lo que se lee arriba |

¿En su propia ventana o dentro? Un **listado** queda bien dentro: se pasa de uno a otro como en un navegador. Una **ficha** se abre en su propia ventana y bloquea la anterior, para que nadie deje un cambio a medias.

## El icono junto al reloj

En las propiedades de la aplicación, **{{Icono junto al reloj}}** deja un icono en la barra del sistema. Puedes decidir que la aplicación siga ahí al cerrar la ventana, algo útil para un programa que avisa de citas.

::: saber En Linux
Necesita la biblioteca `libayatana-appindicator3-1`. Algunos escritorios, como GNOME, piden además una extensión. Si falta, la aplicación funciona igual y se cierra de la forma normal.
:::

::: resumen
- El tema y el color principal cambian toda la aplicación; lo que dejas vacío los sigue.
- Dos anclas opuestas estiran el control; una sola lo arrastra.
- Pon medidas mínimas a las ventanas que se estiran.
- Los listados, dentro; las fichas, en su ventana.
:::

::: preguntas
1. Pintaste un botón de azul y cambias el color principal. ¿Cambia el botón?
2. ¿Qué anclas lleva una caja de observaciones que debe crecer solo a lo ancho?
3. ¿Qué dos propiedades evitan que una ventana se encoja demasiado?
:::

::: ejercicios
1. Pon el color de tu marca y un icono propio a «Mi Tienda».
2. Haz que el listado de productos ocupe siempre toda la ventana.
:::

::: soluciones
**Comprueba lo que sabes.** 1. No: lo que se pinta a mano no sigue al tema. 2. Arriba, izquierda y derecha. 3. **Ancho mínimo** y **Alto mínimo**.

**Ejercicio 1.** **Proyecto > Propiedades de la aplicación**: **Elegir…** el icono y **Color principal**. **Ejercicio 2.** `tblProductos` con las cuatro anclas.
:::
