# Cómo usar este libro

Este libro describe el lenguaje entero. Está hecho para consultar: cada orden, cada función y cada objeto tienen su sitio, con su forma de escribirse y sus ejemplos.

## Qué lenguaje es

El código de VisualCarf se parece al de {{Visual Basic 6}}: se lee casi como una frase, no distingue mayúsculas de minúsculas y cada bloque dice dónde acaba. Se le ha quitado lo difícil, como las llamadas a Windows, y se le ha añadido lo que faltaba: errores con `Try`, cálculo decimal exacto y una base de datos lista para usar.

Si nunca has programado, empieza por la parte 6 del *Manual de usuario*, que lo enseña paso a paso. Si vienes de Visual Basic 6, mira primero el {cap:diferencias}.

## Activar el código

El código está oculto hasta que lo pides. En **Herramientas > Configuración > Entorno**, en las opciones avanzadas, marca **Escribir código en los formularios, módulos y clases**. Con [[F7]] se ve el código de un formulario y con [[Mayús+F7]], su diseño.

@fig codigo-editor | El editor de código. 1: el control. 2: el evento. 3: el margen de las paradas. 4: las sugerencias.

## Un vistazo

Esto es una rutina completa. Se ejecuta al pulsar el botón `btnSaludar`:

```vb
Private Sub btnSaludar_Click()
    Dim nombre As String
    nombre = Trim(txtNombre.Text)
    If nombre = "" Then
        MsgBox "Escribe tu nombre.", vbExclamation
        txtNombre.SetFocus
        Exit Sub
    End If
    MsgBox "¡Hola, " & nombre & "!"
End Sub
```

## Cómo se escriben las reglas

Antes de los ejemplos, cada orden tiene su **{{forma|forma de una orden}}**, en un recuadro como este:

```forma
For contador = desde To hasta [Step paso]
    órdenes
Next [contador]
```

| Signo | Quiere decir |
|---|---|
| `For`, `To`, `Next` | Con mayúscula inicial, se escribe tal cual |
| `contador`, `desde` | En minúsculas, lo pones tú |
| `[ ]` | Lo de dentro se puede omitir |
| `a / b` | Una de las dos cosas |
| `…` | Se puede repetir |

Los corchetes, la barra y los puntos suspensivos de estas formas **no se escriben**.

## Cómo se leen los ejemplos

Una flecha enseña el resultado:

```vb da
Left("Factura", 3) → Fac
Round(2.345, 2) → 2,35
```

Y cuando el ejemplo es un trozo de código, el resultado de cada `MsgBox` va al lado, como comentario:

```vb corre
Dim i As Integer, suma As Integer
For i = 1 To 4
    suma = suma + i
Next
MsgBox suma                     ' → 10
```

::: saber Resultados comprobados
Los resultados que ves en estas dos clases de ejemplos no están escritos a mano: al crear el libro, el propio lenguaje los calcula, y si uno no coincide el libro no se crea.
:::

Los decimales se ven con coma o con punto según el idioma del equipo. En este libro, con coma.

## Cómo se ejecuta

VisualCarf comprueba el código **mientras lo escribes** y señala los errores en su línea. Al ejecutar o generar la aplicación, lo traduce a órdenes sencillas que el motor realiza una a una. Quien recibe la aplicación no recibe lo que escribiste, solo esas órdenes.

Mientras el código trabaja, la ventana sigue respondiendo. No hace falta llamar a `DoEvents` en los bucles largos.
