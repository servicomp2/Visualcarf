# Qué es VisualCarf

Un programa para hacer programas. Aquí verás qué se puede construir con él, qué ideas hay detrás y cómo sacar partido a este libro.

::: objetivos
- Qué es una aplicación de escritorio con base de datos
- Qué hace VisualCarf y qué te toca hacer a ti
- Las seis palabras que se repiten en todo el libro
- Qué construiremos juntos y en qué orden
:::

## Una aplicación hecha a tu medida

Piensa en una tienda que apunta sus ventas en un cuaderno. Funciona, hasta que alguien pregunta cuánto se vendió en marzo o qué cliente lleva tres meses sin venir. Entonces hay que pasar hojas, sumar a mano y confiar en no equivocarse.

Una {{aplicación de escritorio}} resuelve ese problema: es un programa con sus propias ventanas, instalado en el equipo, que guarda la información en orden y la devuelve cuando se le pide. Lo habitual es encargarla a alguien que programe. Con {{VisualCarf}} la haces tú.

VisualCarf es un {{entorno de desarrollo}}: una mesa de trabajo donde se dibujan las ventanas, se crean las tablas de datos y se decide qué ocurre al pulsar cada botón. Cuando terminas, genera un programa independiente. Quien lo usa no necesita tener VisualCarf ni saber que existe.

La forma de trabajar viene de {{Visual Basic 6}}: arrastras un control, cambias sus propiedades y pulsas **Ejecutar**. Si la conoces, te sentirás en casa. Si no, no importa: este libro empieza desde cero.

## Qué puedes construir

Cualquier programa que guarde, busque y resuma información:

| Para | Por ejemplo |
|---|---|
| Un comercio | Clientes, productos, facturas y existencias |
| Un consultorio | Pacientes, citas e historial |
| Una escuela | Alumnos, asignaturas y notas |
| Un taller | Órdenes de trabajo, repuestos y cobros |
| Una asociación | Socios, cuotas y actividades |
| Tu casa | Gastos, colecciones, préstamos de libros |

Las aplicaciones funcionan en **Linux** y en **Windows**. Pueden trabajar en un solo equipo o en varios a la vez con un servidor de datos, pedir usuario y contraseña, dibujar gráficos e imprimir informes.

::: atencion Lo que hoy no hace
VisualCarf crea programas de escritorio. No hace páginas web ni aplicaciones para teléfonos.
:::

## Las seis palabras clave

Todo lo que harás se explica con seis palabras. Léelas ahora sin prisa; cada una tiene después su capítulo.

**{{Proyecto}}.** Es la aplicación que estás construyendo, con todo lo que lleva dentro. Se guarda en una carpeta.

**{{Tabla}}.** Una lista de cosas del mismo tipo: la de clientes, la de productos. Cada fila es un *{{registro}}* (un cliente) y cada columna, un *{{campo}}* (su teléfono).

**{{Formulario}}.** Una ventana de tu aplicación. En ella se ven los datos y se escriben.

**{{Control}}.** Cada pieza que pones en un formulario: un botón, una caja de texto, una lista, un gráfico.

**{{Propiedad}}.** Una característica de un control: su texto, su color, su ancho. Las propiedades dicen *cómo es*.

**{{Evento}}.** Algo que ocurre y a lo que tu aplicación puede responder: se pulsa un botón, cambia un dato, se abre una ventana. Los eventos dicen *cuándo* y las {{acciones|acción}} dicen *qué se hace*.

::: ejemplo Las seis palabras en una frase
En el **proyecto** «Mi Tienda», el **formulario** de clientes tiene un **control** botón cuya **propiedad** Texto es «Guardar»; en su **evento** Al pulsar, guarda un registro en la **tabla** de clientes.
:::

## Bloques primero, código si hace falta

Para decir qué hace la aplicación se usan {{bloques}}: eliges una acción de una lista y rellenas sus huecos. «Mostrar un mensaje», «Guardar el registro», «Si… si no…». Con ellos se construye una aplicación completa, y las cinco primeras partes de este libro no usan otra cosa.

Quien necesite ir más lejos puede escribir {{código}} en un lenguaje parecido al de Visual Basic 6, pero más sencillo. Está oculto hasta que lo actives, y la parte 6 lo enseña con calma.

## Qué construiremos

El libro acompaña la construcción de **{{Mi Tienda}}**, una aplicación de ventas. Empieza con una sola tabla y acaba con esto:

- Cuatro tablas relacionadas: clientes, productos, facturas y las líneas de cada factura.
- Un listado con buscador y una ficha para cada cosa.
- Una factura que trae los precios, calcula los importes y suma el total.
- Un gráfico con las ventas de cada mes y un informe por cliente.
- Usuarios, copias de seguridad e instaladores para Linux y Windows.

@fig app-factura | La factura de «Mi Tienda», terminada. Al elegir el producto, el precio y el importe aparecen solos. | 88

Puedes seguir el ejemplo tal cual o ir cambiándolo por tu propio caso: donde el libro dice «clientes», escribe «pacientes» o «socios».

## Cómo leer este libro

Si es tu primera aplicación, lee las partes 1 a 4 en orden y con VisualCarf abierto. Programar se aprende con las manos: **haz cada paso en tu equipo**, aunque al leerlo parezca evidente. Después salta a lo que necesites.

Todos los capítulos siguen el mismo camino: explican una idea, la aplican en *Mi Tienda*, la resumen y te proponen preguntas y ejercicios. Las soluciones están en el {cap:soluciones}.

| Verás | Significa |
|---|---|
| **Negrita** | Un texto que aparece en la pantalla, como **Guardar** |
| **Proyecto > Variables** | Abre el menú Proyecto y elige Variables |
| [[Ctrl+S]] | Mantén pulsada la primera tecla y pulsa la segunda |
| `txtNombre` | Un nombre o un texto que se escribe tal cual |

Los recuadros verdes dan un **consejo**, los ámbar piden **atención** y los grises cuentan algo **para saber más**, que puedes dejar para otro día.

::: resumen
- VisualCarf crea aplicaciones de escritorio con base de datos para Linux y Windows.
- Un proyecto contiene tablas, donde están los datos, y formularios, donde se ven y se escriben.
- Un formulario se compone de controles. Las propiedades dicen cómo son; los eventos, cuándo actúan; las acciones, qué hacen.
- Los bloques bastan para una aplicación completa. El código es opcional.
:::

::: preguntas
1. ¿Necesita tener VisualCarf quien usa una aplicación creada con él?
2. En una tabla de libros, ¿qué es un registro y qué es un campo?
3. «Cuando se pulsa», «de color verde» y «guardar los datos»: ¿cuál es una propiedad, cuál un evento y cuál una acción?
:::

::: ejercicios
1. Elige un problema tuyo que se resuelva guardando información. Escribe en un papel qué listas llevaría y qué dato de cada cosa querrías guardar. Lo usarás en el {cap:bases}.
:::

::: soluciones
**Comprueba lo que sabes.** 1. No: el programa generado es independiente. 2. Un registro es un libro; un campo, uno de sus datos, como el título. 3. «De color verde» es una propiedad; «cuando se pulsa», un evento; «guardar los datos», una acción.

**Ejercicio 1.** No hay una sola respuesta. Para una biblioteca familiar: una lista de libros (título, autor, año) y otra de préstamos (libro, a quién, fecha).
:::
