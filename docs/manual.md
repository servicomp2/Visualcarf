# Manual de uso

## 1. Crear un proyecto
En la pantalla de inicio escribe el nombre, elige la carpeta y la base de datos:
- **SQLite**: los datos van en un archivo. Para un solo equipo, sin instalar nada.
- **PostgreSQL** o **MariaDB** (10.5 o posterior): los datos están en un servidor y varios equipos trabajan a la vez. La
  contraseña no se guarda en el proyecto: se pide cada vez que lo abres.

Para cambiar después la base de datos: **Proyecto > Conexión con la base de datos**.

## 2. Crear las tablas
Pulsa **Tabla nueva** en la barra de herramientas. Cada fila es un campo: nombre, tipo, si es obligatorio y con qué tabla se relaciona.
El campo `id` ya está puesto y se numera solo.

Para relacionar una venta con su cliente, crea primero `clientes` y, en `ventas`, un campo `cliente` que se relacione
con ella. En los formularios aparecerá como una lista con los nombres.

Los cambios en las tablas se aplican al momento en la base de datos y **no se pueden deshacer**.

## 3. Generar las pantallas
Con la tabla abierta, pulsa **Generar pantallas**. Se crean un listado con buscador y una ficha para crear, editar y
eliminar. Puedes modificarlas como cualquier otro formulario.

## 4. Diseñar formularios
| Zona | Qué hay |
|---|---|
| Izquierda | **Caja de herramientas**, por categorías y con buscador |
| Centro | Formularios y tablas abiertos, en pestañas |
| Derecha | **Explorador del proyecto** y **Propiedades** |
| Bajo el formulario | Lo que no ocupa sitio: menús, barras y temporizadores |

Arrastra un control al formulario, o haz doble clic en él. También puedes arrastrar una tabla entera o uno de sus campos
desde el explorador: se crean ya conectados. Los paneles se ocultan y se enseñan en el menú **Ver**.

| Para | Haz esto |
|---|---|
| Mover sin ajustar a la cuadrícula | Mantén Alt al arrastrar |
| Elegir varios | Mayús + clic, o dibuja un recuadro |
| Mover o cambiar tamaño con el teclado | Flechas, o Mayús + flechas |
| Copiar, cortar, pegar, duplicar | Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D |
| Alinear, igualar, repartir, traer al frente | Menú **Formato** o sus botones |
| Deshacer y rehacer | Ctrl+Z y Ctrl+Y |
| Guardar, ejecutar y detener | Ctrl+S, F5 y Mayús+F5 |

### Controles
- **Cajas de texto**: libre, solo texto, solo números, contraseña, con máscara, correo, teléfono y texto largo. En una
  máscara, `0` es una cifra, `L` una letra y `A` cualquiera de las dos: `L-00.000.000`.
- **Contenedores**: panel, grupo y pestañas. Lo que sueltas encima queda dentro y se mueve con ellos.
- **Datos**: tabla, gráfico y navegador de registros (primero, anterior, siguiente, último, nuevo, guardar, eliminar).
- **Menús y barras**: menú, menú contextual, barra de herramientas y barra de estado. Doble clic para editar sus
  elementos, iconos, atajos y acciones. El menú contextual se asigna en la propiedad del mismo nombre de cada control.
- **Temporizador (Timer)**: en **Intervalo (ms)** pones cada cuánto se repite (1000 es un segundo, 10 el mínimo) y en el
  evento **En cada tick**, lo que hace. Se para y se pone en marcha con las acciones Desactivar y Activar.

Una caja **Contraseña** oculta lo que se escribe, pero lo guarda tal cual en la tabla.

### Aspecto y anclas
Cada control tiene colores, fuente, borde, esquinas, sombra, opacidad y cursor. Lo que dejas vacío sigue el tema de la
aplicación. Las **Anclas** son los bordes a los que queda sujeto: con dos opuestos, el control se estira con la ventana.

### La ventana
Pulsa en el fondo del formulario para ver sus propiedades: título, icono, tipo de borde (redimensionable, fijo o sin
borde), botones, estado inicial, medidas mínimas y si se abre en su propia ventana o dentro de la que lo abre. La
aplicación usa la medida del diseño; los menús, las barras y la lista lateral se suman aparte.

El nombre, la versión, el icono y el tema de la aplicación están en **Proyecto > Propiedades de la aplicación**.

## 5. Decidir qué hace cada cosa
Haz doble clic en un control, o pulsa el rayo de **Propiedades**, para ver sus eventos y añadir acciones. Se hacen en
orden y, si algo falla o se cancela, lo siguiente no se hace: con Guardar y Cerrar, la ficha sigue abierta si falta un dato.
**Editar en una ventana** da más sitio. Las flechas mueven una acción, también para meterla en un bloque o sacarla.

