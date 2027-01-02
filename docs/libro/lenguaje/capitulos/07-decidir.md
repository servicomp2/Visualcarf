# Decidir

Hacer una cosa u otra según lo que pase.

## If

```forma
If condición Then
    órdenes
[ElseIf condición Then
    órdenes] …
[Else
    órdenes]
End If
```

{{`If`|If}} hace lo que va detrás del primer `{{Then}}` cuya condición se cumpla, y nada más. `{{ElseIf}}` se puede repetir y también se escribe `Else If`. `{{Else}}` va el último.

```vb corre
Dim nota As Integer = 14
If nota >= 18 Then
    MsgBox "Sobresaliente"
ElseIf nota >= 10 Then
    MsgBox "Aprobado"           ' → Aprobado
Else
    MsgBox "Suspenso"
End If
```

### En una línea

```forma
If condición Then orden [: orden …] [Else orden [: orden …]]
```

Sin `End If`. Lo que hay detrás de los dos puntos pertenece también al `If`:

```vb corre
Dim n As Integer = 5
If n > 3 Then MsgBox "grande" Else MsgBox "pequeño"     ' → grande
```

La condición se convierte en verdadero o falso. Un número vale como condición: `If n Then` es lo mismo que `If n <> 0 Then`.

## Select Case

```forma
Select Case valor
    Case prueba [, prueba …]
        órdenes
    [Case Else
        órdenes]
End Select
```

{{`Select Case`|Select Case}} calcula el valor una vez y busca la primera prueba que encaje. Hace sus órdenes y sale: no sigue con las de abajo. Una {{prueba|Case}} puede ser:

| Se escribe | Encaja si el valor |
|---|---|
| `Case 5` | Es igual |
| `Case 1, 3, 5` | Es uno de ellos |
| `Case 10 To 20` | Está entre los dos, incluidos |
| `Case Is > 100` | Cumple la comparación: `=` `<>` `<` `>` `<=` `>=` |
| `Case 1 To 5, 8, Is > 50` | Cumple alguna |
| `Case Else` | No ha encajado en ninguna. Va la última |

```vb corre
Dim edad As Integer = 70
Select Case edad
    Case Is < 0
        MsgBox "No puede ser"
    Case 0 To 17
        MsgBox "Menor"
    Case 18 To 64
        MsgBox "Adulto"
    Case Else
        MsgBox "Jubilado"       ' → Jubilado
End Select
```

Con textos no importan las mayúsculas. Para comparar cosas distintas en cada caso, usa `Select Case True`:

```vb corre
Dim total As Currency = 80, socio As Boolean = True
Select Case True
    Case total > 100
        MsgBox "10 %"
    Case socio
        MsgBox "5 %"            ' → 5 %
End Select
```

## IIf

### `IIf(condición, si se cumple, si no)`

Da uno de dos valores, en una sola línea. Solo se calcula el que hace falta, así que `IIf(n = 0, 0, 10 / n)` es seguro. Los tres datos son obligatorios.

```vb da
IIf(5 > 3, "mayor", "menor") → mayor
IIf(True, 1, 1 / 0) → 1
```
