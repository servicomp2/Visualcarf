# Manual de uso

## 1. Crear un proyecto
En la pantalla de inicio escribe el nombre, elige la carpeta y la base de datos:
- **SQLite**: los datos van en un archivo. Para un solo equipo, sin instalar nada.
- **PostgreSQL** o **MariaDB** (10.5 o posterior): los datos están en un servidor y varios equipos trabajan a la vez. La
  contraseña no se guarda en el proyecto: se pide cada vez que lo abres.

Para cambiar después la base de datos: **Proyecto > Conexión con la base de datos**.

## 2. Crear las tablas
Pulsa **Tabla nueva** en la barra de herramientas. Cada fila es un campo: nombre, tipo, si es obligatorio y con qué tabla se relaciona.
El campo `id` ya está puesto y se numera solo.

Para relacionar una venta con su cliente, crea primero `clientes` y, en `ventas`, un campo `cliente` que se relacione
con ella. En los formularios aparecerá como una lista con los nombres.

Los cambios en las tablas se aplican al momento en la base de datos y **no se pueden deshacer**. Al cambiar el nombre de un
campo se actualizan los formularios, los informes y las fórmulas que lo usan.

### Registros
Con una tabla abierta, en **Registros** se escriben los datos. Cada fila se guarda al salir de ella.
- Pulsa el título de una columna para ordenar, y su embudo para filtrar.
- Marca varias filas para copiarlas o eliminarlas juntas.
- Para pegar desde Excel, copia las celdas allí, ponte en la primera casilla y pulsa Ctrl+V. Si empiezas en una fila nueva, se
  añaden registros. Si algún dato no vale, no se pega ninguno y se dice cuál es.

### Estructura
En **Estructura** se cambia cada campo: nombre, tipo, si es obligatorio, si no se puede repetir, su valor por defecto y su
relación. **Al borrarlo** decide qué pasa al borrar el registro relacionado: impedirlo, borrar también los que dependen
de él o dejarlos sin relación. Si los datos que ya hay no admiten el cambio, no se hace.

Un número decimal lleva dos casillas: las cifras que admite delante y detrás de la coma. Lo que se guarda se redondea a esos
decimales. Si la parte entera no cabe, se avisa y no se guarda. Con SQLite el total es de 15 cifras; PostgreSQL y MariaDB llegan a 38.

Más abajo están los índices, que aceleran las búsquedas. En **Más** se cambia el nombre de la tabla, se duplica, se vacía y se elimina.

### Diagrama
**Base de datos > Diagrama de tablas** dibuja las tablas y sus relaciones. Arrastra un campo hasta otra tabla para
relacionarlas; si arrastras la clave, se crea el campo que falta. Pulsa una línea para cambiar la relación o quitarla.

### Consultas
Una consulta reúne datos de varias tablas, los filtra y los resume: por ejemplo, lo comprado por cada cliente.
1. Pulsa **Consulta nueva** y añade las tablas. Si están relacionadas, se unen solas.
2. Marca los campos. En **Se calcula** eliges sumar, contar, promediar, el mínimo o el máximo; los demás campos agrupan.
3. Añade filtros y el orden. El resultado se ve debajo.

Después se usa como una tabla más en tablas de datos, gráficos e informes. Solo se lee: los registros se cambian en sus tablas.
Mientras una consulta use un campo, ese campo no se puede eliminar.

### Importar y exportar
**Base de datos > Importar datos** admite CSV, Excel (`.xlsx`, `.xls`, `.ods`) y SQL. Elige a qué campo va cada columna, o deja
que se cree una tabla nueva. Si un registro falla, no se importa ninguno y se dice dónde está el fallo.

**Exportar**, en los registros de una tabla, guarda en CSV, Excel o SQL lo que se esté viendo. **Base de datos > Exportar a SQL**
guarda todas las tablas, con las órdenes del motor que elijas.

### Mantenimiento
En **Base de datos > Administrar la base de datos** están la copia de seguridad, la restauración, la comprobación y el compactado.
En un servidor, compacta cuando no haya nadie trabajando: las tablas quedan bloqueadas mientras dura.

### Órdenes SQL
Para quien conozca SQL. Actívalo en **Configuración > Entorno** y aparecerá en el menú **Base de datos**. Antes de cambiar o borrar
datos pide confirmación. Si ejecutas varias órdenes y una falla, no se guarda ninguna.

