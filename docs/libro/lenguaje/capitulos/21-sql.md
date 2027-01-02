# El SQL de VisualCarf

Un solo SQL para los tres motores. VisualCarf lo entiende entero, lo comprueba y lo escribe como lo quiere cada base.

## Por qué uno propio

Cada motor tiene sus manías. Aquí se admite lo que da **el mismo resultado en los tres**, y lo que no, se rechaza con una explicación. Así puedes cambiar de SQLite a un servidor sin tocar el código. Es el mismo en `DB`, en el código, y en **Base de datos > Órdenes SQL**.

- Los textos van entre comillas **dobles o simples**: `"Mérida"` o `'Mérida'`. Una comilla igual dentro se escribe dos veces.
- Las **{{fechas|fechas, en SQL}}**, igual que en el código: `"31/12/2026"` o `"2026-12-31"`, con hora o sin ella.
- Los decimales llevan punto.
- Un nombre con espacios va entre corchetes: `[precio final]`. También entre acentos graves.
- Un {{comentario|comentarios, en SQL}} empieza por dos guiones, o va entre `/*` y `*/`.
- Al comparar textos no importan las mayúsculas, y los acentos sí: `"JOSÉ"` es igual a `"josé"`, pero no a `"jose"`. También en `LIKE`.
- Los textos se ordenan como en el diccionario español. En PostgreSQL, como tenga configurado la base.

Dentro del código, el SQL ya va entre comillas dobles. Ahí lo más cómodo son las simples, o un `?` para cada dato, que además es lo más seguro:

```vb trozo
Dim cuantas
cuantas = DB.Value("SELECT COUNT(*) FROM facturas WHERE fecha >= '01/01/2026'")
cuantas = DB.Value("SELECT COUNT(*) FROM facturas WHERE fecha >= ?", "01/01/2026")
```

::: atencion Comillas dobles y nombres de campos
En otros programas las comillas dobles rodean un nombre. Aquí se toman por un nombre solo donde no cabe otra cosa: `ORDER BY "ciudad"`. Donde va un valor son un texto, y si ese texto se llama igual que un campo, VisualCarf pregunta qué querías: `'ciudad'` es el texto y `[ciudad]`, el campo.
:::

## SELECT

```forma
SELECT [DISTINCT] [TOP cuántos] qué [AS nombre] [, …]
FROM tabla [AS otra]
[[INNER] JOIN tabla ON condición] …
[LEFT / RIGHT [OUTER] JOIN tabla ON condición] …
[CROSS JOIN tabla] …
[WHERE condición]
[GROUP BY campos [HAVING condición]]
[UNION [ALL] SELECT …]
[ORDER BY campo [ASC / DESC] [, …]]
[LIMIT cuántos [OFFSET desde]]
```

| Parte | Hace |
|---|---|
| `{{SELECT}}` | Dice qué columnas salen. `*` son todas y `c.*`, las de una tabla |
| `{{DISTINCT}}` | Quita las filas repetidas |
| `{{AS}}` | Da otro nombre. Con él se lee la columna en el código |
| `{{FROM}}` | La tabla o la consulta guardada |
| `{{JOIN}}`, `{{INNER}}` | Une otra tabla: solo lo que coincide en las dos |
| `{{LEFT}}`, `{{OUTER}}` | Une otra tabla sin perder filas de la primera |
| `{{RIGHT|RIGHT JOIN}} JOIN` | Al revés: sin perder filas de la segunda |
| `{{CROSS}} JOIN`, o una coma | Cada fila de una con todas las de la otra |
| `{{ON}}` | Cómo se relacionan |
| `{{WHERE}}` | Qué filas se leen |
| `{{GROUP}} {{BY}}` | Junta las filas con el mismo valor |
| `{{HAVING}}` | Qué grupos se quedan: es un `WHERE` para los totales |
| `{{UNION}}`, `{{ALL}}` | Pone una consulta debajo de otra. Sin `ALL`, quita repetidas |
| `{{ORDER}} BY`, `{{ASC}}`, `{{DESC}}` | Ordena por un campo, un cálculo o el número de una columna. Los vacíos, primero |
| `{{LIMIT}}`, `{{OFFSET}}` | Cuántas filas y cuántas se saltan. También `LIMIT saltar, cuántas` |
| `{{TOP}} 10` | Lo mismo que `LIMIT 10`, escrito al principio |

