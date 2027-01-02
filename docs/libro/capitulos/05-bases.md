# Bases de datos desde cero

Aquí no se toca el ratón: se piensa. Unas pocas páginas que te ahorrarán semanas, porque una aplicación es tan buena como el orden de sus datos.

::: objetivos
- Qué es una base de datos y por qué no basta una hoja de cálculo
- Repartir la información en tablas
- Qué es una clave y qué es una relación
- Elegir el tipo de cada campo
- Elegir entre SQLite, PostgreSQL y MariaDB
:::

## El problema de apuntarlo todo junto

Imagina que llevas las ventas en una hoja de cálculo:

| Fecha | Cliente | Teléfono | Producto | Precio | Cantidad |
|---|---|---|---|---|---|
| 01/03 | Ana Pérez | 0414 555 1020 | Café 500 g | 6,50 | 2 |
| 02/03 | Ana Perez | 0414 555 1020 | Queso blanco 1 kg | 7,90 | 1 |
| 05/03 | Ana Pérez | 0414 555 9999 | Café 500 g | 6,50 | 1 |

Mira con atención. ¿Es «Ana Perez» la misma persona que «Ana Pérez»? ¿Cuál es su teléfono bueno? Y si el café sube de precio, ¿en cuántas filas hay que cambiarlo?

El fallo no está en quien escribe, sino en **guardar lo mismo muchas veces**. La solución es la regla de oro de las bases de datos:

::: ejemplo La regla de oro
Cada cosa se guarda **una sola vez**, en su sitio. Donde haga falta, se apunta a ella.
:::

## Una tabla para cada cosa

Una {{base de datos}} es un conjunto de tablas. Para repartir la información, pregúntate de qué *cosas* estás hablando. En las ventas hay cuatro:

- **Clientes**: nombre, teléfono, correo, ciudad.
- **Productos**: nombre, precio, existencia.
- **Facturas**: fecha, a qué cliente, total.
- **Líneas** de cada factura: qué producto, cuántos, a qué precio.

¿Por qué separar las líneas de la factura? Porque una factura puede tener una línea o veinte. Cuando algo se repite un número de veces que no conoces, necesita su propia tabla.

::: consejo Tres preguntas para encontrar las tablas
1. ¿De qué cosas guardo información? Cada una es una tabla.
2. ¿Qué sé de cada cosa? Cada dato es un campo.
3. ¿Hay algo que se repite dentro de otra cosa? Es otra tabla.
:::

## La clave: un número que no cambia

¿Cómo distingues a dos clientes que se llaman igual? Dándole a cada uno un número que no se repite ni cambia nunca. Ese campo es la {{clave}} de la tabla. VisualCarf la pone por ti, con el nombre `id`, y la base de datos la numera sola: 1, 2, 3…

No uses como clave algo que tenga significado, como el teléfono o el número de documento: un día cambiará, o alguien lo escribirá mal. Si no quieres que se repita, hay una casilla para eso (**Sin repetir**), y la clave puede seguir siendo el `id`.

::: saber ¿Y los números que faltan?
Si borras el cliente 3, nadie más lo ocupa necesariamente, y en la lista se verá un salto. Es normal: la clave identifica, no cuenta.
:::

## Relaciones: apuntar en vez de copiar

La factura de Ana no guarda su nombre ni su teléfono. Guarda un `1`, que es la clave de Ana en la tabla de clientes. Eso es una {{relación}}.

| facturas: id | cliente | fecha | total |
|---|---|---|---|
| 1 | **1** | 01/03/2026 | 13,00 |
| 2 | **1** | 02/03/2026 | 7,90 |
| 3 | **2** | 02/03/2026 | 24,00 |

Si Ana cambia de teléfono, se corrige en un solo sitio y todas sus facturas lo ven. Y en la pantalla nadie escribe números: el campo `cliente` aparece como una lista con los nombres.

Lo normal es que **un** registro tenga **{{muchos|relación, de uno a muchos}}** relacionados: un cliente, muchas facturas; una factura, muchas líneas. El campo que apunta va siempre en el lado de los «muchos».

¿Y cuando hay muchos en los dos lados? Una factura lleva muchos productos y un producto está en muchas facturas. Se pone una tabla en medio: eso es exactamente `lineas`.

