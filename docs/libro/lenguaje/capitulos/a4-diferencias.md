# Diferencias con Visual Basic 6

Lo que cambia si ya lo conoces. Lo que no está aquí funciona como esperas.

## Cosas que dan otro resultado

Cuidado con estas: el código se acepta y hace algo distinto.

| En Visual Basic 6 | Aquí |
|---|---|
| `"1/2/2026"` puede ser el 2 de enero, según el equipo | Es siempre el **1 de febrero**: el día va delante |
| `Round(2.5)` es 2 | Es **3**. Para el par, `Round(2.5, 0, "par")` |
| `CInt(2.5)` es 2 | Es **3** |
| `True` vale -1 | Vale **1** |
| `CStr(True)` es `"True"` | Es `"Sí"` |
| `7.9 \ 2` es 4: redondea antes | Es **3**: divide y corta |
| `And` y `Or` miran las dos partes y trabajan con bits | Se detienen en cuanto se sabe la respuesta, y dan verdadero o falso |
| `"a" = "A"` es falso | Es verdadero. Los textos se comparan sin mirar mayúsculas |
| `"10" > "9"` es falso | Es verdadero: los dos son números |
| `InStr` distingue mayúsculas | No las distingue |
| `Null` contagia: `Null & "a"`, `Null = 0` | Cuenta como vacío o como 0 |
| Dos textos con fechas se comparan letra a letra | Se comparan como fechas |
| `Option Base 1` | Se ignora: las listas empiezan en 0 |
| Un dato se pasa por referencia si no se dice nada | Siempre se copia |
| `Integer` da un error al pasar de 32.767 | No tiene ese tope |
| `frmUno.Show` y `Me.Hide` guardan el estado de la ventana | Cada `Show` abre una ventana nueva |

## Cosas que se escriben de otra manera

| En Visual Basic 6 | Aquí |
|---|---|
| `#31/12/2026#` | `"31/12/2026"`, con el día delante, o `"2026-12-31"` |
| ADO, DAO y cadenas de conexión | `DB`, ya conectada |
| `rs.AddNew`, `rs.Edit`, `rs.Update` | `New tabla`, sus campos y `Save` |
| `frmUno.Show vbModal` | `frmUno.Show` |
| `Unload Me` | `Me.Close` |
| `End` | `Application.Quit` |
| `App.Title` | `Application.Title` |
| `Form_QueryUnload(Cancel, …)` | `Form_Unload` como `Function`, con `Return False` |
| `RGB(255, 0, 0)`, `vbRed` | `"#FF0000"`, `"red"` |
| `List1.List(0) = "x"` | `RemoveItem` y `AddItem` |
| `KeyPress(KeyAscii)` | `KeyPress(tecla As String)`, con nombres: `"Intro"` |
| `On Error GoTo` | Sigue valiendo; `Try` es más claro |

## Cosas nuevas

`Try… Catch… Finally`, `Return`, `Continue`, valores iniciales en `Dim`, `Decimal(12, 2)`, datos al crear un objeto, `Ask`, `Notify`, `Sum`, `Avg`, `Min`, `Max`, `CountA`, `PadLeft`, los siete modos de `Round` y todo lo que cuelga de `DB`.