```sql
SELECT c.nombre, COUNT(*) AS facturas, SUM(f.total) AS vendido
FROM facturas f
JOIN clientes c ON c.id = f.cliente
WHERE f.fecha >= "01/01/2026"
GROUP BY c.nombre
HAVING SUM(f.total) > 50
ORDER BY vendido DESC
LIMIT 10
```

```sql
SELECT c.nombre, f.fecha
FROM clientes c LEFT OUTER JOIN facturas f ON f.cliente = c.id
ORDER BY c.nombre, f.fecha DESC
```

```sql
SELECT nombre FROM clientes
UNION ALL
SELECT nombre FROM productos
ORDER BY nombre LIMIT 5 OFFSET 2
```

Todo campo que salga junto a un total tiene que estar en `GROUP BY`. Un cálculo sin nombre se llama `columna1`, `columna2`… según su puesto. Dos columnas no pueden llamarse igual.

## INSERT, UPDATE y DELETE

```forma
INSERT INTO tabla (campos) VALUES (valores) [, (valores) …]
INSERT INTO tabla (campos) SELECT …
UPDATE tabla SET campo = valor [, …] [WHERE condición]
DELETE FROM tabla [WHERE condición]
```

`{{INSERT}} {{INTO}}` exige la lista de campos, y `{{VALUES}}` puede llevar varios registros. `{{UPDATE}}` cambia los campos de `{{SET|SET, en SQL}}` y `{{DELETE|DELETE, en SQL}}` borra.

```sql cambia
INSERT INTO clientes (nombre, ciudad) VALUES ("Eva", "Mérida"), ("Juan", "Coro")
```

```sql cambia
UPDATE productos SET precio = ROUND(precio * 1.1, 2) WHERE existencia > 50
```

```sql cambia
DELETE FROM facturas WHERE total = 0
```

::: atencion Sin WHERE, a todos
`UPDATE` y `DELETE` sin `WHERE` afectan a la tabla entera, y VisualCarf no pregunta. Escribe primero la condición en un `SELECT` y mira qué sale.
:::

## Condiciones

| Se escribe | Se cumple si |
|---|---|
| `=` `<>` `!=` `<` `>` `<=` `>=` | La comparación es cierta |
| `a {{AND|AND, en SQL}} b`, `a {{OR|OR, en SQL}} b`, `{{NOT|NOT, en SQL}} a` | Como en el código |
| `campo {{IS|IS NULL}} {{NULL}}`, `IS NOT NULL` | Está vacío, no lo está |
| `campo {{IN|IN, en SQL}} (1, 2, 3)` | Es uno de ellos |
| `campo IN (SELECT …)` | Está en lo que da la consulta |
| `campo {{BETWEEN}} a AND b` | Está entre los dos, incluidos |
| `campo {{LIKE|LIKE, en SQL}} 'An%'` | Encaja: `%` es cualquier texto y `_`, una letra |
| `{{EXISTS}} (SELECT …)` | La consulta da algo |

`NOT` va también delante de `IN`, `BETWEEN` y `LIKE`.

```sql
SELECT nombre FROM clientes
WHERE (nombre LIKE "A%" OR ciudad IN ("Mérida", "Caracas"))
  AND telefono IS NOT NULL
  AND NOT EXISTS (SELECT id FROM facturas WHERE cliente = clientes.id AND total > 500)
```

```sql
SELECT nombre FROM productos WHERE precio NOT BETWEEN 2 AND 5
```

