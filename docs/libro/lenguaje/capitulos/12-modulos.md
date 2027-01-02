# Módulos y clases

Código que no es de ningún formulario y se usa desde todos.

## Módulos

Un {{módulo|módulos}} reúne rutinas, variables y constantes. Hay **uno solo** de cada uno en toda la aplicación. Se crea en el explorador, en **Módulos y clases > Módulo nuevo**.

@fig codigo-modulo | Un módulo con una función. | 84

```vb modulo Impuestos
Public Const GENERAL = 16
Private usos As Integer

Public Function ConIva(precio As Currency, Optional tasa As Double = 16) As Currency
    usos = usos + 1
    Return Round(precio * (1 + tasa / 100), 2)
End Function

Public Property Get VecesUsado() As Integer
    Return usos
End Property
```

```vb corre
MsgBox Impuestos.ConIva(50)     ' → 58
MsgBox ConIva(50, 8)            ' → 54
MsgBox Impuestos.GENERAL        ' → 16
MsgBox Impuestos.VecesUsado     ' → 2
```

- El nombre del módulo delante es opcional, salvo que dos módulos tengan algo público con el mismo nombre.
- Lo `Private` solo se ve dentro. Las rutinas son públicas si no se dice nada; las variables y las constantes, privadas.
- Las funciones públicas se usan también desde los bloques, con **Usar una función escrita en código**.
- `Me` no existe en un módulo. Para trabajar con un control, recíbelo como dato.

### Varias ventanas

Las variables de un módulo se {{comparten|variables compartidas entre ventanas}} entre todas las ventanas: lo que una cambia, las demás lo ven en su siguiente evento. Se comparten los datos y las listas de datos. Un **objeto**, una `Collection` o un registro vive solo en la ventana que lo creó.

## Clases

Una {{clase|clases}} es un molde. Con `{{New}}` se crean tantos objetos como hagan falta, cada uno con sus datos.

```vb clase Carrito
Public cliente As String
Private precios As New Collection

Private Sub Class_Initialize(Optional nombre As String = "Sin nombre")
    cliente = nombre
End Sub

Public Sub Agregar(precio As Currency, Optional cantidad As Integer = 1)
    If cantidad < 1 Then Err.Raise "La cantidad tiene que ser positiva."
    precios.Add precio * cantidad
End Sub

Public Property Get Total() As Currency
    Dim p
    For Each p In precios
        Total = Total + p
    Next
End Property

Public Property Let Descuento(importe As Currency)
    precios.Add -importe
End Property
```

```vb corre
Dim a As New Carrito
Dim b As Carrito
Set b = New Carrito("Ana")
a.Agregar 10
b.Agregar 6.5, 2
b.Descuento = 3
MsgBox a.cliente & ": " & a.Total       ' → Sin nombre: 10
MsgBox b.cliente & ": " & b.Total       ' → Ana: 10
MsgBox a Is b                           ' → No
```

### Crear

| Se escribe | Hace |
|---|---|
| `Dim a As New Carrito` | Lo crea al llegar a esa línea |
| `Dim b As Carrito` | No crea nada: `b` es `Nothing` |
| `Set b = New Carrito` | Lo crea |
| `Set b = New Carrito("Ana")` | Lo crea y da datos a `Class_Initialize` |
| `Set b = Nothing` | Deja de señalarlo |

Usar un objeto que es `Nothing` da error. Un objeto que ya nadie señala desaparece solo.

### Class_Initialize

Si existe, `{{Class_Initialize}}` se ejecuta al crear cada objeto, después de preparar sus variables. A diferencia de Visual Basic 6, puede **recibir datos**. No hay `Class_Terminate`.

### Lo que tiene una clase

Sus variables públicas, sus rutinas públicas y sus propiedades. Dentro, `Me` es el propio objeto. Un objeto ve también lo privado de otro de su misma clase, y puede guardarse en una lista, en una colección o dentro de otro. Las clases no heredan unas de otras, ni tienen eventos propios, ni se recorren con `For Each`.

## ¿Módulo o clase?

Usa un **módulo** para cálculos y utilidades: es lo habitual. Usa una **clase** cuando necesites varios a la vez, cada uno con sus datos. Para los registros de la base no hace falta ninguna: `New clientes` ya da un objeto con sus campos.

## Crear y nombrar

Un módulo, una clase y un formulario no pueden llamarse igual, ni como una palabra del lenguaje. El tipo de una variable puede ser una clase declarada en cualquier parte del proyecto, sin incluirla ni registrarla.
