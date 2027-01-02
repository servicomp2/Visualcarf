# Los operadores

Los signos con los que se calcula, se compara y se decide, y el orden en que se hacen.

## Cuentas

| Signo | Hace |
|---|---|
| `a + b` | Suma. Dos textos los une |
| `a - b` | Resta |
| `a * b` | Multiplica |
| `a / b` | Divide, con decimales |
| `a \ b` | {{División entera}}: divide y quita los decimales |
| `a {{Mod}} b` | El resto de la división. Lleva el signo de `a` |
| `a ^ b` | {{Potencia}} |
| `-a` | Cambia el signo |

```vb da
17 / 5 → 3,4
17 \ 5 → 3
-7 \ 2 → -3
17 Mod 5 → 2
-7 Mod 3 → -1
5.5 Mod 2 → 1,5
2 ^ 10 → 1024
2 ^ -1 → 0,5
```

Dividir entre cero da error, también con `\` y `Mod`. Un número negativo solo se puede elevar a un entero.

## Unir textos

`{{&}}` une, y convierte en texto lo que haga falta. Es lo recomendable:

```vb da
"Total: " & 12.5 → Total: 12,5
"Pagada: " & True → Pagada: Sí
"[" & Nothing & "]" → []
```

`+` une **solo si los dos son textos**. Si uno es un número, suma:

```vb da
"2" + "3" → 23
"2" + 3 → 5
```

## Fechas

| Cuenta | Resultado |
|---|---|
| fecha `+` número | La fecha, tantos días después |
| fecha `-` número | La fecha, tantos días antes |
| fecha `-` fecha | Los días que hay entre las dos |

```vb da
"28/02/2026" + 1 → 01/03/2026
7 + "28/02/2026" → 07/03/2026
"01/03/2026" - 1 → 28/02/2026
"31/12/2026" - "01/12/2026" → 30
```

Sumar dos fechas da error cuando una de ellas está en una variable `Date`; si las dos son textos, `+` los une. Los días se redondean a un número entero. Para sumar horas o meses, `DateAdd`.

## Comparar

| Signo | Es verdadero si |
|---|---|
| `a = b` | Son iguales |
| `a <> b` | Son distintos |
| `a < b`, `a > b` | Es menor, es mayor |
| `a <= b`, `a >= b` | Es menor o igual, es mayor o igual |
| `a {{Like}} patrón` | El texto encaja en el patrón |
| `a {{Is}} b` | Son el mismo objeto |

### Cómo se comparan

- **Textos**: sin distinguir mayúsculas ni contar los espacios de los lados; las tildes sí cuentan. El orden es el del diccionario.
- **Dos textos que son números** se comparan **como números**: `"10" > "9"`. Salvo los que empiezan por cero, que al buscar si son iguales se miran como códigos: `"0414"` no es igual a `"414"`.
- **Número y `Nothing`**: el vacío cuenta como 0.
- **Texto y `Nothing`**: el vacío es igual a `""`. No es mayor ni menor que nada.
- **Verdadero o falso**: solo `=` y `<>` tienen sentido.
- **Fechas**: da igual cómo estén escritas y en qué lado. Si una de las dos no lleva hora, la de la otra no se mira.
- **Fecha con texto**: el texto se entiende como fecha. Si no lo es, no es igual a ella, y preguntar cuál va antes da error.
- **Objetos**: solo `=`, `<>` e `Is`.

```vb da
"ANA" = "ana" → Sí
"ana " = "ana" → Sí
"jose" = "josé" → No
"10" > "9" → Sí
"0414" = "414" → No
Nothing = 0 → Sí
Nothing = "" → Sí
"31/01/2026" < "01/02/2026" → Sí
"05/02/2026 18:00" = "05/02/2026" → Sí
"31/12/2026" = "2026-12-31" → Sí
"01/01/2027" > "31/12/2026" → Sí
```

::: consejo Las fechas se comparan como fechas
`"31/12/2026" > "01/01/2027"` es falso, aunque como texto el 31 vaya detrás del 01. No hay que convertir nada antes.
:::

### Patrones de Like

| En el patrón | Encaja con |
|---|---|
| `*` | Cualquier texto, también ninguno |
| `?` | Una letra cualquiera |
| `#` | Una cifra |
| `[abc]`, `[a-f]` | Una de esas letras |
| `[!abc]` | Una letra que no sea esas |

```vb da
"F-0123" Like "F-####" → Sí
"Mérida" Like "m*a" → Sí
"B7" Like "[A-C]#" → Sí
"D7" Like "[!A-C]#" → Sí
"casa" Like "cas" → No
```

El patrón tiene que encajar con el texto **entero**. En las consultas de la base, `LIKE` usa otros signos: `%` y `_`.

## Combinar condiciones

| Se escribe | Es verdadero si |
|---|---|
| `a {{And}} b` | Lo son las dos |
| `a {{Or}} b` | Lo es alguna |
| `a {{Xor}} b` | Lo es una, y solo una |
| `{{Not}} a` | `a` es falso |

`And` y `Or` **no miran la segunda parte** si la primera ya decide. Por eso esto es seguro aunque `n` sea 0:

```vb corre
Dim n As Integer
If n <> 0 And 10 / n > 1 Then MsgBox "sí" Else MsgBox "no"     ' → no
```

Trabajan con verdadero y falso, no con los bits de los números: `6 And 3` es `True`.

## El orden

De lo primero que se calcula a lo último:

| Orden | Operadores |
|---|---|
| 1 | Paréntesis, funciones, `.` y posiciones |
| 2 | `^` |
| 3 | El signo menos delante |
| 4 | `*` `/` |
| 5 | `\` |
| 6 | `Mod` |
| 7 | `+` `-` |
| 8 | `&` |
| 9 | `=` `<>` `<` `>` `<=` `>=` `Like` `Is` |
| 10 | `Not` |
| 11 | `And` |
| 12 | `Or` `Xor` |

Los del mismo nivel, de izquierda a derecha.

```vb da
2 + 3 * 4 ^ 2 → 50
-2 ^ 2 → -4
2 ^ 3 ^ 2 → 64
10 - 7 Mod 4 → 7
"Total: " & 2 + 3 → Total: 5
Not 1 = 2 And 3 > 2 → Sí
```

::: consejo
En la duda, pon paréntesis. No cuestan nada y quien lea después no tendrá que recordar esta tabla.
:::
