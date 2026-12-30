# VisualCarf

IDE visual para crear aplicaciones de escritorio con base de datos sin programar, con la forma de trabajar de
Visual Basic 6: arrastras controles a un formulario, ajustas sus propiedades y pulsas Ejecutar.

- El IDE funciona en Linux. Hay versión para Windows, todavía sin probar en un equipo con Windows.
- Genera aplicaciones para Linux y Windows, sin instalar compiladores.
- Bases de datos: SQLite, PostgreSQL y MariaDB.
- Más de 30 controles: cajas con formato, menús, pestañas, temporizador, calendario, gráficos...
- Gráficos con Apache ECharts.
- Asistente de IA opcional: Codex o Claude Code con tu suscripción, o una clave de API.

## Instalar
Descarga el paquete de tu sistema desde la [última versión](https://github.com/servicomp2/Visualcarf/releases/latest):

- **Ubuntu, Debian y derivados**: el `.deb`. `sudo apt install ./VisualCarf_*_amd64.deb`
- **Windows**: el `-setup.exe`. No está firmado con un certificado de Microsoft, así que Windows puede avisar al abrirlo.

Después se actualiza solo.

## Documentación
- [Manual de uso](docs/manual.md)
- [Arquitectura y decisiones](docs/arquitectura.md)
- [Cambios de cada versión](CAMBIOS.md)
- [Estado del proyecto](ESTADO.md)
- [Marca](marca/MARCA.md)

## Desarrollo
Requisitos en Ubuntu: Rust con el destino `x86_64-pc-windows-gnu`, Node 24, `libwebkit2gtk-4.1-dev`,
`gcc-mingw-w64-x86-64` y `cargo install tauri-cli`.

```sh
(cd web && npm install)
herramientas/terceros.py                 # licencias de terceros, en salida/terceros
herramientas/motores.sh                  # motores de Linux y Windows, en salida/motores
(cd web && npx vite build --mode ide)    # interfaz del IDE
cargo run -p visualcarf                  # abre el IDE
herramientas/pruebas.sh                  # pruebas automáticas
herramientas/instaladores.sh linux       # .deb; con «windows», el instalador .exe
herramientas/publicar.sh parche          # publica la versión siguiente (solo el autor)
```

## Autor y licencia
Cesar Augusto Rojas Fuenmayor. El IDE es código abierto con licencia AGPL-3.0; lo que va dentro de las aplicaciones que
creas, con Apache 2.0, así que puedes venderlas. Detalle en [LICENCIAS.md](LICENCIAS.md).
