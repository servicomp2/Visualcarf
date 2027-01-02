# Repetir

Cuatro bucles: para contar, para recorrer, para esperar a que algo se cumpla y el de siempre.

## For

```forma
For contador = desde To hasta [Step paso]
    órdenes
Next [contador]
```

{{`For`|For}} repite contando. `{{Step}}` es cuánto se suma en cada vuelta: 1 si no se dice, y puede ser negativo o llevar decimales. Con 0 da error.

- `desde`, `hasta` y el paso se calculan **una vez**, al empezar.
- Si `desde` ya se ha pasado de `hasta`, no da ninguna vuelta.
- Al terminar, el contador vale el primero que se pasó.
- El contador tiene que estar declarado.
- El nombre detrás de `{{Next}}` se puede omitir; si se pone, tiene que ser el suyo.

```vb corre
Dim i As Integer, s As String
For i = 10 To 0 Step -3
    s = s & i & " "
Next i
MsgBox s                        ' → 10 7 4 1
MsgBox i                        ' → -2
```

El paso con decimales es exacto: de 0 a 1 de 0,1 en 0,1 son once vueltas, ni una más ni una menos. Para eso, el contador no puede ser `Integer`.

## For Each

```forma
For Each cosa In grupo
    órdenes
Next [cosa]
```

{{`For Each`|For Each}} recorre un grupo de principio a fin. El {{grupo|In}} puede ser:

| Grupo | Cada vuelta da |
|---|---|
| Una lista o una `Collection` | Un elemento |
| `DB.tabla`, también con `Where` y `OrderBy` | Un registro |
| `DB.Query(…)` | Una fila de la consulta |
| Una tabla que se edita, como `tblLineas` | El registro de cada fila |
| Una lista de opciones, como `lstCiudad` | El texto de cada opción |

Las listas y las colecciones se recorren sobre una **copia**: dentro del bucle se puede añadir o quitar sin que afecte a las vueltas.

```vb corre
Dim dia, s As String
For Each dia In Array("lun", "mar", "mié")
    s = s & dia & "."
Next
MsgBox s                        ' → lun.mar.mié.
```

Un texto no se puede recorrer: usa `Split` o `Mid`.

## Do… Loop

```forma
Do [While condición / Until condición]
    órdenes
Loop [While condición / Until condición]
```

{{`Do`|Do}} repite **mientras** se cumpla algo, con `{{While}}`, o **hasta** que se cumpla, con `{{Until}}`. La condición va arriba o abajo, no en los dos sitios:

| Se escribe | Mira la condición | Vueltas como poco |
|---|---|---|
| `Do While c` … `Loop` | Antes, y sigue si es verdadera | 0 |
| `Do Until c` … `Loop` | Antes, y sigue si es falsa | 0 |
| `Do` … `Loop While c` | Después, y sigue si es verdadera | 1 |
| `Do` … `Loop Until c` | Después, y sigue si es falsa | 1 |
| `Do` … `Loop` | Nunca: se sale con `Exit Do` | 1 |

```vb corre
Dim n As Integer
Do
    n = n + 1
Loop Until n >= 5
MsgBox n                        ' → 5
Do Until n = 0
    n = n - 1
Loop
MsgBox n                        ' → 0
```

## While… Wend

```forma
While condición
    órdenes
Wend
```

{{`While… Wend`|Wend}} es la forma antigua de `Do While… Loop` y hace lo mismo. Cuenta como un `Do`: se sale con `Exit Do`.

```vb corre
Dim n As Integer = 1
While n < 100
    n = n * 2
Wend
MsgBox n                        ' → 128
```

## Salir y saltar

| Orden | Hace |
|---|---|
| `{{Exit For}}` | Sale del `For` o `For Each` más cercano |
| `{{Exit Do}}` | Sale del `Do` o `While` más cercano |
| `{{Continue For}}` | Pasa a la vuelta siguiente del `For` |
| `{{Continue Do}}` | Pasa a la vuelta siguiente del `Do` o `While` |

`Continue Do` en un bucle con la condición abajo la mira antes de seguir.

```vb corre
Dim i As Integer, s As String
For i = 1 To 10
    If i Mod 2 = 0 Then Continue For
    If i > 7 Then Exit For
    s = s & i
Next
MsgBox s                        ' → 1357
```

Para salir de dos bucles a la vez, pon los bucles en una función y usa `Return`.

## GoTo

```forma
GoTo etiqueta
etiqueta:
```

{{`GoTo`|GoTo}} salta a una {{etiqueta|etiquetas}} de la misma rutina: un nombre seguido de dos puntos al principio de una línea. Puede salir de un bucle, pero no entrar ni salir de un `Try`.

```vb corre
Dim n As Integer
Otra:
n = n + 1
If n < 3 Then GoTo Otra
MsgBox n                        ' → 3
```

Casi siempre hay algo mejor: un bucle, `Exit` o una función.
