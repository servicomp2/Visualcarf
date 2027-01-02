# Los controles, uno por uno

Una caja de herramientas vale por saber qué herramienta coger. Recorremos todos los controles, con una pregunta siempre delante: ¿para qué me sirve este?

::: objetivos
- Elegir el control adecuado para cada dato
- Llenar una lista con los registros de una tabla
- Limitar lo que se puede escribir
- Mostrar registros en tablas, árboles y tarjetas
- Agrupar controles en paneles y pestañas
:::

## Cómo elegir

| El dato es… | Usa |
|---|---|
| Un texto corto | Caja de texto |
| Un texto de varias líneas | Texto largo o Texto con formato |
| Un número | Número; Deslizador si importa más la idea que la cifra |
| Un sí o un no | Casilla o Interruptor |
| Una opción entre 2 y 5 | Botones de opción |
| Una opción entre 5 y 50 | Lista desplegable |
| Una opción entre cientos | Lista con búsqueda |
| Varias opciones a la vez | Lista de casillas |
| Un día o una hora | Fecha, Hora, Fecha y hora, Calendario |
| Muchos registros | Tabla de datos |

Todos los controles comparten nombre, posición, colores y otras propiedades. Aquí nos fijamos en lo que cada uno tiene de particular; la lista entera está en el {cap:controles-ref}.

## Textos

@fig controles-textos | A la izquierda, los seis tipos de caja de texto y la de contraseña; a la derecha, el texto largo y el texto con formato. | 82

La {{caja de texto}} es el control más usado. Su propiedad **{{Admite}}** limita lo que se puede escribir: **Solo texto**, **Solo números**, **Letras y números**, **Correo**, **Teléfono**, **Contraseña** o **Con máscara**. En la caja de herramientas cada variante tiene su pieza, pero son el mismo control.

Una {{máscara}} obliga a seguir un dibujo: `0` es una cifra, `L` una letra y `A` cualquiera de las dos. Lo demás aparece solo.

| Máscara | Resultado |
|---|---|
| `L-00.000.000` | V-12.345.678 |
| `0000 000 0000` | 0414 555 1020 |
| `LLL-000` | ABC-123 |

Otras propiedades útiles: **Mayúsculas** convierte lo que se escribe, **Largo máximo** lo limita, **Texto de ayuda** pone un ejemplo en gris y **Solo lectura** deja ver y copiar sin cambiar.

::: atencion Contraseña solo oculta
Una caja **Contraseña** tapa lo que se escribe, pero lo guarda tal cual en la tabla. Para que la gente entre en la aplicación con su clave no inventes un sistema propio: usa el del {cap:seguridad}, que sí la protege.
:::

El **{{Texto largo}}** admite varias líneas. El **{{Texto con formato}}** añade negrita, cursiva, listas, alineación y color.

## Números, fechas y colores

@fig controles-numeros | Número, deslizador, barra de progreso, fecha, hora, fecha y hora, color y calendario. | 82

- **{{Número|número, control}}**: con **Mínimo**, **Máximo**, **Incremento** (lo que sube con cada flecha) y **Decimales**.
- **{{Deslizador}}**: para valores en los que da igual un poco más o menos, como un volumen.
- **{{Barra de progreso}}**: enseña cuánto se lleva hecho. Su valor lo pones tú.
- **{{Fecha|fecha, control}}**, **Hora** y **Fecha y hora**. En **Valor inicial** puedes escribir `hoy`.
- **{{Calendario}}**: el mes entero a la vista.
- **{{Color|color, control}}**: abre el selector del sistema.

## Decidir y elegir

@fig controles-comunes | Botones, etiquetas, casillas y los distintos tipos de lista. | 82

- **{{Casilla}}** e **{{Interruptor}}**: sí o no. La casilla va bien para «acepto las condiciones»; el interruptor, para «avisos activados».
- **{{Botones de opción}}**: todas las opciones a la vista. Solo una queda elegida.
- **{{Lista desplegable}}**: ocupa poco. Hay que abrirla para ver las opciones.
- **{{Lista con búsqueda}}**: se escribe para encontrar. La mejor para elegir un cliente entre mil.
- **{{Lista|lista, control}}**: varias líneas a la vista.
- **{{Lista de casillas}}**: se marcan todas las que hagan falta.

Las opciones salen de uno de estos dos sitios:

- **Escritas por ti**: en **Opciones**, una por línea.
- **De una tabla**: en **{{Opciones desde}}** eliges la tabla y en **Mostrar**, el campo que se lee.

::: ejemplo La lista de clientes de una factura
En `lstCliente`, **Opciones desde** es `clientes`, **Mostrar** es `nombre` y **Campo** es `cliente`. Quien factura ve nombres; en la tabla se guarda el número de la clave. Al generar las pantallas, VisualCarf lo prepara así.
:::

## Botones, enlaces y texto

