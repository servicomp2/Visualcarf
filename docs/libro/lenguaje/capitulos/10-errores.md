# Atender los errores

Qué hacer cuando algo falla: sin conexión, un dato imposible, una división entre cero.

## Qué pasa si no se atiende

La rutina se detiene en esa línea. El {{error|errores}} pasa a quien la llamó, y de ahí a quien llamó a este, hasta que alguien lo atienda. Si nadie lo hace, llega al evento `Form_Error` del formulario; si tampoco existe, se enseña un aviso. La aplicación no se cierra, y si había una transacción abierta se deshace.

## Try

```forma
Try
    órdenes
[Catch
    órdenes si algo falla]
[Finally
    órdenes que se hacen siempre]
End Try
```

{{`Try`|Try}} necesita `{{Catch}}`, `{{Finally}}` o los dos. `Catch` no lleva nada detrás: el error está en `Err`.

```vb corre
Dim n As Integer
Try
    MsgBox 10 / n
    MsgBox "no llega aquí"
Catch
    MsgBox Err.Description      ' → No se puede dividir entre cero.
Finally
    MsgBox "fin"                ' → fin
End Try
```

- Con `Catch`, el error queda resuelto y se sigue detrás de `End Try`.
- Sin `Catch`, se hace `Finally` y el error continúa su camino.
- `Finally` se hace también si se sale con `Return`, `Exit` o `Continue`.
- Un error dentro de `Catch` no lo atiende el mismo `Try`, pero `Finally` se hace igual.
- Para volver a lanzar el mismo error desde `Catch`: `Err.Raise Err.Description`.

## Err

`{{Err}}` guarda el último error atendido.

| Se escribe | Es |
|---|---|
| `Err.{{Description}}` | Lo que pasó, en una frase |
| `Err.{{Number}}` | Su número. 0 si no ha habido ninguno |
| `Err.{{Line}}` | La línea en que ocurrió |
| `Err.{{Clear}}` | Lo olvida |
| `Err.{{Raise}} …` | Provoca un error |

`Err.Raise` admite dos formas: solo el mensaje, o número, origen y mensaje, como en Visual Basic 6. El origen no se usa. Sin mensaje, pone «Algo ha fallado.».

```vb corre
Try
    Err.Raise "La cantidad tiene que ser positiva."
Catch
    MsgBox Err.Number & ": " & Err.Description      ' → 513: La cantidad tiene que ser positiva.
End Try
Try
    Err.Raise 1001, "", "No hay existencias."
Catch
    MsgBox Err.Number           ' → 1001
End Try
```

Los errores del propio lenguaje llevan el número **1**; los tuyos, sin número, el **513**. Guíate por tus números, no por el texto de los mensajes del programa, que puede cambiar.

## On Error

La manera de Visual Basic 6. Funciona igual y no se puede mezclar: dentro de un `Try` no se admite.

```forma
On Error GoTo etiqueta
On Error Resume Next
On Error GoTo 0
```

| Orden | Desde ahí, si algo falla |
|---|---|
| `{{On Error GoTo|On Error}} etiqueta` | Salta a la etiqueta |
| `On Error Resume Next` | Sigue con la orden siguiente, como si nada. `Err` dice si falló |
| `On Error GoTo 0` | Vuelve a lo normal |

Vale hasta que termina la rutina. También atrapa los errores de las rutinas a las que llama.

### Resume

En la parte que atiende el error, `{{Resume}}` decide por dónde seguir:

| Orden | Sigue |
|---|---|
| `Resume` | Repitiendo la orden que falló |
| `Resume Next` | Con la siguiente |
| `Resume etiqueta` | En esa etiqueta |

Fuera de ahí, da error. Las tres limpian `Err`. Mientras no haya un `Resume`, un segundo error en la misma rutina ya no se atiende en ella.

```vb corre
Public Function Dividir(a As Double, b As Double) As Double
    On Error GoTo Fallo
    Dividir = a / b
    Exit Function
Fallo:
    b = 1
    Resume
End Function
Public Sub Main()
    MsgBox Dividir(10, 0)       ' → 10
End Sub
```

::: consejo Mejor Try
`On Error Resume Next` esconde los fallos, también los que no esperabas. Úsalo solo para una o dos líneas y vuelve enseguida con `On Error GoTo 0`. En código nuevo, `Try` es más claro.
:::

## Lo que no se puede atrapar

`Application.Stop`, la tecla de detener del depurador y cancelar una pregunta de un bloque terminan todo lo que está en marcha. Ni `Catch` ni `On Error` los detienen.
