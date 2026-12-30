# Estado

Actualizado: 2026-12-30. Publicada: 0.0.1. La 0.0.2 está enviada (etiqueta `v0.0.2`), en la
cola de GitHub Actions por una incidencia suya. La 0.0.3 (lógica visual, informes, licencia nueva y sin Codex) está solo en
este equipo: paquetes en `salida/publicacion-0.0.3/paquetes` y código en `main`, **sin subir hasta que el autor lo pida**.
Repositorio: https://github.com/servicomp2/Visualcarf

## Hecho y comprobado en Linux
- IDE: proyectos, tablas, generación de pantallas, diseñador con arrastrar y soltar, propiedades, acciones de los botones,
  deshacer y rehacer.
- Interfaz al estilo de Visual Studio, con iconos propios, tema claro y oscuro, y configuración.
- 32 tipos de control, con aspecto, anclas, contenedores, menús, temporizador y cajas con formato.
- Ventanas con la medida del formulario, fijas o redimensionables, icono y título. Los `.exe` llevan icono, nombre y versión.
- Lógica visual: condiciones, bucles, variables, cálculos, validación con reglas, manejo de errores, mensajes, preguntas,
  petición de datos y avisos. Se edita con bloques anidados y también la propone la IA.
- SQLite, PostgreSQL 18 y MariaDB, en el IDE y en las aplicaciones.
- Gráficos dinámicos con Apache ECharts.
- Informes: asistente, diseñador por secciones, grupos, totales, fórmulas, filtros, datos que se piden, formato condicional,
  gráficos, vista previa, impresión y archivos PDF, Excel, Word, CSV y texto. Con SQLite, PostgreSQL y MariaDB.
- Generación de aplicaciones para Linux y Windows. Con SQLite pesan 7,3 MB en Linux y 5,9 MB en Windows.
- Asistente de IA: API compatible con OpenAI (con un servidor simulado) y MCP. Claude Code leyó un
  proyecto de prueba por MCP.
- Paquetes: `.deb` para Linux e instalador `.exe` para Windows, que prepara y publica `publicar.sh`.
- Actualizaciones automáticas del IDE, firmadas. `e2e_actualizar.py` hace el recorrido completo de una versión a otra; solo
  simula el permiso de administrador (`pkexec`).
- «Acerca de»: versión, autor, licencia, repositorio y licencias de terceros.
- Marca e icono, hechos con Codex.
- Pruebas: `pruebas.sh`, `e2e.py`, `e2e_controles.py`, `e2e_logica.py`, `e2e_ia.py` y `e2e_informes.py` pasan con la 0.0.3. `e2e_actualizar.py` pasó
  con la 0.0.2 y no se ha repetido.

## Sin comprobar
- Nada se ha abierto en un equipo con Windows: ni el IDE ni las aplicaciones generadas. En Wine, el instalador instala y
  actualiza bien y el programa arranca en modo MCP, pero la interfaz no se ha visto.
- La API de Claude con una clave real, y OpenAI, OpenRouter u Ollama reales.
- Guardar la clave en el almacén de contraseñas del sistema.
- Notificaciones del sistema: en Linux, solo con un escritorio simulado; en Windows, sin probar.
- Ventanas sin borde, color y hora en las aplicaciones: se dibujan, pero no tienen prueba de uso.
- Imprimir en una impresora: solo se ha comprobado la impresión a un archivo, en Linux. En Windows, ni eso.
- Los diálogos de elegir carpeta y archivo, y la instalación del `.deb` no tienen prueba automática.

## Falta
1. Informes dentro de otros informes.
2. Acciones que creen o cambien registros de otras tablas, y variables compartidas entre formularios.
3. SQL Server, API REST, MongoDB y ODBC.
4. Tarjetas y contenedores que ordenan solos su contenido.
5. Instaladores para las aplicaciones generadas.
6. Android con el mismo proyecto.

## Pendiente de decidir o revisar
- Si sale una versión de suscripción: pedir
  permiso a quien haya aportado código.
- Comprobar los dominios `.com` y `.dev`. Existe VCarve, de Vectric (software para CNC), con un nombre parecido.
- Guardar una copia de `claves/actualizaciones.key` fuera de este equipo: si se pierde, las copias instaladas no podrán
  actualizarse solas.

## Siguiente paso
Probar el IDE y los informes en Windows, e imprimir en una impresora real.
