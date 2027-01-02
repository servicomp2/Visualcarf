# El diagrama y las consultas

Los datos guardados valen por las preguntas que responden. ¿Quién compra más? ¿Qué se vendió en marzo? Aquí aprendes a preguntar sin escribir código.

::: objetivos
- Ver y crear relaciones en el diagrama
- Reunir datos de varias tablas
- Agrupar y calcular totales
- Usar una consulta como si fuera una tabla
- Conocer el editor de órdenes SQL
:::

## El diagrama de tablas

**Base de datos > {{Diagrama de tablas}}** dibuja todas las tablas y las líneas que las unen. Es el mejor mapa de tu aplicación; lo viste en la {fig:diagrama}.

- **Relacionar dos tablas**: arrastra un campo de una hasta la otra. Si arrastras la **clave**, VisualCarf crea el campo que falta.
- **Cambiar o quitar una relación**: pulsa su línea.
- **Abrir una tabla**: doble clic.
- **Ordenar** las coloca solas y **Ver todo** ajusta el tamaño.

Un proyecto con una tabla suelta, sin ninguna línea, merece una segunda mirada: ¿de verdad no tiene nada que ver con las demás?

## Qué es una consulta

Una {{consulta}} es una pregunta con nombre. No guarda datos: los busca cada vez que se abre, y por eso siempre está al día. Puede unir varias tablas, quedarse con algunos registros, agruparlos y calcular.

Queremos saber **cuánto ha comprado cada cliente**. El nombre está en `clientes` y los importes, en `facturas`.

@fig consulta | La consulta «compras_por_cliente». Arriba, las tablas; en medio, las columnas; debajo, los filtros. | 86

::: practica Cuánto ha comprado cada cliente
1. Pulsa **{{Consulta nueva|consulta, crear una}}** y añade `facturas`.
2. Añade `clientes`. Como están relacionadas, se unen solas: `id` **es igual que** `cliente`.
3. Marca `nombre` en `clientes` y `total` en `facturas`.
4. En la fila de `total`, cambia **Se calcula** por **Sumar**. La de `nombre` pasa a **Agrupar por él**.
5. En **Orden**, pon `total` **De mayor a menor**.
6. Escribe el nombre: `compras_por_cliente`.
:::

El resultado aparece debajo mientras trabajas, y la consulta se guarda sola.

## Agrupar y calcular

{{Agrupar|consulta, agrupar}} es hacer montones. «Por cliente» hace un montón con las facturas de cada uno; después, de cada montón se saca un número:

| Se calcula | Responde a |
|---|---|
| **Sumar** | ¿Cuánto en total? |
| **Contar** | ¿Cuántos? |
| **Promediar** | ¿Cuánto de media? |
| **Mínimo** y **Máximo** | ¿El menor y el mayor? ¿La primera y la última fecha? |

En cuanto una columna calcula, las demás agrupan. Por eso conviene marcar **pocos** campos: si añades `fecha`, cada montón será «un cliente en un día» y la suma ya no será la que buscabas. Es el error más común al empezar.

**Contar registros** añade una columna con cuántos hay en cada montón.

## Filtrar

En **Solo los registros en los que…** se añaden {{filtros|consulta, filtrar}}. Cada uno compara un campo con un valor, y se decide si deben cumplirse todos o basta con uno.

Cuando la consulta agrupa, el filtro puede ser sobre **cada registro** o sobre el **resultado del grupo**:

- «`fecha` es mayor o igual que 01/01/2026», en cada registro: solo se suman las facturas de este año.
- «`total` es mayor que 100», en la suma del grupo: solo salen los clientes que han comprado más de 100.

**Sin filas repetidas** quita las iguales y **Solo los primeros** deja, por ejemplo, los diez mejores.

## Los que no tienen pareja

Al unir dos tablas solo salen los registros que tienen pareja en la otra. ¿Y los clientes que **no** han comprado nunca? Empieza por `clientes`, añade `facturas` y marca en ella **{{También los que no tengan pareja|consulta, sin pareja}}**. Aparecerán con el total vacío.

## Usar la consulta

Una consulta se comporta como una tabla más. Sirve para llenar una tabla de datos, un gráfico, un informe o una lista. Desde su ventana, **Crear informe** y **Exportar…** la aprovechan directamente.

Solo se lee: para cambiar un dato se va a la tabla de origen. Y protege lo que usa: mientras una consulta necesite un campo, ese campo no se puede eliminar.

## El editor de órdenes SQL

{{SQL}} es el lenguaje en el que se habla con las bases de datos. VisualCarf lo escribe por ti, y puedes hacer toda una aplicación sin verlo. Si lo conoces, activa **Editor de órdenes SQL** en **Configuración > Entorno**; aparecerá en el menú **Base de datos**.

@fig sql | Cuántos clientes hay en cada ciudad, preguntado en SQL. | 84

```sql
SELECT ciudad, COUNT(*) AS cuantos
FROM clientes
GROUP BY ciudad
ORDER BY cuantos DESC
```

Con **El mismo SQL en todas las bases** marcado, que es lo normal, lo que escribas da el mismo resultado en SQLite, PostgreSQL y MariaDB. Los textos y las fechas van entre comillas, dobles o simples:

```sql
SELECT id, fecha, total
FROM facturas
WHERE fecha >= "01/01/2026" AND fecha < "31/12/2026"
```

Desmárcalo solo si necesitas algo propio de tu base, como crear una tabla con `CREATE`.

[[Ctrl+Intro]] ejecuta todo, o solo lo seleccionado. Separa varias órdenes con punto y coma: si una falla, no se guarda ninguna. Antes de cambiar o borrar datos pide confirmación, y **Historial** recuerda lo que has escrito.

::: atencion
En SQL, una orden de borrar sin condición borra **todo**. Escribe primero un `SELECT` con la misma condición, mira qué sale y solo entonces cámbialo por el `DELETE`.
:::

::: resumen
- El diagrama es el mapa de las tablas, y también sirve para relacionarlas.
- Una consulta une, filtra, agrupa y calcula. No guarda datos: siempre está al día.
- En cuanto algo se suma, lo demás agrupa: marca solo los campos imprescindibles.
- Se usa como una tabla, pero solo se lee.
:::

::: preguntas
1. Si los datos cambian, ¿hay que rehacer la consulta?
2. Quieres el total vendido por mes y te sale una fila por factura. ¿Qué ha pasado?
3. ¿Qué se marca para ver también los productos que no se han vendido?
:::

::: ejercicios
1. Crea una consulta con las unidades vendidas de cada producto, de más a menos.
2. Cambia la consulta anterior para que aparezcan también los que no se han vendido.
3. Saca los tres clientes que más han comprado.
:::

::: soluciones
**Comprueba lo que sabes.** 1. No: los busca cada vez. 2. Se está agrupando por la fecha completa o por otro campo que es distinto en cada factura. 3. **También los que no tengan pareja**.

**Ejercicio 1.** Tablas `lineas` y `productos`; campos `nombre` y `cantidad`, con **Sumar** y orden **De mayor a menor**. **Ejercicio 2.** Empieza por `productos`, añade `lineas` y marca **También los que no tengan pareja**. **Ejercicio 3.** En `compras_por_cliente`, **Solo los primeros**: 3.
:::