@fig diagrama | Las cuatro tablas de «Mi Tienda» y sus relaciones. Cada línea va de una clave al campo que la apunta. | 92

## El tipo de cada campo

El {{tipo|tipos de campo}} dice qué se puede guardar en un campo y qué se puede hacer con él.

| Tipo | Para | Ejemplo |
|---|---|---|
| **Texto** | Nombres, teléfonos, códigos | Ana Pérez |
| **Texto largo** | Observaciones, descripciones | Varias líneas |
| **Número entero** | Cantidades que no se parten | 12 |
| **Número decimal** | Dinero, pesos, medidas | 6,50 |
| **Sí / No** | Algo que se cumple o no | Activo |
| **Fecha** | Un día | 01/03/2026 |
| **Fecha y hora** | Un momento exacto | 01/03/2026 16:45 |

Tres errores frecuentes:

- **El teléfono no es un número.** Nadie suma teléfonos, y el cero de delante se perdería. Es texto. Lo mismo ocurre con los códigos postales y los documentos.
- **La edad no se guarda.** Mañana será falsa. Guarda la fecha de nacimiento y calcula la edad.
- **El dinero es un número decimal**, nunca texto.

::: saber Los céntimos cuadran
Muchos programas hacen las cuentas en binario, y ahí 0,1 + 0,2 da 0,30000000000000004. VisualCarf calcula en decimal, como se hace en el papel y como lo hacen los programas de los bancos: 0,1 + 0,2 es 0,3.
:::

## Qué base de datos elegir

VisualCarf trabaja con tres {{motores|motor de base de datos}}. Se elige al crear el proyecto.

| | SQLite | PostgreSQL | MariaDB |
|---|---|---|---|
| Dónde están los datos | En un archivo del equipo | En un servidor | En un servidor, versión 10.5 o posterior |
| Hay que instalar algo | No | Sí, el servidor | Sí, el servidor |
| Varios equipos a la vez | No | Sí | Sí |
| Cifras exactas de un número | 15 | 38 | 38 |

La decisión es sencilla: **un solo equipo, {{SQLite}}**; **varios a la vez, un servidor**. Entre {{PostgreSQL}} y {{MariaDB}}, el que ya tengas o el que conozca quien lo va a mantener. Si no tienes ninguno, PostgreSQL es una buena elección.

Este libro usa SQLite. Todo lo que explica funciona igual con los otros dos; cuando haya una diferencia, te lo diremos.

::: saber ¿Y si me equivoco?
Se puede cambiar: **Proyecto > Conexión con la base de datos** cambia el motor, y una copia de seguridad lleva los datos de uno a otro. Está en el {cap:administrar}.
:::

::: resumen
- Cada cosa se guarda una vez, en su tabla; donde haga falta, se apunta a ella.
- La clave identifica cada registro. VisualCarf la crea y la base la numera.
- El campo que apunta va en el lado de los «muchos». Si hay muchos en ambos lados, hace falta una tabla en medio.
- Un teléfono es texto, una edad no se guarda y el dinero es decimal.
- Un equipo: SQLite. Varios: PostgreSQL o MariaDB.
:::

::: preguntas
1. ¿Por qué no se guarda el nombre del cliente en la factura?
2. Un autor escribe muchos libros. ¿En qué tabla va el campo que los relaciona?
3. Un alumno cursa muchas asignaturas y cada asignatura tiene muchos alumnos. ¿Cuántas tablas hacen falta?
4. ¿Qué tipo usarías para un código postal?
:::

::: ejercicios
1. Toma el papel del capítulo 1 y reparte tu problema en tablas. Marca la clave de cada una y dibuja una flecha por cada relación.
2. Una biblioteca presta libros a sus socios. Diseña las tablas, sabiendo que quiere conocer la fecha de préstamo y la de devolución.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Porque se repetiría en cada factura, y un cambio obligaría a corregirlas todas. 2. En la de libros, que es el lado de los muchos. 3. Tres: alumnos, asignaturas y matrículas, que apunta a las otras dos. 4. Texto.

**Ejercicio 2.** `libros` (título, autor, año), `socios` (nombre, teléfono) y `prestamos` (libro, socio, fecha de préstamo, fecha de devolución). Un préstamo sin fecha de devolución es un libro que sigue fuera.
:::