### Cuándo
| Dónde | Eventos |
|---|---|
| Botones, enlaces, imágenes | Al pulsar, al hacer doble clic, al entrar, al salir |
| Controles con datos | Al cambiar, al entrar, al salir, **si queda vacío**, **si no es válido**, **si es válido** |
| Temporizador (Timer) | En cada tick |
| Formulario | Al abrirse, antes de guardar, después de guardar, **si ocurre un error** |

### Comprobar los datos
En **Propiedades > Validación** eliges si el dato es obligatorio, los mensajes y las **reglas**: por ejemplo, «es mayor
que 0». El valor de una regla puede ser otro control: `{fecInicio}`. Se comprueba al salir del control y al guardar; el
control que falla se marca y explica el motivo.

### Condiciones y bucles
- **Si… si no…**: compara un control, una variable, un registro o el estado («el registro es nuevo»). Con varias
  condiciones, eliges si deben cumplirse todas o basta una.
- **Repetir varias veces**, **Repetir mientras** y **Por cada registro de** una tabla, con filtro si hace falta.
  «Salir del bucle» y «Pasar a la siguiente vuelta» funcionan dentro. Un bucle que pasa de 100.000 vueltas se detiene.
- **Terminar aquí** deja de hacer lo que falte. En «Antes de guardar» impide que se guarde.

### Variables y cálculos
Una variable guarda un dato mientras el formulario está abierto. Se crea al elegir **Variable nueva…** donde se pide un
control. **Calcular** suma, resta, multiplica, divide o saca un porcentaje.

En los textos, el botón **+** inserta un dato: un control `{txtNombre}`, una variable `{total}`, `{fecha}`, `{hora}` o, dentro
de «Por cada registro», un campo `{ventas.total}`. Al cambiar el nombre de un control, sus citas se cambian solas. Un reloj
es un temporizador de 1000 ms que pone `{hora}` en una etiqueta.

### Mensajes y peticiones
- **Mostrar un mensaje**: ventana de información, correcto, advertencia o error. Espera a que se acepte.
- **Preguntar sí o no**: con acciones distintas para cada respuesta.
- **Pedir un dato**: texto, número, fecha, contraseña o una lista. Se guarda en un control o en una variable. Si se
  cancela, lo siguiente no se hace.
- **Mostrar un aviso breve**: aparece en una esquina y se quita solo.
- **Notificación del sistema**: sale fuera de la aplicación. Si el escritorio no las admite, se muestra dentro.

### Errores
**Intentar… si falla…** decide qué hacer si algo no se puede completar; `{error}` es el motivo. Lo que nadie atienda llega a
**Si ocurre un error**, del formulario; si está vacío, aparece un aviso.

**Ver > Lista de errores** revisa el proyecto; pulsa un error para ir al control.

## 6. Gráficos
Arrastra un **Gráfico**, elige la tabla, por qué campo se agrupa y qué se calcula. Para ver las ventas por mes: tabla
`ventas`, agrupar por `fecha`, periodo Mes, calcular Suma del campo `total`.

El gráfico se actualiza cuando cambian los datos en la aplicación. Si otros equipos usan el mismo servidor, indica en
**Releer cada** cuántos segundos debe esperar para volver a consultar.

## 7. Informes
Pulsa **Informe nuevo**, elige la tabla, los campos, por qué agrupar y qué sumar. El asistente crea el informe completo y
después lo ajustas. También puedes empezar en blanco.

### Secciones
| Sección | Cuándo sale |
|---|---|
| Encabezado del informe | Una vez, al principio |
| Encabezado de página | Arriba de cada página |
| Encabezado de grupo | Al empezar cada grupo |
| Detalles | Una vez por registro |
| Pie de grupo | Al terminar cada grupo: el sitio de los subtotales |
| Pie del informe | Una vez, al final: el sitio de los totales |
| Pie de página | Abajo de cada página |

Arrastra los campos desde **Campos**, también los de las tablas relacionadas, y mueve los elementos de una sección a otra.
La altura se cambia arrastrando el borde de abajo. En **Propiedades** cada sección puede empezar página nueva u ocultarse
según una condición.

### Elementos
- **Campo**, **Texto** (con datos dentro: `Página {pagina} de {paginas}`), **Imagen**, **Gráfico**, **Recuadro** y **Líneas**.
- **Total**: suma, promedio, cantidad, mínimo o máximo. Calcula sobre lo que abarca su sección: en un pie de grupo, el grupo;
  en el pie del informe, todo. También puede ser acumulado.
