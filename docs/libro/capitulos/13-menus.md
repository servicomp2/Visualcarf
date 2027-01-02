# Menús, barras y piezas que se repiten

Con varios formularios hace falta un camino entre ellos. Y cuando algo se repite, conviene hacerlo una vez.

::: objetivos
- Navegar con la lista lateral
- Crear menús con iconos y atajos
- Añadir barras y menús contextuales
- Heredar controles de otro formulario
- Guardar tus propios controles
:::

## La lista lateral

Sin hacer nada, una aplicación con varios formularios enseña una **{{lista lateral}}**. Aparecen en ella los que tienen marcada la propiedad **Aparece en el menú**, con su **Título**. Las fichas no la llevan: se abren desde su listado.

@fig app-resumen | La lista lateral de «Mi Tienda», con el resumen abierto. | 84

Si prefieres un menú clásico, quítala en **Propiedades de la aplicación > Navegación**.

## Crear un menú

::: practica El menú principal
1. Arrastra un **Menú** al formulario. Aparece en la bandeja.
2. Haz doble clic en él para abrir el {{editor de menús}}.
3. Pulsa **Empezar con los habituales**, o crea los elementos con el botón **+**.
4. En cada elemento escribe su **Texto** y, si quieres, elige un **Icono** y un **Atajo**.
5. En **Al pulsar**, añade lo que hace: por ejemplo, **Abrir un formulario**.
6. Pulsa **Aceptar**.
:::

@fig editor-menu | El editor de menús. Las flechas cambian el orden y el nivel. | 82

Un {{atajo|atajos de teclado, en tus menús}} se escribe así: `Ctrl+N`, `Alt+F4` o `F5`. Respeta los que todo el mundo conoce: [[Ctrl+S]] para guardar, [[Ctrl+P]] para imprimir, [[F1]] para la ayuda.

@fig bandeja | Un formulario con menú y barra de estado. Debajo, en la bandeja, los tres controles que no ocupan sitio. | 66

## El menú contextual

El {{menú contextual}} sale con el botón derecho. Se crea igual, con su propio editor, y después se **asigna**: en cada control, en la propiedad **Menú contextual**, eliges cuál se abre.

Un buen menú contextual sobre una tabla de datos ofrece abrir, duplicar y eliminar. Nunca pongas ahí algo que no esté también en otro sitio: mucha gente no usa el botón derecho.

## Las barras

- **{{Barra de herramientas|barra de herramientas, control}}**: botones con icono debajo del menú. Pon solo lo que se usa a diario.
- **{{Barra de estado|barra de estado, control}}**: una línea abajo para avisos tranquilos. Cambia su texto con la acción **Poner un valor en**: «Usuario: `{nombre_usuario}`».

## Heredar de otro formulario

Todas tus ventanas llevan el logotipo y la misma fila de botones. Puedes copiarlos, y repetir el cambio en doce sitios cuando haya uno. O puedes {{heredar|heredar, formularios}}:

1. Crea un formulario `frmBase` con lo común. Desmarca **Aparece en el menú**.
2. En los demás, pon `frmBase` en la propiedad **{{Hereda de}}**.

Lo heredado se ve atenuado y se cambia en su origen: un doble clic te lleva allí. Lo que cambies en `frmBase` cambia en todos, y también se heredan sus acciones.

## Tus propios controles

¿Repites siempre calle, número, ciudad y código postal? Selecciónalos y usa **Formato > {{Guardar como control propio…|control propio}}**. Aparecerá en la caja de herramientas, en **Mis controles**, con sus propiedades y sus acciones.

| | Heredar | Control propio |
|---|---|---|
| Qué se repite | Toda la base de una ventana | Un grupo de controles |
| Si cambias el original | Cambian todos | Cada copia es independiente |
| Úsalo para | Encabezados, botones comunes | Direcciones, buscadores |

::: resumen
- La lista lateral sale sola; **Aparece en el menú** decide quién está en ella.
- El menú, el contextual y las barras se editan con doble clic en la bandeja.
- Heredar mantiene todo igual; un control propio es un punto de partida.
:::

::: preguntas
1. ¿Por qué `frmClientesFicha` no está en la lista lateral?
2. Has creado un menú contextual y no aparece al pulsar el botón derecho. ¿Qué falta?
3. Quieres que un cambio en el encabezado llegue a diez ventanas. ¿Herencia o control propio?
:::

::: ejercicios
1. Ponle a «Mi Tienda» un menú **Archivo** con **Salir** ([[Ctrl+Q]]) y otro **Ver** con los listados.
2. Crea un formulario base con el nombre de la tienda y haz que los tres listados hereden de él.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Porque tiene sin marcar **Aparece en el menú**: se abre desde su listado. 2. Asignarlo en la propiedad **Menú contextual** del control o del formulario. 3. Herencia.

**Ejercicio 1.** En **Salir**, la acción **Salir de la aplicación**; en cada listado, **Abrir un formulario**. **Ejercicio 2.** `frmBase` con una etiqueta y, en cada listado, **Hereda de**: `frmBase`.
:::
