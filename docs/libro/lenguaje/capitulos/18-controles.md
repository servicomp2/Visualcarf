# Los controles

Cada control del formulario se usa por su nombre. Aquí está todo lo que se puede leer, cambiar y pedir.

## Propiedades y métodos

Una **{{propiedad|propiedades de los controles}}** se lee y, casi siempre, se cambia. Un **método** hace algo. Lo que cambies dura mientras la ventana esté abierta: no modifica el diseño.

```vb trozo
txtNombre.Enabled = False
btnGuardar.Caption = "Crear"
txtNombre.SetFocus
```

## Lo que tienen todos

Los controles que se ven tienen estas partes:

| Se escribe | Es |
|---|---|
| `{{Name}}` | Su nombre. Solo se lee |
| `{{Enabled}}` | Si se puede usar |
| `{{Visible}}` | Si se ve |
| `{{Left}}`, `{{Top}}` | Distancia al borde izquierdo y al de arriba, en píxeles |
| `{{Width}}`, `{{Height}}` | Ancho y alto |
| `{{ToolTipText}}` | El texto que aparece al dejar el ratón encima |
| `{{BackColor}}`, `{{ForeColor}}`, `{{BorderColor}}` | Color del fondo, del texto y del borde |
| `{{FontName}}`, `{{FontSize}}` | Tipo de letra y tamaño, en píxeles |
| `{{FontBold}}`, `{{FontItalic}}`, `{{FontUnderline}}` | Negrita, cursiva y subrayado |
| `{{SetFocus}}` | Método. Lleva el cursor al control y, si hace falta, enseña su pestaña |

Un {{color|colores}} es un texto: `"#FFBE45"`, `"#FB4"` o un nombre en inglés, como `"red"`. Con `""` vuelve al normal.

## Los que guardan un dato

Cajas de texto, números, fechas, casillas, listas y demás:

| Se escribe | Es |
|---|---|
| `{{Value}}` | Lo que contiene, con su tipo: número, fecha, verdadero o falso. `Nothing` si está vacío |
| `{{Text}}` | Lo mismo, siempre como texto |
| `{{Locked}}` | Solo lectura |
| `{{Valid}}` | Si cumple sus reglas. Solo se lee |
| `{{ErrorText}}` | El aviso rojo que se ve junto a él. Con `""` se quita |
| `{{Clear}}` | Método. Lo deja vacío. Una casilla, sin marcar |

Cambiar `Text` o `Value` es como si lo escribiera la persona: **provoca** el evento `Change`, que se atiende cuando tu código termina o espera. Si el dato no es del tipo del control, da error.

```vb
Private Sub txtCorreo_LostFocus()
    If txtCorreo.Text <> "" And InStr(txtCorreo.Text, "@") = 0 Then
        txtCorreo.ErrorText = "Falta la arroba."
    End If
End Sub
```

## Según el control

| Se escribe | Lo tienen | Es |
|---|---|---|
| `{{Caption}}` | Etiquetas, botones, enlaces, casillas, interruptores, paneles, grupos, gráficos y barra de estado | El texto que se lee |
| `{{MaxLength}}` | Cajas de texto | Cuántas letras admite |
| `{{PlaceHolder}}` | Cajas de texto | El texto gris mientras está vacía |
| `{{Min}}`, `{{Max}}` | Número, deslizador, barra de progreso | Los topes |
| `{{Picture}}` | Imagen | La imagen |
| `{{Address}}` | Página web | La dirección |
| `{{Tab}}` | Pestañas | La que está a la vista. La primera es la 0 |
| `{{Interval}}` | Temporizador | Cada cuántos milisegundos. El mínimo es 10 |

Un temporizador se pone en marcha y se para con `Enabled`.

## Listas de opciones

La lista, la lista desplegable, la que tiene búsqueda, los botones de opción y la lista de casillas. Las posiciones empiezan en **0**.

| Se escribe | Es o hace |
|---|---|
| `{{AddItem}} texto [, posición]` | Añade una opción, al final o en esa posición |
| `{{RemoveItem}} posición` | La quita |
| `Clear` | Quita **todas** las opciones |
| `{{List}}` | Las opciones, como una lista. `lstCiudad.List(2)` es la tercera. Solo se lee |
| `{{ListCount}}` | Cuántas hay. Solo se lee |
| `{{ListIndex}}` | La posición de la elegida, o -1. Se puede cambiar |

```vb
Private Sub Form_Load()
    Dim c
    lstCiudad.Clear
    For Each c In Array("Caracas", "Mérida", "Valencia")
        lstCiudad.AddItem c
    Next
    lstCiudad.ListIndex = 0
End Sub
```

Si las opciones salen de una tabla, no se tocan desde aquí: da error. Cambia sus registros.

La **lista de casillas** tiene además:

| Se escribe | Es |
|---|---|
| `{{SelectedItems}}` | Las marcadas, en una `Collection` |
| `{{Selected}}(texto)` | Si esa está marcada |

```vb trozo
Dim extra
For Each extra In casExtras.SelectedItems
    lstPedido.AddItem extra
Next
If casExtras.Selected("Queso") Then numTotal.Value = numTotal.Value + 1.5
```

## Tablas, árboles y vistas de lista

| Se escribe | Es o hace |
|---|---|
| `{{Row}}` | El registro elegido, o `Nothing`. Tiene todo lo del {cap:base} |
| `{{Field}}(campo)` | Un campo del registro elegido, también los calculados. Vacío si no hay ninguno |
| `{{Refresh}}` | Vuelve a leer los datos. También lo tiene el gráfico |

Una **tabla de datos** tiene también:

| Se escribe | Es |
|---|---|
| `{{RowCount}}` | Cuántas filas hay en una tabla que se edita. En las demás, 0 |
| `{{Column}}(campo)` | Todos los valores de una columna, en una lista. Solo si se edita |

```vb trozo
If tblClientes.Row Is Nothing Then Exit Sub
MsgBox tblClientes.Row.nombre
numTotal.Value = Sum(tblLineas.Column("importe"))
```

## Qué tiene cada uno

Además de lo que tienen todos los que se ven:

@ref controles-codigo

Los menús, las barras y el temporizador no tienen lo común: de ellos se dice aquí todo.

## Todas las partes, por orden

@ref acceso
