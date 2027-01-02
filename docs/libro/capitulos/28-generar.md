# Generar y repartir la aplicación

Hasta ahora tu programa vivía dentro de VisualCarf. Hoy se va de casa: un archivo que otra persona instala y usa sin saber cómo se hizo.

::: objetivos
- Dejar el proyecto listo para entregar
- Elegir el formato para cada sistema
- Crear los instaladores de Linux y de Windows
- Saber dónde quedan los datos
- Entregar una versión nueva sin perder nada
:::

## Antes de generar

Unos minutos de repaso ahorran muchas llamadas. En **Proyecto > Propiedades de la aplicación**:

- **Nombre**: el que verá la gente en su menú.
- **Versión**: empieza por `1.0.0`.
- **Icono**: una imagen cuadrada y sencilla, que se reconozca en pequeño.
- **Formulario de inicio**: el primero que se abre.

Mira después la **Lista de errores**. Tiene que estar vacía. Y prueba la aplicación como si no la conocieras: deja campos en blanco, escribe letras donde van números y cierra a mitad de una factura.

## Los formatos

Abre **Proyecto > {{Generar aplicación}}**.

@fig generar | Los formatos para Linux y para Windows. | 66

| Formato | Elígelo si… |
|---|---|
| **{{Instalador .deb|instalador, .deb}}** | Se usará en Ubuntu, Debian o Linux Mint. Se instala con lo que necesita y aparece en el menú |
| **{{AppImage}}** | No sabes qué Linux tienen. Es un solo archivo, que se abre sin instalar |
| **{{Instalador .exe|instalador, .exe}}** | Se usará en Windows. Abre un asistente con sus pasos |
| **{{Programa suelto}}** | Quieres llevarlo en una memoria USB o repartirlo a tu manera |

Todos se crean igual desde Linux y desde Windows: no necesitas tener los dos sistemas. Para el trabajo diario bastan dos, el `.deb` y el instalador `.exe`.

## Los datos del instalador

Abre **{{Datos del instalador}}** y rellénalos una vez. Se guardan con el proyecto.

@fig generar-datos | Quién hace la aplicación, qué es y en qué condiciones se usa. | 66

Si escribes unas **Condiciones de uso**, el asistente de Windows las enseña y pide aceptarlas.

::: practica Los instaladores de «Mi Tienda»
1. Rellena los datos del instalador.
2. Marca **Instalador .deb** e **Instalador .exe**, y quita lo demás.
3. En **Guardar en**, elige una carpeta.
4. Pulsa **Generar**.
5. Cuando termine, pulsa **Abrir la carpeta**.
:::

Junto a los programas aparece `LICENCIAS-DE-TERCEROS.txt`. Entrégalo con ellos: reúne las licencias de los componentes que tu aplicación lleva dentro.

## Instalarla en Linux

Con el **.deb**, desde la carpeta donde está:

```texto
sudo apt install ./nombre-del-archivo.deb
```

El **AppImage** se abre con doble clic. Ten en cuenta dos detalles:

- Necesita el componente WebKitGTK, que no lleva dentro para pesar poco. Si el equipo no lo tiene, en Ubuntu y Debian se instala con `sudo apt install libwebkit2gtk-4.1-0`.
- Si lo creaste desde Windows, hay que permitir que se ejecute: `chmod +x archivo.AppImage`. En el escritorio se hace en las propiedades del archivo.

El **programa suelto** de Linux necesita el mismo componente.

## Instalarla en Windows

El instalador abre una ventana y va paso a paso: bienvenida, condiciones si las hay, **carpeta**, **accesos directos** y final. No pide permiso de administrador. Para quitarla, se busca en **Configuración > Aplicaciones**, como cualquier otra.

::: atencion La advertencia de Windows
Sin un {{certificado de firma}}, Windows puede avisar de que no conoce al autor. Cuéntaselo antes a quien la reciba, para que no se asuste. Los certificados los venden empresas especializadas; si vas a repartir la aplicación a mucha gente, merece la pena.
:::

En Windows 10 puede faltar el componente WebView2. El instalador lo comprueba y avisa; se descarga gratis de Microsoft. En el **programa suelto** deben ir siempre juntos el `.exe` y el archivo `WebView2Loader.dll`.

::: saber Instalar en muchos equipos
Desde una orden, `/S` instala sin preguntar y `/D=C:\carpeta` elige el sitio. `/D` va el último.
:::

## Dónde quedan los datos

Con **SQLite**, cada equipo empieza con la base **vacía**: tus registros de prueba no viajan. Se guarda en la carpeta de quien la usa, no en la del programa:

| Sistema | {{Carpeta de los datos|datos, carpeta de la aplicación}} |
|---|---|
| Linux | `~/.local/share/visualcarf-apps/<identificador>/` |
| Windows | `%APPDATA%\visualcarf-apps\<identificador>\` |

Con **PostgreSQL** o **MariaDB**, la primera vez la aplicación pregunta los datos del servidor.

::: atencion Recordar la contraseña
**Recordar en este equipo** guarda la contraseña del servidor **sin cifrar** en esa carpeta. Márcalo solo en equipos de confianza, y usa una cuenta del servidor limitada a esa base.
:::

## Entregar una versión nueva

Las aplicaciones que creas no se actualizan solas. Cuando tengas mejoras:

1. Sube la **Versión**: de `1.0.0` a `1.0.1` si arreglas algo, a `1.1.0` si añades algo.
2. Genera otra vez y entrega el instalador nuevo.
3. Se instala **encima** de la anterior. Los datos se conservan.

::: consejo
Pide una copia de seguridad antes de cada versión nueva y guarda los instaladores anteriores. Si algo sale mal, podrás volver atrás en cinco minutos.
:::

## La prueba definitiva

Instálala en un equipo que **no sea el tuyo** y que no tenga VisualCarf. Haz una venta completa, imprime, cierra y vuelve a abrir. Solo entonces está lista para entregar.

::: resumen
- Repasa el nombre, la versión, el icono y la lista de errores.
- `.deb` para Linux, instalador `.exe` para Windows; AppImage si no sabes qué Linux es.
- Los dos sistemas se crean desde cualquiera de ellos.
- Los datos están aparte del programa y se conservan al actualizar.
- Prueba en un equipo que no sea el tuyo.
:::

::: preguntas
1. Te piden la aplicación para Fedora, que no usa `.deb`. ¿Qué entregas?
2. ¿Llegan tus clientes de prueba a quien la instala con SQLite?
3. ¿Qué dos archivos deben ir juntos en el programa suelto de Windows?
4. ¿Qué cambias antes de generar una versión nueva?
:::

::: ejercicios
1. Genera «Mi Tienda» para tu sistema, instálala y haz una venta.
2. Cambia el color principal, sube la versión e instala encima. Comprueba que la venta sigue ahí.
:::

::: soluciones
**Comprueba lo que sabes.** 1. El AppImage; el equipo necesita el componente WebKitGTK. 2. No: la base empieza vacía. 3. El `.exe` y `WebView2Loader.dll`. 4. El número de **Versión**.

**Ejercicios 1 y 2.** Si la venta no aparece tras actualizar, comprueba que es el mismo proyecto: los datos van unidos a su identificador.
:::
