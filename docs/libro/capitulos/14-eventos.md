# Eventos y acciones

Hasta aquí la aplicación tiene cara. Ahora le damos carácter: le diremos qué hacer y cuándo.

::: objetivos
- Encontrar el evento adecuado
- Encadenar varias acciones
- Usar los datos de los controles con llaves
- Abrir formularios y pasarles datos
- Hacer algo al abrir, al guardar y al cerrar
:::

## Cuándo y qué

Toda la lógica de una aplicación cabe en una frase con dos huecos:

::: ejemplo La frase
**Cuando** ocurra *esto* (el evento), **haz** *estas cosas, en este orden* (las acciones).
:::

Selecciona un control y pulsa el rayo del panel de propiedades, o haz doble clic en él. Verás sus eventos, cada uno con su lista de acciones.

@fig eventos | Los eventos de un botón. Cada uno admite todas las acciones que necesites. | 42

## Los eventos que más usarás

| Evento | Ocurre | Sirve para |
|---|---|---|
| **{{Al pulsar}}** | Al hacer clic en un botón, un enlace o una imagen | Casi todo |
| **{{Al cambiar}}** | Cuando el dato cambia | Recalcular, filtrar |
| **{{Al salir}}** | Cuando el cursor deja el control | Buscar el cliente de ese código |
| **{{Al elegir un registro}}** | Al seleccionar una fila de una tabla | Enseñar sus detalles |
| **{{Al pulsar una tecla}}** | En un control que recibe el teclado | `{tecla}` dice cuál: Intro, Esc, F2… |
| **{{En cada tick}}** | Cada vez que se cumple el intervalo de un temporizador | Relojes, refrescos |

Hay también eventos del ratón (al llegar, al irse, al mover) y **{{Al soltar encima}}**, para arrastrar una cosa sobre otra. Están todos en el {cap:eventos-ref}.

## Las acciones, en orden

Pulsa **Añadir acción** y elige. Las acciones se hacen **de arriba abajo**, y hay una regla que conviene grabarse:

::: atencion La regla de la cadena
Si una acción falla o se cancela, **las siguientes no se hacen**.
:::

Parece un detalle y es lo que hace que todo funcione. El botón **Guardar** de una ficha tiene dos acciones: *Guardar el registro* y *Cerrar este formulario*. Si falta un dato obligatorio, la primera falla y la segunda no llega a hacerse: la ficha sigue abierta, con el error señalado. Sin que tengas que preverlo.

Las flechas cambian el orden, el icono de copiar duplica la acción y el aspa la quita. Cuando la lista crezca, **{{Editar en una ventana}}** te da sitio.

## Los datos entre llaves

Allí donde se escribe un texto o un valor puedes citar un dato {{entre llaves|llaves, datos entre}}. El botón **+** te enseña los que hay.

| Escribes | Se convierte en |
|---|---|
| `{txtNombre}` | Lo que contenga ese control |
| `{total}` | El valor de una variable del formulario |
| `{$iva}` | El valor de una variable de la aplicación |
| `{fecha}` y `{hora}` | Las del momento |
| `{tblClientes.correo}` | El correo del registro elegido en la tabla |
| `{usuario}` | Quién ha entrado en la aplicación |

::: consejo
Escribe el mensaje como lo dirías en voz alta y cambia después las partes variables: «Se ha guardado el pedido de Ana» pasa a «Se ha guardado el pedido de `{txtNombre}`».
:::

## Abrir otro formulario

**{{Abrir un formulario}}** tiene dos huecos interesantes:

- **Registro**: vacío, el formulario se abre para crear uno nuevo. Con una clave, abre ese registro: `{tblClientes.id}`.
- **Datos para rellenar**: qué se escribe en sus controles al abrirse. Así, el botón **Nueva factura** de la ficha de Ana puede abrir la factura con Ana ya elegida.

### La clave del registro abierto

Más de una vez necesitarás saber **qué registro** se está viendo. Su número está en el campo `id`. Arrástralo desde el explorador hasta el formulario y aparecerá un control `numId`, desactivado para que nadie lo cambie. Desde ese momento, `{numId}` es la {{clave del registro abierto}}. Está vacío mientras el registro es nuevo y se rellena al guardarlo. Si no quieres que se vea, quítale **Visible**.

::: practica Una factura desde la ficha del cliente
1. Abre `frmClientesFicha`, arrastra dentro el campo `id` de `clientes` y pon un botón `btnFactura`, con el texto `Nueva factura`.
2. En **Al pulsar**, añade **Abrir un formulario** y elige `frmFacturasFicha`.
3. Deja el registro vacío.
4. Pulsa **Pasar un dato**, elige `lstCliente` y escribe `{numId}`.
5. Ejecuta y pruébalo desde un cliente ya guardado.
:::

## Los eventos del formulario

Haz clic en el fondo y pulsa el rayo. El propio formulario tiene cinco:

| Evento | Para qué |
|---|---|
| **{{Al abrirse}}** | Preparar la ventana: valores, permisos, un saludo |
| **{{Antes de guardar}}** | La última comprobación. Con **Terminar aquí** no se guarda |
| **{{Después de guardar}}** | Descontar existencias, imprimir, avisar |
| **{{Al cerrarse}}** | Preguntar si hay cambios. Con **Terminar aquí** no se cierra |
| **{{Si ocurre un error|error, evento del formulario}}** | Explicar con tus palabras lo que ha pasado |

::: practica ¿Seguro que quieres salir?
1. En **Al cerrarse**, añade **Si… si no…** con la condición «`{hay_cambios}` es sí».
2. En **Si se cumple**, añade **Preguntar sí o no**: «Hay cambios sin guardar. ¿Salir de todas formas?».
3. En la parte del «no», añade **Terminar aquí**.
:::

Las condiciones se explican con calma en el {cap:condiciones}.

::: resumen
- Evento: cuándo. Acciones: qué, en orden.
- Si una acción falla o se cancela, las siguientes no se hacen.
- Las llaves citan datos: controles, variables, registros, fecha, usuario.
- Un formulario se abre vacío, con un registro o con datos ya puestos.
- **Terminar aquí** impide guardar o cerrar en los eventos del formulario.
:::

::: preguntas
1. Un botón tiene tres acciones y la segunda falla. ¿Cuáles se hacen?
2. ¿Qué evento usas para buscar un producto en cuanto se ha terminado de escribir su código?
3. ¿Cómo se abre la ficha del cliente elegido en la tabla?
:::

::: ejercicios
1. Haz que, después de guardar un cliente, aparezca un aviso breve con su nombre.
2. Consigue que la tecla Intro en `txtNombre`, en el formulario de saludo, haga lo mismo que el botón.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Solo la primera. 2. **Al salir**. Con **Al cambiar** buscaría en cada letra. 3. **Abrir un formulario** con el registro `{tblClientes.id}`.

**Ejercicio 1.** En **Después de guardar**, **Mostrar un aviso breve**: `Se ha guardado a {txtNombre}`. **Ejercicio 2.** En **Al pulsar una tecla** de `txtNombre`, **Si… si no…** con «`{tecla}` es igual a `Intro`» y dentro el mismo mensaje. Si crece, conviene llevarlo a un procedimiento: {cap:mensajes}.
:::
