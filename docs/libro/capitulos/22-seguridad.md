# Usuarios, permisos y copias

Cuando la aplicación la usa más gente, aparecen dos preguntas: quién puede hacer qué, y qué pasa si se pierde todo.

::: objetivos
- Pedir usuario y contraseña
- Crear roles y repartir permisos
- Mostrar cosas distintas según quién entre
- Poner copias de seguridad en la aplicación
- Saber hasta dónde llega la protección
:::

## Pedir usuario y contraseña

Abre **Proyecto > {{Usuarios y permisos}}** y marca **Pedir usuario y contraseña al abrir la aplicación**.

@fig usuarios | Los permisos de un rol sobre cada formulario e informe. | 86

Un **{{rol|roles}}** es un puesto, no una persona: vendedor, almacén, consulta. Los permisos se dan al rol y cada persona tiene uno. Así, cuando alguien cambia de puesto, solo cambias su rol.

| Permiso | Deja |
|---|---|
| **Ver** | Abrir el formulario o el informe |
| **Crear** | Añadir registros |
| **Cambiar** | Modificar los que hay |
| **Eliminar** | Borrarlos |

El rol **{{Administración|administrador, rol}}** siempre existe y puede con todo.

::: practica Un rol para el mostrador
1. Pulsa **Rol nuevo** y llámalo `Vendedor`.
2. Deja **Ver** en todo, menos en el resumen.
3. Quítale **Eliminar** en clientes, productos y facturas.
4. Quítale también **Crear** y **Cambiar** en productos.
:::

::: consejo
Da lo mínimo y amplía cuando alguien lo pida con motivo. Es más fácil dar un permiso que explicar por qué se quita.
:::

## La primera vez

Los usuarios no se crean en VisualCarf, sino **dentro de tu aplicación**. La primera vez que se abre, pide crear a quien la administra: su usuario, su nombre y su contraseña. Los demás se añaden con la acción **{{Administrar los usuarios}}**; ponla en un menú que solo vea el administrador.

Ofrece también **Cambiar mi contraseña** y **Cerrar la sesión**. Si cambias el rol de alguien, tiene que volver a entrar para notarlo.

::: atencion La contraseña del administrador
Guárdala en un sitio seguro y crea un segundo administrador para emergencias.
:::

## Adaptarse a quien entra

Con `{usuario}`, `{nombre_usuario}` y `{rol}` la aplicación sabe quién está delante:

- **Saludar**: en **Al abrirse**, una etiqueta con `Hola, {nombre_usuario}`.
- **Ocultar**: **Si** «`{rol}` es distinto de `Administración`», **Ocultar** `btnPrecios`.
- **Dejar rastro**: un campo `vendedor` en `facturas` y, al abrir una nueva, **Poner un valor en** ese control: `{usuario}`.

`{rol}` es el nombre que le pusiste al rol, como `Ventas`. El de quien administra es `Administración`. Si le cambias el nombre a un rol, cambia también las condiciones que lo usen.

Dejar rastro vale mucho: un día querrás saber quién hizo cada factura.

## Copias desde la aplicación

Quien usa tu programa no tiene VisualCarf. Dale sus propios botones con dos acciones:

- **{{Hacer una copia de seguridad|copia de seguridad, desde la aplicación}}**: todas las tablas, en un archivo.
- **{{Restaurar una copia|restaurar una copia, desde la aplicación}}**: cambia los datos actuales por los de la copia, todos o ninguno. Solo para el administrador.

::: practica Que no se olvide
1. Crea una tabla `avisos` con un campo `copia`, de tipo Fecha, y un registro con la fecha de hoy.
2. En el formulario de inicio, en **Al abrirse**, busca ese registro.
3. Si `{avisos.copia}` es menor que `=SUMARDIAS(HOY(); -7)`, **Preguntar sí o no**: «Hace más de una semana de la última copia. ¿Hacer una ahora?».
4. En el sí, **Hacer una copia de seguridad** y **Cambiar registros de** `avisos`: `copia` pasa a ser `{fecha}`.
:::

## Hasta dónde protege

Conviene ser claro. Los permisos los aplica **tu aplicación**. Alguien que tenga acceso directo a la base de datos puede leerla sin pasar por ella.

| Situación | Qué hacer |
|---|---|
| SQLite en un equipo compartido | Cada persona con su propia cuenta del sistema; cifrar el disco si los datos son delicados |
| Un servidor | Un usuario de base de datos para la aplicación, limitado a su base; que nadie más conozca su clave |
| Las copias | Protégelas como los datos: contienen lo mismo |

Si guardas datos de otras personas, la ley de tu país dice cómo debes cuidarlos. Guarda solo lo que necesites.

::: resumen
- Los permisos se dan a roles; cada persona tiene uno.
- Los usuarios se crean dentro de la aplicación.
- `{usuario}` y `{rol}` permiten adaptar las ventanas y dejar rastro.
- Pon la copia de seguridad al alcance de quien usa el programa.
- Los permisos no protegen de quien accede directamente a la base.
:::

::: preguntas
1. ¿Dónde se crean los usuarios?
2. ¿Por qué es mejor dar permisos a un rol que a una persona?
3. Le cambias el rol a alguien que está trabajando. ¿Cuándo lo nota?
:::

::: ejercicios
1. Crea un rol `Consulta` que pueda verlo todo y no cambiar nada.
2. Añade un menú **Usuario** con **Cambiar mi contraseña** y **Cerrar la sesión**.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Dentro de la aplicación, con **Administrar los usuarios**. 2. Porque al cambiar de puesto basta con cambiar su rol. 3. Cuando vuelva a entrar.

**Ejercicio 1.** **Rol nuevo**, con **Ver** marcado en todo y las demás casillas sin marcar. **Ejercicio 2.** Un **Menú** con dos elementos, cada uno con su acción.
:::
