# Variables, constantes y listas

Dónde se guardan los datos, desde dónde se ven y cuánto duran.

## Dim

```forma
Dim nombre [As tipo] [= valor] [, otro …]
Dim nombre As New clase
Dim nombre([última]) [As tipo]
```

Declara {{variables|Dim}}. Es obligatorio antes de usarlas. Cada una lleva su tipo: en `Dim a, b As Integer`, `a` es `Variant`.

```vb corre
Dim nombre As String, edad As Integer
Dim tasa As Double = 0.16
Dim desde As Date = "1/1/2026"
MsgBox nombre & edad            ' → 0
MsgBox tasa                     ' → 0,16
```

El valor inicial, que Visual Basic 6 no tenía, puede ser cualquier cálculo. Una lista no lo admite.

Dentro de una rutina, una variable vale **en toda la rutina** desde donde se declara, aunque el `Dim` esté dentro de un `If` o de un bucle. No puede haber dos con el mismo nombre, ni una que se llame como la rutina.

## Dónde se ve y cuánto dura

| Se declara | Con | Se ve desde | Dura |
|---|---|---|---|
| Dentro de una rutina | `Dim` | Esa rutina | Hasta que termina |
| Dentro de una rutina | `Static` | Esa rutina | Como las de arriba |
| Arriba de un formulario | `{{Private}}` o `Dim` | Sus rutinas | Mientras está abierto |
| Arriba de un formulario | `{{Public}}` | Sus rutinas; otro formulario puede darle valor antes de abrirlo | Mientras está abierto |
| Arriba de un módulo | `Private` o `Dim` | Ese módulo | Toda la aplicación |
| Arriba de un módulo | `Public` | Todo el código | Toda la aplicación |
| Arriba de una clase | `Private` o `Dim` | La clase | Lo que dure el objeto |
| Arriba de una clase | `Public` | Quien tenga el objeto | Lo que dure el objeto |

«Arriba» quiere decir fuera de las rutinas. Por costumbre van al principio.

Si una variable de la rutina se llama igual que otra de fuera, manda la de la rutina.

### Static

```forma
Static nombre [As tipo] [= valor] [, otro …]
[Public / Private] Static Sub nombre()
```

Una variable `{{Static}}` se declara dentro de una rutina y solo se ve en ella, pero **conserva su valor** de una llamada a la siguiente. Dura lo mismo que las de arriba: en un formulario, mientras está abierto; en un módulo, toda la aplicación; en una clase, lo que dure el objeto, y cada objeto tiene la suya.

```vb corre
Public Function Turno() As Integer
    Static n As Integer
    n = n + 1
    Turno = n
End Function
Public Sub Main()
    MsgBox Turno() & Turno() & Turno()     ' → 123
End Sub
```

El valor inicial se pone **una sola vez**, la primera que se pasa por ahí: con `Static n As Integer = 10`, la primera llamada parte de 10 y las demás, de lo que quedó.

`Static` delante de `Sub`, `Function` o `Property` hace que conserven su valor **todas** las variables de esa rutina.

La otra manera es declararla arriba, y entonces la ven también las demás rutinas:

```vb
Private veces As Integer

Private Sub btnContar_Click()
    veces = veces + 1
    lblCuenta.Caption = "Has pulsado " & veces & " veces"
End Sub
```

## Const

```forma
[Public / Private] Const NOMBRE [As tipo] = valor [, otra …]
```

Una {{constante|Const}} no cambia nunca. Su valor es un número, un texto, `True`, `False`, `Nothing` u otra constante. Un número puede llevar el signo menos, y los textos se pueden unir con `&`. Para una fecha, pon su texto, `"31/12/2026"`, y guárdalo en una variable `Date`. No admite cuentas ni funciones. El tipo se puede escribir, pero no convierte el valor.

```vb corre
Const IVA = 16
Const EMPRESA = "Mi Tienda"
Const PIE = EMPRESA & ", Mérida"
MsgBox PIE                      ' → Mi Tienda, Mérida
```

