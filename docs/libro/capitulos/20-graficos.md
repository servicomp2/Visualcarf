# Gráficos

Treinta y seis facturas en una lista son treinta y seis números. En un gráfico son una respuesta.

::: objetivos
- Crear un gráfico a partir de una tabla
- Elegir la forma según la pregunta
- Agrupar por día, mes o año
- Mantenerlo al día
:::

## Ventas por mes

Un {{gráfico}} responde a tres preguntas: **de dónde** salen los datos, **por qué** se agrupan y **qué** se calcula. Son las mismas de una consulta.

::: practica El resumen de «Mi Tienda»
1. Crea un formulario `frmResumen`, con el título `Resumen`.
2. Arrastra un **Gráfico** y dale casi todo el sitio.
3. En **Tabla**, elige `facturas`.
4. En **{{Agrupar por|gráfico, agrupar}}**, `fecha`; en **Periodo**, **Mes**.
5. En **Calcular**, **Suma**; en **Del campo**, `total`.
6. En **Título**, `Ventas por mes`.
7. Ponle las cuatro anclas y ejecuta.
:::

@fig grafico | El gráfico en el diseñador. Se ve con los datos reales mientras cambias sus propiedades. | 92

## Qué forma elegir

Empieza por la pregunta, no por el dibujo.

| Pregunta | Forma |
|---|---|
| ¿Cómo ha cambiado con el tiempo? | **Líneas** o **Área**; **Barras** si son pocos periodos |
| ¿Cuál es mayor? | **Barras** |
| ¿Cuál es mayor, con nombres largos? | **Barras horizontales** |
| ¿Qué parte del total es cada uno? | **Circular** o **Anillo**, con cinco porciones como mucho |

::: consejo Cuidado con el circular
El ojo compara mal los ángulos. Si dos porciones se parecen, nadie sabrá cuál es mayor; con barras se ve al instante. En la duda, barras.
:::

Otras propiedades útiles:

- **De mayor a menor** ordena por el valor. Hazlo casi siempre, menos con fechas.
- **Máximo de grupos** deja los primeros. «Los diez clientes que más compran» son **De mayor a menor** y 10.

## Cuando hace falta una consulta

¿Ventas **por ciudad**? La ciudad está en `clientes` y el total en `facturas`. Crea una consulta que una las dos tablas ({cap:consultas}) y úsala como **Tabla** del gráfico. Cualquier pregunta que sepas hacer con una consulta se puede dibujar.

## Siempre al día

El gráfico se vuelve a dibujar cuando cambian los datos en la aplicación. Si otros equipos trabajan con el mismo servidor, tu aplicación no se entera sola: en **{{Releer cada (s)}}** indica cada cuántos segundos debe mirar. Para una pantalla en la pared, 60 está bien.

::: saber Exactitud
Las sumas de un gráfico son exactas, como las demás. El dibujo no: una barra tiene los píxeles que tiene. Para la cifra al céntimo, usa un informe.
:::

::: resumen
- Tabla, agrupar y calcular: tres decisiones y hay gráfico.
- Líneas para el tiempo, barras para comparar, circular para pocas partes de un total.
- Si los datos están en varias tablas, una consulta los reúne.
- **Releer cada** solo hace falta cuando trabajan varios equipos.
:::

::: preguntas
1. Quieres ver qué productos se venden más. ¿Qué forma, y en qué orden?
2. Agrupas por `fecha` y salen cientos de barras. ¿Qué falta?
3. ¿Cómo dibujas las ventas por ciudad?
:::

::: ejercicios
1. Añade al resumen un gráfico con los cinco productos más vendidos.
2. Pon encima dos etiquetas: ventas de este mes y número de facturas.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Barras horizontales, de mayor a menor. 2. El **Periodo**: mes o año. 3. Con una consulta de `facturas` y `clientes`.

**Ejercicio 1.** Una consulta con `productos.nombre` y la suma de `lineas.cantidad`; en el gráfico, **De mayor a menor** y **Máximo de grupos**: 5. **Ejercicio 2.** En **Al abrirse**, dos **Contar o sumar registros de** `facturas` con la condición de la fecha, cada uno con su resultado en una etiqueta.
:::
