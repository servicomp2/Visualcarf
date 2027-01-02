# Un recorrido por la pantalla

Antes de cocinar conviene saber dónde están las ollas. En este capítulo recorremos la ventana de trabajo, zona por zona.

::: objetivos
- Para qué sirve cada zona de la ventana
- Encontrar cualquier cosa del proyecto
- Ocultar y recuperar los paneles
- Guardar, deshacer y moverte con el teclado
:::

## La ventana de trabajo

Con un proyecto abierto verás algo parecido a la {fig:ide-partes}.

@fig ide-partes | La ventana de trabajo. 1: menús. 2: barra de herramientas. 3: caja de herramientas. 4: documentos abiertos. 5: explorador del proyecto. 6: propiedades. 7: barra de estado.

| N.º | Zona | Qué haces en ella |
|---|---|---|
| 1 | Menús | Todo lo que VisualCarf sabe hacer, ordenado por temas |
| 2 | {{Barra de herramientas|barra de herramientas, de VisualCarf}} | Lo que más se usa: crear, guardar, deshacer, ejecutar |
| 3 | {{Caja de herramientas}} | Los controles que se arrastran al formulario |
| 4 | Documentos | Los formularios, tablas e informes abiertos, cada uno en su pestaña |
| 5 | {{Explorador del proyecto}} | Todo lo que hay en tu aplicación |
| 6 | {{Propiedades|propiedades, panel de}} | Cómo es lo que tienes seleccionado y qué hace |
| 7 | {{Barra de estado|barra de estado, de VisualCarf}} | Si hay cambios sin guardar, la conexión y las medidas |

## El explorador: qué hay en tu proyecto

El explorador es el índice de tu aplicación. Muestra los formularios, los informes, los procedimientos y la base de datos con sus tablas. Un **doble clic** abre cada cosa y el **botón derecho** enseña lo que puedes hacer con ella.

La casita junto a un formulario indica que es el primero que se abre. El número junto a una tabla, cuántos registros tiene. Si despliegas una tabla, verás sus campos: la cerradura marca la clave, y la cadena, un campo relacionado con otra tabla.

## La caja de herramientas: las piezas

Los controles están agrupados: comunes, cajas de texto, números y fechas, contenedores, datos, y menús y barras. Con más de treinta piezas, lo más rápido es escribir en **Buscar**: «fec» deja solo las fechas.

Cuando lo que hay en el centro es un informe, esta zona cambia y enseña los campos y los elementos del informe.

## Las propiedades: cómo es y qué hace

@fig propiedades | El panel de propiedades. 1: el control seleccionado. 2: sus propiedades. 3: sus eventos. | 48

Este panel cambia según lo que selecciones. Arriba hay cuatro botones: por categorías, por orden alfabético, **propiedades** (la llave) y **{{eventos|eventos, ver los}}** (el rayo). Abajo, una explicación corta de la propiedad elegida: léela siempre que dudes.

::: consejo
Para ver las propiedades del propio formulario, haz clic en su fondo, donde no haya ningún control.
:::

## El centro: donde se trabaja

Cada cosa que abres aparece en una {{pestaña|pestañas, de documentos}}. Ciérrala con su aspa; no se pierde nada, porque sigue en el explorador.

Los controles que no ocupan sitio, como los menús y los temporizadores, aparecen debajo del formulario, en la {{bandeja}}. Haz clic en ellos para ver sus propiedades.

## Poner y quitar paneles

En el menú **{{Ver|menús, Ver}}** se enseñan y se ocultan la caja de herramientas, el explorador, las propiedades, la lista de errores, el panel de depuración y el asistente. Si un panel «desaparece», búscalo ahí. [[F4]] muestra siempre las propiedades.

## Guardar y deshacer

- **{{Guardar}}**: [[Ctrl+S]]. Un punto junto al nombre del proyecto avisa de que hay cambios sin guardar. En **Configuración > Entorno** puedes pedir que se guarde solo cada cierto tiempo.
- **{{Deshacer}}** y **Rehacer**: [[Ctrl+Z]] y [[Ctrl+Y]].

::: atencion Las tablas no se deshacen
Deshacer funciona con los formularios, los informes y las acciones. Lo que cambias en la **base de datos** (crear o quitar tablas y campos, modificar registros) se aplica en el momento y no tiene vuelta atrás. Antes de un cambio grande haz una copia: {cap:administrar}.
:::

::: saber Qué hay en la carpeta del proyecto
El archivo `.vcarf` contiene los formularios, los informes y las acciones. Con SQLite, `datos.db` contiene las tablas y sus registros. Para llevarte el proyecto a otro equipo, copia la carpeta entera.
:::

::: resumen
- Izquierda, las piezas; centro, el trabajo; derecha, el índice del proyecto y las propiedades.
- El panel de propiedades tiene dos caras: la llave (cómo es) y el rayo (qué hace).
- Lo que se cierra sigue en el explorador; los paneles ocultos vuelven desde el menú Ver.
- Los formularios se deshacen. Los cambios de la base de datos, no.
:::

::: preguntas
1. ¿En qué panel buscas un formulario que has cerrado?
2. ¿Qué diferencia hay entre la llave y el rayo del panel de propiedades?
3. ¿Dónde aparece un temporizador que has puesto en un formulario?
4. Has quitado un campo de una tabla. ¿Lo recuperas con [[Ctrl+Z]]?
:::

::: ejercicios
1. Oculta la caja de herramientas y vuelve a mostrarla.
2. Busca en la caja de herramientas todo lo que tenga que ver con «lista». ¿Cuántas piezas salen?
:::

::: soluciones
**Comprueba lo que sabes.** 1. En el explorador del proyecto. 2. La llave enseña las propiedades y el rayo, los eventos. 3. En la bandeja, debajo del formulario. 4. No: los cambios de la base de datos no se deshacen.

**Ejercicio 1.** **Ver > Caja de herramientas**, dos veces. **Ejercicio 2.** Cinco: Lista desplegable, Lista con búsqueda, Lista, Lista de casillas y Vista de lista.
:::
