# El lenguaje

Variables, decisiones, repeticiones y funciones. Son pocas piezas, y con ellas se construye todo lo demás.

::: objetivos
- Declarar variables con su tipo
- Calcular y unir textos
- Decidir con If y con Select Case
- Repetir con For, For Each y Do
- Escribir tus propias funciones
- Atender los errores
:::

## Variables y tipos

Toda {{variable|variables, en el código}} se {{declara|Dim}} con `Dim` antes de usarla:

```vb trozo
Dim nombre As String
Dim cantidad As Integer
Dim total As Decimal(12, 2)
Dim pagada As Boolean, vence As Date
nombre = "Ana"
cantidad = 3
total = 19.5
vence = "31/12/2026"
```

Es obligatorio, y es un favor: si te equivocas al escribir `totl`, el editor lo señala en lugar de crear una variable nueva y vacía.

| {{Tipo|tipos, en el código}} | Guarda |
|---|---|
| `String` | Texto |
| `Integer`, `Long` | Números enteros |
| `Double`, `Single` | Números con decimales |
| `Currency` | Dinero, con 4 decimales |
| `Decimal(12, 2)` | 12 cifras en total, 2 de ellas decimales |
| `Boolean` | `True` o `False` |
| `Date` | Una fecha, con o sin hora |
| `Collection` | Varias cosas, una detrás de otra |
| El nombre de una tabla | Un registro: `Dim c As New clientes` |
| `Variant`, o sin tipo | Cualquier cosa |

Al guardar un dato se convierte a su tipo. Si no se puede, avisa: «`hola` no es un número».

::: consejo Para importes, Decimal
`Decimal(12, 2)` redondea a dos decimales al guardar y avisa si el número no cabe. Todas las cuentas son decimales y exactas, sea cual sea el tipo: `0.1 + 0.2` es `0.3`.
:::

Una {{constante|constantes, Const}} no cambia nunca: `Const TOPE = 100`.

## Cuentas y textos

| Signo | Hace | Signo | Hace |
|---|---|---|---|
| `+` `-` `*` `/` | Las cuatro cuentas | `&` | Une textos |
| `^` | Potencia | `=` `<>` `<` `>` `<=` `>=` | Compara |
| `\` | División entera: `17 \ 5` es 3 | `And` `Or` `Not` | Combina condiciones |
| `Mod` | Resto: `17 Mod 5` es 2 | `Like` | Se parece a: `"F-01" Like "F-##"` |

Al comparar textos no importan las mayúsculas: `"ANA" = "ana"` es verdadero.

```vb trozo
Dim aviso As String
aviso = "Total: " & Format(1234.5, "#,##0.00")
aviso = aviso & vbCrLf & "Vence: " & Format(Date + 30, "dd/mm/yyyy")
MsgBox aviso
```

Las {{fechas|fechas, en el código}} se escriben **entre comillas dobles**, con el día delante, `"31/12/2026"`, o con el año delante, `"2026-12-31"`. Se comparan y se restan como fechas, estén en el lado que estén, y se les suman días con `+`. Una línea larga se parte con un guion bajo al final.

## Decidir

```vb trozo
If numTotal.Value >= 100 Then
    lblEnvio.Caption = "Envío gratis"
ElseIf numTotal.Value >= 50 Then
    lblEnvio.Caption = "Envío: 3"
Else
    lblEnvio.Caption = "Envío: 5"
End If
```

Con una sola orden cabe en una línea: `If numTotal.Value = 0 Then Exit Sub`.

Para comparar lo mismo con muchos valores, {{Select Case}} se lee mejor:

```vb trozo
Select Case lstPago.Value
    Case "Efectivo"
        lblNota.Caption = "5 % de descuento"
    Case "Tarjeta", "Transferencia"
        lblNota.Caption = "Sin descuento"
    Case Else
        lblNota.Caption = "Elige una forma de pago"
End Select
```

Un caso admite también rangos, `Case 1 To 5`, y comparaciones, `Case Is > 100`.

## Repetir

```vb trozo
' Un número conocido de veces.
Dim i As Integer, suma As Currency
For i = 1 To 12
    suma = suma + i
Next

' Cada elemento de una lista.
Dim dia
For Each dia In Array("lunes", "martes", "miércoles")
    lstDias.AddItem dia
Next

' Mientras se cumpla algo.
Dim intentos As Integer
Do While intentos < 3
    intentos = intentos + 1
Loop
```

`Exit For` y `Exit Do` salen del bucle. `Continue For` y `Continue Do` pasan a la vuelta siguiente. Con `Step` se cambia el paso: `For i = 10 To 0 Step -2`.

## Listas y colecciones

```vb trozo
Dim meses(11) As Currency
meses(0) = 150.5
meses(11) = 300

