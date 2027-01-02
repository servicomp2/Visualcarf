# Configuración y solución de problemas

Deja VisualCarf a tu gusto y, cuando algo no salga como esperabas, empieza por aquí.

::: objetivos
- Adaptar el entorno a tu manera de trabajar
- Resolver los tropiezos más habituales
- Pedir ayuda de forma que te puedan ayudar
:::

## La configuración

**Herramientas > {{Configuración}}** tiene dos partes: lo que es de VisualCarf y lo que es del proyecto abierto.

| De VisualCarf | Qué hay |
|---|---|
| **Entorno** | El tema claro u oscuro, el color de realce, el {{guardado automático}}, los paneles a la vista y las opciones avanzadas |
| **Diseñador** | La cuadrícula y las guías |
| **Actualizaciones** | Buscarlas al abrir o no |

| De este proyecto | Qué hay |
|---|---|
| **Aplicación** | Nombre, versión, icono, formulario de inicio, navegación, tema y color |
| **Variables** | Las que comparte toda la aplicación |
| **Usuarios y permisos** | Los roles y lo que pueden hacer |
| **Base de datos** | El motor y la conexión |

Las opciones avanzadas, **Escribir código** y **Editor de órdenes SQL**, están apagadas para que la pantalla sea sencilla. Enciéndelas cuando las necesites.

::: consejo
Activa **Guardar solo**. Un corte de luz deja de ser una tragedia.
:::

## Problemas al diseñar

| Pasa esto | Mira esto |
|---|---|
| Un botón no hace nada | Si tiene acciones en **Al pulsar**; si su propiedad **Activo** está desmarcada; la **Lista de errores** |
| Lo que escribo no se guarda | Si el control tiene **Campo**, y el formulario, **Tabla que edita** |
| No me deja guardar | Un control con el borde rojo, quizá en otra pestaña; pon el cursor en él para leer el motivo |
| La tabla de datos sale vacía | Su filtro. Quítalo un momento y prueba |
| El formulario se ve cortado al agrandar la ventana | Las **anclas** de los controles ({cap:aspecto}) |
| No encuentro el panel de propiedades | [[F4]], o el menú **Ver** |
| No aparece **Código** en el menú **Ver** | Actívalo en **Configuración > Entorno** |
| He cambiado algo sin querer | [[Ctrl+Z]], tantas veces como haga falta |

## Problemas con los datos

| Pasa esto | Mira esto |
|---|---|
| No puedo borrar un cliente | Tiene facturas: la relación lo protege ({cap:tablas}) |
| No me deja cambiar el tipo de un campo | Hay valores que no caben en el tipo nuevo. El aviso dice cuántos y enseña uno |
| Un importe muy grande no se guarda en SQLite | Admite 15 cifras exactas. Usa PostgreSQL o MariaDB |
| No conecta con el servidor | La dirección, el puerto, que el servidor esté encendido y el cortafuegos |
| He borrado registros | No se deshace: restaura la última copia ({cap:administrar}) |
| Una consulta da de más o se repite | Falta la relación entre dos de sus tablas ({cap:consultas}) |

## Problemas en otros equipos

| Pasa esto | Mira esto |
|---|---|
| Windows advierte al instalar | No hay certificado de firma ({cap:generar}) |
| En Windows 10 no se abre | Falta WebView2: se descarga de Microsoft |
| El AppImage no se abre | El permiso de ejecución y el componente `libwebkit2gtk-4.1-0` |
| La aplicación instalada no tiene datos | Es lo normal con SQLite: cada equipo empieza vacío |
| Dos equipos no ven los mismos datos | SQLite es de un solo equipo. Para compartir hace falta un servidor |

## Cuando no está en la lista

Un método que funciona siempre:

1. **Repítelo.** Si no sabes provocarlo, no sabrás si lo has arreglado.
2. **Redúcelo.** Quita cosas hasta que deje de fallar. Lo último que quitaste es la pista.
3. **Míralo por dentro.** Una parada y [[F8]] ({cap:mensajes}).
4. **Cambia una sola cosa** y vuelve a probar.

## Pedir ayuda

Si crees que el fallo es de VisualCarf, cuéntalo en la página de **incidencias** de su repositorio: `github.com/servicomp2/Visualcarf/issues`. Un buen aviso lleva:

- La **versión**, que está en **Acerca de VisualCarf**, y tu sistema.
- Los **pasos** para repetirlo, numerados.
- Qué esperabas y qué ocurrió, con el texto exacto del mensaje.
- Una captura de pantalla, sin datos de personas.

::: atencion
Lo que se escribe allí es público. No pongas contraseñas ni adjuntes la base de datos.
:::

## Y ahora, ¿qué?

Has recorrido el camino entero: de una tabla vacía a un instalador. Lo que queda no se aprende en un libro, sino haciendo un programa que **alguien necesite**. Empieza por uno pequeño y termínalo. El segundo te saldrá en la mitad de tiempo.

::: resumen
- **Configuración** separa lo de VisualCarf y lo del proyecto.
- Antes de buscar más lejos, mira la **Lista de errores**.
- Repetir, reducir, mirar por dentro y cambiar una cosa cada vez.
- Un buen aviso lleva la versión, los pasos y el mensaje exacto.
:::

::: preguntas
1. Escribes en una caja, guardas y el dato no está. ¿Qué miras primero?
2. ¿Por qué conviene reducir un problema antes de arreglarlo?
3. ¿Qué no debes poner nunca en un aviso público?
:::

::: ejercicios
1. Cambia el tema de VisualCarf a oscuro y activa el guardado automático.
2. Piensa en un programa que alguien cercano necesite y escribe sus tablas en un papel.
:::

::: soluciones
**Comprueba lo que sabes.** 1. Si el control tiene su **Campo** y el formulario su **Tabla que edita**. 2. Porque lo último que quitas señala la causa. 3. Contraseñas ni datos de personas.

**Ejercicio 1.** **Herramientas > Configuración > Entorno**. **Ejercicio 2.** Repasa las tres preguntas del {cap:bases}: una tabla por cada cosa, un dato en un solo sitio y relaciones con sentido.
:::
