# Funciones de texto

Medir, cortar, buscar y componer textos. La primera letra es siempre la 1.

## Medir y cortar

### `Len(texto)`

Cuántas letras tiene.

```vb da
Len("año") → 3
Len("") → 0
```

### `Left(texto, cuántas)`

Las primeras letras. Si se piden más de las que hay, el texto entero.

```vb da
Left("Factura", 3) → Fac
```

### `Right(texto, cuántas)`

Las últimas letras.

```vb da
Right("Factura", 4) → tura
```

### `Mid(texto, desde [, cuántas])`

Una parte, empezando en la letra `desde`. Sin `cuántas`, hasta el final. Solo lee: `Mid` no se puede usar a la izquierda del igual.

```vb da
Mid("Factura", 2, 3) → act
Mid("Factura", 5) → ura
```

### `Trim(texto)`

Quita los espacios de los dos lados, no los de en medio.

```vb da
"[" & Trim("  Ana  Pérez ") & "]" → [Ana  Pérez]
```

### `LTrim(texto)`

Quita los de la izquierda.

```vb da
"[" & LTrim("  Ana ") & "]" → [Ana ]
```

### `RTrim(texto)`

Quita los de la derecha.

```vb da
"[" & RTrim(" Ana  ") & "]" → [ Ana]
```

## Buscar y cambiar

### `InStr([desde,] texto, buscado)`

En qué letra empieza lo {{buscado|buscar en un texto}}, o 0 si no está. No distingue mayúsculas. Con `desde`, que va **delante**, empieza a mirar en esa letra.

```vb da
InStr("Hola mundo", "MUNDO") → 6
InStr("Hola", "x") → 0
InStr(4, "abcabc", "b") → 5
```

### `InStrRev(texto, buscado)`

Lo mismo, pero da la última vez que aparece.

```vb da
InStrRev("informe.final.pdf", ".") → 14
```

### `Replace(texto, buscado, nuevo)`

Cambia **todas** las veces que aparece. Aquí sí se distinguen las mayúsculas.

```vb da
Replace("1-2-3", "-", "/") → 1/2/3
Replace("Ana y ana", "ana", "Eva") → Ana y Eva
```

### `StrReverse(texto)`

El texto al revés.

```vb da
StrReverse("Roma") → amoR
```

## Mayúsculas

### `UCase(texto)`

En {{mayúsculas}}.

```vb da
UCase("Peña") → PEÑA
```

### `LCase(texto)`

En minúsculas.

```vb da
LCase("MÉRIDA") → mérida
```

## Repetir y completar

### `Space(cuántos)`

Tantos espacios.

```vb da
"a" & Space(3) & "b" → a   b
```

### `String(cuántas, letra)`

La misma letra repetida. De un texto más largo, solo cuenta la primera.

```vb da
String(5, "-") → -----
```

### `PadLeft(texto, largo [, letra])`

Completa por la izquierda hasta ese largo, con espacios o con la letra que digas. Si ya es más largo, no lo corta.

```vb da
PadLeft(7, 4, "0") → 0007
PadLeft(12345, 4, "0") → 12345
```

## Partir y unir

### `Split(texto [, separador])`

Parte un texto en una lista. Sin separador, por los espacios. Un texto vacío da una lista vacía.

```vb corre
Dim p
p = Split("rojo,verde,azul", ",")
MsgBox p(1)                     ' → verde
MsgBox UBound(p)                ' → 2
```

### `Join(lista [, separador])`

Lo contrario: une una lista en un texto. Sin separador, con un espacio.

```vb da
Join(Array("a", "b", "c"), "; ") → a; b; c
```

## Códigos de letras

### `Asc(texto)`

El código de la primera letra. Un texto vacío da error.

```vb da
Asc("A") → 65
Asc("ñ") → 241
```

### `Chr(código)`

La letra de ese código, de cualquier idioma.

```vb da
Chr(65) & Chr(241) → Añ
```

## Dar formato

### `Format(dato [, formato])`

Escribe un número o una fecha con la forma que digas. Un dato vacío da un texto vacío.

Para los **{{números|Format, números}}**:

| En el formato | Es |
|---|---|
| `0` | Una cifra. Si no la hay, un cero |
| `#` | Una cifra, solo si la hay |
| `,` entre las cifras | Separa los miles |
| `.` | La coma decimal. Se escribe siempre con punto |
| `%` | Multiplica por 100 y pone el signo |
| `;` | Separa hasta tres formatos: positivos, negativos y cero |
| Otra letra o signo | Sale tal cual. Entre comillas, seguro |

```vb da
Format(1234.5, "#,##0.00") → 1.234,50
Format(7, "0000") → 0007
Format(0.256, "0.0%") → 25,6%
Format(3.10, "0.##") → 3,1
Format(-5, "0;(0);nada") → (5)
Format(0, "0;(0);nada") → nada
Format(12, "0 ""kg""") → 12 kg
```

Redondea como `Round`: la mitad, hacia arriba. También hay formatos con nombre:

| Nombre | Equivale a |
|---|---|
| `"Standard"`, `"Currency"` | `#,##0.00` |
| `"Fixed"` | `0.00` |
| `"Percent"` | `0.00%` |
| `"General Number"` | Sin formato |

Para las **{{fechas|Format, fechas}}**:

| En el formato | Es | En el formato | Es |
|---|---|---|---|
| `d`, `dd` | 5, 05 | `h`, `hh` | La hora: 9, 09 |
| `ddd`, `dddd` | jue, jueves | `n`, `nn` | Los minutos: 7, 07 |
| `m`, `mm` | 2, 02 | `s`, `ss` | Los segundos |
| `mmm`, `mmmm` | feb, febrero | `AM/PM` | Pone la hora de 12 en 12 |
| `yy`, `yyyy` | 26, 2026 | `"texto"` | Sale tal cual |

Detrás de la hora, `mm` también son los minutos. Un texto que contenga esas letras tiene que ir entre comillas.

```vb da
Format("5/2/2026", "dd/mm/yyyy") → 05/02/2026
Format("5/2/2026", "d ""de"" mmmm ""de"" yyyy") → 5 de febrero de 2026
Format("5/2/2026", "dddd") → jueves
Format("5/2/2026 18:07", "hh:nn") → 18:07
Format("5/2/2026 18:07", "h:mm AM/PM") → 6:07 PM
```

| Nombre | Equivale a |
|---|---|
| `"Short Date"` | `dd/mm/yyyy` |
| `"Long Date"` | 5 de febrero de 2026 |
| `"Short Time"` | `hh:nn` |
| `"Long Time"` | `hh:nn:ss` |
| `"General Date"` | La fecha, y la hora si la tiene |
