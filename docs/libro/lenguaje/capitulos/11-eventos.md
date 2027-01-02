# El código de un formulario

Cada formulario tiene su propio código. Se ejecuta cuando pasa algo: se pulsa un botón, se cambia un dato, se abre la ventana.

## Rutinas de evento

El nombre de la rutina dice **quién** y **qué**:

```forma
Private Sub control_Evento([dato])
Private Sub Form_Evento([dato])
Private Sub menú_Elemento_Click()
```

No hay que conectar nada: si el {{evento|eventos}} ocurre y existe una rutina con ese nombre, se ejecuta. Si cambias el nombre de un control en el diseñador, VisualCarf cambia también sus rutinas.

En un menú, el elemento se nombra por su texto, sin espacios ni tildes y con mayúscula en cada palabra: «Guardar como» de `mnuPrincipal` es `mnuPrincipal_GuardarComo_Click`. Si hay dos iguales, el segundo lleva un 2. Si empieza por una cifra, lleva delante un guion bajo.

## Eventos de los controles

| Evento | Ocurre |
|---|---|
| `{{Click}}` | Al pulsarlo |
| `{{DblClick}}` | Al hacer doble clic |
| `{{Change}}` | Al cambiar su contenido. En textos y números, al hacer una pausa de un tercio de segundo |
| `{{GotFocus}}` | Al entrar en él |
| `{{LostFocus}}` | Al salir, después de comprobar el dato |
| `{{KeyPress}}(tecla As String)` | Al pulsar una tecla |
| `{{MouseEnter}}`, `{{MouseLeave}}` | Al entrar y salir el ratón |
| `{{MouseMove}}` | Al mover el ratón por encima, como mucho diez veces por segundo |
| `{{DragDrop}}(dato)` | Al soltar sobre él otro control. `dato` es lo que contenía |
| `{{RowSelect}}` | Al elegir un registro en una tabla, un árbol o una vista de lista |
| `{{Timer}}` | En un temporizador, cada vez que pasa su tiempo |

El {cap:controles} dice cuáles tiene cada control.

`KeyPress` recibe la tecla ya pulsada: la letra, `F1`, o uno de estos nombres: `Intro`, `Esc`, `Espacio`, `Supr`, `Tab`, `Retroceso`, `Arriba`, `Abajo`, `Izquierda`, `Derecha`, `Inicio`, `Fin`, `RePág` y `AvPág`. Las combinaciones se unen con `+`, en este orden: `Ctrl+Alt+Mayús+F5`. Con una letra no se pone `Mayús`: llega ya en mayúscula.

```vb
Private Sub txtBuscar_KeyPress(tecla As String)
    If tecla = "Intro" Then tblClientes.Refresh
    If tecla = "Esc" Then txtBuscar.Clear
End Sub
```

## Eventos del formulario

| Rutina | Ocurre |
|---|---|
| `Form_{{Load}}` | Una vez, al abrirse. Los datos que le dio otro formulario ya están |
| `Form_{{BeforeSave}}` | Antes de comprobar y guardar |
| `Form_{{AfterSave}}` | Después de guardar |
| `Form_{{Unload}}` | Antes de cerrarse |
| `Form_{{Error}}(mensaje As String)` | Cuando un error no lo ha atendido nadie |

`Form_BeforeSave` y `Form_Unload` pueden **impedir** lo que iba a pasar. Para eso se escriben como `Function` y devuelven `False`:

```vb
Private Function Form_BeforeSave() As Boolean
    If tblLineas.RowCount = 0 Then
        Notify "La factura no tiene productos.", vbExclamation
        Return False
    End If
    Return True
End Function
```

::: atencion Devuelve True
Con `As Boolean`, una función que termina sin `Return` devuelve `False`, e impide guardar o cerrar. No olvides el `Return True` del final.
:::

Cuando llega `AfterSave`, el registro **ya está guardado**: un error ahí no lo deshace. Si necesitas que todo se guarde o nada, guarda desde tu código, entre `DB.BeginTrans` y `DB.CommitTrans`: entonces `Me.Save` y los dos eventos forman parte de esa transacción.

## Cuándo se ejecuta

- Si el evento tiene también **acciones de bloques**, primero se hacen los bloques y después el código.
- Si el formulario **hereda** de otro, primero va el código del formulario base y después el suyo, cada uno con sus propias variables.
- Un evento **no se repite mientras no termine**: pulsar dos veces seguidas un botón no ejecuta dos veces su rutina a la vez.
- Una rutina de evento puede omitir los datos que no use: `Private Sub txtBuscar_KeyPress()`.

## Lo que se ve desde un formulario

Sus variables y rutinas, sus controles por su nombre, `Me`, `DB`, `Application`, `Reports`, `Vars`, `Globals`, los demás formularios y todo lo público de los módulos.

Una variable no puede llamarse como un control. Si se llama así dentro de una rutina, tapa al control.

## Variables públicas

Otro formulario puede dar valor a una variable `Public` **antes de abrirlo**:

```vb
Public ciudadInicial As String

Private Sub Form_Load()
    If ciudadInicial <> "" Then txtCiudad.Text = ciudadInicial
End Sub
```

Se usa así: `frmClientesFicha.ciudadInicial = "Mérida"` y después `frmClientesFicha.Show`. Solo viajan datos, no objetos ni listas. El {cap:formularios} explica cómo.
