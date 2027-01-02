# La escritura

Líneas, comentarios, nombres y datos escritos tal cual: las reglas que valen en cualquier parte del código.

## Las líneas

Cada orden ocupa una {{línea|línea de código}}. No lleva nada al final.

Dos órdenes caben en la misma línea si las separan **{{dos puntos}}**:

```vb corre
Dim a As Integer: a = 1: MsgBox a     ' → 1
```

Una orden larga {{sigue en la línea de abajo|continuar una línea}} si la de arriba acaba en un espacio y un **guion bajo**, `_`. Detrás del guion no puede ir nada, tampoco un comentario:

```vb corre
Dim total As Currency
total = 100 + 50 _
    - 25
MsgBox total                    ' → 125
```

Un texto entre comillas no se puede partir así: ciérralo, pon `&` y sigue abajo.

La sangría y las líneas en blanco no cambian nada. Son para quien lee.

## Comentarios

Lo que va detrás de un **{{apóstrofo|comentarios}}** no se ejecuta. `{{Rem}}` hace lo mismo al principio de una orden:

```vb trozo
' El descuento se aplica antes del impuesto.
Dim descuento As Currency      ' en dinero, no en porcentaje
Rem Otra manera de escribir un comentario.
```

## Mayúsculas y minúsculas

No importan. `Total`, `total` y `TOTAL` son lo mismo, también en los nombres de controles, tablas y campos.

## Nombres

Un {{nombre|nombres, reglas}} de variable, rutina, módulo o clase:

- empieza por una letra o un guion bajo;
- sigue con letras, cifras o guiones bajos, sin espacios;
- puede llevar eñes y tildes, pero con tilde y sin ella son nombres distintos: `número` no es `numero`;
- no puede ser una palabra del lenguaje.

Un nombre que no cumple lo anterior se escribe entre **{{corchetes}}**. Sirve para los campos con espacios:

```vb corre
Dim [precio final] As Currency
[precio final] = 9.5
MsgBox [precio final]           ' → 9,5
```

## Palabras reservadas

Estas palabras tienen un significado propio y no pueden ser el nombre de nada:

@ref reservadas

Tampoco sirven como nombre de un módulo o una clase los de las funciones, las constantes y los tipos, ni `Me`, `Err`, `DB`, `Application`, `Vars`, `Globals`, `Reports`, `IIf` y `Collection`.

::: atencion Una variable puede tapar una función
A una variable sí se le puede llamar `left` o `date`. Entonces, dentro de esa rutina, el nombre es la variable y no la función. Es mejor evitarlo.
:::

## Datos escritos tal cual

### Números

Con **punto** para los decimales y sin separador de miles: `1250`, `3.75`, `.5`. Los negativos llevan el signo delante: `-4`. No se admite la forma `1E6`.

### Textos

Entre comillas dobles. Para poner una {{comilla|comillas dentro de un texto}} dentro, se escribe dos veces:

```vb da
"Dijo ""hola"" y se fue" → Dijo "hola" y se fue
```

El texto tiene que acabar en la misma línea. Para un salto de línea se une `vbCrLf`.

### Fechas

Entre **comillas dobles**, como un texto, con el **{{día delante|fechas, cómo se escriben}}** o con el año delante. La hora es opcional:

```vb da
CDate("31/12/2026") → 31/12/2026
CDate("2026-12-31") → 31/12/2026
CDate("1/2/2026") → 01/02/2026
CDate("31/12/2026 18:30") → 31/12/2026 18:30
```

Un texto así se toma por una fecha donde hace falta una: al guardarlo en una variable `Date`, al compararlo con una fecha, al sumarle días o al dárselo a una función de fechas. No hay que convertir nada.

`"1/2/2026"` es el **uno de febrero**. El año lleva siempre cuatro cifras. Entre el día, el mes y el año valen también el punto y el guion: `"31.12.2026"`. Una fecha que no existe se señala al escribirla:

```vb mal
Dim d As Date
d = "31/02/2026"
```

Las almohadillas de Visual Basic 6, `#31/12/2026#`, no se usan: el editor las señala y dice cómo se escribe.

### Verdadero, falso y vacío

`{{True}}` y `{{False}}` son verdadero y falso. `{{Nothing}}` y `{{Null}}` son **lo mismo**: no hay dato, o no hay objeto.

## Option Explicit

`{{Option Explicit}}` se acepta, para poder pegar código de Visual Basic 6, y no hace nada: aquí declarar las variables es obligatorio siempre. Lo mismo ocurre con cualquier otra línea que empiece por `Option`. `Option Base 1`, por ejemplo, **no cambia** dónde empiezan las listas.
