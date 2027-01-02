# Arquitectura y decisiones

## Piezas
| Carpeta | Qué es |
|---|---|
| `crates/datos` | Acceso a datos. Misma interfaz para todos los motores (sqlx). |
| `crates/puente` | Órdenes de Tauri sobre los datos, comunes al IDE y al motor. |
| `crates/informes` | Crea los PDF, con sus letras, y los paquetes de Excel y Word. |
| `crates/proyecto` | Mete el proyecto dentro del ejecutable y lo lee. |
| `crates/instalador` | Instalador de Windows de las aplicaciones creadas. |
| `ide` | Programa del IDE (Tauri 2). |
| `motor` | Programa que ejecuta las aplicaciones creadas (Tauri 2). |
| `web/src/nucleo` | Modelo del proyecto, generador de pantallas y controles. Lo usan los dos programas. |
| `web/src/ide`, `web/src/motor` | Interfaz de cada programa (Svelte 5 y TypeScript). |

## Decisiones
**Las aplicaciones no se compilan: se empaquetan.** El motor se compila una vez por plataforma y tipo de base. Generar una
aplicación es copiar ese motor y añadir al final el proyecto en JSON, su longitud y una marca. Por eso quien usa el IDE no
necesita Rust, y desde Linux se generan aplicaciones para Windows. Consecuencia: si se firma el `.exe`, hay que hacerlo
después de empaquetar y adaptar la lectura, porque la firma se añade al final del archivo.

**Un motor por tipo de base de datos.** Cada aplicación lleva solo el conector que usa.

**El diseñador muestra los controles reales.** `ControlVista.svelte` es el mismo en el lienzo y en la aplicación.

**Sin SQL desde la interfaz.** La interfaz pide operaciones (listar, insertar, resumir...). Los nombres se comprueban con
el esquema y los valores van como parámetros.

**Valores como texto.** Se leen con `CAST(... AS TEXT)` y se convierten según el tipo de columna; los decimales llegan a la
interfaz como texto para no perder precisión. En SQLite son exactos hasta 15 cifras;
para importes mayores hace falta PostgreSQL o MariaDB (ver «Cálculo exacto»). Al ordenar o agrupar hay que poner la tabla delante de la columna;
si no, PostgreSQL ordena por el texto.

**La contraseña no está en el proyecto ni en el ejecutable.** La pide la aplicación en cada equipo.

**Sin Oracle.** Decisión del autor. En lugar de MySQL se usa MariaDB, desde la 10.5 (`INSERT ... RETURNING`), en modo
`ANSI_QUOTES` y estricto para compartir el SQL con los demás. Al abrir se rechaza cualquier otro servidor.

**Contenedores con lista plana.** Todos los controles guardan coordenadas del formulario y `dentro` indica su contenedor y su
página. Un contenedor va siempre antes que su contenido en la lista. `geometria.ts` calcula las anclas respecto al
contenedor, con las mismas funciones en el diseñador y en la aplicación.

**Ventanas.** `motor/src/ventanas.rs` crea cada una con la medida del formulario más las barras y la navegación, cuyas
medidas comparten Rust y TypeScript en `medidas.json`. En Linux, una ventana fija es la que tiene iguales el mínimo y el
máximo: con `resizable(false)`, GTK no baja de 200 píxeles. Los cambios de datos se avisan entre ventanas con un evento.

**Icono de los `.exe`.** `editpe` cambia los recursos del motor antes de añadir el proyecto al final. Va en la función
`iconos` de `crates/proyecto`, que solo activa el IDE.

**La IA propone y la persona decide.** El modelo devuelve una lista de operaciones con un esquema cerrado, nunca código ni
SQL. `plan.ts` ensaya la lista entera sobre una copia y, si un paso falla, no se aplica nada. No hay operaciones para
borrar tablas ni campos. Se envía la estructura del proyecto; los registros y los datos de conexión, no.

