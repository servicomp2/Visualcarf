# Módulos, clases y depuración

Escribir código es fácil; encontrarlo un año después, no tanto. Aprendemos a ordenarlo, a reutilizarlo y a buscar los fallos línea a línea.

::: objetivos
- Reunir funciones en un módulo
- Usarlas desde los bloques
- Crear una clase con sus datos
- Elegir entre módulo y clase
- Depurar línea a línea
:::

## Módulos

Un {{módulo}} es una caja de funciones que se usan **desde cualquier sitio**. En el explorador, **Módulos y clases > Módulo nuevo**, y ponle un nombre.

@fig codigo-modulo | El módulo «Calculos», con una función. | 84

```vb modulo Calculos
Public Function ConIva(precio As Decimal) As Decimal
    Return Round(precio * (1 + Globals.iva / 100), 2)
End Function

Public Function SinAcentos(ByVal t As String) As String
    Dim i As Integer
    Const CON = "áéíóúü"
    Const SIN = "aeiouu"
    For i = 1 To Len(CON)
        t = Replace(t, Mid(CON, i, 1), Mid(SIN, i, 1))
    Next
    Return t
End Function
```

Se usan con el nombre del módulo delante:

```vb trozo
lblPrecio.Caption = Calculos.ConIva(numPrecio.Value)
```

{{`Public`|Public}} se ve desde fuera; {{`Private`|Private}}, solo dentro del módulo. Empieza por `Private` y hazlo público cuando alguien lo necesite. Una variable `Public` al principio del módulo la comparte toda la aplicación.

### Desde los bloques

La acción **Usar una función escrita en código** enseña las funciones públicas de tus módulos, con sus datos. Así, quien no programa puede usar lo que tú has escrito. Es la mejor manera de repartir el trabajo.

## Clases

Un módulo es único. Si necesitas **varias cosas del mismo tipo, cada una con sus datos**, es una {{clase}}: el molde. Cada cosa que sale de ella es un **objeto**.

```vb clase Carrito
Private lineas As New Collection
Public cliente As String

Public Sub Agregar(precio As Currency, Optional cantidad As Integer = 1)
    If cantidad < 1 Then Err.Raise "La cantidad tiene que ser positiva."
    lineas.Add precio * cantidad
End Sub

Public Property Get Total() As Currency
    Return Sum(lineas)
End Property

Public Property Get Cuantas() As Integer
    Return lineas.Count
End Property
```

```vb trozo
Dim deAna As New Carrito, deLuis As New Carrito
deAna.cliente = "Ana"
deAna.Agregar 6.5, 2
deLuis.Agregar 7.9
MsgBox deAna.Total & " y " & deLuis.Total
```

Lo que Ana agrega no toca lo de Luis. {{`Property Get`|Property Get}} es una función que se lee como si fuera una propiedad: se escribe `deAna.Total`, sin paréntesis. Si la clase tiene una rutina `Class_Initialize`, se ejecuta al crear cada objeto.

## ¿Módulo o clase?

| | Módulo | Clase |
|---|---|---|
| Cuántos hay | Uno | Los que crees con `New` |
| Sus datos | Compartidos por todos | De cada objeto |
| Para | Cálculos, textos, comprobaciones | Un carrito, una partida, un temporizador |
| Con qué frecuencia | Casi siempre | De vez en cuando |

En la duda, **módulo**. Y muchas veces no hace falta ni uno ni otra: `New clientes` ya te da un objeto por cada registro.

::: consejo Reutilizar en otro proyecto
Copia el código del módulo y pégalo en uno nuevo del otro proyecto. Para que funcione en los dos, que no dependa de controles ni de formularios: que reciba lo que necesita y devuelva el resultado.
:::

## Depurar línea a línea

Lo aprendido con los bloques en el {cap:mensajes} vale también aquí:

1. Pulsa en el margen, a la izquierda de la línea, o [[F9]].
2. Ejecuta con [[F5]] y haz lo que provoca el fallo.
3. La aplicación se para **antes** de esa línea y VisualCarf enseña las variables.
4. [[F8]] avanza una línea; [[Mayús+F8]], sin entrar en las funciones; [[F5]] continúa.

En la casilla de consulta escribe cualquier expresión: `total * 2`, `tblLineas.RowCount`, `Calculos.ConIva(100)`.

::: saber Los fallos más comunes
**Uno de más o de menos**: la lista empieza en 0. **Nada**: se usó un registro sin comprobar `Is Nothing`. **El orden**: se lee el dato antes de guardarlo. **El tipo**: se comparó un texto con un número. Busca primero estos cuatro.
:::

::: resumen
- Un módulo reúne funciones para toda la aplicación.
- Las públicas se usan también desde los bloques.
- Una clase crea objetos, cada uno con sus datos.
- En la duda, módulo.
- [[F9]] pone una parada y [[F8]] avanza línea a línea.
:::

::: preguntas
1. ¿Qué diferencia hay entre `Public` y `Private`?
2. Creas dos objetos de la misma clase y cambias uno. ¿Cambia el otro?
3. ¿Qué tecla avanza una línea sin entrar en las funciones?
:::

::: ejercicios
1. Crea un módulo `Textos` con una función que ponga en mayúscula la primera letra de cada palabra.
2. Úsala desde los bloques, al salir de `txtNombre`.
3. Crea una clase `Cronometro` con `Empezar` y una propiedad `Segundos`.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Lo público se usa desde fuera; lo privado, solo dentro. 2. No: cada uno tiene sus datos. 3. [[Mayús+F8]].

**Ejercicio 1.**

```vb modulo Textos
Public Function Titulo(frase As String) As String
    Dim palabra, r As String
    For Each palabra In Split(Trim(frase), " ")
        If palabra <> "" Then
            r = r & UCase(Left(palabra, 1)) & LCase(Mid(palabra, 2)) & " "
        End If
    Next
    Return Trim(r)
End Function
```

**Ejercicio 2.** En **Al salir**, **Usar una función escrita en código** `Textos.Titulo`, con `{txtNombre}`, y el resultado en `txtNombre`.

**Ejercicio 3.**

```vb clase Cronometro
Private inicio As Date

Public Sub Empezar()
    inicio = Now
End Sub

Public Property Get Segundos() As Integer
    Return DateDiff("s", inicio, Now)
End Property
```
:::