Con **El mismo SQL en todas las bases**, que es lo normal, una orden da lo mismo en SQLite, PostgreSQL y MariaDB. Los textos y las fechas van
entre comillas dobles o simples: `SELECT * FROM ventas WHERE fecha >= "01/12/2026"`. Desmárcalo para usar algo propio de tu base, como `CREATE`.

## 3. Generar las pantallas
Con la tabla abierta, pulsa **Generar pantallas**. Se crean un listado con buscador y una ficha para crear, editar y
eliminar. Puedes modificarlas como cualquier otro formulario.

### Una factura con sus líneas
Si otra tabla se relaciona con esta (`lineas` con `facturas`), elígela en **Con las líneas de** antes de generar. La ficha
lleva dentro una tabla que se edita: al elegir el producto trae su precio, calcula el importe y suma el total. Las líneas
se guardan junto con la factura, o no se guarda nada.

## 4. Diseñar formularios
| Zona | Qué hay |
|---|---|
| Izquierda | **Caja de herramientas**, por categorías y con buscador |
| Centro | Formularios y tablas abiertos, en pestañas |
| Derecha | **Explorador del proyecto** y **Propiedades** |
| Bajo el formulario | Lo que no ocupa sitio: menús, barras y temporizadores |

Arrastra un control al formulario, o haz doble clic en él. También puedes arrastrar una tabla entera o uno de sus campos
desde el explorador: se crean ya conectados. Los paneles se ocultan y se enseñan en el menú **Ver**.

| Para | Haz esto |
|---|---|
| Mover sin guías ni cuadrícula | Mantén Alt al arrastrar |
| Elegir varios | Mayús + clic, o dibuja un recuadro |
| Mover o cambiar tamaño con el teclado | Flechas, o Mayús + flechas |
| Copiar, cortar, pegar, duplicar | Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D |
| Alinear, igualar, repartir, traer al frente | Menú **Formato** o sus botones |
| Deshacer y rehacer | Ctrl+Z y Ctrl+Y |
| Guardar, ejecutar y detener | Ctrl+S, F5 y Mayús+F5 |

Con **Hereda de**, en las propiedades del formulario, lleva los controles y las acciones de otro: útil para repetir un
encabezado o unos botones. Lo heredado se ve atenuado y se cambia en su formulario, con doble clic. Los cambios llegan a todos.

Al mover o estirar un control aparecen **guías** que lo alinean con los demás, con los bordes y con separaciones iguales. Se
desactivan en **Ver > Guías de alineación**.

Para repetir un grupo de controles, elígelos y usa **Formato > Guardar como control propio**. Queda en la caja de
herramientas, en **Mis controles**, con sus propiedades y acciones. Cada copia es independiente de las demás.

### Controles
- **Cajas de texto**: libre, solo texto, solo números, contraseña, con máscara, correo, teléfono y texto largo. En una
  máscara, `0` es una cifra, `L` una letra y `A` cualquiera de las dos: `L-00.000.000`.
- **Contenedores**: panel, grupo y pestañas. Lo que sueltas encima queda dentro y se mueve con ellos.
  El **divisor** reparte el sitio en dos partes, con una barra que se arrastra.
- **Datos**: tabla, gráfico y navegador de registros (primero, anterior, siguiente, último, nuevo, guardar, eliminar).
- **Árbol** y **vista de lista**: muestran los registros en ramas, o con icono o foto. En el árbol, **Depende de** es el
  campo que indica de qué otro registro cuelga cada uno.
- **Listas**: desplegable, con búsqueda (también se escribe en ella) y de casillas, para marcar varias opciones.
- **Texto con formato**: negrita, listas, alineación y color. **Selector de archivo**: guarda la ruta del archivo elegido.
- **Página web**: enseña una dirección. Algunos sitios no se dejan mostrar dentro de otro programa.
- **Menús y barras**: menú, menú contextual, barra de herramientas y barra de estado. Doble clic para editar sus
  elementos, iconos, atajos y acciones. El menú contextual se asigna en la propiedad del mismo nombre de cada control.
