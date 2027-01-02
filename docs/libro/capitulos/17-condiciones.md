# Condiciones, bucles y otras tablas

Decidir y repetir. Con estas dos ideas un programa deja de ser una lista de pasos y empieza a parecer inteligente.

::: objetivos
- Hacer una cosa u otra según los datos
- Repetir acciones
- Recorrer los registros de una tabla
- Crear, cambiar y borrar registros de cualquier tabla
- Deshacerlo todo si algo falla
:::

## Si… si no…

**{{Si… si no…|condiciones}}** lleva dentro dos listas de acciones: las que se hacen si se cumple la condición y las que se hacen si no.

@fig si-sino | Si no hay nombre, lo pide; si lo hay, saluda. | 84

Una condición tiene tres partes: **qué** se mira (un control, una variable, un dato del programa), **cómo** se compara y **con qué**. Las comparaciones cambian según el dato:

| Para | Comparaciones |
|---|---|
| Todo | es igual a, es distinto de, está vacío, no está vacío |
| Números y fechas | es mayor que, es mayor o igual que, es menor que, es menor o igual que |
| Textos | contiene, no contiene, empieza por, termina en |
| Sí o no | es sí, es no |
| Un control | es válido, no es válido |

Con varias condiciones, decides si deben cumplirse **todas** o basta con **alguna**. Piensa en voz alta: «si es de Caracas **y** está activo» son todas; «si es de Caracas **o** de Valencia», alguna.

Un bloque puede ir dentro de otro. Las flechas de una acción la suben y la bajan, y también la meten en un bloque o la sacan de él.

::: consejo
Más de tres niveles, uno dentro de otro, se entienden mal. Suele haber una forma más simple: **Terminar aquí** en los casos que no interesan, al principio, y el camino normal a continuación, sin sangrar.
:::

## Repetir

Un {{bucle}} hace lo mismo varias veces.

| Bloque | Repite |
|---|---|
| **{{Repetir varias veces}}** | Un número fijo. `{vuelta}` dice por cuál va |
| **{{Repetir mientras}}** | Mientras se cumpla la condición |
| **{{Por cada registro de}}** | Una vez por cada registro de una tabla |

Dentro se puede **Salir del bucle** o **Pasar a la siguiente vuelta**.

::: atencion El bucle que no acaba
**Repetir mientras** necesita que algo de dentro haga cambiar la condición. Si se te olvida, no terminaría nunca. VisualCarf lo detiene a las 100.000 vueltas y te avisa.
:::

## Recorrer una tabla

**Por cada registro de** es el más útil. Dentro, los campos se citan con el nombre de la tabla: `{productos.nombre}`. Con **Solo los que cumplan…** se filtra.

::: practica Avisar de lo que se acaba
1. Pon un botón `btnAvisar` en el listado de productos.
2. En **Al pulsar**, añade **Poner un valor en**, elige **Variable nueva…**, llámala `lista` y deja el valor vacío.
3. Añade **Por cada registro de** `productos`, solo los que cumplan «`existencia` es menor que 5».
4. Dentro, **Poner un valor en** `lista`: `{lista}{productos.nombre}: {productos.existencia}. `
5. Fuera del bucle, **Mostrar un mensaje** con `{lista}`.
:::

¿Por qué el paso 5 va fuera? Porque dentro saldría un mensaje por producto. Lo que se hace *en cada vuelta* va dentro; lo que se hace *al final*, fuera.

## Otras tablas

Un formulario guarda en la tabla que edita. Estas acciones trabajan con **cualquiera**:

| Acción | Hace |
|---|---|
| **{{Crear un registro en}}** | Añade uno, con los campos que indiques. Puede guardar su clave en una variable |
| **{{Cambiar registros de}}** | Cambia campos en los que cumplan la condición |
| **{{Borrar registros de}}** | Borra los que cumplan la condición |
| **{{Buscar un registro en}}** | Hace una cosa si lo encuentra y otra si no |
| **{{Contar o sumar registros de}}** | Cantidad, suma, promedio, mínimo o máximo |

Después de cambiar o borrar, `{afectados}` dice a cuántos.

::: atencion Sin condición, son todos
**Cambiar registros** y **Borrar registros** sin condiciones afectan a la tabla entera. Antes de probarlas, haz una copia.
:::

## Todo o nada

Vendes tres productos. Hay que guardar la venta y restar las existencias. Si se va la luz entre una cosa y otra, los números dejan de cuadrar para siempre.

**{{Todo o nada}}** agrupa varias acciones: si una falla, **se deshacen todas**, como si no hubieran empezado. En el mundo de las bases de datos se llama {{transacción}}.

::: practica Descontar las existencias al vender
1. En `frmFacturasFicha`, arrastra el campo `id` de `facturas` para tener `numId`, y abre el evento **Después de guardar** del formulario.
2. Añade **Todo o nada**.
3. Dentro, **Por cada registro de** `lineas`, solo los que cumplan «`factura` es igual a `{numId}`».
4. Dentro, **Cambiar registros de** `productos`, donde «`id` es igual a `{lineas.producto}`»: en `existencia`, `={productos.existencia} - {lineas.cantidad}`.
5. Prueba con una factura y mira la tabla de productos.
:::

::: saber ¿Y si se guarda dos veces la misma factura?
Las existencias se restarían dos veces. Para un comercio de verdad, añade a `facturas` un campo `descontada` (Sí / No): comprueba que es «no» antes de restar y ponlo en «sí» dentro del mismo **Todo o nada**.
:::

::: resumen
- **Si… si no…** decide; con varias condiciones, todas o alguna.
- Los bucles repiten un número de veces, mientras algo se cumpla o por cada registro.
- Dentro del bucle, lo de cada vuelta; fuera, lo del final.
- **Todo o nada** deshace lo hecho si algo falla: úsalo cuando cambies varias tablas.
:::

::: preguntas
1. «Clientes de Mérida que estén activos»: ¿todas o alguna?
2. ¿Qué dato te dice por qué vuelta va el bucle?
3. Quieres subir un 5 % el precio de todos los productos. ¿Necesitas un bucle?
4. ¿Qué pasa si la tercera acción de un **Todo o nada** falla?
:::

::: ejercicios
1. Crea un botón que suba un 5 % los precios, redondeados a dos decimales, y diga cuántos ha cambiado.
2. Al abrir el resumen, muestra en una etiqueta cuántas facturas hay este mes.
3. Crea un botón que borre las facturas de importe 0, después de preguntar, y diga cuántas ha borrado.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Todas. 2. `{vuelta}`. 3. No: basta **Cambiar registros de** `productos`, sin condiciones. 4. Se deshacen las tres.

**Ejercicio 1.** **Cambiar registros de** `productos`: en `precio`, `=REDONDEAR({productos.precio} * 1,05; 2)`. Después, **Mostrar un mensaje**: `{afectados} precios cambiados`. **Ejercicio 2.** **Contar o sumar registros de** `facturas`, solo los que cumplan «`fecha` es mayor o igual que» `=SUMARDIAS(HOY(); 1 - DIA(HOY()))`, con el resultado en una etiqueta. **Ejercicio 3.** **Preguntar sí o no** y, en el sí, **Borrar registros de** `facturas`, solo los que cumplan «`total` es igual a 0», y **Mostrar un mensaje**: `{afectados} facturas borradas`.
:::
