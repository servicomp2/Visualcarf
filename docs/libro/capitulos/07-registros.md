# Registros, importar y exportar

Las tablas ya existen; hay que llenarlas. Veremos cómo trabajar con los registros desde VisualCarf y cómo traer los que ya tienes en Excel.

::: objetivos
- Escribir, buscar, ordenar y filtrar registros
- Copiar y pegar con Excel
- Importar un archivo sin sorpresas
- Exportar a Excel, CSV y SQL
:::

## La pestaña Registros

@fig registros | Los clientes de «Mi Tienda». 1: buscar en todos los campos. 2: ordenar. 3: filtrar. 4: marcar filas.

**Agregar fila** añade un {{registro|registro, añadir}} al final. Escribe en las casillas y pasa de una a otra con el tabulador. La fila **se guarda al salir de ella**. Si falta un dato obligatorio, te lo dice y te espera.

Los campos relacionados se eligen en una lista: en `facturas`, el cliente se escoge por su nombre, no por su número.

::: saber ¿Para qué sirve esto si habrá formularios?
Para preparar datos de prueba, para corregir algo rápido y para las tablas que casi no cambian, como una lista de ciudades. Quien use tu aplicación no verá nunca esta pantalla.
:::

## Buscar, ordenar y filtrar

- **{{Buscar|registros, buscar}}**: escribe parte de cualquier dato.
- **{{Ordenar|registros, ordenar}}**: pulsa el título de una columna. Otra vez, y se invierte.
- **{{Filtrar|registros, filtrar}}**: pulsa el embudo de la columna, elige la comparación y el valor.

@fig filtro-columna | El filtro de una columna. | 46

Se pueden filtrar varias columnas a la vez: «ciudad es igual a Caracas» y «activo es Sí». Cada filtro aparece sobre la tabla y se quita con su aspa.

## Varias filas a la vez

Marca las casillas de la izquierda. Con varias filas marcadas puedes {{copiarlas|copiar y pegar, registros}} con sus títulos o eliminarlas juntas. La casilla del encabezado las marca todas.

## Pegar desde Excel

1. En Excel, selecciona las celdas, sin los títulos, y cópialas.
2. En VisualCarf, haz clic en la primera casilla donde deben caer.
3. Pulsa [[Ctrl+V]]. Verás cuántos datos se van a cambiar y te pedirá confirmación.

Si empiezas en una fila nueva, se añaden registros. Si algún dato no vale (un texto donde va una fecha), **no se pega ninguno** y se dice cuál es. Así nunca te quedas con media lista dentro.

## Importar un archivo

Para listas grandes, **Base de datos > {{Importar datos…|importar datos}}**. Admite Excel (`.xlsx`, `.xls`), LibreOffice (`.ods`), texto separado (`.csv`) y órdenes SQL.

@fig importar-1 | Lo primero es elegir el archivo. | 60

@fig importar-2 | VisualCarf lee el archivo y propone a qué campo va cada columna. | 84

::: practica Traer clientes de un archivo
1. Pulsa **Elegir archivo…**.
2. Comprueba que **La primera fila son títulos** está bien marcado.
3. En **Se guardan en**, elige `clientes`, o **Una tabla nueva** si todavía no existe.
4. Mira la columna **Ejemplos** y revisa **Va al campo**. Lo que no quieras, **No se importa**.
5. Pulsa **Importar**. El botón dice cuántos registros entrarán.
:::

Si el resultado de los ejemplos no es el esperado, prueba con estas opciones:

| Ves esto | Cambia |
|---|---|
| Todo en una sola columna | **Separador** |
| «PeÃ±a» en lugar de «Peña» | **Letras**: prueba Unicode o Windows |
| 1.234,5 leído como 1,2345 | **Decimales** |
| El 3 de abril como 4 de marzo | **Fechas** |
| La hoja equivocada de un Excel | **Hoja** |

Si el archivo trae la clave, decide qué hacer cuando ya exista un registro con ella: **No importar nada**, **Dejarlo como está** o **Actualizarlo**. Esta última es muy útil para recibir cada semana la lista de precios de un proveedor.

::: atencion Todo o nada
Si falla un solo registro no se importa ninguno, y verás la lista de fallos con su fila y su motivo. Corrige el archivo y repite. Es mucho mejor que una tabla a medias.
:::

## Exportar

Con los registros a la vista, **{{Exportar…|exportar datos}}** los guarda en un archivo.

@fig exportar | Exportar los registros de una tabla. | 62

| Formato | Para |
|---|---|
| Excel (`.xlsx`) | Seguir trabajando en una hoja de cálculo. Los números y las fechas lo son de verdad |
| {{CSV}} (`.csv`) | Casi cualquier otro programa |
| SQL (`.sql`) | Otra base de datos. Se elige para qué motor |

Con **Solo los registros filtrados** se exporta lo que estás viendo. **Base de datos > Exportar a SQL…** guarda todas las tablas a la vez, con su estructura, sus registros o ambas cosas.

::: resumen
- Una fila se guarda al salir de ella.
- Buscar mira en todos los campos; el embudo filtra una columna.
- Pegar e importar son «todo o nada»: o entra todo bien, o no entra nada.
- Al importar, mira los ejemplos: si no se leen bien, cambia el separador, las letras, los decimales o las fechas.
:::

::: preguntas
1. ¿Cuándo se guarda una fila nueva?
2. Importas 500 registros y el 320 tiene una fecha imposible. ¿Cuántos entran?
3. Un proveedor te manda su lista con los mismos códigos y precios nuevos. ¿Qué opción eliges?
:::

::: ejercicios
1. Crea seis clientes y seis productos para tener con qué practicar.
2. Exporta los clientes de una ciudad a Excel.
3. Escribe en una hoja de cálculo tres clientes más, guárdala como CSV e impórtala.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Al salir de ella. 2. Ninguno. 3. **Actualizarlo**.

**Ejercicio 2.** Filtra la columna `ciudad`, pulsa **Exportar…**, elige Excel y marca **Solo los registros filtrados**. **Ejercicio 3.** Si los acentos salen mal, cambia **Letras**.
:::
