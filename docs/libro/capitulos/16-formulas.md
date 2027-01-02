# Variables, fórmulas y cálculos

Si has sumado una columna en una hoja de cálculo, ya sabes la mitad de este capítulo.

::: objetivos
- Guardar un dato en una variable
- Escribir fórmulas con datos de los controles
- Hacer que un control se calcule solo
- Redondear importes como es debido
:::

## Variables

Una {{variable}} es una caja con nombre donde se deja un dato para usarlo después. Hay dos clases:

| | Del formulario | De la aplicación |
|---|---|---|
| Dura | Mientras está abierto | Mientras la aplicación está abierta |
| La ven | Sus acciones | Todas las ventanas |
| Se crea | Al elegir **Variable nueva…** en una acción | En **Proyecto > Variables de la aplicación** |
| Se cita | `{total}` | `{$iva}`, con el signo `$` |

@fig variables | La variable «iva» de la aplicación, que empieza valiendo 16. | 74

Una {{variable de la aplicación}} es el sitio perfecto para algo que se usa en todas partes, como el porcentaje del impuesto: si cambia, lo cambias una vez.

::: atencion
Las variables no se guardan: al cerrar la aplicación se pierden. Lo que deba durar va en una tabla.
:::

## Fórmulas

Una {{fórmula}} empieza por el signo igual. Los datos van entre llaves, los textos entre comillas y los elementos de una función se separan con punto y coma.

```formula
={numCantidad} * {numPrecio}
={txtNombre} & " " & {txtApellido}
=SI({numTotal} > 100; "Envío gratis"; "Envío: 5")
```

Donde se pide un valor, el botón *fx* abre el **{{editor de fórmulas}}**: te enseña los datos disponibles y todas las funciones, y avisa de los errores antes de aceptar.

@fig editor-formula | El editor de fórmulas. Pulsa un dato o una función para insertarlo. | 74

### Los signos

| Signo | Hace | Ejemplo | Da |
|---|---|---|---|
| `+` `-` `*` `/` | Las cuatro cuentas | `=7 / 2` | 3,5 |
| `^` | Potencia | `=2 ^ 10` | 1024 |
| `%` | Tanto por ciento | `=200 * 16%` | 32 |
| `&` | Une textos | `="A" & "B"` | AB |
| `=` `<>` `<` `>` `<=` `>=` | Compara | `=5 > 3` | Sí |

Primero se multiplica y se divide, después se suma y se resta. Con paréntesis mandas tú. Compruébalo:

```formula
=2 + 3 * 4 → 14
=(2 + 3) * 4 → 20
=200 * 16% → 32
```

### Las funciones

Son más de cuarenta y están explicadas en el {cap:formulas-ref}. Estas resuelven el día a día:

```formula
=SI(5 > 3; "mayor"; "menor") → mayor
=MAYUSCULAS("ana") → ANA
=RELLENAR(7; 4; "0") → 0007
=MAXIMO(3; 9; 5) → 9
=RESTO(17; 5) → 2
=SIVACIO({txtTelefono}; "Sin teléfono")
=DIAS({fecInicio}; {fecFin})
=EDAD({fecNacimiento})
```

Las funciones se meten unas dentro de otras: `=SI(VACIO({txtNombre}); "Falta el nombre"; "Hola, " & MAYUSCULAS({txtNombre}))`.

## Un control que se calcula solo

La propiedad **{{Calculado}}** guarda una fórmula. En cuanto cambia alguno de sus datos, el resultado se actualiza, sin una sola acción.

::: practica Precio con impuesto
1. En `frmProductosFicha` pon una etiqueta `lblConIva`.
2. En **Calculado** escribe la fórmula de abajo.
3. Ejecuta y cambia el precio.
:::

```formula
="Con IVA: " & FORMATO({numPrecio} * (1 + {$iva} / 100); 2)
```

La alternativa es la acción **{{Calcular|calcular, acción}}**, que hace una cuenta en un momento concreto y deja el resultado donde le digas. Usa **Calculado** si el resultado debe estar siempre al día y la acción si solo importa al pulsar un botón.

## Cuentas exactas

Prueba en otros programas a sumar 0,1 y 0,2. Muchos darán 0,30000000000000004. VisualCarf calcula en {{decimal|cálculo decimal}}, como en el papel:

```formula
=0,1 + 0,2 → 0,3
=1 / 3 * 3 → 1
=1,005 * 100 → 100,5
```

Las divisiones que no terminan se hacen con 50 cifras. Nunca se pierde un céntimo **en la cuenta**. Pero un tercio de 10 no se puede pagar: al final hay que **{{redondear}}**, y conviene decidir dónde.

::: consejo Redondea una vez, y donde se ve
Redondea cada importe de línea, porque es lo que se cobra, y suma después los importes ya redondeados. Si redondeas solo el total, la suma de lo que se ve en el papel puede no coincidir.
:::

`REDONDEAR` admite un tercer dato, el modo. Con 2,5 y 3,5 se entiende la diferencia:

| Modo | 2,5 | 3,5 | Cuándo |
|---|---|---|---|
| `"normal"` | 3 | 4 | El de siempre. Es el que se usa si no dices nada |
| `"par"` | 2 | 4 | El de la banca: la mitad va al par más cercano |
| `"cortar"` | 2 | 3 | Quita lo que sobra |
| `"alejar"` | 3 | 4 | Cualquier resto sube la cifra |
| `"arriba"` | 3 | 4 | Hacia el número mayor |
| `"abajo"` | 2 | 3 | Hacia el número menor |
| `"exacto"` | avisa | avisa | No redondea: avisa si sobran decimales |

```formula
=REDONDEAR(2,5; 0) → 3
=REDONDEAR(2,5; 0; "par") → 2
=REDONDEAR(3,5; 0; "par") → 4
=REDONDEAR(2,5; 0; "cortar") → 2
=REDONDEAR(3,5; 0; "abajo") → 3
=REDONDEAR(2,1; 0; "alejar") → 3
=REDONDEAR(1,005; 2) → 1,01
```

::: resumen
- Variables del formulario `{total}` y de la aplicación `{$iva}`.
- Una fórmula empieza por `=`; los datos, entre llaves; los textos, entre comillas; separa con `;`.
- **Calculado** mantiene un resultado siempre al día.
- Las cuentas son exactas; tú decides dónde se redondea y cómo.
:::

::: preguntas
1. ¿Qué diferencia hay entre `{iva}` y `{$iva}`?
2. ¿Cuánto da `=10 - 2 * 3`?
3. ¿Qué escribirías para quedarte con las tres primeras letras de un texto?
4. ¿Cuánto es 4,5 redondeado a entero en modo `"par"`?
:::

::: ejercicios
1. Escribe la fórmula de un descuento: el 10 % si el total pasa de 100 y nada en otro caso.
2. Muestra en la ficha de un cliente su nombre en mayúsculas y, al lado, la fecha de hoy.
3. Reparte una cuenta de `{numTotal}` entre `{numPersonas}`, redondeada a dos decimales.
:::

::: soluciones
**Comprueba lo que sabes.** 1. La primera es de ese formulario; la segunda, de toda la aplicación. 2. 4. 3. `=IZQUIERDA({txtNombre}; 3)`. 4. 4.

**Ejercicios.**

```formula
=SI({numTotal} > 100; REDONDEAR({numTotal} * 0,9; 2); {numTotal})
=MAYUSCULAS({txtNombre}) & " · " & FECHATEXTO(HOY())
=REDONDEAR({numTotal} / {numPersonas}; 2)
=REDONDEAR(4,5; 0; "par") → 4
=10 - 2 * 3 → 4
```
:::
