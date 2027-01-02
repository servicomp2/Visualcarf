# Los tipos de datos

Qué puede guardar cada variable, cuánto vale antes de darle un valor y qué pasa al convertir un tipo en otro.

## Todos los tipos

| Tipo | Guarda | Vale al principio |
|---|---|---|
| `{{String}}` | Texto de cualquier largo | `""` |
| `{{Integer}}` | Número entero | `0` |
| `{{Long}}`, `{{LongLong}}`, `{{Byte}}` | Lo mismo que `Integer` | `0` |
| `{{Double}}` | Número con decimales | `0` |
| `{{Single}}` | Lo mismo que `Double` | `0` |
| `{{Currency}}` | Dinero: hasta 4 decimales | `0` |
| `{{Decimal}}` | Lo mismo que `Double` | `0` |
| `Decimal(cifras, decimales)` | Número con la medida que digas | `0` |
| `{{Boolean}}` | `True` o `False` | `False` |
| `{{Date}}` | Fecha, con hora o sin ella | `Nothing` |
| `{{Variant}}`, o sin tipo | Cualquier cosa | `Nothing` |
| `{{Object}}` | Lo mismo que `Variant` | `Nothing` |
| `{{Collection}}` | Un grupo de cosas | `Nothing` |
| `{{Recordset}}` | El resultado de una consulta | `Nothing` |
| Una **clase** tuya | Un objeto de esa clase | `Nothing` |
| Una **tabla** de la base | Un registro de esa tabla | `Nothing` |

Los nombres repetidos existen para que el código de Visual Basic 6 funcione al pegarlo.

::: saber Sin desbordamientos
`Integer` no se queda en 32.767 ni `Long` en 2.147.483.647: un entero puede tener hasta 50 cifras. Y `Byte` **no** se limita a 255.
:::

## Cómo son los números

Todas las cuentas se hacen en {{decimal exacto|cálculo exacto}}, sea cual sea el tipo. No hay errores de coma flotante:

```vb da
0.1 + 0.2 → 0,3
1.1 * 3 → 3,3
1 / 3 * 3 → 1
12345678901234567.25 + 0.5 → 12345678901234567,75
```

Cada resultado conserva hasta **50 cifras**. Si la parte entera necesita más, da un error. Al convertirlo en texto se escriben 18 decimales como mucho:

```vb da
1 / 3 → 0,333333333333333333
```

### Decimal con medida

`{{Decimal(cifras, decimales)|Decimal, con medida}}` dice cuántas cifras tiene en total y cuántas son decimales, como la cláusula `PIC` de COBOL. Como mucho, 38. Al guardar, **redondea** a esos decimales, y si la parte entera no cabe, **avisa** y conserva lo que había:

```vb corre
Dim total As Decimal(7, 2)
total = 12345.675
MsgBox total                    ' → 12345,68
Try
    total = 100000
Catch
    MsgBox Err.Description      ' → 100000 no cabe: el máximo son 5 cifras enteras y 2 decimales.
End Try
MsgBox total                    ' → 12345,68
```

Si se omiten los decimales, son cero: `Decimal(5)` es un entero de cinco cifras.

::: consejo ¿Cuál elijo?
Para contar, `Integer`. Para importes, `Decimal(12, 2)` o `Currency`. Para medidas y porcentajes, `Double`. Para lo demás, su tipo natural. Deja `Variant` para cuando de verdad pueda ser cualquier cosa.
:::

## Fechas

Una `Date` lleva el día y, si se le da, la hora hasta los segundos. Sin hora, es solo el día. Sumarle 1 es pasar al día siguiente. Están en el {cap:fechas}.

## Conversiones

Al guardar un dato en una variable se convierte a su {{tipo|conversión de tipos}}. Lo mismo pasa con lo que recibe y lo que devuelve una función con tipo.

### A número

| De | Resultado |
|---|---|
| Texto | El número, con coma o con punto: `"3,5"` y `"3.5"` son 3,5; `"1.234,50"` es 1.234,5 |
| `""` o `Nothing` | 0 |
| `True`, `False` | 1 y 0 |
| Otro texto | Error: «hola» no es un número |
| Fecha | Error |

`Integer` redondea, y la mitad se aleja del cero: 2,5 es 3 y -2,5 es -3. `Currency` redondea a cuatro decimales.

```vb corre
Dim n As Integer, c As Currency
n = "7,5"
c = 1.23456
MsgBox n                        ' → 8
MsgBox c                        ' → 1,2346
```

::: atencion Un punto solo son decimales
El texto `"1.234"` es **uno coma doscientos treinta y cuatro**, no mil doscientos treinta y cuatro. El punto separa los miles únicamente si detrás hay una coma, como en `"1.234,50"`.
:::

### A texto

| De | Resultado |
|---|---|
| Número | Sus cifras, sin separador de miles |
| `True`, `False` | `Sí` y `No` |
| Fecha | `31/12/2026`, o `31/12/2026 18:30` si lleva hora |
| `Nothing` | `""` |
| Lista, colección u objeto | Error |

### A verdadero o falso

| De | Es verdadero si |
|---|---|
| Número | No es 0 |
| Texto | Es `"sí"`, `"si"`, `"true"` o `"1"`. Cualquier otro es falso |
| `Nothing` | Nunca |

### A fecha

Un texto con la fecha escrita de una de las maneras del {cap:escritura}, sin las almohadillas. `""` y `Nothing` dejan la variable vacía. Un número no se convierte en fecha.

```vb corre
Dim d As Date
d = "31/12/2026"
MsgBox d + 1                    ' → 01/01/2027
```

## Saber qué hay

`IsNumeric`, `IsDate`, `IsNull` e `IsEmpty` lo dicen sin dar error. Están en el {cap:comprobar}.
