# Cuidar la base de datos

Un disco se estropea cualquier martes. Este capítulo es corto y es el que más agradecerás.

::: objetivos
- Hacer y restaurar copias de seguridad
- Comprobar y compactar la base
- Conectar con un servidor
- Pasar de SQLite a un servidor
:::

## Administrar la base de datos

**Base de datos > {{Administrar la base de datos}}** reúne lo que hace falta para cuidarla.

@fig administrar | Las tablas, cuántos registros tienen y las cuatro tareas de mantenimiento. | 88

## Copias de seguridad

**Hacer una copia…** guarda en un solo archivo todas las tablas del proyecto y sus registros. **Restaurar una copia…** {{cambia los datos actuales por los de la copia|restaurar una copia}}: todos o ninguno.

::: atencion Restaurar sustituye
Lo que se haya guardado después de la copia se pierde. Si dudas, haz primero otra copia del estado actual.
:::

Una {{copia de seguridad}} que vive en el mismo disco que los datos no es una copia. Sigue esta costumbre:

1. Haz una **antes** de cambiar la estructura de las tablas.
2. Guárdala en otro sitio: una memoria, otro equipo, la nube.
3. De vez en cuando, **restáurala en un proyecto de prueba**. Una copia que nadie ha probado es solo una esperanza.

En el {cap:seguridad} verás cómo poner este botón dentro de tu aplicación, para que lo use quien la tenga.

## Comprobar y compactar

- **{{Comprobar la base|comprobar la base de datos}}** busca daños en los archivos y registros que apunten a otros que no existen. Hazlo tras un apagón o si algo se comporta de forma rara.
- **{{Compactar la base|compactar la base de datos}}** recupera el espacio de lo que se ha borrado. Tiene sentido después de eliminar muchos registros.

En un servidor, compacta cuando no haya nadie trabajando: las tablas quedan bloqueadas mientras dura.

## Trabajar con un servidor

Para que varios equipos compartan los datos hace falta {{PostgreSQL}} o {{MariaDB}}. Quien administre el servidor te dará cinco datos:

@fig config-conexion | La conexión con un servidor. | 84

| Dato | Ejemplo |
|---|---|
| **{{Servidor}}** | `192.168.1.10` o `datos.miempresa.com` |
| **Puerto** | 5432 en PostgreSQL y 3306 en MariaDB, si no se ha cambiado |
| **Base de datos** | `tienda` |
| **Usuario** y **Contraseña** | Los de la base, no los de tu equipo |

La {{contraseña|contraseña, del servidor}} no se guarda en el proyecto: se pide cada vez que lo abres. Así puedes pasarle la carpeta a otra persona sin regalarle la llave.

::: consejo Pide un usuario para ti
No uses la cuenta que administra el servidor. Basta un usuario que mande solo en la base de tu aplicación. Si el servidor está fuera de tu red, marca **Exigir conexión cifrada con certificado válido**.
:::

## De SQLite a un servidor

Empezaste en un equipo y ahora sois tres. No hay que volver a escribir nada:

1. En **Administrar la base de datos**, haz una copia.
2. Abre **Proyecto > Conexión con la base de datos**, elige el motor nuevo, escribe sus datos y pulsa **Conectar**.
3. En **Administrar la base de datos**, **restaura la copia**. Crea en la base nueva las tablas que falten y lleva los registros.
4. Ejecuta la aplicación y comprueba los recuentos en **Administrar la base de datos**.

El camino contrario, de un servidor a SQLite, es igual. Recuerda que SQLite guarda 15 cifras exactas por número; si un importe necesita más, te avisará.

::: saber Diferencias entre los motores
VisualCarf las esconde. Al buscar, filtrar y comparar, las mayúsculas no cuentan y los acentos sí, en las tres: «álvarez» encuentra «Álvarez», pero no «Alvarez». Quedan dos que dependen de la base. En un campo **sin repetir**, MariaDB toma «Jose» y «José» por el mismo, y SQLite y PostgreSQL no. Y en PostgreSQL el orden de las letras es el que se eligió al crear la base.
:::

::: resumen
- Haz copias, guárdalas fuera del equipo y pruébalas.
- Restaurar sustituye todo lo que hay.
- Comprobar busca daños; compactar recupera espacio.
- La contraseña del servidor no viaja con el proyecto.
- Una copia lleva los datos de un motor a otro.
:::

::: preguntas
1. Hiciste una copia el lunes y la restauras el viernes. ¿Qué pasa con las ventas del miércoles?
2. ¿Por qué no basta con guardar la copia en la misma carpeta del proyecto?
3. ¿Cuándo conviene compactar?
:::

::: ejercicios
1. Haz una copia, elimina un cliente sin facturas y restáurala. Comprueba que ha vuelto.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Se pierden. 2. Si el disco se estropea, se pierden las dos cosas. 3. Después de borrar muchos registros, y sin nadie trabajando si es un servidor.

**Ejercicio 1.** **Base de datos > Administrar la base de datos > Hacer una copia…**, y después **Restaurar una copia…** con el mismo archivo.
:::
