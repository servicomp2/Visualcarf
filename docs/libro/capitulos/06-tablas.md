# Crear y cambiar tablas

Del papel a la pantalla: convertimos el diseño del capítulo anterior en tablas de verdad, y aprendemos a cambiarlas sin perder datos.

::: objetivos
- Crear una tabla con todos sus detalles
- Relacionar una tabla con otra
- Cambiar la estructura cuando ya hay datos
- Decidir qué pasa al borrar un registro relacionado
- Crear índices y duplicar, vaciar o eliminar tablas
:::

## Las columnas de «Tabla nueva»

Ya creaste `clientes`. Veamos ahora para qué sirve cada columna de esa ventana.

| Columna | Qué decide |
|---|---|
| **Campo** | Su nombre: letras, números y guion bajo |
| **Tipo** | Lo que se puede guardar |
| **Se relaciona con** | La tabla a la que apunta |
| **{{Valor por defecto}}** | Lo que se guarda si nadie escribe nada |
| **{{Obligatorio|obligatorio, campo}}** | No se admite un registro sin este dato |
| **{{Sin repetir|sin repetir, campo}}** | No puede haber dos registros con el mismo valor |
| **Clave** | Cuál identifica al registro |

::: consejo ¿Obligatorio en la tabla o en el formulario?
En los dos, si el dato es imprescindible. La tabla es la última barrera: protege también cuando los datos entran por una importación o desde otro programa.
:::

## Cuántas cifras lleva un número decimal

Al elegir **Número decimal** aparecen dos casillas: las {{cifras|decimal, cifras de un campo}} que admite delante de la coma y las que admite detrás. Vienen con 14 y 4.

- Lo que se guarda se redondea a esos decimales.
- Si la parte entera no cabe, se avisa y **no se guarda nada**. Nunca se corta un número en silencio.
- Con SQLite, el total es de 15 cifras: por ejemplo, 11 delante y 4 detrás. Si un valor necesita más, también avisa. PostgreSQL y MariaDB llegan a 38.

Para precios en una moneda con céntimos, lo habitual es dejar 2 decimales.

## Las tablas que faltan

::: practica Facturas y líneas
1. Crea `facturas` con `cliente`, `fecha` (**Fecha**) y `total` (**Número decimal**).
2. En la fila de `cliente`, elige `clientes` en **Se relaciona con**. El tipo se ajusta solo al de su clave.
3. Crea `lineas` con `factura`, `producto`, `cantidad` (**Número entero**), `precio` e `importe` (**Número decimal**).
4. Relaciona `factura` con `facturas` y `producto` con `productos`.
5. Comprueba en el explorador que `cliente`, `factura` y `producto` llevan una cadena.
:::

@fig tabla-relacion | La tabla «lineas». 1: apunta a la factura. 2: apunta al producto. | 92

El orden importa: para apuntar a una tabla, tiene que existir antes. Por eso `lineas` es la última.

## Cambiar la estructura

Abre la tabla y pasa a la pestaña **{{Estructura}}**.

@fig estructura | La estructura de «lineas». 1: la pestaña. 2: qué pasa al borrar. 3: añadir un campo. 4: los índices.

Aquí se cambia el nombre de un campo, su tipo, si es obligatorio, su valor por defecto y su relación. También se añaden y se quitan campos.

Cambiar el **{{nombre de un campo|campo, cambiar el nombre}}** es seguro: VisualCarf lo corrige en los formularios, los informes, las fórmulas y el código. La única excepción es el SQL que hayas escrito a mano.

Cambiar el **tipo** solo se hace si los datos que ya hay lo permiten. Si un teléfono dice «no tiene», no se puede convertir en número: te lo dirá y dejará todo como estaba.

::: atencion
Los cambios de estructura se aplican en el momento y **no se deshacen**. Quitar un campo borra ese dato de todos los registros. Haz antes una copia de seguridad.
:::

## Qué pasa al borrar

Quieres eliminar a un cliente que tiene facturas. ¿Qué hacemos con ellas? Se decide en **{{Al borrarlo|borrar, un registro relacionado}}**, en la fila del campo que apunta:

| Opción | Qué ocurre | Cuándo usarla |
|---|---|---|
| **No dejar** | No se borra, y se explica por qué | Casi siempre. Un cliente con facturas no debería desaparecer |
| **Borrarlo también** | Se van los registros que dependen de él | Las líneas de una factura: sin ella no tienen sentido |
| **Dejarlo sin relación** | Se quedan, con ese campo vacío | El vendedor asignado a un cliente, si deja la empresa |

::: practica
1. Abre `lineas` y entra en **Estructura**.
2. En la fila de `factura`, pon **Borrarlo también**.
3. Deja `producto` en **No dejar**: un producto vendido no se puede eliminar.
:::

## Índices

Un {{índice|índice, de una tabla}} es como el de un libro: permite ir a una página sin leerlas todas. Las claves ya lo tienen. Merece la pena crear otro cuando una tabla tenga miles de registros y busques siempre por el mismo campo.

Marca los campos en el orden en que buscas, decide si su combinación **no se puede repetir** y pulsa **Crear índice**.

Un índice sin repetir sobre **varios** campos sirve también como regla. Con `alumno` y `asignatura` juntos, nadie se matricula dos veces en lo mismo.

::: consejo
No los crees «por si acaso». Cada índice hace un poco más lento el guardar. Con unos cientos de registros no notarás ninguna diferencia.
:::

## Más: cambiar de nombre, duplicar, vaciar y eliminar

@fig tabla-mas | El menú «Más», con la tabla abierta. | 44

- **Cambiar el nombre**: se corrige en todo el proyecto.
- **{{Duplicar|tabla, duplicar}}**: crea otra tabla igual. Te pregunta si quieres llevarte también los registros.
- **Consulta nueva con esta tabla**: lo veremos en el {cap:consultas}.
- **{{Vaciar|tabla, vaciar}}**: borra todos los registros y conserva la tabla.
- **{{Eliminar|tabla, eliminar}}**: borra la tabla entera.

::: resumen
- Una tabla que apunta a otra se crea después de ella.
- Los decimales declaran cuántas cifras caben. Lo que no cabe se avisa; no se recorta.
- El nombre de un campo se puede cambiar sin miedo; el tipo, si los datos lo permiten.
- **Al borrarlo** protege los registros relacionados.
- Nada de esto se deshace: primero, una copia.
:::

::: preguntas
1. ¿Por qué se crea `clientes` antes que `facturas`?
2. Un campo decimal admite 5 cifras delante y 2 detrás. ¿Qué pasa al guardar 12,345? ¿Y 123456?
3. ¿Qué opción de **Al borrarlo** conviene para las fotos de un producto?
4. ¿Qué diferencia hay entre vaciar y eliminar una tabla?
:::

::: ejercicios
1. Añade a `clientes` el campo `nacimiento`, de tipo Fecha.
2. Haz que dos productos no puedan llamarse igual.
3. Intenta eliminar un cliente que tenga facturas y lee el aviso.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Porque `facturas` apunta a `clientes`, que tiene que existir. 2. Se guarda 12,35 (la mitad sube); 123456 no cabe, se avisa y no se guarda. 3. **Borrarlo también**: sin el producto, sus fotos sobran. 4. Vaciar quita los registros; eliminar quita también la tabla.

**Ejercicio 1.** Abre `clientes`, **Estructura > Añadir campo**. **Ejercicio 2.** En la estructura de `productos`, marca **Sin repetir** en `nombre`. Si ya hay dos iguales, primero corrige uno.
:::
