# Funciones de números

Redondear, comparar y resumir, con cálculo exacto.

## Redondear

### `Round(número [, decimales [, modo]])`

{{Redondea|redondeo}}. Sin decimales, a un entero. Con decimales negativos, a decenas, centenas… El modo dice qué hacer con lo que sobra:

| Modo | Hace | 2,5 | -2,5 | 2,1 |
|---|---|---|---|---|
| `"normal"` | La mitad se aleja del cero. Es el de siempre | 3 | -3 | 2 |
| `"par"` | La mitad va al par más cercano, como en la banca | 2 | -2 | 2 |
| `"cortar"` | Quita lo que sobra | 2 | -2 | 2 |
| `"alejar"` | Cualquier resto se aleja del cero | 3 | -3 | 3 |
| `"arriba"` | Hacia el número mayor | 3 | -2 | 3 |
| `"abajo"` | Hacia el número menor | 2 | -3 | 2 |
| `"exacto"` | No redondea: da error si sobran cifras | Error | Error | Error |

```vb da
Round(1.005, 2) → 1,01
Round(-2.5) → -3
Round(1234, -2) → 1200
Round(2.5, 0, "par") → 2
Round(-2.5, 0, "arriba") → -2
Round(-2.5, 0, "abajo") → -3
Round(2.1, 0, "alejar") → 3
Round(2.9, 0, "cortar") → 2
```

### `Int(número)`

El entero de {{abajo|parte entera}}. En los negativos se aleja del cero.

```vb da
Int(2.9) → 2
Int(-2.1) → -3
```

### `Fix(número)`

Quita los decimales, sin más.

```vb da
Fix(2.9) → 2
Fix(-2.9) → -2
```

## Calcular

### `Abs(número)`

Sin signo.

```vb da
Abs(-4.5) → 4,5
```

### `Sgn(número)`

El signo: 1, 0 o -1.

```vb da
Sgn(-8) → -1
Sgn(0) → 0
```

### `Sqr(número)`

La {{raíz cuadrada}}. De un negativo da error. Para otras raíces, una potencia: la cúbica de `n` es `n ^ (1 / 3)`.

```vb da
Sqr(81) → 9
Round(Sqr(2), 6) → 1,414214
```

### `Rnd()`

Un número {{al azar|números al azar}} entre 0 y 1, sin llegar a 1. No hace falta `Randomize`, que no existe. Un entero del 1 al 6:

```vb corre
Dim dado As Integer
dado = Int(Rnd() * 6) + 1
MsgBox dado >= 1 And dado <= 6  ' → Sí
```

No lo uses para claves ni para nada que tenga que ser secreto.

## Resumir

Admiten datos sueltos, listas o las dos cosas mezcladas, hasta 99 datos. Los **vacíos no cuentan**. Con una tabla que se edita: `Sum(tblLineas.Column("importe"))`.

### `Sum(números)`

La {{suma|suma de una lista}}. Sin ningún dato, 0.

```vb da
Sum(1, 2, 3.5) → 6,5
Sum(Array(10, Nothing, 20), 5) → 35
```

### `Avg(números)`

El {{promedio}}. Sin ningún dato, `Nothing`.

```vb da
Avg(4, 8, Nothing) → 6
```

### `Min(números)`

El más bajo. Si alguno es una fecha, todos se toman por fechas.

```vb da
Min(7, 3, 9) → 3
Min("05/02/2026", "31/01/2026") → 31/01/2026
```

### `Max(números)`

El más alto. También de varias fechas.

```vb da
Max(Array(7, 3, 9)) → 9
Max("05/02/2026", "31/01/2026") → 05/02/2026
```

### `CountA(datos)`

Cuántos no están vacíos. Vale con cualquier clase de datos.

```vb da
CountA("a", "", Nothing, 5) → 2
```

::: saber Las que no están
No hay funciones de trigonometría ni logaritmos: `Sin`, `Cos`, `Tan`, `Atn`, `Log` y `Exp` no existen. Como el nombre está libre, puedes escribir las tuyas en un módulo.
:::
