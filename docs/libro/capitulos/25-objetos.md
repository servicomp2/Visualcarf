# Controles, formularios e informes desde el código

Lo que tocas con el ratón en el diseñador también se maneja escribiendo: cada control, cada ventana y cada informe es un objeto con sus partes.

::: objetivos
- Leer y cambiar controles
- Trabajar con listas y tablas
- Manejar el formulario con Me
- Abrir otros formularios y pasarles datos
- Enseñar, imprimir y guardar informes
:::

## Propiedades y métodos

Un {{objeto}} tiene **propiedades**, que se leen y se cambian, y **{{métodos|método}}**, que hacen algo:

```vb trozo
txtNombre.Text = "Ana"          ' propiedad: se cambia
MsgBox txtNombre.Text           ' propiedad: se lee
txtNombre.SetFocus              ' método: lleva el cursor
```

Para tocar varias partes del mismo objeto, {{With}} evita repetir su nombre:

```vb trozo
With lblEstado
    .Caption = "Pendiente de cobro"
    .ForeColor = "#B02736"
    .FontBold = True
End With
```

## Lo que tienen los controles

| Se escribe | Es |
|---|---|
| {{`.Text`|Text}} | Lo que contiene, como texto |
| {{`.Value`|Value}} | Lo que contiene, con su tipo: número, fecha, sí o no |
| `.Caption` | El texto de una etiqueta, un botón o una casilla |
| `.Enabled`, `.Visible` | Si se puede usar y si se ve |
| `.Valid` | Si cumple sus reglas |
| `.ErrorText` | El aviso rojo; con `""` se quita |
| `.BackColor`, `.ForeColor` | Los colores |

::: consejo ¿Text o Value?
Para cuentas y fechas, `Value`: `numPrecio.Value * 2`. Para enseñar o unir textos, `Text`. La lista entera está en el {cap:lenguaje-ref}.
:::

## Listas y tablas

```vb
Private Sub Form_Load()
    Dim ciudad
    lstCiudad.Clear
    For Each ciudad In Array("Caracas", "Mérida", "Valencia")
        lstCiudad.AddItem ciudad
    Next
    lstCiudad.ListIndex = 0
End Sub
```

Las posiciones empiezan en 0, y `ListIndex` vale -1 si no hay nada elegido. Una lista que saca sus opciones de una tabla se llena sola: para cambiarla, cambia los registros.

En una **tabla de datos**, {{`.Row`|Row}} es el registro elegido, o `Nothing` si no hay ninguno:

```vb
Private Sub tblClientes_RowSelect()
    If tblClientes.Row Is Nothing Then Exit Sub
    lblNombre.Caption = tblClientes.Field("nombre")
    lblTelefono.Caption = tblClientes.Field("telefono")
End Sub
```

En una tabla **editable**, `RowCount` dice cuántas filas hay y `Column` da los valores de una columna: `Sum(tblLineas.Column("importe"))`.

## El formulario: Me

{{`Me`|Me}} es el formulario en el que estás.

| Se escribe | Hace |
|---|---|
| `Me.Save` | Comprueba y guarda |
| `Me.AddNew` | Empieza un registro nuevo |
| `Me.Delete` | Elimina, después de preguntar |
| `Me.MoveNext`, `Me.MovePrevious`… | Pasa de registro |
| `Me.Validate` | Comprueba sin guardar |
| `Me.IsNew`, `Me.Changed` | Si es nuevo; si hay cambios |
| `Me.Close` | Cierra |

Y `Me.campo` lee o cambia un campo del registro, **aunque no esté en la pantalla**: `Me.total`. Con `Me.id` tienes la clave del registro abierto.

## Los eventos del formulario

```vb
Private Sub Form_Load()
    Me.Caption = IIf(Me.IsNew, "Factura nueva", "Factura " & Me.id)
End Sub

Private Function Form_BeforeSave() As Boolean
    If tblLineas.RowCount = 0 Then
        MsgBox "Añade al menos un producto.", vbExclamation
        Return False
    End If
    Return True
End Function

Private Function Form_Unload() As Boolean
    If Me.Changed Then
        Return Ask("Hay cambios sin guardar. ¿Salir?", "Salir", "Seguir")
    End If
    Return True
End Function
```

{{`Form_BeforeSave`|Form_BeforeSave}} y {{`Form_Unload`|Form_Unload}} son funciones: si devuelven `False`, no se guarda o no se cierra.

## Otros formularios

```vb
Private Sub btnNueva_Click()
    frmFacturasFicha.Show                       ' una factura nueva
End Sub

Private Sub btnAbrir_Click()
    If tblClientes.Row Is Nothing Then Exit Sub
    frmClientesFicha.Show tblClientes.Field("id")   ' un cliente que ya existe
End Sub

Private Sub btnCopiar_Click()
    frmClientesFicha.txtCiudad.Text = "Mérida"      ' un dato, antes de abrirlo
    frmClientesFicha.Show
End Sub
```

## Informes

`Reports` los reúne todos. Se filtran y después se decide qué hacer:

```vb trozo
Reports.infFacturas.Show
Reports.infFacturas.Where("total", ">", 50).Print
Reports.infFacturas.Where("cliente", "=", Me.cliente).Export "pdf"
```

## La aplicación

{{`Application`|Application}} sabe cómo se llama el programa, quién lo usa y cómo cerrarlo:

```vb trozo
lblUsuario.Caption = Application.UserName & " (" & Application.Role & ")"
btnPrecios.Visible = Application.Role = "Administrador"
Application.Notify "Mi Tienda", "La copia ha terminado"
```

::: resumen
- Las propiedades se leen y se cambian; los métodos hacen algo.
- `Text` es texto; `Value` lleva su tipo.
- `Me` es el formulario, y `Me.campo`, un campo de su registro.
- `Form_BeforeSave` y `Form_Unload` pueden impedir lo que iba a pasar.
- `frmUno.Show` abre vacío, y con una clave, ese registro.
:::

::: preguntas
1. ¿Qué devuelve `tblClientes.Row` si no hay nada elegido?
2. ¿Cómo impides que se cierre un formulario?
3. ¿Cómo cambias un campo que no tiene control en la pantalla?
:::

::: ejercicios
1. Haz que el nombre del botón **Guardar** sea «Crear» cuando el registro es nuevo.
2. Pon en rojo el total cuando pase de 1.000.
3. Al hacer doble clic en una lista de ciudades, pasa la ciudad elegida a `txtCiudad`.
:::

::: soluciones
**Comprueba lo que sabes.** 1. `Nothing`. 2. Con `Return False` en `Form_Unload`. 3. Con `Me.campo = valor`.

**Ejercicios.**

```vb
Private Sub Form_Load()
    btnGuardar.Caption = IIf(Me.IsNew, "Crear", "Guardar")
End Sub

Private Sub numTotal_Change()
    numTotal.ForeColor = IIf(numTotal.Value > 1000, "#B02736", "")
End Sub

Private Sub lstCiudad_DblClick()
    txtCiudad.Text = lstCiudad.Text
End Sub
```
:::
