# Comprobar los datos

Un dato malo que entra hoy es un problema dentro de seis meses. Lo más barato es no dejarlo pasar.

::: objetivos
- Hacer obligatorio un dato
- Escribir reglas y sus mensajes
- Comparar un control con otro
- Reaccionar cuando algo es válido o no
- Escribir mensajes que ayuden
:::

## Cuatro barreras

Los errores se paran en capas. Cuanto antes, mejor para quien escribe:

1. **El control adecuado.** En una lista nadie escribe «Carcas» en vez de «Caracas».
2. **El formato.** Solo números, una máscara, un mínimo y un máximo.
3. **Las reglas.** Lo que tiene que cumplir el dato.
4. **La tabla.** Obligatorio, sin repetir, relaciones. La última, por si falla lo demás.

## Obligatorio

En **Propiedades > {{Validación|validar}}**, marca **{{Obligatorio|obligatorio, control}}**. Si el dato falta, no se guarda. En **Mensaje si está vacío** escribes el aviso; si lo dejas en blanco, dirá «Este dato es obligatorio.».

No marques todo. Por cada dato obligatorio que no lo es de verdad, alguien escribirá «xxx» para poder seguir.

## Reglas

Una {{regla|reglas de validación}} es una frase que el dato debe cumplir: *es mayor o igual que 0*, *empieza por J*, *contiene @*. Se añaden con **Añadir regla**, y cada una tiene su mensaje.

@fig regla | La existencia de un producto debe ser mayor o igual que 0. | 42

::: practica Existencias sin negativos
1. En `frmProductosFicha`, selecciona `numExistencia`.
2. En **Validación > Reglas**, pulsa **Añadir regla**.
3. Elige **es mayor o igual que**, escribe `0` y, debajo, `La existencia no puede ser negativa.`
4. Ejecuta, escribe -4 e intenta guardar.
:::

@fig app-validacion | La aplicación marca el control que no cumple su regla y no guarda. | 62

Las reglas se revisan **al salir del control** y otra vez **al guardar**. Si el control está vacío no se aplican: para eso está **Obligatorio**.

## Comparar con otro control

El valor de una regla puede ser otro dato. En un préstamo, la fecha de devolución `fecFin` tiene esta regla:

::: ejemplo
**es mayor o igual que** `{fecInicio}`, con el mensaje «La devolución no puede ser anterior al préstamo.»
:::

También admite fórmulas. Para exigir que alguien sea mayor de edad, en `fecNacimiento`: **es menor o igual que** `=SUMARMESES(HOY(); -216)`. Son 18 años de 12 meses.

## Reaccionar

Cada control con datos tiene tres {{eventos de validación|eventos, de validación}}:

| Evento | Ejemplo |
|---|---|
| **{{Si queda vacío}}** | Poner un valor habitual |
| **{{Si no es válido}}** | Enseñar una ayuda |
| **{{Si es válido}}** | Activar el botón de guardar |

Y dos acciones completan el juego. **{{Comprobar los datos}}** revisa todo el formulario sin guardar: útil antes de imprimir. **{{Marcar un error en}}** pone el aviso rojo en un control cuando la comprobación la haces tú, por ejemplo después de buscar en otra tabla.

::: practica Un nombre que no se repite, con un aviso amable
1. En `frmProductosFicha`, abre **Antes de guardar**.
2. Añade **Si… si no…** con la condición «`{registro_nuevo}` es sí».
3. Dentro de **Si se cumple**, añade **Buscar un registro en** `productos`, donde `nombre` es igual a `{txtNombre}`.
4. En la parte de «si lo encuentra», añade **Marcar un error en** `txtNombre`: `Ya hay un producto con ese nombre.`
5. A continuación, **Terminar aquí**.
:::

## Escribir buenos mensajes

Un mensaje de error es una conversación con alguien que tiene prisa. Dile qué pasa y qué hacer.

| En vez de | Escribe |
|---|---|
| Error | El precio tiene que ser mayor que 0. |
| Dato inválido | Escribe el teléfono con 11 cifras. |
| Campo requerido | Elige el cliente de la factura. |
| Violación de restricción | Ese correo ya lo tiene otro cliente. |

::: resumen
- Las barreras: control, formato, reglas y tabla.
- Las reglas se revisan al salir y al guardar, si hay dato.
- Una regla puede compararse con otro control o con una fórmula.
- Un buen mensaje dice qué hacer.
:::

::: preguntas
1. Un control tiene la regla «es mayor que 0» y está vacío. ¿Se puede guardar?
2. ¿Dónde pones la comprobación de que una fecha no sea futura?
3. ¿Por qué conviene marcar **Sin repetir** en la tabla aunque ya lo compruebe el formulario?
:::

::: ejercicios
1. Impide que se guarde un producto con precio 0.
2. Impide que una factura tenga fecha futura.
3. Cambia todos los mensajes de la ficha de clientes por otros más claros.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Sí, salvo que además sea obligatorio. 2. En una regla del control: **es menor o igual que** `{fecha}`. 3. Porque la tabla protege también de las importaciones y de dos personas que guardan a la vez.

**Ejercicio 1.** En `numPrecio`, regla **es mayor que** `0` y **Obligatorio**. **Ejercicio 2.** En `fecFecha`, regla **es menor o igual que** `{fecha}`.
:::
