# Mensajes, procedimientos y depuración

Hablar con quien usa el programa, no repetirse y encontrar los fallos: tres hábitos que separan un programa que funciona de uno en el que se confía.

::: objetivos
- Elegir entre los distintos avisos
- Pedir un dato en el momento
- Reunir acciones en un procedimiento
- Atender los errores
- Seguir la aplicación paso a paso
:::

## Cinco maneras de hablar

| Acción | Cómo se ve | Úsala para |
|---|---|---|
| **{{Mostrar un aviso breve|avisos breves}}** | Una esquina; se quita solo | «Guardado» |
| **{{Mostrar un mensaje|mensajes}}** | Una ventana que espera | Algo que hay que leer |
| **{{Preguntar sí o no}}** | Dos botones | Antes de algo importante |
| **{{Pedir un dato}}** | Una ventana con una casilla | Un dato suelto |
| **{{Notificación del sistema}}** | Fuera de la aplicación | Avisar a quien está en otra cosa |

Un mensaje interrumpe. Si solo dice que todo va bien, usa un aviso breve: la gente aprende a pulsar **Aceptar** sin leer, y el día que importe tampoco leerá.

En **Preguntar sí o no**, cambia los botones por lo que harán: «Eliminar» y «Conservar» se entienden sin leer la pregunta; «Sí» y «No» obligan a hacerlo.

**Pedir un dato** acepta texto, número, fecha, contraseña o una lista de opciones. Lo guarda en un control o en una variable y, si se cancela, no sigue con las demás acciones.

## Procedimientos

El precio con impuesto se calcula en la ficha, en la factura y en la etiqueta del estante. Puedes escribir tres veces la cuenta. El día que cambie, olvidarás una.

Un {{procedimiento}} es una lista de acciones con nombre. Puede **recibir datos** y **devolver un valor**.

::: practica PrecioConIva
1. En el explorador, pulsa **Procedimiento nuevo** y llámalo `PrecioConIva`.
2. Con **Añadir dato**, crea `precio`.
3. En **Qué hace**, añade **{{Devolver un valor}}** con la fórmula de abajo.
4. En la ficha de productos pon un botón `btnIva` con dos acciones: **{{Usar un procedimiento}}** `PrecioConIva`, con `{numPrecio}` y el resultado en una variable `conIva`, y **Mostrar un mensaje** con `{conIva}`.
:::

```formula
=REDONDEAR({precio} * 1,16; 2)
```

@fig procedimiento | El procedimiento, con el dato que recibe y lo que devuelve. | 86

La regla es fácil: **si copias y pegas acciones por segunda vez, haz un procedimiento**. Ponle nombre de lo que hace o de lo que da.

## Cuando algo falla

El servidor no responde, el archivo está abierto en otro programa, el disco está lleno. Los errores ocurrirán; lo que puedes decidir es qué se hace.

**{{Intentar… si falla…}}** lleva dos listas: lo que se intenta y lo que se hace si no sale. Dentro de la segunda, `{error}` es el motivo.

::: ejemplo Exportar sin sustos
**Intentar**: guardar el informe en PDF. **Si falla**: mensaje «No se ha podido guardar. Comprueba que el archivo no esté abierto. Motivo: `{error}`».
:::

Lo que no atiendas así llega al evento **Si ocurre un error** del formulario. Si tampoco tiene acciones, aparece un aviso normal. Nada se pierde en silencio.

## La lista de errores

**Ver > {{Lista de errores}}** revisa el proyecto sin ejecutarlo: una acción que apunta a un control borrado, una fórmula mal escrita, un formulario sin tabla. Pulsa un error y te lleva a él.

@fig errores | La lista, limpia: la aplicación se puede generar. | 88

Mírala antes de cada prueba importante. Es lo primero que se comprueba al generar la aplicación.

## El depurador

Todo parece correcto y el resultado está mal. En vez de mirar fijamente la pantalla, {{depura|depurador}}: ejecuta la aplicación a cámara lenta.

1. Pulsa el **punto** que hay a la izquierda de una acción. Se pone rojo: es una {{parada|paradas del depurador}}.
2. Ejecuta con [[F5]] y haz lo que provoca el fallo.
3. La aplicación se detiene **antes** de esa acción y VisualCarf enseña los datos de ese momento.

@fig depurador | La aplicación, en pausa. 1: continuar. 2: paso a paso. 3: los datos. 4: consultar una fórmula. 5: la salida.

| Tecla | Hace |
|---|---|
| [[F8]] | La siguiente acción |
| [[Mayús+F8]] | La siguiente, sin entrar en los procedimientos |
| [[F5]] | Continúa hasta la próxima parada |
| [[Mayús+F5]] | Detiene la aplicación |
| [[Ctrl+F5]] | Ejecuta sin detenerse en las paradas |

En la casilla de consulta puedes escribir un dato o una fórmula entera y ver cuánto vale en ese instante.

::: consejo El método
Hazte tres preguntas:

1. ¿Qué esperaba que pasara?
2. ¿Qué ha pasado?
3. ¿En qué punto dejan de coincidir?

Pon la parada a mitad de camino. Si ahí los datos están bien, el fallo está después; si no, antes. En cuatro o cinco intentos lo tienes acorralado.
:::

::: resumen
- Aviso breve para lo normal; mensaje solo si hay que leerlo.
- Un procedimiento evita repetir acciones. Recibe datos y devuelve un valor.
- **Intentar… si falla…** decide qué hacer con un error; `{error}` es el motivo.
- La lista de errores revisa sin ejecutar; el depurador enseña los datos paso a paso.
:::

::: preguntas
1. ¿Qué acción usarías para decir «Copia terminada» a alguien que está en otro programa?
2. En **Pedir un dato** se pulsa Cancelar. ¿Qué pasa con las acciones siguientes?
3. ¿La aplicación se detiene antes o después de hacer la acción con el punto rojo?
:::

::: ejercicios
1. Crea un procedimiento `NombreCompleto` que reciba nombre y apellido y devuelva «APELLIDO, nombre».
2. Pon una parada en el botón de saludar y mira cuánto vale `{txtNombre}`.
:::

::: soluciones
**Comprueba lo que sabes.** 1. **Notificación del sistema**. 2. No se hacen. 3. Antes.

**Ejercicio 1.** Dos datos, `nombre` y `apellido`, y **Devolver un valor** con:

```formula
=MAYUSCULAS({apellido}) & ", " & {nombre}
```
:::