- **Temporizador (Timer)**: en **Intervalo (ms)** pones cada cuánto se repite (1000 es un segundo, 10 el mínimo) y en el
  evento **En cada tick**, lo que hace. Se para y se pone en marcha con las acciones Desactivar y Activar.

### Tablas que se editan
En una **Tabla**, marca **Editable** para escribir en ella. En **Orden, medida y fórmulas…** eliges las columnas, lo que
llevan al añadir una fila, de dónde se trae un dato y su fórmula. Con **Solo los de este registro**, sus filas son las líneas del
registro del formulario.

Una caja **Contraseña** oculta lo que se escribe, pero lo guarda tal cual en la tabla.

### Aspecto y anclas
Cada control tiene colores, fuente, borde, esquinas, sombra, opacidad y cursor. Lo que dejas vacío sigue el tema de la
aplicación. Las **Anclas** son los bordes a los que queda sujeto: con dos opuestos, el control se estira con la ventana.

### La ventana
Pulsa en el fondo del formulario para ver sus propiedades: título, icono, tipo de borde (redimensionable, fijo o sin
borde), botones, estado inicial, medidas mínimas y si se abre en su propia ventana o dentro de la que lo abre. La
aplicación usa la medida del diseño; los menús, las barras y la lista lateral se suman aparte.

El nombre, la versión, el icono y el tema de la aplicación están en **Proyecto > Propiedades de la aplicación**. Ahí eliges también
si pone un **icono junto al reloj** y si sigue ahí al cerrar la ventana. En Linux necesita `libayatana-appindicator3-1`, y en
algunos escritorios, como GNOME, una extensión; sin la biblioteca, la aplicación se cierra de la forma normal.

## 5. Decidir qué hace cada cosa
Haz doble clic en un control, o pulsa el rayo de **Propiedades**, para ver sus eventos y añadir acciones. Se hacen en
orden y, si algo falla o se cancela, lo siguiente no se hace: con Guardar y Cerrar, la ficha sigue abierta si falta un dato.
**Editar en una ventana** da más sitio. Las flechas mueven una acción, también para meterla en un bloque o sacarla.

### Cuándo
| Dónde | Eventos |
|---|---|
| Botones, enlaces, imágenes | Al pulsar, al hacer doble clic, al entrar, al salir |
| Controles con datos | Al cambiar, al entrar, al salir, **si queda vacío**, **si no es válido**, **si es válido** |
| Cualquiera | Al entrar, al salir y al mover el ratón; al soltar otro control encima |
| Los que reciben el teclado | Al pulsar una tecla; `{tecla}` es cuál |
| Tabla, árbol y vista de lista | Al elegir una fila |
| Temporizador (Timer) | En cada tick |
| Formulario | Al abrirse, antes de guardar, después de guardar, al cerrarse, **si ocurre un error** |

### Comprobar los datos
En **Propiedades > Validación** eliges si el dato es obligatorio, los mensajes y las **reglas**: por ejemplo, «es mayor
que 0». El valor de una regla puede ser otro control: `{fecInicio}`. Se comprueba al salir del control y al guardar; el
control que falla se marca y explica el motivo.

### Condiciones y bucles
- **Si… si no…**: compara un control, una variable, un registro o el estado («el registro es nuevo»). Con varias
  condiciones, eliges si deben cumplirse todas o basta una.
- **Repetir varias veces**, **Repetir mientras** y **Por cada registro de** una tabla, con filtro si hace falta.
  «Salir del bucle» y «Pasar a la siguiente vuelta» funcionan dentro. Un bucle que pasa de 100.000 vueltas se detiene.
- **Terminar aquí** deja de hacer lo que falte. En «Antes de guardar» impide que se guarde, y en «Al cerrarse», que se cierre.

### Otras tablas
- **Crear un registro**, **Cambiar registros** y **Borrar registros** actúan sobre cualquier tabla, no solo la del
  formulario. Sin condiciones, los dos últimos afectan a todos. `{afectados}` dice a cuántos.
- **Buscar un registro** hace una cosa si lo encuentra y otra si no; dentro se citan sus campos: `{productos.precio}`.
- **Calcular de una tabla**: cantidad, suma, promedio, mínimo o máximo.
- **Todo o nada**: si algo de dentro falla, se deshace todo. Úsalo para descontar existencias al vender.

