# Rutinas

Dar un nombre a un trozo de código para usarlo cuando haga falta.

## Sub

```forma
[Public / Private] Sub nombre([dato [, dato …]])
    órdenes
End Sub
```

Una {{`Sub`|Sub}} hace algo y no devuelve nada. Sin `Public` ni `Private` es pública. Una rutina no puede ir dentro de otra, y su orden en el archivo da igual: se puede llamar a una que está más abajo.

## Function

```forma
[Public / Private] Function nombre([dato [, dato …]]) [As tipo]
    órdenes
    Return valor
End Function
```

Una {{`Function`|Function}} devuelve un resultado, convertido a su tipo. Hay dos maneras de darlo:

- `{{Return}} valor` lo devuelve y **termina** la función.
- `nombre = valor`, como en Visual Basic 6, lo guarda y **sigue**. Se puede leer y cambiar hasta que termina.

```vb corre
Public Function ConIva(precio As Currency, Optional tasa As Double = 16) As Currency
    Return Round(precio * (1 + tasa / 100), 2)
End Function

Public Function Iniciales(nombre As String) As String
    Dim parte
    For Each parte In Split(nombre, " ")
        Iniciales = Iniciales & Left(parte, 1)
    Next
End Function

Public Sub Main()
    MsgBox ConIva(100)          ' → 116
    MsgBox ConIva(100, 8)       ' → 108
    MsgBox Iniciales("Ana Pérez")       ' → AP
End Sub
```

Si no se le da ningún resultado, devuelve el valor inicial de su tipo. Dentro de una `Function`, `Return` necesita un valor; dentro de un `Sub`, `Return` solo termina.

Para devolver una lista o un objeto cualquiera, deja la función sin tipo.

## Los datos que recibe

```forma
[Optional] [ByVal] nombre[()] [As tipo] [= valor]
```

Cada {{dato|parámetros}} se convierte a su tipo al entrar. Si no puede, da error en la llamada.

- `{{Optional}}`: se puede omitir. Entonces vale lo que diga detrás del `=`, que tiene que ser una constante, o el valor inicial de su tipo. Detrás de uno opcional, todos lo son.
- `{{ByVal}}` se acepta y no cambia nada: es lo que se hace siempre.
- `{{ByRef}}` **no existe**. Cambiar un dato recibido no cambia el de fuera. Para devolver varias cosas, devuelve una lista o un objeto.
- `nombre()` avisa de que es una lista. Es solo una ayuda para quien lee.

```vb corre
Private Sub Doblar(n As Integer)
    n = n * 2
End Sub
Private Sub Llenar(l)
    l(0) = 99
End Sub
Public Sub Main()
    Dim x As Integer = 5, lista(1) As Integer
    Doblar x
    MsgBox x                    ' → 5
    Llenar lista
    MsgBox lista(0)             ' → 99
End Sub
```

Fíjate en la segunda parte: las listas, las colecciones y los objetos **sí** se pueden cambiar desde dentro, porque lo que se copia es a quién señalan.

`ParamArray` no existe: para un número variable de datos, recibe una lista y llama con `Array(…)`.

## Salir antes de tiempo

`{{Exit Sub}}`, `{{Exit Function}}` y `{{Exit Property}}` terminan la rutina en ese punto. Cada una va en su clase de rutina. Si hay un `Finally` alrededor, se hace antes de salir.

## Property

```forma
[Public / Private] Property Get nombre([datos]) [As tipo]
    Return valor
End Property

[Public / Private] Property Let nombre(valor [As tipo])
    órdenes
End Property
```

Una {{propiedad|Property}} se usa como una variable, pero por dentro es código. `{{Property Get}}` se ejecuta al leerla y `{{Property Let}}`, al darle un valor, que llega como dato. `{{Property Set}}` es lo mismo que `Property Let`. Si solo hay `Get`, no se puede cambiar.

Se ven sobre todo en las clases, {cap:modulos}, aunque también sirven en módulos y formularios.

## Llamarse a sí misma

Una función puede {{llamarse a sí misma|recursividad}}. Hay un tope de 500 rutinas abiertas a la vez; al pasarlo, da un error en lugar de bloquear el equipo.

```vb corre
Public Function Factorial(n As Integer) As Double
    If n < 2 Then Return 1
    Return n * Factorial(n - 1)
End Function
Public Sub Main()
    MsgBox Factorial(20)        ' → 2432902008176640000
End Sub
```

## Los procedimientos de bloques

Un {{procedimiento|procedimientos de bloques}} hecho con bloques se llama desde el código por su nombre, como si fuera una función: `PrecioConIva(50)`. Devuelve su resultado. Hace falta que su nombre cumpla las reglas del {cap:escritura} y que haya un formulario abierto.