::: atencion El vacío no es igual a nada
`telefono = NULL` no funciona en ninguna base: escribe `telefono IS NULL`. Y un campo vacío tampoco cumple `telefono <> '123'`.
:::

## Cuentas

`+` `-` `*` `/` y `%`, que es el resto y necesita enteros. `||` une textos{{|barras para unir textos, en SQL}}. La división lleva siempre decimales, y entre cero da un dato vacío. 

Con las **fechas**:

| Se escribe | Da |
|---|---|
| `fecha + 30`, `fecha - 30` | La fecha, tantos días después o antes |
| `fecha - fecha` | Los días que hay entre las dos |

Si una fecha no lleva hora, al compararla con otra que sí la lleva la hora no se mira: `fecha = "31/12/2026"` encuentra todo lo de ese día.

```sql
SELECT id, fecha + 30 AS vence, CURRENT_DATE - fecha AS dias
FROM facturas
WHERE fecha BETWEEN "01/01/2026" AND "31/03/2026"
```

## CASE

```forma
CASE WHEN condición THEN valor [WHEN … THEN …] [ELSE valor] END
CASE dato WHEN valor THEN valor [WHEN … THEN …] [ELSE valor] END
```

`{{CASE|CASE, en SQL}}` elige un valor: el de detrás del `{{THEN|THEN, en SQL}}` del primer `{{WHEN}}` que se cumpla, o el de `{{ELSE|ELSE, en SQL}}`. Acaba en `{{END|END, en SQL}}`. Todos los valores tienen que ser del mismo tipo.

```sql
SELECT nombre, CASE WHEN existencia = 0 THEN "Agotado" WHEN existencia < 10 THEN "Poco" ELSE "Bien" END AS estado
FROM productos
```

## Una consulta dentro de otra

Entre paréntesis, donde va un valor, si da **una sola columna**. Ve los campos de la de fuera.

```sql
SELECT c.nombre, (SELECT SUM(total) FROM facturas WHERE cliente = c.id) AS comprado
FROM clientes c
```

Detrás de `FROM` no se admite: guarda esa consulta en la base y usa su nombre.

## Funciones

| Función | Da |
|---|---|
| `{{COUNT}}(*)`, `COUNT(campo)` | Cuántas filas; cuántas no están vacías |
| `{{SUM|SUM, en SQL}}(x)`, `{{AVG|AVG, en SQL}}(x)` | La suma y el promedio |
| `{{MIN|MIN, en SQL}}(x)`, `{{MAX|MAX, en SQL}}(x)` | El más bajo y el más alto |
| `{{ROUND|ROUND, en SQL}}(x [, decimales])` | Redondea, de 0 a 10 decimales |
| `{{ABS|ABS, en SQL}}(x)` | Sin signo |
| `{{UPPER}}(t)`, `{{LOWER}}(t)` | En mayúsculas, en minúsculas |
| `{{LENGTH}}(t)`, `{{TRIM|TRIM, en SQL}}(t)` | Cuántas letras; sin espacios a los lados |
| `{{SUBSTR}}(t, desde [, cuántas])` | Una parte. También `{{SUBSTRING}}` |
| `{{RIGHT|RIGHT, en SQL}}(t, cuántas)`, `LEFT(t, cuántas)` | El final y el principio de un texto |
| `{{REPLACE|REPLACE, en SQL}}(t, buscado, nuevo)` | Cambia una parte por otra |
| `{{CONCAT}}(a, b, …)` | Une textos. Los vacíos no estorban |
| `{{COALESCE}}(a, b, …)` | El primero que no esté vacío |
| `{{NULLIF}}(a, b)` | Vacío si son iguales; si no, `a` |
| `{{YEAR|YEAR, en SQL}}(f)`, `{{MONTH|MONTH, en SQL}}(f)`, `{{DAY|DAY, en SQL}}(f)` | Las partes de una fecha |
| `{{HOUR|HOUR, en SQL}}(f)`, `{{MINUTE|MINUTE, en SQL}}(f)`, `{{SECOND|SECOND, en SQL}}(f)` | Las de la hora |
| `{{WEEKDAY|WEEKDAY, en SQL}}(f)` | El día de la semana: 1 es domingo y 7, sábado |
| `{{DATE|DATE, en SQL}}(f)` | La fecha sin su hora |
| `{{DATEADD|DATEADD, en SQL}}(medida, cuántos, f)` | Suma tiempo, con las medidas de `DateAdd`: `"m"`, `"yyyy"`, `"h"`… |
| `{{DATEDIFF|DATEDIFF, en SQL}}(medida, desde, hasta)` | Cuánto hay entre dos fechas, como `DateDiff` |
| `{{CURRENT_DATE}}`, `{{CURRENT_TIMESTAMP}}` | Hoy; este momento. Con paréntesis o sin ellos |

