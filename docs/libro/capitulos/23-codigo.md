# Primeros pasos con código

Los bloques llegan muy lejos. Cuando una cuenta se enreda o el mismo bloque se repite con pequeños cambios, unas líneas de código lo dicen mejor.

::: objetivos
- Saber cuándo merece la pena el código
- Activarlo y encontrar el editor
- Escribir tu primera rutina
- Pasar de bloques a código
- Combinar los dos
:::

## ¿Bloques o código?

No es una carrera hacia el código. La mayoría de las aplicaciones no lo necesitan.

| Quédate con los bloques si… | Piensa en el código si… |
|---|---|
| Guardas, abres, avisas, filtras | Hay muchas condiciones anidadas |
| Las cuentas caben en una fórmula | Una cuenta tiene muchos pasos |
| Lo va a mantener alguien que no programa | Quieres reutilizar lo mismo en varios proyectos |
| | Vienes de Visual Basic y vas más rápido escribiendo |

El {{lenguaje|lenguaje de programación}} de VisualCarf se parece al de {{Visual Basic 6}}, con lo difícil quitado: sin llamadas a Windows, sin referencias que registrar y con una base de datos que se usa por el nombre de sus tablas.

## Activarlo

En **Herramientas > Configuración > Entorno**, en las opciones avanzadas, marca **{{Escribir código|código, activar}} en los formularios, módulos y clases**. Solo hay que hacerlo una vez.

@fig config-entorno | 1: las opciones avanzadas, apagadas al principio. | 78

## La vista de código

Abre un formulario, selecciona un botón y pulsa [[F7]]. Con [[Mayús+F7]] vuelves al diseño. Son las dos caras del formulario: cómo se ve y qué hace.

@fig codigo-editor | El editor. 1: el control. 2: el evento. 3: el margen, donde se ponen las paradas. 4: las sugerencias.

Elige un control y un evento en las listas de arriba, y VisualCarf escribe la primera y la última línea. Lo de en medio es tuyo.

El {{editor de código}} ayuda mientras escribes:

- **Sugiere** nombres y explica las funciones. [[Ctrl+Espacio]] las pide.
- **Sangra** solo y cierra lo que abres: escribes `Sub`, aparece `End Sub`.
- **Señala los errores** en su línea, con una explicación y muchas veces con la solución: «`txtNombr` no existe. ¿Querías decir `txtNombre`?».

## Tu primera rutina

En el formulario de saludo, sobre `btnSaludar`:

```vb
Private Sub btnSaludar_Click()
    If txtNombre.Text = "" Then
        MsgBox "Escribe tu nombre."
        txtNombre.SetFocus
        Exit Sub
    End If
    MsgBox "¡Hola, " & txtNombre.Text & "!", vbInformation, "Saludo"
End Sub
```

Léela en voz alta y casi no hace falta explicarla:

- `Private Sub … End Sub` delimita una {{rutina}}. Su nombre, `btnSaludar_Click`, dice el control y el evento.
- `If … Then … End If` decide.
- `txtNombre.Text` es **lo que hay escrito** en la caja. El punto separa el objeto de una de sus partes.
- `&` une textos.
- `Exit Sub` termina ahí.

Lo que va detrás de un apóstrofo es un {{comentario|comentarios, en el código}}: no se ejecuta, lo lee quien venga después.

```vb trozo
' El impuesto se redondea aparte para que la factura cuadre.
Dim impuesto As Currency
impuesto = Round(numTotal.Value * 0.16, 2)
```

::: atencion El punto y la coma
En el **código** los decimales llevan punto: `1.16`. En las **fórmulas** de los bloques llevan coma: `1,16`. En las fórmulas se separa con `;` y en el código, con una coma.
:::

## De bloques a código

Debajo de las acciones de un evento está **{{Pasar a código}}**. Escribe como código lo que hacían los bloques. Es la mejor manera de aprender: monta algo con bloques, conviértelo y lee el resultado.

::: atencion Solo de ida
No hay camino de vuelta, salvo **Deshacer** en ese momento. El código admite cosas que los bloques no saben dibujar.
:::

## Los dos a la vez

- Un evento puede tener acciones **y** código: primero se hacen las acciones y después el código.
- El código lee las variables de los bloques: `Vars.cuenta`, las del formulario; `Globals.iva`, las de la aplicación.
- Los bloques usan el código: la acción **{{Usar una función escrita en código}}** llama a una función de un módulo ({cap:modulos}).

Así puedes escribir solo lo difícil y dejar el resto en bloques, a la vista de todos.

::: resumen
- El código es opcional y se activa una vez.
- [[F7]] y [[Mayús+F7]] cambian entre el código y el diseño.
- Una rutina se llama `control_Evento`.
- **Pasar a código** es una gran maestra, pero no tiene vuelta atrás.
- Las acciones de un evento se hacen antes que su código.
:::

::: preguntas
1. ¿Cómo se llama la rutina que se ejecuta al pulsar `btnGuardar`?
2. ¿Cómo se escribe «uno con dieciséis» en el código? ¿Y en una fórmula?
3. ¿Qué hace `Exit Sub`?
:::

::: ejercicios
1. Haz que el botón de saludar diga «Buenos días» antes de las 12 y «Buenas tardes» después. La función `Hour(Now)` da la hora.
2. Monta con bloques un **Si… si no…**, pásalo a código y compáralos.
:::

::: soluciones
**Comprueba lo que sabes.** 1. `btnGuardar_Click`. 2. `1.16` en el código y `1,16` en una fórmula. 3. Termina la rutina en ese punto.

**Ejercicio 1.**

```vb
Private Sub btnSaludar_Click()
    If Hour(Now) < 12 Then
        MsgBox "Buenos días, " & txtNombre.Text
    Else
        MsgBox "Buenas tardes, " & txtNombre.Text
    End If
End Sub
```
:::
