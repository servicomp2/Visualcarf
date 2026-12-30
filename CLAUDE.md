# VisualCarf

IDE visual estilo VB6 (Tauri 2 + Svelte 5 + Rust) que genera aplicaciones de escritorio con base de datos sin programar.

## Reglas
- Código, interfaz y documentos en español. La interfaz no enseña código al usuario.
- Nada de Oracle. MariaDB en lugar de MySQL.
- Que ninguna función esencial dependa de un servicio externo, una cuenta o una activación.
- Al cambiar algo, actualiza `docs/` y `ESTADO.md`.

## Comandos
- `herramientas/pruebas.sh`: pruebas de Rust (SQLite y un PostgreSQL temporal), tipos y vitest. También con un MariaDB temporal.
- `herramientas/motores.sh [linux|windows]`: compila los motores. **Hace falta tras tocar `motor`, `crates` o
  `web/src/{nucleo,motor}`**; si no, Ejecutar y Generar usan los antiguos.
- `xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e.py [capturas]`: maneja el IDE real y la aplicación generada.
  Antes: `(cd web && npx vite build --mode ide) && cargo build -p visualcarf` y los motores al día. Necesita WebKitWebDriver
  (`VCARF_WEBDRIVER` si no está en el PATH) y, para los servidores, `VCARF_PRUEBA_PG` y
  `VCARF_PRUEBA_MARIADB` (`herramientas/servidores.sh` los crea). `VCARF_PARTE=ide|servidores` permite hacerlo a la vez.
- `xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e_controles.py [capturas]`: controles, menús y ventanas en el motor.

- `xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_logica.py [capturas]`: condiciones, bucles, validación, errores y
  mensajes. `VCARF_PARTE=app|editor` permite hacer las dos partes a la vez.
- `xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_ia.py [capturas]`: asistente en el IDE real, con una API
  simulada y MCP.
- `xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_informes.py [capturas]`: informes, sus cinco formatos y la impresión.
  Usa el motor y el IDE sin `--release` (`cargo build -p vcarf-motor -p visualcarf`): solo ellos guardan sin preguntar.
- `herramientas/instaladores.sh linux|windows`: después de `motores.sh`.
- `xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e_actualizar.py [capturas]`: actualización completa, de 0.0.1 a 0.0.2.
- `herramientas/publicar.sh parche|menor|mayor`: publica en GitHub (`servicomp2/Visualcarf`) y llega a todos los instalados.
  Solo cuando el usuario lo pida. Con `--sin-subir` solo prepara los archivos; después, `--preparada` envía esos
  mismos sin compilar de nuevo.

## Versiones
- El número está únicamente en `Cargo.toml` y lo cambia `publicar.sh`.
- Cada cambio que note quien usa el programa se anota en `CAMBIOS.md`, bajo «Sin publicar»: es el texto del aviso.
- `claves/actualizaciones.key` firma las actualizaciones. No está en Git, no se enseña y no se vuelve a crear: con otra
  clave, las copias instaladas rechazan las versiones nuevas.

## A tener en cuenta
- `cargo build -p visualcarf` necesita `salida/motores` y `salida/terceros` (`motores.sh` y `terceros.py`).
- `docs/arquitectura.md` explica las decisiones.
- Las órdenes de Tauri de una biblioteca van en un módulo, no en la raíz: si no, da error de nombres duplicados.
- `build.rs` del motor y del IDE se turnan al escribir `gen/`. Sin eso, compilar Linux y Windows a la vez falla de vez en cuando.
- Una acción nueva: los pasos están en `docs/arquitectura.md`, «Lógica visual».
- Las operaciones de la IA están en tres sitios que deben coincidir: `ide/src/ia/plan.schema.json`,
  `ide/src/ia/instrucciones.txt` y `web/src/ide/plan.ts`.
- Codex se quitó del asistente por decisión del autor: OpenAI limita el plan de ChatGPT en programas que no son de código
  abierto. No lo vuelvas a añadir.
- No llames a Claude Code desde el IDE: Anthropic no permite que otro programa use la suscripción. Ver la arquitectura.
- Un tipo de control nuevo se añade en `modelo.ts` (tipo, `CATALOGO`, `PIEZAS`), `ControlVista.svelte`, `filas.ts`,
  `iconos.ts` y el esquema de la IA. `plan.test.ts` avisa si el esquema no coincide.
- Las pruebas con `actions` van al final: después, WebKitWebDriver no envía bien eñes ni mayúsculas.
- No uses arrastrar y soltar de HTML5: el IDE usa eventos de puntero.
- En PostgreSQL, ordena por `"tabla"."columna"`: la columna sola se toma del `CAST` a texto.
