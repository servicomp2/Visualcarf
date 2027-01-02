# Asignar y llamar

Las dos órdenes más frecuentes: guardar un valor y pedir que algo se haga.

## Asignar

```forma
destino = valor
Set destino = objeto
Let destino = valor
```

El signo {{igual|asignar}} guarda a la izquierda lo que se calcula a la derecha. El destino puede ser una variable, una posición de una lista, una propiedad o el nombre de la función en la que se está.

```vb trozo
Dim total As Currency, notas(3) As Integer
total = 12.5 * 3
notas(0) = 20
txtNombre.Text = "Ana"
Me.fecha = Date
```

`{{Set}}` se pone por costumbre al guardar un **objeto**, como un registro o una colección. `{{Let}}`, al guardar un dato. Las dos palabras son opcionales y no cambian nada.

```vb trozo
Dim c As clientes
Set c = DB.clientes.Find(5)
```

::: atencion El mismo signo compara
Como orden, `a = b` guarda. Dentro de una condición, compara. Por eso `a = b = 5` no guarda 5 en las dos: compara `b` con 5 y guarda en `a` si es verdad.
:::

### Un control no se guarda en una variable

`Set t = txtNombre` da error: pide qué parte del control quieres. Para trabajar con un control cualquiera, dáselo a una rutina:

```vb
Private Sub Resaltar(caja)
    caja.BackColor = "#FFF3D9"
    caja.SetFocus
End Sub

Private Sub btnRevisar_Click()
    If txtNombre.Text = "" Then Resaltar txtNombre
End Sub
```

## Llamar

```forma
Rutina dato1, dato2
Rutina(dato1, dato2)
Call Rutina(dato1, dato2)
x = Función(dato1, dato2)
```

Como orden suelta, una {{rutina|llamar a una rutina}} se llama **sin paréntesis** o con ellos. `{{Call}}` es opcional. Si se usa el resultado, los paréntesis son obligatorios.

```vb trozo
MsgBox "Guardado", vbInformation
MsgBox("Guardado", vbInformation)
Call MsgBox("Guardado", vbInformation)
Dim r As Integer
r = MsgBox("¿Seguir?", vbYesNo)
```

Una función sin datos se usa con paréntesis o sin ellos: `Now` y `Now()`.

Los datos van **en orden**. No se pueden saltar ni dar por su nombre: `MsgBox "Hola", , "Título"` y `MsgBox texto:="Hola"` no existen aquí.

```vb mal
MsgBox "Hola", , "Título"
```

## El punto

El {{punto|punto y miembros}} separa un objeto de sus partes, y se pueden encadenar: `tblClientes.Row.nombre`. El signo `!` hace lo mismo y se usa por costumbre con los campos: `c!nombre`. Los dos van pegados al nombre de la izquierda.

## With

```forma
With objeto
    .parte = valor
    .método
End With
```

{{`With`|With}} evita repetir el nombre. Dentro, lo que empieza por un punto es de ese objeto. Se pueden poner unos dentro de otros: el punto es siempre del de más adentro. El objeto se busca una sola vez, al entrar.

```vb trozo
With lblEstado
    .Caption = "Pendiente"
    .ForeColor = "#B02736"
    .FontBold = True
End With
```
