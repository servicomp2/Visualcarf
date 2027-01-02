# Convertir, comprobar y listas

Pasar un dato de un tipo a otro, y saber qué hay antes de usarlo.

## Convertir

Hacen lo mismo que guardar el dato en una variable de ese tipo ({cap:tipos}). Si no se puede, dan error.

### `CStr(dato)`

A texto.

### `CInt(dato)`

A número entero, redondeando.

### `CLng(dato)`

Lo mismo que `CInt`.

### `CDbl(dato)`

A número, con todos sus decimales.

### `CCur(dato)`

A número con cuatro decimales como mucho.

### `CBool(dato)`

A verdadero o falso.

### `CDate(texto)`

A fecha.

```vb da
CStr(12.5) & "!" → 12,5!
CInt("7,5") → 8
CLng(2.4) → 2
CDbl("1.234,56") → 1234,56
CCur(1.23456) → 1,2346
CBool(3) → Sí
CBool("no") → No
CDate("31/12/2026") → 31/12/2026
```

### `Val(texto)`

El número con el que **empieza** un texto, o 0. Nunca da error por culpa del texto.

```vb da
Val("12 años") → 12
Val("nada") → 0
Val("3,5 kg") → 3,5
```

## Comprobar

Devuelven `True` o `False` y no dan error.

### `IsNumeric(dato)`

Si es un número o un texto que lo sea. Vacío, no lo es; tampoco una fecha ni `True`.

```vb da
IsNumeric("12,5") → Sí
IsNumeric("12 kg") → No
IsNumeric("") → No
```

### `IsDate(dato)`

Si es una fecha o un texto que lo sea.

```vb da
IsDate("31/12/2026") → Sí
IsDate("31/02/2026") → No
```

### `IsNull(dato)`

Si no hay dato: `Nothing`. Un texto vacío **sí** es un dato.

### `IsEmpty(dato)`

Si está vacío: `Nothing`, `""` o solo espacios.

```vb da
IsNull(Nothing) → Sí
IsNull("") → No
IsEmpty("") → Sí
IsEmpty("  ") → Sí
IsEmpty(0) → No
```

::: consejo
Para un campo de la base o una caja de texto, casi siempre quieres `IsEmpty`. `IsNull` distingue entre «no se sabe» y «se sabe que está vacío».
:::

## Listas

### `Array(datos)`

Una {{lista|Array}} con esos datos, hasta 999. Sin datos, una lista vacía.

```vb da
Join(Array(1, "dos", True), ", ") → 1, dos, Sí
```

### `UBound(lista)`

La última posición. De una lista vacía, -1. Con una colección, usa `Count`.

### `LBound(lista)`

La primera: siempre 0.

```vb da
UBound(Array("a", "b", "c")) → 2
UBound(Array()) → -1
LBound(Array(5, 6)) → 0
```

Para recorrer una lista por posiciones: `For i = 0 To UBound(lista)`.
