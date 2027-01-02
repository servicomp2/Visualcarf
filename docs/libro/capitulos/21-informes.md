# Informes

Lo que se entrega, se archiva y se firma. Un informe lleva los datos al papel, a un PDF o a una hoja de Excel.

::: objetivos
- Crear un informe con el asistente
- Entender las secciones y los grupos
- Añadir totales, fórmulas y gráficos
- Filtrar y pedir datos al abrirlo
- Verlo, imprimirlo y guardarlo desde tu aplicación
:::

## El asistente

Pulsa **{{Informe nuevo|informe, crear un}}** y responde: de qué tabla, qué campos y en qué orden, por qué agrupar y qué sumar.

@fig informe-asistente | El asistente, para las ventas por cliente. | 76

**Crear informe** lo prepara completo, listo para ver. **Empezar en blanco** te deja la hoja vacía. Te recomiendo el asistente siempre: es más fácil quitar que poner.

## Las secciones

Un informe no se dibuja página a página: no sabes cuántas tendrá. Se dibuja **qué se repite y cuándo**. Cada franja del diseñador es una {{sección|secciones de un informe}}.

@fig informe-diseno | El diseñador de informes. 1: diseño y vista previa. 2: encabezado del informe. 3: encabezado del grupo. 4: detalles. 5: el proyecto y las propiedades.

| Sección | Cuándo sale | Qué se pone |
|---|---|---|
| **Encabezado del informe** | Una vez, al principio | Título, logotipo |
| **Encabezado de página** | Arriba de cada página | Los títulos de las columnas |
| **Encabezado de grupo** | Al empezar cada grupo | El nombre del cliente |
| **{{Detalles|detalles, de un informe}}** | Una vez por registro | Los datos |
| **Pie de grupo** | Al terminar cada grupo | Los subtotales |
| **Pie del informe** | Una vez, al final | Los totales |
| **Pie de página** | Abajo de cada página | Página N de M |

Arrastra el borde de abajo de una sección para cambiar su altura. En **Propiedades** puedes pedirle que empiece página nueva, que alterne el color de las filas o que se oculte según una condición.

::: ejemplo Cómo se lee la figura
«Por cada cliente, pon su nombre; debajo, una fila por factura; al acabar, su total. Y al final de todo, el total general.»
:::

## Los elementos

A la izquierda están los campos de la tabla y los de las tablas relacionadas. Arrástralos a su sección. Además:

- **Texto**: un rótulo, que puede llevar datos dentro: `Página {pagina} de {paginas}`.
- **{{Total|total, en un informe}}**: suma, promedio, cantidad, mínimo o máximo.
- **Fórmula**: una operación entre dos datos, como `{precio}` por `{cantidad}`.
- **Líneas**, **Recuadro**, **Imagen** y **Gráfico**.
- **Campos especiales**: número de página, fecha y hora de impresión, número de registro y nombre del grupo.

El mismo **Total** da un resultado u otro **según dónde lo pongas**: en un pie de grupo suma ese grupo; en el pie del informe, todo; en el pie de página, lo de esa página. Con **Acumulado**, en **Detalles**, va creciendo fila a fila.

Cada dato tiene un **Formato**: número, moneda con su símbolo, porcentaje, fecha corta o larga… Y un **{{formato condicional}}** cambia sus colores cuando se cumple algo: en rojo, las facturas de más de 90 días.

::: consejo
Los números van a la derecha y con los mismos decimales; los textos, a la izquierda. El título de cada columna se alinea como sus datos. Solo con eso, un informe parece profesional.
:::

## Qué registros salen

En **Propiedades**, o en **Tabla, grupos, orden y filtro**, se decide el contenido: por qué se agrupa, en qué orden y qué registros cumplen el filtro.

El filtro puede usar un dato que se **pide al abrir**. En **{{Datos que se piden|informe, pedir datos}}**, añade uno con su pregunta, y cítalo en el filtro.

@fig informe-datos | El filtro usa el dato «desde», que se pregunta al abrir el informe. | 42

::: practica Ventas desde una fecha
1. En el informe, **Pedir un dato**: nombre `desde`, tipo fecha, pregunta `¿Desde qué fecha?`.
2. En **Filtro**: `fecha` **es mayor o igual que** `{desde}`.
3. Pulsa **Vista previa** y responde.
:::

Si se deja en blanco, esa condición no se aplica y salen todas. Un solo informe vale para muchas preguntas.

## Ver, imprimir y guardar

@fig informe-previa | La vista previa enseña las páginas tal como se imprimen. | 76

**Guardar como** ofrece cinco formatos:

| {{Formato|informe, formatos}} | Cuándo |
|---|---|
| **PDF** | Para entregarlo igual que se ve |
| **Excel** | Para seguir calculando: los números y las fechas lo son de verdad |
| **Word** | Para cambiar el texto |
| **CSV** | Para otro programa |
| **Texto** | Para leerlo en cualquier sitio |

El **Papel** puede ser carta, oficio, A4, A5 o un **{{recibo de 80 mm}}**, para las impresoras de los comercios.

## Desde tu aplicación

La acción **{{Abrir o imprimir un informe}}** lo usa desde un botón. Elige el informe, qué se hace con él (enseñarlo, imprimirlo o guardarlo) y, si quieres, un filtro con lo que haya en el formulario.

::: practica Imprimir esta factura
1. Crea un informe `infFactura` sobre `lineas`, con el producto, la cantidad, el precio y el importe.
2. Añade al encabezado el cliente y la fecha, arrastrándolos de las tablas relacionadas.
3. En `frmFacturasFicha`, pon un botón `btnImprimir`.
4. Añade **Guardar el registro** y, después, **Abrir o imprimir un informe** con el filtro «`factura` es igual a `{numId}`». Recuerda que `numId` es el campo `id`, arrastrado a la ficha ({cap:eventos}).
:::

¿Por qué guardar primero? Porque el informe lee de la base de datos: lo que aún no se ha guardado no saldría.

::: atencion Límites
Un informe admite hasta 200.000 registros, y no se puede poner un informe dentro de otro. Casi siempre se resuelve con una consulta o con un grupo más.
:::

::: resumen
- El asistente hace el informe; tú lo ajustas.
- Una sección dice qué se repite y cuándo.
- Un total suma lo que abarca su sección.
- **Datos que se piden** y filtro: un informe para muchas preguntas.
- Se ve, se imprime y se guarda en cinco formatos.
:::

::: preguntas
1. ¿En qué sección pones el total de cada cliente? ¿Y el total general?
2. ¿En cuál van los títulos de las columnas, si el informe tiene varias páginas?
3. Te piden un informe para seguir haciendo cuentas. ¿En qué formato lo guardas?
4. Un botón imprime la factura y sale sin la última línea añadida. ¿Por qué?
:::

::: ejercicios
1. Haz un informe de productos ordenado por nombre, con el valor de las existencias de cada uno y, al final, cuántos productos hay.
2. Pon en rojo los que tengan menos de 5 unidades.
3. Cambia el informe de ventas para que cada cliente empiece en una página nueva.
:::

::: soluciones
**Comprueba lo que sabes.** 1. En el pie del grupo; en el pie del informe. 2. En el encabezado de página. 3. Excel. 4. Porque no se guardó antes de imprimir.

**Ejercicio 1.** Una **Fórmula** con `{precio}` **por** `{existencia}`. En el pie del informe, un **Total** de tipo **Cantidad**. **Ejercicio 2.** Formato condicional: `existencia` es menor que 5. **Ejercicio 3.** En el encabezado del grupo, **Página nueva antes**.
:::
