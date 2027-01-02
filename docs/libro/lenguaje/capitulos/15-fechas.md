# Funciones de fecha

Hoy, dentro de un mes, cuántos días faltan y en qué cae.

Todas admiten la fecha escrita entre comillas dobles, `"31/12/2026"` o `"2026-12-31"`, y también una variable `Date`, un campo o el valor de un control.

## Ahora

### `Date`

La fecha de {{hoy}}, sin hora. Solo se lee: no cambia el reloj del equipo.

### `Now`

La fecha y la hora de este momento, con segundos.

### `Time`

La hora, como **texto**: `18:30:05`.

```vb trozo
lblHoy.Caption = Format(Date, "dddd d ""de"" mmmm")
lblHora.Caption = Left(Time, 5)
```

## Las partes

### `Year(fecha)`

El año.

### `Month(fecha)`

El mes, del 1 al 12.

### `Day(fecha)`

El día del mes.

```vb da
Year("5/2/2026") → 2026
Month("5/2/2026") → 2
Day("5/2/2026") → 5
```

### `Hour(fecha)`

La hora, de 0 a 23. Si la fecha no lleva hora, 0.

### `Minute(fecha)`

Los minutos.

### `Second(fecha)`

Los segundos.

```vb da
Hour("5/2/2026 18:07") → 18
Minute("5/2/2026 18:07") → 7
Second("5/2/2026 18:07:09") → 9
```

### `Weekday(fecha)`

El {{día de la semana}}: 1 es domingo, 2 es lunes… y 7, sábado.

```vb da
Weekday("5/2/2026") → 5
```

### `MonthName(mes)`

El nombre de un mes, del 1 al 12. El de un día se consigue con `Format(fecha, "dddd")`.

```vb da
MonthName(2) → febrero
```

Con un dato vacío dan error.

## Calcular

### `DateAdd(medida, cuántos, fecha)`

{{Suma tiempo|sumar tiempo a una fecha}} a una fecha. Con un número negativo, lo resta. La medida es una de estas:

| Medida | Es | Medida | Es |
|---|---|---|---|
| `"d"`, `"y"`, `"w"` | Días | `"yyyy"` | Años |
| `"ww"` | Semanas | `"h"` | Horas |
| `"m"` | Meses | `"n"` | Minutos |
| `"q"` | Trimestres | `"s"` | Segundos |

Al sumar meses, si ese día no existe se queda en el último del mes. La cantidad se redondea a un entero.

```vb da
DateAdd("m", 1, "31/01/2026") → 28/02/2026
DateAdd("yyyy", -1, "05/02/2026") → 05/02/2025
DateAdd("ww", 2, "05/02/2026") → 19/02/2026
DateAdd("h", 5, "05/02/2026 20:00") → 06/02/2026 01:00
```

### `DateDiff(medida, desde, hasta)`

Cuánto hay entre dos fechas. Es negativo si `hasta` es anterior.

```vb da
DateDiff("d", "01/02/2026", "01/03/2026") → 28
DateDiff("n", "05/02/2026 10:00", "05/02/2026 11:30") → 90
DateDiff("yyyy", "31/12/2025", "01/01/2026") → 1
```

::: atencion Años y meses cuentan cambios de calendario
En el último ejemplo solo ha pasado un día, pero ha cambiado el año. Con `"m"`, `"q"` y `"yyyy"` se restan los meses, los trimestres y los años, sin mirar el día. Las semanas, los días, las horas, los minutos y los segundos sí son enteros cumplidos.
:::

La {{edad|edad, calcular}} de una persona, bien calculada:

```vb corre
Public Function Edad(nacio As Date, hoy As Date) As Integer
    Edad = Year(hoy) - Year(nacio)
    If DateSerial(Year(hoy), Month(nacio), Day(nacio)) > hoy Then Edad = Edad - 1
End Function
Public Sub Main()
    MsgBox Edad("20/08/2000", "05/02/2026")     ' → 25
End Sub
```

### `DateSerial(año, mes, día)`

Una fecha a partir de sus números. Lo que se pasa se acarrea: el mes 13 es enero del año siguiente, y el día 0, el {{último del mes anterior|último día del mes}}.

```vb da
DateSerial(2026, 2, 5) → 05/02/2026
DateSerial(2026, 3, 0) → 28/02/2026
DateSerial(2026, 13, 1) → 01/01/2027
```
