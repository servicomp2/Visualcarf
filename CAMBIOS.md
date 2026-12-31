# Cambios

## Sin publicar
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
