# Cambios

## Sin publicar

## 0.0.7 (2027-01-02)
- Las fechas se escriben entre comillas dobles en todas partes, `"31/12/2026"` o `"2026-12-31"`, con hora o sin ella: en el código, las fórmulas,
  las condiciones, los controles y las consultas. Se comparan, se restan y se les suman días estén en el lado que estén. `#31/12/2026#` ya no se usa.
- El mismo SQL en SQLite, PostgreSQL y MariaDB, también en el editor de órdenes SQL: mismas fechas, mismas funciones y mismos resultados. Las
  mayúsculas no cuentan al comparar y los acentos sí, en las tres. Si necesitas algo propio de tu base, se desmarca una casilla.
- Más SQL: `TOP`, `RIGHT JOIN`, `CROSS JOIN`, `DATEADD`, `DATEDIFF`, `HOUR`, `WEEKDAY`, `RIGHT`, sumar días a una fecha, y las formas de otras bases
  como `NOW()`, `IFNULL`, `LEN` o `IIF`, que se traducen solas.
- `{rol}` y `Application.Role` dan el nombre del rol, como `Ventas` o `Administración`. Los proyectos que lo comparaban con `admin` se
  ponen al día solos al abrirlos; las aplicaciones ya generadas siguen igual hasta que las generes de nuevo.
- `Static` conserva el valor de una variable entre llamadas.
- Los dos libros, en el menú **Ayuda**, sin internet.
- Corregido: una ventana que se cerraba justo después de cambiar una variable de un módulo podía no avisar a las demás.
- Corregido: una consulta con cientos de operaciones podía cerrar el programa.
- Manual de usuario en PDF: 30 capítulos paso a paso con un ejemplo completo, ejercicios resueltos y toda la referencia.
- Referencias del lenguaje VisualCarf en PDF: cada orden, tipo, función y objeto del código, con ejemplos y su resultado.

## 0.0.6 (2027-01-01)
- Escribir código al estilo de Visual Basic 6, para quien lo necesite: en los eventos, en módulos y en clases. Los bloques siguen siendo la
  forma normal de trabajar; el código está oculto y se activa en **Configuración > Entorno**.
- Editor con colores, sugerencias, sangrado automático y errores marcados en su línea, también los de las consultas.
- Pasar a código los bloques de un evento o un procedimiento, y usar desde los bloques las funciones escritas en código.
- La base de datos desde el código, sin abrir ni cerrar nada: `For Each c In DB.clientes`. El SQL es el mismo para SQLite, PostgreSQL y MariaDB.
- Depurador línea a línea: paradas, variables y consultas.
- Tus aplicaciones para Windows llevan un instalador con asistente: condiciones, carpeta, accesos directos y finalizar.
- Tus aplicaciones para Linux se pueden generar también como AppImage, un solo archivo para cualquier distribución.
- Al generar eliges los formatos, y los de Linux y Windows se crean desde los dos sistemas.
- Los cálculos son decimales y exactos, como en COBOL: 0,1 + 0,2 es 0,3 y no se pierde ni un céntimo, sumes lo que sumes. Vale para
  las fórmulas, las acciones, los informes, los gráficos y las consultas, con 50 cifras en los pasos intermedios.
- Siete formas de redondear en `REDONDEAR`, incluida la de la banca: `REDONDEAR({total}; 2; "par")`.
- Los campos decimales dicen cuántas cifras y cuántos decimales tienen. Si un valor no cabe, se avisa y no se guarda nada.
- Corregido: con SQLite, redondear 1,005 a dos decimales en una consulta daba 1,00 en vez de 1,01.

## 0.0.5 (2027-01-01)
- Administrador de la base de datos dentro de VisualCarf, para SQLite, PostgreSQL y MariaDB, con menú propio. El explorador
  enseña los registros, las relaciones y los índices de cada tabla.
- Registros: ordenar y filtrar por cualquier columna, borrar varios a la vez, y copiar y pegar con Excel.
- Estructura: cambiar el tipo de un campo, si es obligatorio y su valor por defecto; campos sin repetir, índices y relaciones,
  con lo que pasa al borrar; cambiar el nombre, duplicar y vaciar tablas.
