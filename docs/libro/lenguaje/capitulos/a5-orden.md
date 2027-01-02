# Qué se ejecuta y cuándo

El orden de las cosas, para cuando importa.

## Al abrir un formulario

1. Se preparan las variables de arriba del código: primero las del formulario del que hereda y después las suyas.
2. Llegan los datos que le dio quien lo abrió, a sus controles y variables públicas.
3. Se hacen los bloques de **Al abrirse**.
4. Se ejecuta `Form_Load`.

Las variables de un módulo se preparan la primera vez que alguien usa algo de él.

## Al guardar

1. Se comprueba que el usuario tenga permiso.
2. Bloques de **Antes de guardar** y después `Form_BeforeSave`. Si devuelve `False`, se termina aquí.
3. Se comprueban las reglas de los controles.
4. Se guardan el registro y sus tablas enlazadas, en una transacción.
5. Se avisa con «Guardado», salvo con `Me.Save True`.
6. Bloques de **Después de guardar** y después `Form_AfterSave`.

## Al salir de un control

1. Ocurre `Change`, si cambió y todavía estaba pendiente.
2. Se comprueban sus reglas y se hacen sus bloques de dato vacío, válido o no válido.
3. Ocurre `LostFocus`.

## Al cerrar

1. Bloques de **Al cerrarse**.
2. `Form_Unload`. Si devuelve `False`, la ventana sigue abierta. Si da un error, se enseña y **se cierra igual**, para no dejar a nadie encerrado.

## Cuando algo falla

1. El `Try` o el `On Error` más cercano, en esa rutina o en las que la llamaron.
2. El bloque **Intentar**, si el código se llamó desde dentro de uno.
3. Se deshace la transacción abierta por el código.
4. Bloques de **Si ocurre un error** y después `Form_Error`.
5. Si no hay ninguno de los dos, un aviso.
