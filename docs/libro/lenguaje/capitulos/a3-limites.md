# Los límites

Hasta dónde llega el lenguaje.

## Del lenguaje

| Qué | Límite |
|---|---|
| Cifras de un número | 50 |
| Decimales al pasar un número a texto | 18 |
| `Decimal(cifras, decimales)` | 38 cifras |
| Rutinas abiertas a la vez, una dentro de otra | 500 |
| Eventos que se provocan unos a otros | 50 |
| Posiciones de una lista | 5.000.000 |
| Medidas de una lista | 1 |
| Datos de `Array` | 999 |
| Datos de `Sum`, `Min`, `Max`, `Avg` y `CountA` | 99, y cada uno puede ser una lista |
| Datos de una consulta | 98 con `DB.Query` y las demás; 98 en cada `Where` |
| Espacios o letras de `Space`, `String` y `PadLeft` | 100.000 |
| Años de una fecha | De cuatro cifras |
| Tiempo mínimo de un temporizador | 10 milisegundos |

Un texto, una colección y el código no tienen un tope propio: los limita la memoria del equipo.

## De la base de datos

| Qué | Límite |
|---|---|
| Números con decimales en SQLite | 15 cifras exactas. Si un valor necesita más, da error y no se guarda |
| Números con decimales en PostgreSQL y MariaDB | La medida del campo, hasta 38 cifras |
| Decimales de las cuentas dentro del SQL, en SQLite | 10 |
| Partes de una consulta, unas dentro de otras | 60 |

## Lo que no existe

Para quien lo busque: `ByRef`, `ParamArray`, `Type`, `Enum`, `Implements`, `Event`, `RaiseEvent`, `WithEvents`, `Declare`, `GoSub`, `On … GoTo`, `Erase`, `Eqv`, `Imp`, `AddressOf`, `Load`, `Open`, `Print #`, `Shell`, `CreateObject`, `Randomize`, `Choose` y `Switch`, listas de varias medidas, datos por su nombre (`nombre:=valor`) y números en hexadecimal (`&HFF`).
