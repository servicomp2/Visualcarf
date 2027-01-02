# Instalar VisualCarf

Cinco minutos y una descarga. Al final de este capítulo tendrás VisualCarf abierto y sabrás mantenerlo al día.

::: objetivos
- Qué necesita tu equipo
- Instalarlo en Linux y en Windows
- Comprobar qué versión tienes
- Actualizarlo y quitarlo
:::

## Qué necesita tu equipo

| | Linux | Windows |
|---|---|---|
| Sistema | Ubuntu, Debian, Linux Mint y derivados, de 64 bits | Windows 10 u 11, de 64 bits |
| Archivo que se descarga | El que termina en `_amd64.deb` | El que termina en `-setup.exe` |
| Componente del sistema | {{WebKitGTK}}, que se instala solo con el paquete | {{WebView2}}, que Windows 11 ya trae |

No hace falta instalar compiladores ni un servidor de datos. Tampoco crear una cuenta: VisualCarf no tiene registro ni activación.

## Instalarlo en Linux

1. Abre `github.com/servicomp2/Visualcarf/releases/latest` en el navegador.
2. Descarga el archivo que termina en `_amd64.deb`.
3. Abre una terminal en la carpeta de descargas y escribe la orden de abajo. Te pedirá tu contraseña.
4. Busca **VisualCarf** en el menú de aplicaciones.

```texto
sudo apt install ./VisualCarf_*_amd64.deb
```

::: consejo
El punto y la barra (`./`) son importantes: dicen que el paquete está en esta carpeta. Sin ellos, el sistema lo busca en internet y no lo encuentra.
:::

## Instalarlo en Windows

1. Abre la misma página y descarga el archivo que termina en `-setup.exe`.
2. Ábrelo y sigue los pasos del asistente.
3. Busca **VisualCarf** en el menú Inicio.

::: atencion Si Windows muestra una advertencia
El instalador no está firmado con un certificado de Microsoft, y Windows puede avisar de que no conoce al autor. Comprueba que lo has descargado del repositorio oficial. Después pulsa **Más información** y **Ejecutar de todas formas**.
:::

## La pantalla de inicio

Al abrir VisualCarf aparece la pantalla de inicio.

@fig inicio | La pantalla de inicio. 1: abrir un proyecto que ya existe. 2: configuración. 3: nombre del proyecto nuevo. 4: dónde se guarda. 5: su base de datos. 6: crearlo. | 92

A la izquierda se abren los proyectos que ya tienes; los últimos se quedan en la lista. A la derecha se crea uno nuevo. En el {cap:primera} lo harás paso a paso.

## Saber qué versión tienes

Pulsa **{{Acerca de VisualCarf}}** en la pantalla de inicio, o usa **Ayuda > Acerca de VisualCarf** con un proyecto abierto. Ahí están la versión, el autor, la licencia y el repositorio.

@fig acerca | La ventana «Acerca de». Este libro corresponde a la versión %VERSION%. | 66

## Mantenerlo al día

VisualCarf busca {{actualizaciones|actualización de VisualCarf}} al abrirse y las descarga en segundo plano. Cuando una está lista aparece un aviso con sus novedades. Pulsa **Actualizar y reiniciar**, o **Más tarde** si estás en mitad de algo. En Linux se pide la contraseña del equipo para instalarla.

Para buscar en el momento, **Ayuda > Buscar actualizaciones**. La búsqueda automática se apaga en **Herramientas > Configuración > Actualizaciones**. Sin conexión a internet VisualCarf funciona igual: solo deja de buscar.

::: saber Cómo se sabe que una actualización es auténtica
Cada versión va firmada. Antes de instalarla, VisualCarf comprueba la firma y rechaza cualquier archivo que no sea del autor.
:::

## Quitarlo

- **Linux**: `sudo apt remove visualcarf`.
- **Windows**: **Configuración > Aplicaciones**, busca VisualCarf y pulsa **Desinstalar**.

Tus proyectos no se borran: están en las carpetas donde los guardaste.

::: resumen
- VisualCarf se descarga de su repositorio: un `.deb` para Linux y un `-setup.exe` para Windows.
- No necesita cuenta, activación ni compiladores.
- Se actualiza solo, con tu permiso.
- Desinstalarlo no borra tus proyectos.
:::

::: preguntas
1. ¿Qué archivo se descarga para Ubuntu?
2. ¿Dónde se ve la versión instalada?
3. ¿Qué pasa con tus proyectos si desinstalas VisualCarf?
:::

::: ejercicios
1. Instala VisualCarf y anota su versión.
2. Abre **Configuración > Entorno** desde la pantalla de inicio, prueba el tema oscuro y quédate con el que te resulte más cómodo.
:::

::: soluciones
**Comprueba lo que sabes.** 1. El que termina en `_amd64.deb`. 2. En **Acerca de VisualCarf**. 3. Nada: siguen en su carpeta.

**Ejercicio 2.** En la pantalla de inicio pulsa **Configuración**, entra en **Entorno** y cambia **Tema de VisualCarf**.
:::