Dim nombres As New Collection
nombres.Add "Ana"
nombres.Add "Luis"
MsgBox nombres.Count & " nombres. El primero es " & nombres(1)
```

Las {{listas|listas, en el código}} **empiezan en 0** y las {{colecciones|Collection}}, **en 1**. `Dim meses(11)` tiene doce sitios, del 0 al 11. Usa una lista cuando sepas cuántos hay y una colección cuando no.

## Funciones propias

Una **rutina** (`Sub`) hace algo. Una {{función|funciones, propias}} (`Function`) hace algo y **devuelve un resultado**:

```vb
Private Function ConIva(precio As Currency, Optional tasa = 16) As Currency
    Return Round(precio * (1 + tasa / 100), 2)
End Function

Private Sub btnVer_Click()
    MsgBox ConIva(100) & " y " & ConIva(100, 8)
End Sub
```

`Optional` da un valor para cuando no se indica. También se puede devolver como en VB6, poniendo el resultado en el nombre de la función: `ConIva = …`.

Un número, un texto o una fecha llegan a la función como una copia: si los cambia dentro, fuera no se nota. Por eso no existe `ByRef`. Las listas, las colecciones y los objetos no se copian: lo que la función cambie en ellos sí se ve fuera.

::: consejo
Una función debería caber en la pantalla y hacer una sola cosa. Si para contar lo que hace necesitas decir «y además», son dos.
:::

## Las funciones que ya existen

Hay cerca de setenta, en el {cap:lenguaje-ref}. Estas son las de todos los días:

| Para | Funciones |
|---|---|
| Textos | `Len`, `Left`, `Right`, `Mid`, `Trim`, `UCase`, `LCase`, `InStr`, `Replace`, `Split`, `Join` |
| Números | `Round`, `Int`, `Abs`, `Min`, `Max`, `Sum`, `Val` |
| Fechas | `Date`, `Now`, `Year`, `Month`, `Day`, `DateAdd`, `DateDiff` |
| Comprobar | `IsDate`, `IsNumeric`, `IsNull`, `IsEmpty` |
| Hablar | `MsgBox`, `Ask`, `InputBox`, `Notify` |

`Ask` merece un comentario: pregunta y devuelve `True` si se acepta, sin más vueltas.

```vb trozo
If Ask("¿Eliminar el cliente?", "Eliminar", "Conservar") Then Me.Delete True
```

## Errores

{{Try… Catch|Try}} intenta algo y, si falla, hace otra cosa. Lo de `Finally` se hace siempre:

```vb trozo
Try
    DB.Execute "UPDATE productos SET precio = precio * ?", 1.05
    Notify "Precios actualizados", vbSuccess
Catch
    MsgBox "No se pudo: " & Err.Description, vbCritical
Finally
    Me.Refresh
End Try
```

{{Err}} dice qué pasó: `Err.Description`, `Err.Number` y `Err.Line`. Para provocar un error con tu propio mensaje, `Err.Raise "La cantidad tiene que ser positiva."`. Si vienes de VB6, `On Error GoTo` y `On Error Resume Next` también funcionan; `Try` se lee mejor.

::: resumen
- Declara siempre con `Dim` y elige el tipo.
- `If` y `Select Case` deciden; `For`, `For Each` y `Do` repiten.
- Las listas empiezan en 0 y las colecciones, en 1.
- Una función devuelve un resultado con `Return`.
- `Try… Catch… End Try` atiende los errores.
:::

::: preguntas
1. ¿Cuánto valen `17 \ 5` y `17 Mod 5`?
2. ¿Cuántos elementos caben en `Dim notas(4)`?
3. ¿Qué diferencia hay entre `Sub` y `Function`?
4. ¿Qué hace `Continue For`?
:::

::: ejercicios
1. Escribe una función `EsPar(n)` que devuelva `True` o `False`.
2. Escribe una función que reciba un nombre y devuelva sus iniciales: de «Ana Pérez», «AP».
3. Suma los números del 1 al 100 que sean múltiplos de 3.
:::

::: soluciones
**Comprueba lo que sabes.** 1. 3 y 2. 2. Cinco, del 0 al 4. 3. `Function` devuelve un resultado. 4. Pasa a la vuelta siguiente.

**Ejercicios.**

```vb
Private Function EsPar(n As Integer) As Boolean
    Return n Mod 2 = 0
End Function

Private Function Iniciales(nombre As String) As String
    Dim parte, r As String
    For Each parte In Split(Trim(nombre), " ")
        If parte <> "" Then r = r & UCase(Left(parte, 1))
    Next
    Return r
End Function

Private Sub btnSumar_Click()
    Dim i As Integer, suma As Integer
    For i = 3 To 100 Step 3
        suma = suma + i
    Next
    MsgBox suma
End Sub
```
:::
