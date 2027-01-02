# Una factura con sus líneas

Es la prueba de fuego de cualquier herramienta. Juntamos todo lo aprendido para hacer una factura de verdad.

::: objetivos
- Generar una ficha con su detalle
- Traer el precio al elegir el producto
- Calcular cada importe y el total
- Entender por qué se guarda todo junto
- Completar la factura con impuesto y numeración
:::

## Maestro y detalle

Una factura tiene una **cabecera** (cliente, fecha, total) y unas **líneas** (producto, cantidad, precio, importe). Se llama {{maestro y detalle}}, y aparece por todas partes: un pedido y sus artículos, una receta y sus ingredientes, un alumno y sus notas.

Las dos tablas existen desde el {cap:tablas}. Ahora la ventana.

## Generarla

::: practica La ficha con líneas
1. Abre la tabla `facturas`.
2. En **{{Con las líneas de}}**, elige `lineas`.
3. Pulsa **Generar pantallas**.
4. Ejecuta y haz una factura con dos productos.
:::

@fig generar-lineas | Se elige la tabla de detalle antes de generar. | 88

@fig factura-diseno | La ficha generada, con la tabla de líneas dentro. | 80

Al elegir el producto aparece su precio; al poner la cantidad, el importe; y el total se suma solo. Ninguna acción lo hace: todo son propiedades. Vamos a abrir el reloj para ver los engranajes.

## Cómo funciona por dentro

Selecciona `tblLineas`. Es una **Tabla de datos** con tres propiedades clave: **Tabla** es `lineas`, **{{Editable|tabla editable}}** está marcada y **Solo los de este registro** es `factura`. La última es la que hace que cada factura enseñe sus líneas y no las de todas.

Ahora pulsa **{{Orden, medida y fórmulas…|columnas de una tabla}}**.

@fig columnas | Las columnas de la tabla de líneas.

| Columna | Qué hace aquí |
|---|---|
| **Mostrar** | En `producto` se lee el nombre en lugar de la clave |
| **Solo lectura** | `importe` no se escribe: se calcula |
| **{{Al añadir}}** | Una fila nueva empieza con cantidad 1 |
| **{{Traer de}}** | `precio` se copia del producto al elegirlo |
| **Fórmula** | `importe` es `={cantidad} * {precio}` |

Y el total de la cabecera, `numTotal`, tiene en **Calculado** la suma de la columna:

```formula
=SUMA({tblLineas.importe})
```

::: saber ¿Por qué copiar el precio, si la regla de oro dice que nada se repite?
Porque no es el mismo dato. El producto guarda el precio **de hoy**; la línea, el precio **al que se vendió**. Si mañana sube el café, las facturas de ayer no deben cambiar. Copiar es correcto cuando se guarda un hecho del pasado.
:::

## Se guarda todo, o nada

Al pulsar **Guardar**, la factura y sus líneas entran juntas. Si una línea no vale (sin producto, con una relación rota), no se guarda ninguna y se explica por qué. Es el mismo principio del **Todo o nada**, hecho por ti.

## Terminar la factura

### El impuesto

::: practica Base, impuesto y total
1. Pon dos etiquetas más en la ficha: `lblBase` y `lblIva`.
2. En su propiedad **Calculado**, escribe las fórmulas de abajo.
3. En `numTotal`, cambia la fórmula por la tercera.
:::

```formula
=SUMA({tblLineas.importe})
=REDONDEAR(SUMA({tblLineas.importe}) * {$iva} / 100; 2)
=SUMA({tblLineas.importe}) + REDONDEAR(SUMA({tblLineas.importe}) * {$iva} / 100; 2)
```

Fíjate en que el redondeo está en el impuesto, y el total suma lo ya redondeado. Así, lo que se lee en pantalla cuadra siempre.

### Que no haya facturas vacías

En **Antes de guardar**, un **Si… si no…** con la condición «`{numTotal}` es menor o igual que 0», un mensaje («Añade al menos un producto.») y **Terminar aquí**.

### El número de factura

El `id` sirve como número interno, pero puede tener saltos. Si la ley de tu país pide una numeración seguida, añade a `facturas` el campo `numero` (entero, **Sin repetir**) y, en **Antes de guardar**, cuando `{registro_nuevo}` sea sí, usa **Contar o sumar registros de** `facturas` con el **máximo** de `numero` y suma 1.

::: atencion Varios equipos a la vez
Dos personas pueden pedir el número en el mismo instante. Con **Sin repetir**, la segunda recibirá un aviso en lugar de un número duplicado, y bastará con guardar otra vez.
:::

### La fecha y el cliente

En `fecFecha`, **Valor inicial**: `hoy`. En `lstCliente`, **Obligatorio**, con el mensaje «Elige el cliente de la factura.». Si tienes cientos de clientes, cambia la lista por una **Lista con búsqueda**.

::: resumen
- **Con las líneas de** genera la ficha con su detalle.
- **Traer de** copia un dato al elegir; **Fórmula** calcula una columna; `SUMA` totaliza.
- El precio se copia en la línea porque es un hecho del pasado.
- La cabecera y las líneas se guardan juntas, o no se guardan.
:::

::: preguntas
1. ¿Qué propiedad hace que cada factura enseñe solo sus líneas?
2. Cambias el precio de un producto. ¿Cambian las facturas antiguas?
3. ¿Por qué se redondea el impuesto antes de sumarlo?
:::

::: ejercicios
1. Añade a las líneas un `descuento` en tanto por ciento y tenlo en cuenta en el importe.
2. Muestra en la ficha cuántas líneas tiene la factura.
3. Diseña un pedido a proveedores con la misma estructura: qué tablas y qué columnas.
:::

::: soluciones
**Comprueba lo que sabes.** 1. **Solo los de este registro**. 2. No: la línea guarda el precio al que se vendió. 3. Porque es lo que se cobra y se ve; así la suma de lo impreso coincide.

**Ejercicios 1 y 2.** El campo `descuento` en `lineas` (decimal, por defecto 0). Su importe, y el número de líneas en una etiqueta:

```formula
=REDONDEAR({cantidad} * {precio} * (1 - {descuento} / 100); 2)
=CONTAR({tblLineas.producto})
```

**Ejercicio 3.** `proveedores`, `pedidos` (proveedor, fecha, total) y `lineas_pedido` (pedido, producto, cantidad, costo, importe).
:::
