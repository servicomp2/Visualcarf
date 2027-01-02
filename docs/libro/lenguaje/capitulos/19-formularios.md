# Me y los demás formularios

El formulario en el que estás, los otros y cómo pasarles datos.

## Me

`{{Me}}` es el formulario abierto. Dentro de una clase es el propio objeto, y en un módulo no existe.

| Se escribe | Clase | Es o hace |
|---|---|---|
| `Me.Name` | Solo se lee | El nombre del formulario |
| `Me.Caption` | Propiedad | El título de la ventana |
| `Me.Width`, `Me.Height` | Solo se lee | El tamaño del contenido, en el diseño |
| `Me.{{IsNew}}` | Solo se lee | Si el registro todavía no se ha guardado |
| `Me.{{Changed}}` | Solo se lee | Si hay cambios sin guardar |
| `Me.{{Save}} [callado]` | Método | Comprueba y guarda. Con `True`, sin decir «Guardado» |
| `Me.{{AddNew}}` | Método | Empieza un registro nuevo |
| `Me.{{Delete}} [callado]` | Método | Borra el registro. Con `True`, sin preguntar |
| `Me.{{MoveFirst}}`, `Me.{{MovePrevious}}` | Método | Va al primer registro, al anterior |
| `Me.{{MoveNext}}`, `Me.{{MoveLast}}` | Método | Va al siguiente, al último |
| `Me.{{Validate}}` | Método | Comprueba los datos y marca los que fallan |
| `Me.{{Refresh}}` | Método | Vuelve a leer los datos |
| `Me.{{Close}}` | Método | Cierra el formulario |

`Save` y `Validate` dan un **error** si algún dato no cumple sus reglas. Atiéndelo con `Try` si quieres seguir. Si la persona cancela una pregunta, como la de borrar, el código termina ahí.

### Sus campos y controles

`Me.campo` lee o cambia un {{campo del registro|campos del registro, desde el código}} abierto, **aunque no haya ningún control para él**. `Me.control` es ese control. Si se llaman igual, manda primero el control, después lo de la tabla de arriba y por último el campo.

```vb
Private Sub Form_Load()
    If Me.IsNew Then Me.fecha = Date
    Me.Caption = IIf(Me.IsNew, "Factura nueva", "Factura " & Me.id)
End Sub
```

## Otros formularios

Cada formulario se usa por su nombre. Con `{{Show}}` se abre:

| Se escribe | Abre |
|---|---|
| `frmClientesFicha.Show` | Vacío, para un registro nuevo |
| `frmClientesFicha.Show 5` | El registro con la clave 5 |
| `frmClientesFicha.Show c` | El registro `c`, que ya tiene que estar guardado |

Antes de `Show` se le pueden **dar datos**, en sus controles o en sus variables públicas. Se guardan hasta que se abre:

```vb trozo
frmClientesFicha.txtCiudad.Text = "Mérida"
frmClientesFicha.Show
```

- En un control de datos se da `Text` o `Value`; en los demás, `Caption`.
- Solo viajan datos: ni objetos ni listas.
- **No se puede leer** nada de otra ventana. Para recibir algo de vuelta, guárdalo en la base o en una variable pública de un módulo.
- `Show` no espera: el código sigue mientras la otra ventana está abierta.

`frmClientesFicha.Name` da su nombre.

## Variables de los bloques

`{{Vars}}` son las variables de los bloques del formulario abierto y `{{Globals}}`, las generales de la aplicación. Se leen y se cambian:

```vb trozo
Vars.cuenta = Vars.cuenta + 1
MsgBox "Impuesto: " & Globals.iva & " %"
```

Las de `Vars` no se declaran: la primera vez están vacías. Las de `Globals` tienen que existir en la configuración de la aplicación. Guardan datos, no objetos ni listas. Un texto que sea un número corriente se lee como número; `"0414"`, que empieza por cero, sigue siendo texto.