Los cinco totales admiten `DISTINCT` dentro: `COUNT(DISTINCT ciudad)`.

```sql
SELECT YEAR(fecha) AS ano, MONTH(fecha) AS mes, SUM(total) AS vendido, COUNT(DISTINCT cliente) AS clientes
FROM facturas
GROUP BY YEAR(fecha), MONTH(fecha)
ORDER BY 1, 2
```

```sql
SELECT UPPER(nombre) AS n, COALESCE(telefono, "sin teléfono") AS t, CONCAT(nombre, " (", ciudad, ")") AS c
FROM clientes WHERE activo = TRUE AND LENGTH(TRIM(nombre)) > 3
```

```sql
SELECT cliente, DATEADD("m", 1, fecha) AS vence, DATEDIFF("d", fecha, "31/12/2026") AS faltan
FROM facturas
WHERE WEEKDAY(fecha) <> 1 AND fecha >= DATEADD("yyyy", -5, CURRENT_DATE)
```

Los valores `{{TRUE|TRUE, en SQL}}` y `{{FALSE|FALSE, en SQL}}` sirven para los campos de sí o no; también 1 y 0.

## Lo que cada base llama a su manera

Si vienes de otra base, puedes escribir estas como las conoces: se traducen solas y dan lo mismo en todas.

| Se admite | Es |
|---|---|
| `NOW()`, `GETDATE()`, `SYSDATE` | `CURRENT_TIMESTAMP` |
| `CURDATE()` | `CURRENT_DATE` |
| `IFNULL`, `NVL`, `NZ`, `ISNULL(a, b)` | `COALESCE` |
| `LEN`, `CHAR_LENGTH` | `LENGTH` |
| `UCASE`, `LCASE`, `MID` | `UPPER`, `LOWER`, `SUBSTR` |
| `IIF(c, a, b)`, `IF(c, a, b)` | `CASE WHEN c THEN a ELSE b END` |
| `DATEDIFF(a, b)`, con dos datos | `a - b`: los días entre las dos |

```sql
SELECT TOP 10 nombre, IFNULL(telefono, "sin teléfono") AS t, IIF(activo, "sí", "no") AS activo
FROM clientes
ORDER BY nombre
```

## Lo que no se admite

| En lugar de | Escribe |
|---|---|
| `FULL JOIN` | Un `LEFT JOIN` y un `RIGHT JOIN` con `UNION` |
| `GROUP_CONCAT`, `STRING_AGG` | Lee los registros y únelos con `&` |
| `DATE_ADD`, `DATE_SUB`, `strftime` | `DATEADD`, `YEAR`, `MONTH`… |
| Una consulta detrás de `FROM` | Guárdala en la base y usa su nombre |

Tampoco se puede, dentro de un `UPDATE` o un `DELETE`, leer la misma tabla que se cambia. Las tablas y los campos se crean en el diseñador, no con `CREATE` ni `ALTER`. Para eso y para lo demás que es propio de cada base, desmarca **El mismo SQL en todas las bases** en **Órdenes SQL**; en el código no se puede.

```sql mal
SELECT c.nombre FROM clientes c FULL JOIN facturas f ON f.cliente = c.id
```
