# VisualCarf

IDE visual para crear aplicaciones de escritorio con base de datos sin programar, con la forma de trabajar de
Visual Basic 6: arrastras controles a un formulario, ajustas sus propiedades y pulsas Ejecutar.

- El IDE funciona en Linux y Windows
- Genera aplicaciones para Linux y Windows, sin instalar compiladores.
- Bases de datos: SQLite, PostgreSQL y MariaDB.
- Más de 30 controles: cajas con formato, menús, pestañas, temporizador, calendario, gráficos...
- Gráficos con Apache ECharts.
- Informes por secciones, para imprimir o guardar en PDF, Excel, Word, CSV y texto.
- Asistente de IA opcional: Claude Code con tu suscripción, o una clave de API.

## Instalar
Descarga el paquete de tu sistema desde la [última versión](https://github.com/servicomp2/Visualcarf/releases/latest):

- **Ubuntu, Debian y derivados**: el `.deb`. `sudo apt install ./VisualCarf_*_amd64.deb`
- **Windows**: el `-setup.exe`. No está firmado con un certificado de Microsoft, así que Windows puede avisar al abrirlo.


## Documentación
- [Manual de usuario (PDF)](docs/VisualCarf-Manual-de-usuario.pdf): 30 capítulos con prácticas, ejercicios y referencia completa
- [Referencias del lenguaje VisualCarf (PDF)](docs/VisualCarf-Referencias-del-lenguaje.pdf): todo lo que se puede escribir en el código, con ejemplos y su resultado
- [Manual breve](docs/manual.md)
- [Arquitectura y decisiones](docs/arquitectura.md)
- [Cambios de cada versión](CAMBIOS.md)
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
herramientas/publicar.sh parche          # prepara la versión siguiente; GitHub compila los paquetes (solo el autor)
```

## Autor y licencia
Cesar Augusto Rojas Fuenmayor. VisualCarf es de uso gratuito, también en empresas, con la licencia
[PolyForm Shield 1.0.0](LICENSE): no se puede vender ni usar para hacerle competencia sin permiso del autor. Las aplicaciones
que creas son tuyas y puedes venderlas. Detalle en [LICENCIAS.md](LICENCIAS.md).