### Variables y cálculos
Una variable guarda un dato mientras el formulario está abierto. Se crea al elegir **Variable nueva…** donde se pide un
control. **Calcular** suma, resta, multiplica, divide o saca un porcentaje.

Las de **Proyecto > Variables de la aplicación** las comparten todas las ventanas: `{$iva}`.

**Fórmulas.** Donde se pide un valor, el botón *fx* abre el editor: `={cantidad} * {precio}`. Hay funciones de números,
textos, fechas y condiciones, con `;` entre sus datos: `=SI({total} > 100; {total} * 0,9; {total})`. `SUMA({tblLineas.importe})`
suma una columna de una tabla que se edita. Un control con fórmula en **Calculado** se actualiza solo.

**Precisión.** Los cálculos son decimales y exactos: no aparecen diferencias de céntimos. Una división que no termina, como 1 / 3, se
calcula con 50 cifras. Con importes, redondea donde toque: `=REDONDEAR({total} * 0,16; 2)`. El tercer dato elige cómo:
- `"normal"`: la mitad sube, 2,5 es 3. Es lo que se usa si no se dice nada.
- `"par"`: la mitad va al par más cercano, 2,5 es 2 y 3,5 es 4. Se usa en la banca.
- `"cortar"`: quita lo que sobra. `"alejar"`: cualquier resto sube la cifra.
- `"arriba"` y `"abajo"`: hacia el número mayor o el menor.
- `"exacto"`: no redondea; avisa si sobran decimales.

En los textos, el botón **+** inserta un dato: un control `{txtNombre}`, una variable `{total}`, `{fecha}`, `{hora}` o, dentro
de «Por cada registro», un campo `{ventas.total}`. Al cambiar el nombre de un control, sus citas se cambian solas. Un reloj
es un temporizador de 1000 ms que pone `{hora}` en una etiqueta.

### Procedimientos
Un procedimiento es una lista de acciones con nombre que se usa desde varios sitios. Créalo en el explorador, di qué datos
recibe y úsalo con **Usar un procedimiento**. Con **Devolver un valor**, quien lo usa recibe el resultado.

**Abrir un formulario** también puede llevar datos: rellena los controles del formulario que se abre.

### Mensajes y peticiones
- **Mostrar un mensaje**: ventana de información, correcto, advertencia o error. Espera a que se acepte.
- **Preguntar sí o no**: con acciones distintas para cada respuesta.
- **Pedir un dato**: texto, número, fecha, contraseña o una lista. Se guarda en un control o en una variable. Si se
  cancela, lo siguiente no se hace.
- **Mostrar un aviso breve**: aparece en una esquina y se quita solo.
- **Notificación del sistema**: sale fuera de la aplicación. Si el escritorio no las admite, se muestra dentro.

### Errores
**Intentar… si falla…** decide qué hacer si algo no se puede completar; `{error}` es el motivo. Lo que nadie atienda llega a
**Si ocurre un error**, del formulario; si está vacío, aparece un aviso.

**Ver > Lista de errores** revisa el proyecto; pulsa un error para ir al control.

### Depurar
Pulsa el punto que hay junto a una acción y ejecuta con **F5**. La aplicación se detiene antes de hacerla y el panel
**Depuración** enseña los datos de ese momento. Puedes consultar uno o probar una fórmula, avanzar **paso a paso** (F8), pasar un
procedimiento de una vez (Mayús+F8) o continuar (F5). Ahí salen también los errores. **Ctrl+F5** ejecuta sin detenerse.

### Escribir código (opcional)
Los bloques bastan para casi todo. Si necesitas más, activa **Configuración > Entorno > Escribir código**. El lenguaje es como el de
Visual Basic 6, más sencillo. Un proyecto que ya lleva código lo enseña sin activarlo.

**Dónde se escribe**
- **En un evento**: elige el control y pulsa **F7**, o **Escribir código** bajo sus acciones. Si el evento tiene también bloques, se
  hacen primero los bloques. Mayús+F7 vuelve al formulario.
- **En un módulo**: funciones que se usan desde cualquier sitio, como `Calculos.ConIva(100)`. Se crea en el explorador.
- **En una clase**: un molde para crear objetos, cada uno con sus datos: `Dim f As New Factura`.

Usa un módulo para funciones sueltas, que es lo normal, y una clase si necesitas varias cosas iguales a la vez.