- Consultas sin código: se eligen tablas, campos, filtros y totales, y sirven en formularios, gráficos e informes como una tabla más.
- Diagrama de las tablas: las relaciones se crean arrastrando un campo de una a otra.
- Importar de CSV, Excel y SQL, eligiendo a qué campo va cada columna. Exportar a los mismos formatos.
- Copia, restauración, comprobación y compactado de la base desde VisualCarf.
- Editor de órdenes SQL para quien lo conozca. Está oculto: se activa en **Configuración > Entorno**.
- Las bases de MariaDB se abren mucho más deprisa.
- Corregido: un campo de fecha vacío enseñaba en Linux la fecha de hoy, también en las aplicaciones creadas.
- Corregido: al crear un proyecto con PostgreSQL o MariaDB se volvía a pedir la contraseña, aunque ya estuviera conectado.
- Corregido: las columnas de una tabla se veían amontonadas en Propiedades.
- Controles nuevos: árbol, vista de lista con iconos, lista de casillas, lista con búsqueda, texto con formato, divisor, página
  web y selector de archivo. Eventos nuevos: al pulsar una tecla, al mover el ratón, al elegir una fila, al soltar encima y al
  cerrarse el formulario.
- Guías que alinean los controles al moverlos y estirarlos. Un grupo de controles se puede guardar como control propio.
- Un formulario puede heredar los controles y las acciones de otro.
- Icono junto al reloj para tus aplicaciones, que pueden seguir ahí al cerrar la ventana.
- Fichas con sus líneas, como una factura: tabla que se edita, precios que se traen solos, importes y totales con fórmulas.
- Acciones sobre cualquier tabla: crear, cambiar, borrar, buscar y calcular. «Todo o nada» deshace lo hecho si algo falla.
- Procedimientos con datos y resultado, variables de toda la aplicación, fórmulas con funciones y datos al abrir otro formulario.
- Depurador visual: la aplicación se detiene en la acción que elijas y enseña sus datos paso a paso.
- Los registros de una tabla se escriben desde VisualCarf.
- Usuarios con contraseña, roles y permisos por formulario. Copias de seguridad desde la aplicación.
- Instalador para las aplicaciones que creas: `.deb` en Linux y `.exe` en Windows.
- El asistente también crea procedimientos, variables y fichas con líneas.

## 0.0.3 (2026-12-30)
- Informes: se diseñan por secciones arrastrando campos, con grupos, totales, fórmulas, gráficos, filtros, datos que se piden
  al abrir y formato según condiciones. Un asistente los crea a partir de una tabla.
- Los informes se ven antes de imprimir y se guardan en PDF, Excel, Word, CSV y texto. También desde un botón de la aplicación.
- Licencia nueva del IDE: uso gratuito, también en empresas, pero sin venderlo ni hacerle competencia sin permiso del autor.
  Las aplicaciones que creas siguen siendo tuyas.
- El asistente ya no se conecta con Codex. Siguen Claude Code, la API de Claude y otras API, como la de OpenAI.
- Lógica sin código: condiciones «Si… si no…», bucles (repetir, mientras y por cada registro de una tabla), variables y
  cálculos. Las acciones se ponen unas dentro de otras, también en una ventana grande.
- Cada control dice qué pasa si queda vacío, si no es válido, si es válido, al entrar y al salir.
- Validación con mensajes propios y reglas. El motivo aparece junto al control.
- Manejo de errores: «Intentar… si falla…» y el evento «Si ocurre un error» del formulario. También «Antes de guardar» y
  «Después de guardar».
- Mensajes de información, correcto, advertencia y error; preguntas de sí o no; ventanas que piden un dato; avisos breves y
  notificaciones del sistema.
- Al cambiar el nombre de un control se actualizan los textos que lo citan.
- Los errores de la base de datos se explican sin detalles técnicos.

## 0.0.2 (2026-12-30)
- Aspecto nuevo, al estilo de Visual Studio: menús, barra de herramientas con iconos, pestañas y explorador del proyecto.
- Más de 20 controles nuevos: cajas con formato (solo números, solo texto, contraseña, máscara...), temporizador, menús,
  menú contextual, barras, pestañas, grupos, calendario, imagen, navegador de registros y otros.
- Colores, fuente, bordes, sombra, cursor y anclas en cada control.
- La aplicación respeta la medida del formulario. Tipo de ventana, icono, título y nombre configurables.
- MariaDB.
- Configuración de VisualCarf, de la aplicación y de la base de datos. Tema oscuro.
- Más acciones y eventos, y lista de errores.

## 0.0.1 (2026-12-30)
- Primera versión: diseñador de formularios con arrastrar y soltar, tablas, pantallas generadas y gráficos.
- Bases de datos SQLite y PostgreSQL.
- Aplicaciones para Linux y Windows.
- Asistente de IA opcional.
- VisualCarf se actualiza solo.