- **Fórmula**: una operación entre dos datos, como `{precio}` por `{cantidad}`.
- **Formato condicional**: cambia el color, el fondo o la negrita si se cumple una condición.

### Datos
**Tabla, grupos, orden y filtro** reúne lo que decide qué registros salen. Con **Pedir un dato** el informe pregunta algo
al abrirse, por ejemplo una fecha, y el filtro lo usa.

### Ver, imprimir y guardar
**Vista previa** enseña las páginas tal como se imprimen. **Guardar como** ofrece:

| Formato | Para qué |
|---|---|
| PDF | Entregarlo igual que se ve |
| Excel | Seguir calculando: los números y las fechas lo son de verdad |
| Word | Cambiar el texto |
| CSV | Pasar los registros a otro programa |
| Texto | Verlo en cualquier sitio, sin formato |

Para usarlo en la aplicación, añade a un botón la acción **Abrir o imprimir un informe**. Puede mostrarlo, imprimirlo o guardarlo, y
filtrarlo con lo que haya en el formulario. No hay informes dentro de otros informes.

## 8. Generar la aplicación
Pulsa **Generar aplicación**, marca los sistemas y elige la carpeta. Se revisa el proyecto y se avisa de lo que falte.

- **Linux**: un solo ejecutable. El equipo necesita `libwebkit2gtk-4.1-0` (en Debian y Ubuntu,
  `sudo apt install libwebkit2gtk-4.1-0`).
- **Windows**: el `.exe` y `WebView2Loader.dll`, que deben ir juntos. Windows 11 ya trae WebView2; en Windows 10 puede
  hacer falta instalarlo desde Microsoft.

En Windows, el `.exe` lleva el icono, el nombre y la versión de tu aplicación. En Linux el icono va en la ventana; con
Wayland, algunos escritorios no lo enseñan.

Junto al programa queda `LICENCIAS-DE-TERCEROS.txt`: repártelo con él.

Con SQLite, cada equipo empieza con una base vacía, que se guarda en:
- Linux: `~/.local/share/visualcarf-apps/<identificador>/`
- Windows: `%APPDATA%\visualcarf-apps\<identificador>\`

Para hacer una copia de seguridad, cierra la aplicación y copia esa carpeta.

Con un servidor, la primera vez se piden los datos del servidor. Si marcas **Recordar en este equipo**, la contraseña
queda sin cifrar en esa misma carpeta, legible solo por tu usuario en Linux.

## 9. Asistente de IA (opcional)
Pulsa **Asistente** y elige cómo conectarlo:

- **Codex, con tu suscripción**: necesita Codex instalado y la sesión iniciada (`codex login` en una terminal).
- **Claude Code, con tu suscripción**: copia la orden que aparece y pégala en una terminal. Escribes en Claude Code y sus
  propuestas llegan al panel, que debe seguir abierto.
- **API de Claude**: con una clave de la consola de Anthropic. Se paga por uso, aparte de la suscripción.
- **Otra API**: OpenAI, OpenRouter, Ollama u otro servicio compatible. Indica la dirección, el modelo y la clave. Con
  Ollama la dirección es `http://localhost:11434/v1` y no hace falta clave.

Describe lo que necesitas, por ejemplo: «Quiero llevar los clientes y las ventas, con un gráfico de ventas por mes».
Verás la lista de cambios y nada se modifica hasta que pulses **Aplicar cambios**. **Deshacer** revierte los formularios,
pero no quita las tablas ni los campos creados.

Se envían los nombres de tus tablas, campos y formularios. No se envían los registros ni las contraseñas.

## 10. Actualizaciones
VisualCarf busca versiones nuevas al abrirse y las descarga. Cuando una está lista, aparece un aviso con sus novedades:
pulsa **Actualizar y reiniciar** o déjalo para **Más tarde**. En Linux se pide la contraseña del equipo.

En **Acerca de VisualCarf** (en la pantalla de inicio y en el menú Ayuda) puedes buscar en el momento o
desactivar la búsqueda automática. Ahí están también la versión, el autor, la licencia y el repositorio.

Las aplicaciones que creas con VisualCarf no se actualizan solas: hay que repartir el ejecutable nuevo.

## 11. Configuración
En **Herramientas > Configuración**: tema claro u oscuro de VisualCarf, color de realce, guardado automático, paneles a la
vista, cuadrícula y actualizaciones. Con un proyecto abierto están también los datos de la aplicación y su base de datos.