**De los bloques al código y al revés**
- **Pasar a código**, bajo las acciones de un evento o en un procedimiento, las escribe como código. No hay camino de vuelta, salvo Deshacer.
- La acción **Usar una función escrita en código** llama desde los bloques a una función pública de un módulo.

**El editor** sugiere mientras escribes (Ctrl+Espacio las pide), sangra, cierra `End Sub` y marca los errores en su línea. Las
variables se declaran siempre con `Dim`, o con `Static` si tienen que conservar su valor entre llamadas. Al cambiar el nombre de un control, un formulario, una tabla o un campo, cambia también en el código; dentro
del SQL no, pero queda señalado como error.

```vb
Private Sub btnCobrar_Click()
    Dim total As Decimal(12, 2), linea
    For Each linea In DB.lineas.Where("factura = ?", txtNumero.Value)
        If linea.cantidad = 0 Then Continue For
        total = total + linea.cantidad * linea.precio
    Next
    If Not Ask("¿Cobrar " & Format(total, "#,##0.00") & "?") Then Exit Sub
    lblTotal.Caption = total
End Sub
```

| Para | Se escribe |
|---|---|
| Decidir | `If… ElseIf… Else… End If`, `Select Case` |
| Repetir | `For… Next`, `For Each… In`, `Do While… Loop`, `Exit For`, `Continue For` |
| Atender un fallo | `Try… Catch… End Try` con `Err.Description`, o `On Error GoTo` como en VB6 |
| Avisar y preguntar | `MsgBox`, `Ask`, `InputBox`, `Notify` |
| Un control | `txtNombre.Text`, `.Value`, `.Enabled`, `.Visible`, `.SetFocus`, `.ErrorText`, `.Valid` |
| Una lista o una tabla | `lst.AddItem`, `tbl.Row.campo`, `tbl.Field("campo")`, `Sum(tbl.Column("total"))` |
| El formulario | `Me.Save`, `Me.AddNew`, `Me.Delete`, `Me.Close`, `Me.campo`, `Me.IsNew` |
| Otro formulario | `frmCliente.Show 5`; antes puedes darle datos: `frmCliente.txtNombre.Text = "Ana"` |
| Informes | `Reports.rptVentas.Where("total", ">", 100).Show`, `.Print`, `.Export "pdf"` |
| Variables de los bloques | `Vars.cuenta` las del formulario y `Globals.iva` las de la aplicación |

**Base de datos.** Cada tabla se usa por su nombre, sin abrir ni cerrar nada. Lo que va en `?` nunca se confunde con una orden:

```vb
Dim c As New clientes
c.nombre = txtNombre.Text
c.Save

Set c = DB.clientes.Find(5)
If c Is Nothing Then MsgBox "No existe"

MsgBox DB.ventas.Where("fecha >= ?", Date - 30).Sum("total")

DB.BeginTrans
Try
    DB.Execute "UPDATE productos SET existencia = existencia - ? WHERE id = ?", 1, 7
    DB.CommitTrans
Catch
    DB.Rollback
    MsgBox Err.Description, vbCritical
End Try
```

También están `.OrderBy`, `.Limit`, `.First`, `.Count`, `.Update`, `.Delete` y, para quien venga de VB6, `DB.OpenRecordset`. El SQL es el
mismo con SQLite, PostgreSQL y MariaDB, y se comprueba al escribirlo: en las tres, las mayúsculas no cuentan al comparar y los acentos sí.
Solo el orden de las letras en PostgreSQL es el que tenga configurado su base.

**Fechas.** Van entre comillas dobles, con el día o con el año delante: `"31/12/2026"`, `"2026-12-31"`, `"31/12/2026 18:30"`. Se comparan, se
restan y se les suman días estén en el lado que estén: `If vence < "31/12/2026" Then`. Sirve igual en las fórmulas, en los bloques, en el valor
inicial de un control y en el SQL. Las almohadillas de VB6, `#31/12/2026#`, no se usan.

**Números exactos.** `Decimal(12, 2)` guarda 12 cifras, 2 de ellas decimales: redondea y, si el número no cabe, avisa. `Currency` lleva 4 decimales.

**Depurar.** Pulsa a la izquierda de una línea, o F9, y ejecuta con F5. La aplicación se para antes de hacerla y enseña las variables; puedes
consultar cualquier expresión. F8 avanza una línea y Mayús+F8 no entra en las funciones.