**Tres formas de conectar la IA**, todas opcionales:
| Forma | Cómo funciona |
|---|---|
| Claude Code con suscripción | La persona usa Claude Code y este llama a VisualCarf por MCP (`visualcarf --mcp proyecto.vcarf`). |
| API de Claude | SDK oficial `anthropic`, con salida estructurada. Modelo inicial: `claude-opus-5-6`. |
| Otra API | `POST /chat/completions`, el formato de OpenAI. Solo HTTPS, salvo en el propio equipo. |

Claude va por MCP porque [Anthropic no permite](https://code.claude.com/docs/en/legal-and-compliance) que otros programas
envíen peticiones con la suscripción de sus usuarios. VisualCarf no lee las credenciales de Claude.

Codex se quitó el 2026-12-30: OpenAI [admite el plan de ChatGPT](https://developers.openai.com/siwc) en proyectos de código
abierto y personales, y con la licencia PolyForm Shield VisualCarf ya no lo es. Los modelos de OpenAI se usan con clave de API.

El proceso MCP y el IDE se comunican con archivos en `.visualcarf`, junto al proyecto, que se borran al cerrar el panel.
Las claves de API van al almacén de contraseñas del sistema; si no hay, duran lo que la sesión.

**Se actualiza solo, con permiso.** Al abrirse y cada seis horas, el IDE instalado lee `latest.json` de la última versión en
GitHub, descarga el paquete y avisa. Instalar lo decide la persona: en Linux con `apt-get` y la contraseña del equipo; en
Windows con el instalador, sin permisos de administrador. Sin internet funciona igual. Cada paquete va firmado (minisign)
junto con su número de versión, de modo que ni un archivo alterado ni una versión antigua disfrazada se instalan. La
clave privada solo está en el equipo del autor, y de ahí no sale. Por eso una versión se publica en dos pasos: GitHub Actions prueba y
compila los paquetes de Linux y Windows, abre el instalador en un Windows real y los deja en una versión preliminar
(`.github/workflows/compilar.yml`), que las copias instaladas no ven. Después, `publicar.sh --terminar` los descarga, los firma y sube
`latest.json`; con él, `publicar.yml` la da por publicada. La firma es distinta del certificado de Windows, que no hay.

**Dos licencias.** PolyForm Shield 1.0.0 para el IDE (uso gratuito, sin venderlo ni hacerle
competencia) y Apache 2.0 para lo que acaba dentro de las aplicaciones creadas. El autor, dueño
del código, puede ofrecer además una versión de suscripción; para incluir en ella aportes ajenos necesita el permiso de
quien los hizo.

**Android.** El motor es Tauri 2, que admite Android con el mismo código. Falta otra forma de entregar el proyecto (como
recurso dentro del APK, no al final del ejecutable), firmar el APK y adaptar los formularios a pantallas estrechas.

### Lógica visual
- `web/src/nucleo/acciones.ts` recorre, edita y ejecuta las acciones sin depender de la interfaz; `FormularioVivo.svelte` le da un
  `Entorno` para leer, escribir y preguntar. No se genera ni se evalúa código: el proyecto solo lleva datos.
- Una acción nueva se añade en `modelo.ts`, `acciones.ts` (y en `RAMAS` si contiene otras), `logica.ts`,
  `ListaAcciones.svelte` y los tres sitios de la IA. `plan.test.ts` avisa si el editor y el esquema no coinciden.
- `Fallo` es un error que se puede atender con «Intentar»; `Corte` interrumpe sin ser un error (cancelar, salir de un bucle).
- «Por cada registro» filtra en la base de datos (`Filtro.condiciones`) y lee todos los registros antes de empezar.
- La IA escribe las acciones en una lista plana con «sino» y «fin»: los esquemas con recursión no se admiten en todas las API.
- Al salir de un control se espera a que termine la pulsación: si no, un mensaje se comería el clic en otro botón.
- Notificaciones del sistema sin dependencias pesadas: D-Bus con GLib en Linux y WinRT en Windows, donde la aplicación se
  registra en `HKCU\Software\Classes\AppUserModelId`.

### Código
Todo está en `web/src/nucleo/codigo`. El código no se compila ni pasa por `eval`: el IDE lo traduce a una lista de órdenes y el motor las ejecuta.
- **Recorrido**: `lexico.ts` (piezas) → `sintaxis.ts` (árbol y errores) → `traducir.ts` (órdenes simples, `Programa`) → `maquina.ts` (pila).
  Las dos primeras partes solo van en el IDE: la aplicación lleva el programa ya traducido y no lo escrito.
- El proyecto guarda lo escrito: `codigo` en cada formulario y `modulos`. `conPrograma` lo cambia por `programa` al generar. Al ejecutar
  desde el IDE va en un archivo temporal (`--programa`), con los nombres de las variables locales para depurar.
- Lo que el código toca se declara en tablas de miembros: `pantalla.ts` (controles y formulario), `base.ts` (`DB`, tablas y registros) y
  `ventana.ts` (`Application`, informes, mensajes). De ahí salen también las sugerencias del editor y la comprobación de nombres.
- Cada evento hace primero sus bloques y después su rutina. `eventos.ts` decide el nombre: `btnGuardar_Click`.
- **Transacciones**: una dentro de otra cuenta como la misma. Si la de dentro se deshace, la de fuera no se puede guardar.
- **Bloques a código** (`ide/aCodigo.ts`): el resultado debe hacer lo mismo. `aCodigo.test.ts` pasa todas las acciones y compara unas cincuenta fórmulas
  calculadas de las dos maneras. Una acción nueva no compila hasta que se añade ahí.
- **Fechas**: son textos entre comillas, `"31/12/2026"` o `"2026-12-31"`; no hay literal propio. Se reconocen donde hace falta una fecha:
  al guardar en un `Date`, comparar, sumar o pasar a una función. Las lee `leerFechaIso` (`nucleo/valores.ts`) y, en Rust, `sql::leer_fecha`. Las dos
  deben admitir lo mismo.
- **`Static`**: es una variable oculta de la unidad, `rutina.nombre`, y una marca `rutina.nombre?` si tiene valor inicial. El punto impide que
  coincida con otra.
- Antes de cerrar una ventana se espera a `compartir()`: si no, lo último que cambió en un módulo no llega a las demás.
- **Depurador**: la máquina avisa antes de cada línea solo si se está depurando. La interfaz de la aplicación guarda las paradas, para no
  preguntar al motor en cada línea. Lo que se consulta lo traduce el IDE y la máquina lo calcula con una copia de las variables.
- **Editor** (`EditorCodigo.svelte`): un `textarea` transparente sobre el texto con colores. Así el cursor, la selección y Deshacer son
  los del sistema; para no perderlos, el editor escribe con `execCommand('insertText')`.
- Al cambiar un nombre, `renombrar.ts` lo cambia en el código. Un campo, solo donde se sabe de qué tabla es; el resto lo señala la lista de errores.

### Datos y lógica avanzada
- `formula.ts` analiza y calcula las fórmulas; no usa `eval`.
- **Transacciones.** El puente abre una y devuelve su número (`lote`); las órdenes que lo llevan van por esa conexión. Si la
  interfaz se cierra a medias, se deshace. `Lote.alDeshacer` devuelve también la pantalla a como estaba.
- **Líneas de detalle** (`detalle.svelte.ts`): las filas viven en memoria hasta guardar y van en la transacción de su registro.
  Lo que se escribe mientras se guarda, o mientras llega una lectura, no se pisa.
- **Herencia** (`herencia.ts`). El proyecto guarda solo lo propio de cada formulario y `base`; `completar` lo une al abrirlo y
  en el diseñador. Lo heredado va primero y las acciones de cada evento se suman. En el motor se une después de `numerar`.
- **Depurador.** El IDE abre el motor con `--depurar` y hablan por la entrada y la salida estándar: líneas `@vcarf {json}`.
  `numerar` da a cada acción el mismo número en los dos lados. Una aplicación generada no se depura con su propio proyecto.
- **Usuarios.** Contraseñas con Argon2id, en una tabla propia de la base. Sin sesión, el motor no
  responde a ninguna orden de datos, ni abre ventanas o informes que el rol no pueda ver. Crear, cambiar y eliminar los limita
  la interfaz. No sustituye a los permisos del servidor.
- **Copias.** Un formato propio, igual para las tres bases, con las tablas en orden de sus relaciones. Se restaura en una transacción.
- **Instaladores** (`crates/proyecto/src/instaladores.rs`). El `.deb` se escribe en Rust (ar, tar y gzip), sin `dpkg`. El AppImage es el arranque
  oficial (`crates/proyecto/appimage`, en el repositorio y con su huella comprobada) seguido de un squashfs escrito con `backhand`. El de Windows
  es un programa propio (`crates/instalador`), un asistente `PropertySheet` con el paquete al final. Los tres salen
  desde cualquiera de los dos sistemas, sin instalar nada.
- El AppImage usa el WebKitGTK del equipo: llevarlo dentro lo haría muchas veces mayor.

### Administrador de datos
- **Consultas guardadas** (`consultas.rs`, `consultas.ts`). El proyecto guarda la definición y la base, una vista más una tabla
  propia, `vcarf_consultas`, con la definición y su versión. Así una consulta se lee como una tabla en todo lo demás. El motor
  crea al abrir las que falten y no pisa una más nueva: dos versiones de la aplicación pueden compartir servidor.
- Al cambiar un campo que usa una consulta, su vista se quita, se hace el cambio y se vuelve a crear. Si dejara de funcionar, se avisa antes.
- **Estructura en SQLite** (`definicion.rs`): `ALTER TABLE` no cambia tipos ni relaciones, así que se crea otra tabla, se
  copian los datos y se cambia el nombre, en una transacción. Se parte del `CREATE TABLE` guardado, para no perder lo que no conocemos.
- **Deshacer.** Los cambios de la base no se deshacen. `ide.reescribir` los aplica también al historial: al deshacer no vuelve un
  nombre que ya no existe.
- **Importar.** El IDE lee el archivo y lo interpreta antes de guardar nada; lo que entra va en una transacción. `calamine`
  lee Excel; para escribirlo se usa lo mismo que en los informes.
- **SQL común** (`datos/src/estandar.rs`): `Lector` lo analiza y `Escritor` lo escribe para cada motor. Lo usan `DB` y el editor, salvo que
  se pida el propio de la base. Lo que no da lo mismo en los tres se rechaza. Las comillas dobles son un texto donde va un valor y un nombre donde
  solo cabe un campo; si se puede entender de las dos formas, da un error.
- **Letras**: las mayúsculas no cuentan y los acentos sí. En SQLite, con la ordenación `VCARF` y con `LIKE`, `UPPER` y `LOWER` propias (`sqlite.rs`); en
  MariaDB, con `utf8mb4_nopad_bin`, porque la suya toma «jose» por «josé». A cambio, esas comparaciones no usan los índices de texto, como ya
  pasaba en PostgreSQL. El orden es el español, menos en PostgreSQL, que usa el de la base.
- **SQL.** El editor separa las órdenes y las clasifica en lectura, cambio y peligro; las dos últimas piden confirmación. Lo que
  no se reconoce cuenta como cambio. Una exportación para MariaDB empieza activando `ANSI_QUOTES`.
- Nada de esto pesa en las aplicaciones: la lectura de archivos y estas órdenes solo están en el IDE.

### Cálculo exacto
`nucleo/decimal.ts` opera con cifras decimales (`BigInt` y una escala), no en coma flotante. Lo usan las fórmulas, las acciones, el código,
los informes y los controles. **Un importe no se suma nunca con `+` ni se redondea con `toFixed`:** se usan `sumar`, `redondear`, `fijo`…

- Suma, resta, producto y resto son exactos. División, raíz y potencia llevan 50 cifras; al comparar cuentan 40, y así 1 / 3 * 3 es 1.
  COBOL usa 30 o 31 en los pasos intermedios.
- Un número de hasta 15 cifras es un `number` corriente, que se escribe igual que se leyó. Los más largos son un `Decimal`.
- Al pasar a texto se escriben hasta 18 decimales. Un resultado de más de 50 cifras enteras da un error.
- Medida fija: `Decimal(12, 2)` en el código (`encajar`) y `NUMERIC(12,2)` en los campos (`para_guardar`, en `datos/src/sql.rs`).
  Primero se redondea y después se mira si cabe. COBOL, sin `ON SIZE ERROR`, cortaría la parte alta sin decir nada; aquí siempre se avisa.
- SQLite guarda los decimales en binario, con 15 cifras exactas. Un valor que necesite más no se guarda: da un error. Dentro del SQL, los
  cálculos se redondean a 10 decimales, y `ROUND` se corrige para los medios (1,005). PostgreSQL y MariaDB ya son exactos.
- La medida (18,4), la de siempre, no recorta decimales en SQLite: las bases de antes de la 0.0.6 podían tener más.
- `herramientas/contraste_decimal.py` compara miles de operaciones con el módulo `decimal` de Python.

### Informes
- `reporte.ts` hace dos pasos sin depender de la interfaz: `desplegar` agrupa y calcula; `paginar` coloca los trazos de cada
  página. La vista previa, la impresión, el PDF, Word y el texto salen de ahí, así que coinciden. Excel y CSV salen de lo
  desplegado, para llevar valores y no textos.
- Las medidas son de 1/96 de pulgada. Los textos se miden en la interfaz con la misma letra que se incrusta en el PDF.
- `datosInforme.ts` lee hasta 200.000 registros, ya filtrados por la base de datos. Más allá, pide usar un filtro.
- PDF propio (`pdf-writer`, `subsetter`) en lugar del que imprime el sistema: sale igual en Linux y Windows, no abre ningún
  cuadro y solo lleva las letras usadas. Excel y Word son XML propio: las bibliotecas pesaban más que todo lo demás.
- Al imprimir en Linux se indica la hoja a GTK, porque WebKitGTK no hace caso del `@page` de la página; WebView2 sí.
- Las compilaciones de prueba guardan e imprimen sin preguntar en la carpeta `VCARF_GUARDAR_EN`; las definitivas la ignoran.

## Formato `.vcarf`
JSON con `formato: 1`. Los tipos están en `web/src/nucleo/modelo.ts`. `esquema` es una copia de las tablas usadas, que el
motor crea la primera vez si la base es SQLite. `codigo` y `modulos` son lo escrito en código. `consultas` y `diagrama` son las consultas guardadas y el sitio de cada tabla.

## Componentes de terceros
| Componente | Licencia |
|---|---|
| Tauri y sus extensiones, sqlx, tokio | MIT o Apache 2.0 |
| Svelte, Vite | MIT |
| Apache ECharts | Apache 2.0 |
| pdf-writer, subsetter, ttf-parser, miniz_oxide, png | MIT o Apache 2.0 |
| anthropic (solo en el IDE) | Apache 2.0 |
| editpe, image (solo en el IDE) | BSD 2-Clause; MIT o Apache 2.0 |
| reqwest, keyring, tempfile (solo en el IDE) | MIT o Apache 2.0 |
| calamine, csv, encoding_rs (solo en el IDE) | MIT; MIT o Unlicense; MIT o Apache 2.0, y BSD 3-Clause |
| IBM Plex Sans | SIL OFL 1.1 |
| backhand (solo en el IDE) | MIT o Apache 2.0 |
| Arranque de AppImage (type2-runtime) | MIT |
| WebView2Loader.dll | Microsoft, redistribuible con el SDK de WebView2 |

La lista completa, con sus textos, la crea `herramientas/terceros.py`. El IDE la incluye y copia la del motor junto a cada
aplicación generada, porque las licencias exigen repartirla.
