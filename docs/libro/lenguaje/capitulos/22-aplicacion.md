# Informes y aplicación

Enseñar, imprimir y guardar informes, y lo que es de toda la aplicación.

## Reports

`{{Reports}}.informe` es un informe del proyecto, por su nombre. Se le ponen condiciones y se decide qué hacer con él:

| Se escribe | Hace |
|---|---|
| `.Where(campo, comparación, valor)` | Añade una condición. Son **tres datos**, no SQL |
| `.{{Any}}` | Basta con que se cumpla una de las condiciones, en lugar de todas |
| `.Show` | Lo enseña en pantalla |
| `.{{Print}}` | Lo imprime |
| `.{{Export}} formato` | Lo guarda: `"pdf"`, `"xlsx"`, `"docx"`, `"csv"` o `"txt"` |

La {{comparación|informes, condiciones}} es uno de estos textos:

| Texto | Se cumple si el campo |
|---|---|
| `"="`, `"<>"` | Es igual, es distinto. Con `Nothing`, está vacío o no lo está |
| `">"`, `">="`, `"<"`, `"<="` | Es mayor, mayor o igual, menor, menor o igual |
| `"Like"`, `"Not Like"` | Contiene el texto, no lo contiene. Sin asteriscos |
| `"Starts"`, `"Ends"` | Empieza o termina por él |

```vb trozo
Reports.infFacturas.Where("fecha", ">=", "01/01/2026").Where("total", ">", 50).Show
Reports.infFacturas.Where("cliente", "=", Me.cliente).Export "pdf"
Reports.infFacturas.Where("total", "<", 10).Where("total", ">", 500).Any.Print
```

## Application

| Se escribe | Clase | Es o hace |
|---|---|---|
| `{{Application}}.{{Title}}` | Solo se lee | El nombre de la aplicación |
| `Application.{{Version}}` | Solo se lee | Su versión |
| `Application.{{User}}` | Solo se lee | El usuario que ha entrado. Vacío si no se piden usuarios |
| `Application.{{UserName}}` | Solo se lee | El nombre de esa persona |
| `Application.{{Role}}` | Solo se lee | El nombre de su rol, como lo pusiste en los usuarios de la aplicación: `"Ventas"`. El de quien administra es `"Administración"` |
| `Application.Refresh` | Método | Vuelve a leer los datos de todas las ventanas |
| `Application.Notify título, texto` | Método | Una notificación del escritorio |
| `Application.{{Backup}}` | Método | Hace una copia de seguridad |
| `Application.{{Restore}}` | Método | Restaura una copia |
| `Application.{{ManageUsers}}` | Método | Abre la administración de usuarios |
| `Application.{{ChangePassword}}` | Método | Abre el cambio de contraseña |
| `Application.{{LogOff}}` | Método | Cierra la sesión |
| `Application.{{Stop}}` | Método | Termina todo lo que se estaba haciendo, también en quien lo llamó |
| `Application.{{Quit}}` | Método | Cierra la aplicación |

```vb
Private Sub Form_Load()
    lblUsuario.Caption = Application.UserName
    btnPrecios.Visible = (Application.Role = "Administración")
End Sub

Private Sub btnSalir_Click()
    If Ask("¿Salir de " & Application.Title & "?") Then Application.Quit
End Sub
```

`Notify` a secas es un aviso dentro de la ventana; `Application.Notify`, uno del sistema, que se ve aunque la ventana esté minimizada.

::: atencion Ocultar no es proteger
Esconder un botón según el rol es cómodo, pero los permisos de verdad se ponen en los usuarios de la aplicación, como explica el *Manual de usuario*.
:::

## Lo que no está

El código no puede llamar a Windows (`Declare`), ejecutar otros programas, leer o escribir archivos sueltos ni conectarse por su cuenta a internet. Así una aplicación funciona igual en Linux y en Windows. Para archivos, hay un control para elegirlos, y los informes se guardan en cinco formatos.
