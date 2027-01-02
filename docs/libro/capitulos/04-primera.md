# Tu primera aplicación

Vamos a hacerla funcionar. En menos de un cuarto de hora tendrás una aplicación que guarda, busca y cambia clientes.

::: objetivos
- Crear un proyecto
- Crear una tabla y escribir registros
- Generar las pantallas con un botón
- Ejecutar la aplicación y usarla
- Hacer que un botón salude
:::

## Crear el proyecto

::: practica Un proyecto llamado «Mi Tienda»
1. Abre VisualCarf. En **Nombre** escribe `Mi Tienda`.
2. En **Guardar en**, deja la carpeta que propone o pulsa **Elegir…**.
3. En la base de datos, deja **SQLite**. Guarda todo en un archivo y no hay que instalar nada.
4. Pulsa **{{Crear proyecto|proyecto, crear un}}**.
:::

@fig proyecto-vacio | El proyecto recién creado. Todavía no tiene tablas ni formularios. | 88

## Crear la tabla de clientes

Una aplicación de datos se empieza por los datos. ¿Qué queremos saber de cada cliente? Su nombre, su teléfono, su correo, su ciudad y si sigue activo.

::: practica La tabla «clientes»
1. Pulsa **{{Tabla nueva|tabla, crear una}}** en la barra de herramientas.
2. En **Nombre** escribe `clientes`.
3. El campo `id` ya está puesto: es la clave, que se numera sola. No lo toques.
4. En la segunda fila escribe `nombre`, deja el tipo **Texto** y marca **Obligatorio**.
5. Pulsa **Añadir campo** y crea `telefono`, `correo` y `ciudad`, de tipo **Texto**.
6. Añade `activo` y elige el tipo **Sí / No**.
7. Pulsa **Crear tabla**.
:::

@fig tabla-nueva | La tabla «clientes» antes de crearla. 1: nombre. 2: cada campo. 3: su tipo. 4: si es obligatorio. 5: crear la tabla. | 92

::: consejo Nombres sin sorpresas
Escribe los nombres de tablas y campos en minúsculas, sin espacios ni acentos: `telefono`, `fecha_nacimiento`. Lo que lea la gente en la pantalla sí llevará sus acentos: eso se decide aparte.
:::

## Escribir el primer registro

La tabla se abre en la pestaña **{{Registros}}**. Pulsa **Agregar fila** y escribe los datos de Ana Pérez. Al salir de la fila se guarda sola. El número de `id` lo pone la base de datos.

@fig registros-primero | El primer registro de la tabla. | 92

## Generar las pantallas

Podrías dibujar cada ventana a mano, y en el {cap:formularios} aprenderás a hacerlo. Pero un listado y una ficha son tan habituales que VisualCarf los hace por ti.

Con la tabla abierta, pulsa **{{Generar pantallas}}**. Aparecen dos formularios en el explorador:

- `frmClientes`, el **{{listado}}**: una tabla con buscador y un botón **Nuevo**.
- `frmClientesFicha`, la **{{ficha}}**: un formulario para crear, cambiar y eliminar un cliente.

@fig listado-diseno | El listado generado, en el diseñador. | 88

@fig ficha-diseno | La ficha generada. Cada campo de la tabla tiene su control. | 78

No son especiales: son formularios normales, y puedes cambiarlos como cualquier otro.

## Ejecutar

Pulsa **{{Ejecutar}}** o [[F5]]. Se abre tu aplicación, de verdad, en su propia ventana.

@fig app-listado | «Mi Tienda» en marcha, con más formularios en la lista lateral que los que tienes ahora. | 88

Prueba esto sin miedo:

1. Pulsa **Nuevo**, rellena los datos de otra persona y pulsa **Guardar**.
2. Haz doble clic en un cliente, cambia su ciudad y guarda.
3. Escribe parte de un nombre en **Buscar**.
4. Intenta guardar un cliente sin nombre. La aplicación te dice qué falta.

Para volver al diseño, cierra la ventana o pulsa **Detener** ([[Mayús+F5]]).

::: saber ¿Dónde se guardan estos datos?
Mientras diseñas, la aplicación usa la base de datos del proyecto: lo que escribas al probar aparece también en la pestaña Registros. Cuando la instales en otro equipo empezará vacía.
:::

## Hacer que algo responda

Hasta ahora no has dicho qué hace nada: venía hecho. Vamos a crear un formulario a mano y a darle vida.

::: practica Un botón que saluda
1. Pulsa [[Ctrl+N]] para crear un {{formulario nuevo|formulario, crear un}}.
2. Desde la caja de herramientas, arrastra una **Etiqueta**, una **Caja de texto** y un **Botón**.
3. Selecciona la etiqueta y, en **Propiedades**, pon en **Texto** `¿Cómo te llamas?`.
4. Selecciona la caja y cambia **Nombre** por `txtNombre`.
5. Selecciona el botón, cambia **Nombre** por `btnSaludar` y **Texto** por `Saludar`.
6. Haz **doble clic en el botón**. Se abren sus eventos, en **Al pulsar**.
7. Pulsa **Añadir acción** y elige **Mostrar un mensaje**.
8. En el título escribe `Saludo` y en el texto, `¡Hola, {txtNombre}!`.
:::

@fig saludo-diseno | El formulario, con el botón seleccionado. | 78

@fig accion-mensaje | La acción del botón. Lo que va entre llaves se cambia por lo que haya en ese control. | 46

Las llaves son la clave de todo: `{txtNombre}` significa «lo que haya escrito en `txtNombre`». En vez de escribirlo puedes pulsar el botón **+** y elegirlo.

Para verlo, clic en el fondo del formulario, marca **{{Formulario de inicio}}** en sus propiedades y pulsa [[F5]].

@fig app-saludo | El resultado, después de escribir «Ana» y pulsar el botón. | 56

Acabas de programar. Un **control** (el botón), un **evento** (al pulsar) y una **acción** (mostrar un mensaje). Todo lo demás es combinar esas tres cosas.

::: resumen
- El orden natural es: proyecto, tablas, pantallas, acciones.
- **Generar pantallas** crea el listado y la ficha de una tabla.
- [[F5]] ejecuta la aplicación real y [[Mayús+F5]] la detiene.
- Doble clic en un control abre sus eventos; ahí se añaden acciones.
- `{nombreDelControl}` se cambia por lo que contenga ese control.
:::

::: preguntas
1. ¿Quién escribe el valor del campo `id`?
2. ¿Qué dos formularios crea **Generar pantallas**?
3. Si el mensaje dijera `Hola, txtNombre`, sin llaves, ¿qué se vería?
:::

::: ejercicios
1. Añade al formulario de saludo una caja `txtCiudad` y haz que el mensaje diga «¡Hola, Ana de Mérida!».
2. Crea la tabla `productos` con `nombre` (obligatorio), `precio` (número decimal) y `existencia` (número entero). Genera sus pantallas. La usaremos en todo el libro.
:::

::: soluciones
**Comprueba lo que sabes.** 1. La base de datos: se numera solo. 2. Un listado y una ficha. 3. «Hola, txtNombre», tal cual: sin llaves es solo texto.

**Ejercicio 1.** El texto del mensaje es `¡Hola, {txtNombre} de {txtCiudad}!`. **Ejercicio 2.** Tabla nueva, tres campos, **Crear tabla**, **Generar pantallas**.
:::
