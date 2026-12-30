# Manual de uso

## 1. Crear un proyecto
En la pantalla de inicio escribe el nombre, elige la carpeta y la base de datos:
- **SQLite**: los datos van en un archivo. Para un solo equipo, sin instalar nada.
- **PostgreSQL**: los datos están en un servidor y varios equipos trabajan a la vez. La contraseña no se guarda en el
  proyecto: se pide cada vez que lo abres.

## 2. Crear las tablas
En **Tablas**, pulsa **Nueva**. Cada fila es un campo: nombre, tipo, si es obligatorio y con qué tabla se relaciona.
El campo `id` ya está puesto y se numera solo.

Para relacionar una venta con su cliente, crea primero `clientes` y, en `ventas`, un campo `cliente` que se relacione
con ella. En los formularios aparecerá como una lista con los nombres.

Los cambios en las tablas se aplican al momento en la base de datos y **no se pueden deshacer**.

## 3. Generar las pantallas
Con la tabla abierta, pulsa **Generar pantallas**. Se crean un listado con buscador y una ficha para crear, editar y
eliminar. Puedes modificarlas como cualquier otro formulario.

## 4. Diseñar formularios
Arrastra un control desde la izquierda. También puedes arrastrar una tabla entera o uno de sus campos (despliega la
tabla con la flecha): se crean ya conectados.

| Para | Haz esto |
|---|---|
| Mover sin ajustar a la cuadrícula | Mantén Alt al arrastrar |
| Elegir varios | Mayús + clic, o dibuja un recuadro |
| Mover o cambiar tamaño con el teclado | Flechas, o Mayús + flechas |
| Copiar, cortar, pegar, duplicar | Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D |
| Deshacer y rehacer | Ctrl+Z y Ctrl+Y |
| Guardar y ejecutar | Ctrl+S y F5 |

**Fijar a los bordes** decide qué pasa al agrandar la ventana. Fijado a izquierda y derecha, el control se estira.

## 5. Decidir qué hace un botón
Elige el botón y, en **Al pulsar**, añade acciones: guardar, eliminar, empezar un registro nuevo, abrir un formulario,
cerrar, actualizar los datos o mostrar un mensaje. Se hacen en orden y, si una no se completa, las siguientes no se
ejecutan. Por ejemplo, con Guardar y Cerrar, la ficha sigue abierta si falta un dato obligatorio.

## 6. Gráficos
Arrastra un **Gráfico**, elige la tabla, por qué campo se agrupa y qué se calcula. Para ver las ventas por mes: tabla
`ventas`, agrupar por `fecha`, periodo Mes, calcular Suma del campo `total`.

El gráfico se actualiza cuando cambian los datos en la aplicación. Si otros equipos usan el mismo servidor, indica en
**Releer cada** cuántos segundos debe esperar para volver a consultar.

## 7. Generar la aplicación
Pulsa **Generar aplicación**, marca los sistemas y elige la carpeta. Se revisa el proyecto y se avisa de lo que falte.

- **Linux**: un solo ejecutable. El equipo necesita `libwebkit2gtk-4.1-0` (en Debian y Ubuntu,
  `sudo apt install libwebkit2gtk-4.1-0`).
- **Windows**: el `.exe` y `WebView2Loader.dll`, que deben ir juntos. Windows 11 ya trae WebView2; en Windows 10 puede
  hacer falta instalarlo desde Microsoft.

Junto al programa queda `LICENCIAS-DE-TERCEROS.txt`: repártelo con él.

Con SQLite, cada equipo empieza con una base vacía, que se guarda en:
- Linux: `~/.local/share/visualcarf-apps/<identificador>/`
- Windows: `%APPDATA%\visualcarf-apps\<identificador>\`

Para hacer una copia de seguridad, cierra la aplicación y copia esa carpeta.

Con PostgreSQL, la primera vez se piden los datos del servidor. Si marcas **Recordar en este equipo**, la contraseña
queda sin cifrar en esa misma carpeta, legible solo por tu usuario en Linux.

## 8. Asistente de IA (opcional)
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

## 9. Actualizaciones
VisualCarf busca versiones nuevas al abrirse y las descarga. Cuando una está lista, aparece un aviso con sus novedades:
pulsa **Actualizar y reiniciar** o déjalo para **Más tarde**. En Linux se pide la contraseña del equipo.

En **Acerca de VisualCarf** (en la pantalla de inicio y abajo a la izquierda del editor) puedes buscar en el momento o
desactivar la búsqueda automática. Ahí están también la versión, el autor, la licencia y el repositorio.

Las aplicaciones que creas con VisualCarf no se actualizan solas: hay que repartir el ejecutable nuevo.
