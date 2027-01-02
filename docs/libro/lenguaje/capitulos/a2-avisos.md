# Los mensajes de error

Todos los que puede dar el lenguaje, por orden alfabético. Donde hay puntos suspensivos, el programa pone el nombre o el valor de tu caso.

## Al escribir

El editor los señala en su línea, y la aplicación no se puede ejecutar hasta que se corrigen.

@ref mensajes-escribir

Además, cuando un nombre no existe, el mensaje dice cuál es y, si hay uno parecido, lo sugiere: «`totl` no existe. ¿Querías decir `total`?». Si parece una variable, recuerda que hay que declararla. Y cuando se usa un control sin decir qué parte, propone una: «`txtNombre` es un objeto. Indica qué parte quieres: `txtNombre.Text`». Si lo que falta es de una clase o de un módulo, dice si no existe o si es privado.

## Al ejecutar

Los atienden `Try` y `On Error`. En `Err.Description` está el texto.

@ref mensajes-ejecutar

En las colecciones, también: «No hay un elemento 5: hay 3» y «No hay nada con la clave «x»».

## En las consultas

Salen al escribir, si el SQL está tal cual en el código, y si no, al ejecutarlo.

@ref mensajes-sql

La propia base puede dar otros: un valor repetido en un campo único, un registro que otros necesitan o un servidor que no responde.