- **{{Botón}}**: admite un **Icono** y un **Estilo**: normal, principal o peligro. Reserva el principal para la acción más importante de la ventana.
- **{{Enlace}}**: un botón discreto.
- **{{Etiqueta}}**: un texto que no se cambia. Con **Calculado** enseña el resultado de una fórmula.
- **{{Imagen|imagen, control}}**: un logotipo o una foto, guardados dentro de la aplicación.
- **Línea** y **Figura**: para separar y adornar.
- **{{Selector de archivo}}**: guarda la ruta de un archivo o de una carpeta. Guarda *dónde está*, no el archivo: si alguien lo mueve, la ruta deja de servir.
- **{{Página web}}**: una dirección de internet dentro del formulario, que puede llevar datos: `https://ejemplo.com/{txtCodigo}`. Algunos sitios no lo permiten.

## Ver muchos registros

La **{{Tabla de datos}}** es la estrella. Elige su **Tabla**, que puede ser también una consulta, y las **Columnas** que se ven.

| Propiedad | Qué consigue |
|---|---|
| **Buscador** | Una caja encima para encontrar un registro |
| **Abrir al hacer doble clic** | El formulario donde se cambia el registro |
| **{{Filtro|filtro, de una tabla de datos}}** | Solo los registros que cumplan una condición, también con lo que haya en otro control |
| **{{Solo los de este registro}}** | Las líneas de la factura que se está viendo |
| **Editable** | Se escribe en ella como en una hoja de cálculo. Está en el {cap:factura} |

::: consejo Un buscador propio
Pon una lista de ciudades `lstCiudad` y, en el **Filtro** de la tabla, «`ciudad` es igual a `{lstCiudad}`». Si la lista está vacía, ese filtro no se aplica y se ven todos.
:::

Otros tres muestran registros de formas distintas:

- **{{Árbol}}**: ramas que se abren. **Depende de** es el campo que dice de quién cuelga cada registro. Perfecto para categorías con subcategorías.
- **{{Vista de lista}}**: iconos, tarjetas o lista, con una imagen y una segunda línea. Bonita para un catálogo.
- **{{Gráfico}}**: tiene su propio {cap:graficos}.

El **{{Navegador de registros}}** pone los botones para pasar al primero, al anterior, al siguiente y al último, y para crear, guardar y eliminar.

## Contenedores

@fig controles-contenedores | Panel, grupo y pestañas. | 78

Un {{contenedor}} lleva otros controles dentro y se mueve con ellos. Para meter algo, suéltalo encima.

- **{{Panel}}**: un recuadro sin más.
- **{{Grupo}}**: con un título en el borde. «Datos de contacto», «Dirección».
- **{{Pestañas|pestañas, control}}**: varias páginas en el mismo sitio. Pulsa una pestaña en el diseñador para trabajar en ella.
- **{{Divisor}}**: dos zonas separadas por una barra que se arrastra.

Usa pestañas cuando una ficha tenga más de quince datos. Pon en la primera lo que se usa siempre, y nunca escondas en otra algo obligatorio sin avisar.

## Los que no se ven

Al soltarlos aparecen en la bandeja, bajo el formulario: **Temporizador**, **Menú**, **Menú contextual**, **Barra de herramientas** y **Barra de estado**.

El **{{Temporizador}}** hace algo cada cierto tiempo. Su propiedad **Intervalo (ms)** se escribe en milésimas de segundo: 1000 es un segundo, y el mínimo son 10. Lo que hace va en su evento **En cada tick**.

::: practica Un reloj
1. Pon una etiqueta `lblReloj` y un temporizador.
2. En **Intervalo (ms)** deja `1000`.
3. En su evento **En cada tick** añade **Poner un valor en** `lblReloj`, con `{hora}`.
4. Ejecuta.
:::

Los menús y las barras tienen su sitio en el {cap:menus}.

::: resumen
- El mejor control es el que impide equivocarse: una lista antes que una caja, una fecha antes que un texto.
- **Opciones desde** llena una lista con una tabla; se ve el nombre y se guarda la clave.
- La tabla de datos busca, filtra y abre la ficha.
- Los contenedores ordenan los formularios grandes.
:::

::: preguntas
1. ¿Qué control usarías para la talla de una camiseta (S, M, L, XL)? ¿Y para elegir un paciente entre 3.000?
2. ¿Qué máscara obliga a escribir tres letras, un guion y tres cifras?
3. Una lista muestra nombres, pero en la tabla aparece un número. ¿Es un fallo?
4. ¿Por qué no hay que guardar contraseñas en una caja de texto?
:::

::: ejercicios
1. Añade al listado de clientes una lista de ciudades que filtre la tabla.
2. Haz que el correo del cliente solo admita correos y que el nombre tenga un texto de ayuda.
3. Reparte la ficha de clientes en dos pestañas: «Datos» y «Contacto».
:::

::: soluciones
**Comprueba lo que sabes.** 1. Botones de opción; lista con búsqueda. 2. `LLL-000`. 3. No: se guarda la clave del registro elegido, como debe ser. 4. Porque se guardan sin proteger, y cualquiera que abra la tabla las lee.

**Ejercicio 1.** Una lista desplegable `lstCiudad` con las ciudades en **Opciones** y, en `tblClientes`, **Filtro**: `ciudad` es igual a `{lstCiudad}`. **Ejercicio 2.** **Admite: Correo** y **Texto de ayuda**. **Ejercicio 3.** Añade **Pestañas**, escribe los dos nombres en su propiedad **Pestañas** y arrastra dentro los controles.
:::