### Usuarios y permisos
En **Proyecto > Usuarios y permisos** activas la entrada con usuario y contraseña, y creas los roles: qué formularios e informes ve
cada uno y si puede crear, cambiar o eliminar. La primera vez, la aplicación pide crear a quien la administra. Los demás
usuarios se crean dentro de ella, con la acción **Administrar los usuarios**.

Los permisos los aplica la aplicación. Quien tenga acceso directo a la base de datos puede leerla: en un servidor, limita
también sus cuentas. Al cambiar de rol, la persona tiene que volver a entrar.

En los textos y condiciones, `{rol}` es el nombre del rol, como `Ventas`; el de quien administra es `Administración`.

### Copias de seguridad
**Hacer una copia de seguridad** guarda todas las tablas del proyecto en un archivo. **Restaurar una copia** cambia los datos actuales por los
de la copia, todos o ninguno.

## 6. Gráficos
Arrastra un **Gráfico**, elige la tabla, por qué campo se agrupa y qué se calcula. Para ver las ventas por mes: tabla
`ventas`, agrupar por `fecha`, periodo Mes, calcular Suma del campo `total`.

El gráfico se actualiza cuando cambian los datos en la aplicación. Si otros equipos usan el mismo servidor, indica en
**Releer cada** cuántos segundos debe esperar para volver a consultar.

## 7. Informes
Pulsa **Informe nuevo**, elige la tabla, los campos, por qué agrupar y qué sumar. El asistente crea el informe completo y
después lo ajustas. También puedes empezar en blanco.

### Secciones
| Sección | Cuándo sale |
|---|---|
| Encabezado del informe | Una vez, al principio |
| Encabezado de página | Arriba de cada página |
| Encabezado de grupo | Al empezar cada grupo |
| Detalles | Una vez por registro |
| Pie de grupo | Al terminar cada grupo: el sitio de los subtotales |
| Pie del informe | Una vez, al final: el sitio de los totales |
| Pie de página | Abajo de cada página |

Arrastra los campos desde **Campos**, también los de las tablas relacionadas, y mueve los elementos de una sección a otra.
La altura se cambia arrastrando el borde de abajo. En **Propiedades** cada sección puede empezar página nueva u ocultarse
según una condición.

### Elementos
- **Campo**, **Texto** (con datos dentro: `Página {pagina} de {paginas}`), **Imagen**, **Gráfico**, **Recuadro** y **Líneas**.
- **Total**: suma, promedio, cantidad, mínimo o máximo. Calcula sobre lo que abarca su sección: en un pie de grupo, el grupo;
  en el pie del informe, todo. También puede ser acumulado.
- **Fórmula**: una operación entre dos datos, como `{precio}` por `{cantidad}`.
- **Formato condicional**: cambia el color, el fondo o la negrita si se cumple una condición.

### Datos
**Tabla, grupos, orden y filtro** reúne lo que decide qué registros salen. Con **Pedir un dato** el informe pregunta algo
al abrirse, por ejemplo una fecha, y el filtro lo usa.

### Ver, imprimir y guardar
**Vista previa** enseña las páginas tal como se imprimen. **Guardar como** ofrece:

| Formato | Para qué |
|---|---|
| PDF | Entregarlo igual que se ve |
| Excel | Seguir calculando: los números y las fechas lo son de verdad |
| Word | Cambiar el texto |
| CSV | Pasar los registros a otro programa |
| Texto | Verlo en cualquier sitio, sin formato |

Para usarlo en la aplicación, añade a un botón la acción **Abrir o imprimir un informe**. Puede mostrarlo, imprimirlo o guardarlo, y
filtrarlo con lo que haya en el formulario. No hay informes dentro de otros informes.

## 8. Generar la aplicación
Pulsa **Generar aplicación**, marca los sistemas y elige la carpeta. Se revisa el proyecto y se avisa de lo que falte.

Todos los formatos se crean igual desde Linux y desde Windows:

| Sistema | Formato | Para qué |
|---|---|---|
| Linux | `.deb` | Debian, Ubuntu y derivados. Instala lo que necesita y añade la aplicación al menú |
| Linux | AppImage | Cualquier distribución: un solo archivo que se abre sin instalar |
| Linux | Programa suelto | El ejecutable, para repartirlo a tu manera |
| Windows | Instalador | Un `.exe` con asistente: condiciones, carpeta, accesos directos y finalizar |
| Windows | Programa suelto | El `.exe` y `WebView2Loader.dll`, que deben ir juntos |

- El AppImage y el programa suelto de Linux necesitan `libwebkit2gtk-4.1-0`, que no se incluye para que pesen poco. En Debian y Ubuntu:
  `sudo apt install libwebkit2gtk-4.1-0`.
- Si creas el AppImage en Windows, en Linux hay que darle permiso para ejecutarse: `chmod +x archivo.AppImage`.
- Windows 11 ya trae WebView2; en Windows 10 puede hacer falta instalarlo desde Microsoft. El instalador lo avisa.

En Windows, el `.exe` lleva el icono, el nombre y la versión de tu aplicación. En Linux el icono va en la ventana; con
Wayland, algunos escritorios no lo enseñan.

**Datos del instalador** guarda el autor, el correo, la web, la descripción, la categoría del menú y las condiciones de uso. Si hay
condiciones, el asistente de Windows pide aceptarlas.

El instalador de Windows no necesita permiso de administrador y la aplicación se quita desde la configuración de Windows. Sin
certificado, Windows puede mostrar una advertencia. Para instalar sin preguntas: `instalador.exe /S`, y `/D=C:\carpeta` elige dónde.

Al instalar una versión nueva encima, los datos se conservan. Sube el número en **Propiedades de la aplicación**.

Junto al programa queda `LICENCIAS-DE-TERCEROS.txt`: repártelo con él.

Con SQLite, cada equipo empieza con una base vacía, que se guarda en:
- Linux: `~/.local/share/visualcarf-apps/<identificador>/`
- Windows: `%APPDATA%\visualcarf-apps\<identificador>\`

Para guardarla, usa las copias de seguridad, o cierra la aplicación y copia esa carpeta.

Con un servidor, la primera vez se piden los datos del servidor. Si marcas **Recordar en este equipo**, la contraseña
queda sin cifrar en esa misma carpeta, legible solo por tu usuario en Linux.

## 9. Asistente de IA (opcional)
Pulsa **Asistente** y elige cómo conectarlo:

- **Claude Code, con tu suscripción**: copia la orden que aparece y pégala en una terminal. Escribes en Claude Code y sus
  propuestas llegan al panel, que debe seguir abierto.
- **API de Claude**: con una clave de la consola de Anthropic. Se paga por uso, aparte de la suscripción.
- **Otra API**: OpenAI, OpenRouter, Ollama u otro servicio compatible. Indica la dirección, el modelo y la clave. Con
  Ollama la dirección es `http://localhost:11434/v1` y no hace falta clave.

Describe lo que necesitas, por ejemplo: «Quiero llevar los clientes y las ventas, con un gráfico de ventas por mes».
Verás la lista de cambios y nada se modifica hasta que pulses **Aplicar cambios**. **Deshacer** revierte los formularios,
pero no quita las tablas ni los campos creados.

Se envían los nombres de tus tablas, campos y formularios. No se envían los registros ni las contraseñas.

## 10. Actualizaciones
VisualCarf busca versiones nuevas al abrirse y las descarga. Cuando una está lista, aparece un aviso con sus novedades:
pulsa **Actualizar y reiniciar** o déjalo para **Más tarde**. En Linux se pide la contraseña del equipo.

En **Ayuda** están también los dos libros en PDF: el *Manual de usuario* y las *Referencias del lenguaje*. Van con el programa: no hace falta internet.

En **Acerca de VisualCarf** (en la pantalla de inicio y en el menú Ayuda) puedes buscar en el momento o
desactivar la búsqueda automática. Ahí están también la versión, el autor, la licencia y el repositorio.

Las aplicaciones que creas con VisualCarf no se actualizan solas: hay que repartir el ejecutable nuevo.

## 11. Configuración
En **Herramientas > Configuración**: tema claro u oscuro de VisualCarf, color de realce, guardado automático, paneles a la
vista, cuadrícula, escribir código, editor de órdenes SQL y actualizaciones. Con un proyecto abierto están también los datos de la aplicación y su base de datos.