```vb mal
Const HORAS = 24 * 7
```

## Listas

Una {{lista|listas}} guarda varios datos del mismo tipo en posiciones numeradas. Entre paréntesis va la **última posición**, y la primera es siempre la **0**:

```vb corre
Dim ventas(11) As Currency      ' doce posiciones, de la 0 a la 11
ventas(0) = 150.5
ventas(11) = 300
MsgBox UBound(ventas)           ' → 11
MsgBox ventas(0) + ventas(5)    ' → 150,5
```

Cada posición empieza con el valor inicial de su tipo, y lo que se guarda se convierte a él. Una posición que no existe da error.

- El tamaño puede ser un cálculo: `Dim a(n - 1)`.
- Solo hay **una medida**. Para una tabla de filas y columnas, guarda listas dentro de una lista o usa una tabla de la base.
- `Array`, `Split` y otras funciones devuelven listas. Se guardan en una variable sin tipo o en una lista sin tamaño.

```vb corre
Dim dias, tabla(1)
dias = Array("lunes", "martes", "miércoles")
MsgBox dias(1)                  ' → martes
tabla(0) = Array(1, 2)
tabla(1) = Array(3, 4)
MsgBox tabla(1)(0)              ' → 3
```

### ReDim

```forma
ReDim [Preserve] lista(última)
```

`{{ReDim}}` cambia el tamaño. Sin más, **vacía** la lista; con `{{Preserve}}` conserva lo que tenía. Una lista declarada con los paréntesis vacíos no tiene ninguna posición hasta su `ReDim`:

```vb corre
Dim nombres() As String
MsgBox UBound(nombres)          ' → -1
ReDim nombres(1)
nombres(0) = "Ana"
ReDim Preserve nombres(5)
MsgBox nombres(0) & UBound(nombres)     ' → Ana5
ReDim nombres(2)
MsgBox "[" & nombres(0) & "]"   ' → []
```

## Colecciones

Una `{{Collection}}` crece sola y puede guardar cosas distintas, cada una con una **{{clave|Collection, clave}}** de texto si se quiere. Se crea con `New`.

::: atencion Empieza en 1
Las listas empiezan en 0; las colecciones, como en Visual Basic 6, **en 1**.
:::

```vb corre
Dim c As New Collection
c.Add "Caracas", "ccs"
c.Add "Mérida", "mer"
MsgBox c(1)                     ' → Caracas
MsgBox c("mer")                 ' → Mérida
MsgBox c.Count                  ' → 2
c.Remove "ccs"
MsgBox c(1)                     ' → Mérida
```

| Se escribe | Hace |
|---|---|
| `c.{{Add}} valor [, clave]` | Añade al final. Dos iguales con la misma clave dan error |
| `c.{{Item}}(cuál)` o `c(cuál)` | Lo que hay en esa posición o con esa clave |
| `c.{{Remove}} cuál` | Lo quita. Los siguientes bajan un puesto |
| `c.{{Clear}}` | La deja vacía |
| `c.{{Count}}` | Cuántos hay |

Un elemento no se cambia en su sitio, `c(1) = "x"`: se quita y se añade otro. En las claves no importan las mayúsculas, y una clave hecha solo de cifras, como `"7"`, se toma por una posición: ponle una letra delante.

`Count` sirve también con una lista: `dias.Count` es 3.

## Copias y referencias

Los **datos** (números, textos, fechas, verdadero o falso) se copian. Las **listas, las colecciones y los objetos** no: dos variables pueden señalar al mismo, y lo que se cambia por una se ve por la otra. Pasa igual al dárselos a una rutina.

```vb corre
Dim a(1) As Integer, b
b = a
b(0) = 9
MsgBox a(0)                     ' → 9
```

Para saber si dos variables señalan al mismo objeto, `{{Is}}`; para saber si no señalan a ninguno, `Is Nothing`.
