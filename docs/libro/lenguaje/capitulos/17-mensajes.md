# Mensajes y esperas

Hablar con quien usa la aplicación, pedirle un dato y esperar. Desde los módulos necesitan, como todo lo que se ve, una ventana abierta.

## Mensajes

### `MsgBox(texto [, botones [, título]])`

Enseña un mensaje y **espera** a que se cierre. `botones` es la suma de dos constantes: los {{botones|MsgBox, botones}} y la clase de mensaje.

| Botones | Vale | Enseña |
|---|---|---|
| `{{vbOKOnly}}` | 0 | Aceptar. Es lo normal |
| `{{vbOKCancel}}` | 1 | Aceptar y Cancelar |
| `{{vbYesNoCancel}}` | 3 | Sí, No y Cancelar |
| `{{vbYesNo}}` | 4 | Sí y No |

| Clase | Vale | Es |
|---|---|---|
| `{{vbCritical}}` | 16 | Un error |
| `{{vbQuestion}}` | 32 | Una pregunta |
| `{{vbExclamation}}` | 48 | Una advertencia |
| `{{vbInformation}}` | 64 | Una información |
| `{{vbSuccess}}` | 80 | Todo ha ido bien |

Devuelve el botón pulsado:

| Respuesta | Vale | Se pulsó |
|---|---|---|
| `{{vbOK}}` | 1 | Aceptar |
| `{{vbCancel}}` | 2 | Cancelar, o se cerró |
| `{{vbYes}}` | 6 | Sí |
| `{{vbNo}}` | 7 | No, o se cerró uno de `vbYesNo` |

```vb trozo
Select Case MsgBox("¿Guardar los cambios?", vbYesNoCancel + vbQuestion, "Factura")
    Case vbYes
        Me.Save
    Case vbCancel
        Exit Sub
End Select
```

Sin título, lleva el del formulario.

### `Ask(texto [, sí [, no [, título]]])`

Una {{pregunta|Ask}} con dos botones, con el texto que quieras en cada uno. Devuelve `True` si se acepta.

```vb trozo
If Ask("¿Eliminar la factura?", "Eliminar", "Conservar") Then Me.Delete True
```

### `Notify(texto [, clase])`

Un {{aviso|avisos}} que desaparece solo y no detiene nada. La clase es una de las de arriba; si no se dice, `vbInformation`.

```vb trozo
Notify "Copia terminada", vbSuccess
```

## Pedir un dato

### `InputBox(texto [, título [, valor [, tipo]]])`

Pide un dato y devuelve lo escrito como texto, o `Nothing` si se cancela. `valor` es lo que aparece ya puesto. Una fecha llega como `2026-12-31`, y una variable `Date` la entiende. El {{tipo|InputBox, tipos}}:

| Tipo | Enseña |
|---|---|
| `"text"` | Una línea de texto. Es lo normal |
| `"memo"` | Varias líneas |
| `"number"` | Un número |
| `"date"` | Una fecha con su calendario |
| `"password"` | Una contraseña, que no se ve |
| Una lista | Una lista para elegir |

```vb trozo
Dim r, cantidad As Integer, ciudad
r = InputBox("¿Cuántas cajas?", "Entrada", 1, "number")
If IsNull(r) Then Exit Sub
cantidad = r
ciudad = InputBox("Ciudad", "Envío", "", Array("Caracas", "Mérida", "Valencia"))
```

## Esperar

### `Sleep(milisegundos)`

{{Espera|esperar}} sin bloquear la ventana. Mientras, pueden ocurrir otros eventos.

### `DoEvents()`

Deja que la ventana se ponga al día. Casi nunca hace falta: el lenguaje ya lo hace solo.

```vb trozo
lblEstado.Caption = "Trabajando…"
Sleep 500
DoEvents
```

## Constantes de texto

| Constante | Es |
|---|---|
| `{{vbCrLf}}` | Salto de línea, como lo escribe Windows |
| `{{vbNewLine}}`, `{{vbLf}}` | Salto de línea |
| `{{vbCr}}` | Retorno de carro |
| `{{vbTab}}` | Tabulador |
| `{{vbNullString}}` | Texto vacío, igual que `""` |

Cualquiera de los saltos vale en un mensaje:

```vb corre
MsgBox "Uno" & vbNewLine & "Dos"        ' → Uno⏎Dos
```
