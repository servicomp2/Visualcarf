#!/usr/bin/env python3
"""Prueba del código al estilo de VB6: eventos, controles, módulos, clases, base de datos y errores.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_codigo.py [carpeta para las capturas]
VCARF_PARTE=app usa el código en una aplicación; VCARF_PARTE=ide lo escribe en el IDE y la ejecuta.
"""
import json, os, shutil, sqlite3, subprocess, sys, time, traceback
from e2e import ELEMENTO, RAIZ, TMP, Navegador
from e2e_controles import MOTOR, c, e, poner, texto

MODULO = """
Public veces As Integer

Public Function ConIva(ByVal monto As Currency, Optional tasa As Double = 16) As Currency
    veces = veces + 1
    ConIva = Round(monto * (1 + tasa / 100), 2)
End Function

Public Sub Saludar(nombre As String)
    MsgBox "Hola, " & nombre, vbInformation, "Saludo"
End Sub
"""
CLASE = """
Private lineas As New Collection
Public cliente As String

Public Sub Agregar(precio As Currency, Optional cantidad As Integer = 1)
    If cantidad < 1 Then Err.Raise "La cantidad tiene que ser positiva."
    lineas.Add precio * cantidad
End Sub

Public Property Get Total() As Currency
    Dim x
    For Each x In lineas
        Total = Total + x
    Next
End Property
"""
PRINCIPAL = """
Dim cuenta As Integer

Private Sub Form_Load()
    Me.Caption = "Tienda de prueba"
    lstNombres.Clear
    Dim r
    For Each r In DB.productos.Where("activo = ?", True).OrderBy("nombre")
        lstNombres.AddItem r.nombre
    Next
    lblEstado.Caption = lstNombres.ListCount & " activos"
End Sub

Private Sub btnCuenta_Click()
    cuenta = cuenta + 1
    lblEstado.Caption = "Van " & cuenta
    lblEstado.ForeColor = "#ff0000"
    lblEstado.FontBold = True
    btnCuenta.Enabled = cuenta < 3
End Sub

Private Sub btnIva_Click()
    lblEstado.Caption = Format(Impuestos.ConIva(numPrecio.Value), "0.00") & " / " & Impuestos.veces
End Sub

Private Sub btnFactura_Click()
    Dim f As New Factura
    f.Agregar 10.5, 2
    f.Agregar 4
    lblEstado.Caption = "Total " & f.Total
    On Error GoTo Mal
    f.Agregar 1, 0
    Exit Sub
Mal:
    lblEstado.Caption = lblEstado.Caption & ". " & Err.Description
End Sub

Private Sub btnPregunta_Click()
    If MsgBox("¿Seguimos?", vbYesNo + vbQuestion, "Aviso") = vbYes Then
        lblEstado.Caption = "Sí: " & InputBox("¿Cómo te llamas?", "Nombre", "Ana")
    Else
        lblEstado.Caption = "No"
    End If
End Sub

Private Sub btnTodoNada_Click()
    DB.BeginTrans
    DB.Execute "UPDATE productos SET precio = precio * 2 WHERE activo = ?", True
    Dim p As New productos
    p.nombre = "Pan"
    On Error GoTo Fallo
    p.Save
    DB.CommitTrans
    Exit Sub
Fallo:
    DB.Rollback
    lblEstado.Caption = "Deshecho. Pan: " & DB.Value("SELECT precio FROM productos WHERE nombre = 'Pan'")
End Sub

Private Sub btnOlvido_Click()
    DB.BeginTrans
    DB.Execute "UPDATE productos SET precio = 0"
End Sub

Private Sub btnFalla_Click()
    Dim n As Integer
    n = 1
    n = n / 0
End Sub

Private Sub btnExacto_Click()
    Dim t As Decimal(9, 2), i
    For i = 1 To 1000
        t = t + 0.1
    Next
    Dim grande As Currency
    grande = 12345678901234567.8901
    lblEstado.Caption = (t = 100) & " " & (1 / 3 * 3 = 1) & " " & Format(grande + 0.0001, "0.0000") & " " & DB.Value("SELECT ROUND(1.005, 2) + 0.1 + 0.2")
    On Error GoTo Largo
    t = 9999999.995
    Exit Sub
Largo:
    lblEstado.Caption = lblEstado.Caption & ". " & Err.Description
End Sub

Private Sub btnFechas_Click()
    Dim d As Date
    d = "31/12/2026"
    fecDesde.Value = "1/2/2026"
    DB.Execute "UPDATE productos SET alta = '15/03/2026' WHERE nombre = 'Pan'"
    lblEstado.Caption = ("31/12/2026" = d) & " " & (d + 1) & " " & fecDesde.Value & " " & (fecDesde.Value < "2026-02-02") & " " & DB.productos.Where("alta = ?", "15/3/2026").Count & " " & DB.Value("SELECT DATEDIFF('d', '01/03/2026', alta) FROM productos WHERE nombre = 'Pan'")
End Sub

Private Sub btnStatic_Click()
    Static n As Integer = 5
    n = n + 1
    lblEstado.Caption = "Static " & n
End Sub

Private Sub btnAbrir_Click()
    frmProducto.Caption = "No"
End Sub

Private Sub btnQueso_Click()
    frmProducto.txtNombre.Text = "Nuevo desde código"
    frmProducto.origen = "principal"
    frmProducto.Show
End Sub

Private Sub btnEditar_Click()
    If tblProductos.Row Is Nothing Then
        Notify "Elige un producto"
        Exit Sub
    End If
    frmProducto.Show tblProductos.Row
End Sub

Private Sub tblProductos_RowSelect()
    lblFila.Caption = tblProductos.Row.nombre & " a " & tblProductos.Row.precio
End Sub

Private Sub txtMayus_Change()
    txtMayus.Text = UCase(txtMayus.Text)
End Sub

Private Sub mnuPrincipal_Saludar_Click()
    Impuestos.Saludar "mundo"
End Sub

Private Sub tmrUno_Timer()
    tmrUno.Enabled = False
    lblReloj.Caption = "Tic"
End Sub
"""
PRODUCTO = """
Public origen As String

Private Sub Form_Load()
    lblOrigen.Caption = IIf(Me.IsNew, "Nuevo", "Edición") & " " & origen
End Sub

Private Function Form_BeforeSave() As Boolean
    If numPrecio.Value <= 0 Then
        numPrecio.ErrorText = "Pon un precio"
        Form_BeforeSave = False
        Exit Function
    End If
    ' «activo» no está en la pantalla.
    Me.activo = True
    Form_BeforeSave = True
End Function

Private Sub Form_AfterSave()
    Impuestos.veces = 100
    Me.Close
End Sub

Private Sub btnGuardar_Click()
    Me.Save True
End Sub
"""
columna = lambda nombre, tipo, **k: {"nombre": nombre, "tipo": tipo, "obligatoria": False, "clave": False, "automatica": False, "referencia": None, **k}
ESQUEMA = [{"nombre": "productos", "columnas": [
    columna("id", "entero", clave=True, automatica=True), columna("nombre", "texto", obligatoria=True), columna("precio", "decimal"), columna("activo", "booleano"), columna("alta", "fecha")]}]


def proyecto():
    con = sqlite3.connect(TMP / "datos.db")
    con.executescript("CREATE TABLE productos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE, precio REAL, activo BOOLEAN, alta DATE);"
                      "INSERT INTO productos (nombre, precio, activo) VALUES ('Pan', 2.5, 1), ('Queso', 10, 1), ('Vino', 20.25, 0);")
    con.close()
    boton = lambda id, x, y, **k: c(id, "boton", x, y, 110, 32, texto=id, **k)
    principal = [
        c("lblEstado", "etiqueta", 10, 10, 420, texto="—"), c("lblFila", "etiqueta", 440, 10, 250, texto="—"), c("lblReloj", "etiqueta", 700, 10, 80, texto="—"),
        c("lstNombres", "lista", 10, 50, opciones=["Sobra"]), c("numPrecio", "numero", 190, 50, inicial="100"), c("txtMayus", "texto", 370, 50),
        *[boton(n, 10 + 120 * (i % 6), 100 + 42 * (i // 6)) for i, n in enumerate(["btnCuenta", "btnIva", "btnFactura", "btnPregunta", "btnTodoNada", "btnOlvido", "btnFalla", "btnQueso", "btnEditar", "btnExacto", "btnFechas"])],
        # Un bloque que usa una función escrita en código, y un control con bloques y código.
        boton("btnFormula", 730, 142, clic=[{"tipo": "poner", "control": "lblEstado", "valor": "={numPrecio} / 3 * 3 + 0.1 + 0.2 + REDONDEAR(2.5; 0; \"par\")"}]),
        boton("btnBloque", 610, 142, clic=[{"tipo": "codigo", "modulo": "Impuestos", "rutina": "ConIva", "datos": [{"nombre": "monto", "valor": "{numPrecio}"}, {"nombre": "tasa", "valor": "10"}], "control": "lblEstado"}]),
        boton("btnStatic", 620, 50), c("fecDesde", "fecha", 620, 200, inicial="31/12/2026"),
        c("tblProductos", "rejilla", 10, 200, 600, 220, tabla="productos", columnas=[{"campo": "nombre", "titulo": "Nombre"}, {"campo": "precio", "titulo": "Precio"}]),
        c("tmrUno", "temporizador", intervalo=200),
        c("mnuPrincipal", "menu", elementos=[e("m1", "Saludar")]),
    ]
    producto = [
        c("txtNombre", "texto", 10, 10, campo="nombre"), c("numPrecio", "numero", 10, 60, campo="precio"), c("lblOrigen", "etiqueta", 200, 10, 200, texto="—"), boton("btnGuardar", 10, 120),
    ]
    forma = lambda id, controles, codigo, **k: {"id": id, "nombre": id, "titulo": id, "ancho": 860, "alto": 440, "controles": controles, "enMenu": False, "tabla": None, "codigo": codigo, **k}
    return {"formato": 1, "id": "pruebacodigo00001", "nombre": "Código", "version": "1.0.0", "tema": {"acento": "#005961", "modo": "claro"},
            "conexion": {"motor": "sqlite", "archivo": "datos.db"}, "inicio": "frmPrincipal", "navegacion": "ninguna", "esquema": ESQUEMA,
            "modulos": [{"id": "m1", "nombre": "Impuestos", "clase": "modulo", "codigo": MODULO}, {"id": "m2", "nombre": "Factura", "clase": "clase", "codigo": CLASE}],
            "formularios": [forma("frmPrincipal", principal, PRINCIPAL.replace('''Private Sub btnAbrir_Click()
    frmProducto.Caption = "No"
End Sub

''', "")), forma("frmProducto", producto, PRODUCTO, tabla="productos", ancho=420, alto=200)]}


def traducir(p, nombre="codigo.vcarf"):
    origen, ruta = TMP / f"origen-{nombre}", TMP / nombre
    origen.write_text(json.dumps(p))
    r = subprocess.run(["node", str(RAIZ / "herramientas/traducir.mjs"), str(origen), str(ruta)], capture_output=True, text=True)
    assert not r.returncode, r.stderr
    return ruta


def usar(n):
    pulsar = lambda id: n.clic(f"[data-nombre={id}] button")
    dato = lambda sql: sqlite3.connect(TMP / "datos.db").execute(sql).fetchone()[0]
    n.espera("[data-nombre=lblEstado]")
    texto(n, "lblEstado", "2 activos")
    n.cumple("return [...document.querySelectorAll('[data-nombre=lstNombres] option')].map(o => o.textContent).filter(t => ['Pan','Queso','Sobra'].includes(t)).join() === 'Pan,Queso'", "AddItem y Clear")
    texto(n, "lblReloj", "Tic")
    for i in (1, 2, 3):
        pulsar("btnCuenta")
        texto(n, "lblEstado", f"Van {i}")
    n.cumple("return document.querySelector('[data-nombre=btnCuenta] button').disabled", "Enabled = False")
    n.cumple("const s = getComputedStyle(document.querySelector('[data-nombre=lblEstado] .etiqueta')); return s.color === 'rgb(255, 0, 0)' && Number(s.fontWeight) >= 600", "color y negrita")
    pulsar("btnIva")
    n.cumple("return /^116[.,]00 [/] 1$/.test(document.querySelector('[data-nombre=lblEstado]').innerText.trim())", "función de un módulo")
    pulsar("btnBloque")
    texto(n, "lblEstado", "110")
    pulsar("btnExacto")
    n.cumple("return /^Sí Sí 12345678901234567[.,]8902 1[.,]31[.] 10000000 no cabe: el máximo son 7 cifras enteras y 2 decimales[.]$/.test(document.querySelector('[data-nombre=lblEstado]').innerText.trim())", "cálculo exacto y aviso si no cabe")
    pulsar("btnFormula")
    n.cumple("return /^102[.,]3$/.test(document.querySelector('[data-nombre=lblEstado]').innerText.trim())", "fórmula con redondeo")
    n.cumple("return document.querySelector('[data-nombre=fecDesde] input').value === '2026-12-31'", "el valor inicial de una fecha, con el día delante")
    pulsar("btnFechas")
    texto(n, "lblEstado", "Sí 01/01/2027 01/02/2026 Sí 1 14")
    assert dato("SELECT alta FROM productos WHERE nombre = 'Pan'") == "2026-03-15"
    for i in (6, 7):
        pulsar("btnStatic")
        texto(n, "lblEstado", f"Static {i}")
    pulsar("btnFactura")
    texto(n, "lblEstado", "Total 25. La cantidad tiene que ser positiva.")
    pulsar("btnPregunta")
    n.espera(".dialogo p", "¿Seguimos?")
    n.clic(".dialogo button", "No")
    texto(n, "lblEstado", "No")
    pulsar("btnPregunta")
    n.clic(".dialogo button", "Sí")
    n.espera(".dialogo p", "¿Cómo te llamas?")
    n.escribe(".dialogo input", "Leo")
    n.clic(".dialogo button", "Aceptar")
    texto(n, "lblEstado", "Sí: Leo")
    pulsar("btnTodoNada")
    n.cumple("return /^Deshecho. Pan: 2[.,]5$/.test(document.querySelector('[data-nombre=lblEstado]').innerText.trim())", "Rollback")
    pulsar("btnOlvido")
    n.cumple("return document.querySelector('.nota')?.innerText.includes('falta DB.CommitTrans')", "una transacción olvidada se deshace")
    assert dato("SELECT SUM(precio) FROM productos") == 32.75
    pulsar("btnFalla")
    n.cumple("return /cero/.test(document.querySelector('.nota')?.innerText)", "el error se cuenta")
    n.escribe("[data-nombre=txtMayus] input", "HOLA")
    n.escribe("[data-nombre=txtMayus] input", "adios")
    n.cumple("return document.querySelector('[data-nombre=txtMayus] input').value === 'ADIOS'", "Change cambia lo escrito")
    n.clic(".menu button", "Saludar")
    n.espera(".dialogo p", "Hola, mundo")
    n.clic(".dialogo button", "Aceptar")
    n.captura("codigo-1")

    n.clic("[data-nombre=tblProductos] td", "Queso")
    texto(n, "lblFila", "Queso a 10")
    n.ventana(1)
    pulsar("btnQueso")
    n.ventana(2)
    n.espera("[data-nombre=lblOrigen]")
    texto(n, "lblOrigen", "Nuevo principal")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] input').value === 'Nuevo desde código'", "se le da un dato antes de abrirlo")
    n.clic("[data-nombre=btnGuardar] button")
    n.cumple("return document.querySelector('[data-nombre=numPrecio] .motivo')?.textContent === 'Pon un precio'", "BeforeSave impide guardar")
    n.captura("codigo-2")
    n.escribe("[data-nombre=numPrecio] input", "7")
    n.clic("[data-nombre=btnGuardar] button")
    n.ventana(1)
    assert dato("SELECT activo FROM productos WHERE nombre = 'Nuevo desde código' AND precio = 7") == 1, "Me.campo guarda lo que no está en la pantalla"
    n.espera("[data-nombre=tblProductos] td", "Nuevo desde código")
    pulsar("btnIva")
    n.cumple("return document.querySelector('[data-nombre=lblEstado]').innerText.trim().endsWith('/ 101')", "las variables de un módulo son las mismas en todas las ventanas")
    n.clic("[data-nombre=tblProductos] td", "Queso")
    pulsar("btnEditar")
    n.ventana(2)
    n.espera("[data-nombre=lblOrigen]")
    texto(n, "lblOrigen", "Edición")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] input').value === 'Queso'", "Show con un registro")


def app():
    n = Navegador(MOTOR, ["--proyecto", str(traducir(proyecto()))])
    try:
        usar(n)
    except BaseException:
        traceback.print_exc()
        n.captura("fallo-app")
        raise
    finally:
        n.cerrar()
    print("Código en la aplicación: correcto")


def teclea(n, escrito):
    """Escribe en el editor donde esté el cursor."""
    n._pedir("POST", f"/element/{n.espera('#codigo')[ELEMENTO]}/value", {"text": escrito.replace("\n", "\ue007")})


def codigo_es(n, esperado, que):
    try:
        n.cumple("return document.querySelector('#codigo')?.value === " + json.dumps(esperado), que)
    except AssertionError:
        print(repr(n.js("return document.querySelector('#codigo')?.value")))
        raise


def ver(n, que):
    """Abre el formulario o un módulo desde el explorador."""
    n.clic(".arbol .item", que)


def usar_ide(n):
    n.escribe("#nombre-proyecto", "Con codigo")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    assert not n.busca(".modulos"), "el código está oculto hasta que se activa"
    n.clic(".herramientas [aria-label=Configuración]")
    n.js("[...document.querySelectorAll('.dialogo label')].find(l => l.textContent.includes('Escribir código')).querySelector('input').click()")
    n.clic(".dialogo .cerrar")

    def pieza(id, nombre):
        n.js("const b = document.querySelector(`[data-control=${arguments[0]}]`); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}))", id)
        n.cumple(f"return document.querySelector('.propiedades #prop-nombre')?.value === '{nombre}'", f"se añade {nombre}")
    pieza("texto", "txtCaja")
    pieza("boton", "btnBoton")

    # Un módulo: el final se escribe solo y el nombre se cambia en todas partes.
    n.clic(".modulos .item", "Módulo nuevo")
    n.espera("#codigo")
    teclea(n, "Public Function Doble(n)\nReturn n * 2")
    codigo_es(n, "Public Function Doble(n)\n    Return n * 2\nEnd Function", "sangra y cierra la función")
    n.elige("#modulo-nombre", "Date")
    n.js("document.activeElement.blur()")
    n.espera(".editor-codigo .error")
    n.elige("#modulo-nombre", "Calculos")
    n.js("document.activeElement.blur()")
    n.espera(".modulos .item", "Calculos")

    # F7 lleva al código del control elegido.
    ver(n, "frmNuevo")
    n.js("const e = [...document.querySelectorAll('.propiedades .objeto option')].find(o => o.textContent.startsWith('btnBoton')); const s = e.parentElement; s.value = e.value; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.js("document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'F7', bubbles: true, cancelable: true}))")
    codigo_es(n, "Private Sub btnBoton_Click()\n    \nEnd Sub\n", "se escribe la rutina del evento")
    n.cumple("return document.activeElement.id === 'codigo' && document.querySelector('#codigo-evento').value === 'btnBoton_Click'", "el cursor está dentro")
    teclea(n, "If txtCaja.Text = \"\" Then\nMsgB")
    n.espera(".opciones [aria-selected=true]")
    n.captura("c1-sugerencias")
    teclea(n, "\n \"Falta\"\nEnd If\n")
    codigo_es(n, "Private Sub btnBoton_Click()\n    If txtCaja.Text = \"\" Then\n        MsgBox \"Falta\"\n    End If\n    \nEnd Sub\n", "acepta la sugerencia y coloca End If")
    teclea(n, "txtCaja.Texx = Calculos.Doble(4)")
    n.espera(".editor-codigo footer .falla", seg=5)
    assert "Texx" in n.js("return document.querySelector('.editor-codigo footer .falla').textContent")
    n.cumple("return document.querySelector('.margen .mal')?.dataset.linea === '5'", "el error se marca en su línea")
    n.captura("c2-error")
    n.js("const c = document.querySelector('#codigo'); const k = c.value.indexOf('Texx'); c.setSelectionRange(k, k + 4); document.execCommand('insertText', false, 'Text')")
    n.cumple("return !document.querySelector('.margen .mal')", "sin errores")
    # Deshacer es el del propio editor.
    n.js("document.execCommand('undo')")
    n.cumple("return document.querySelector('#codigo').value.includes('Texx')", "deshace lo escrito")
    n.js("document.execCommand('redo')")
    n.cumple("return document.querySelector('#codigo').value.includes('.Text = Calculos')", "y lo rehace")

    # El evento del formulario, desde las listas.
    n.elige("#codigo-objeto", "Form")
    n.elige("#codigo-evento", "Form_Load")
    n.cumple("return document.querySelector('#codigo').value.includes('Private Sub Form_Load()')", "se añade Form_Load")
    teclea(n, "Dim i, total\nFor i = 1 To 3\ntotal = total + Calculos.Doble(i)\nNext\ntxtCaja.Text = total")
    n.cumple("return document.querySelector('#codigo').value.endsWith(`Private Sub Form_Load()\n    Dim i, total\n    For i = 1 To 3\n        total = total + Calculos.Doble(i)\n    Next\n    txtCaja.Text = total\nEnd Sub\n`)", "el bucle queda sangrado")
    linea = n.js("return document.querySelector('#codigo').value.split('\\n').findIndex(l => l.includes('total + Calculos')) + 1")
    n.clic(f".margen [data-linea='{linea}']")
    n.espera(f".margen .para[data-linea='{linea}']")

    # Cambiar el nombre de un control llega al código.
    ver(n, "frmNuevo")
    n.js("const e = [...document.querySelectorAll('.propiedades .objeto option')].find(o => o.textContent.startsWith('txtCaja')); const s = e.parentElement; s.value = e.value; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".propiedades button[aria-label=Propiedades], .propiedades button[title=Propiedades]")
    n.escribe("#prop-nombre", "txtSuma")
    n.js("document.activeElement.blur()")

    # Un bloque en el mismo botón, que pasa a código.
    n.js("const e = [...document.querySelectorAll('.propiedades .objeto option')].find(o => o.textContent.startsWith('btnBoton')); const s = e.parentElement; s.value = e.value; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".propiedades button[aria-label=Eventos], .propiedades button[title=Eventos]")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 1']", "codigo")
    n.cumple("return document.querySelector('[aria-label=Función]')?.value === 'Calculos.Doble' && !!document.querySelector('[aria-label=n]')", "la acción ofrece la función y su dato")
    n.escribe("[aria-label=n]", "{txtSuma}")
    n.captura("c3-bloque")
    n.clic(".acciones .codigo button", "Pasar a código")
    n.cumple("return document.querySelector('#codigo')?.value.startsWith('Private Sub btnBoton_Click()\\n    Calculos.Doble txtSuma.Value\\n    If txtSuma.Text')", "la acción pasa al principio de su rutina")
    assert "txtCaja" not in n.js("return document.querySelector('#codigo').value")

    # Depurar: se para en la línea, enseña las variables, calcula y entra en la función.
    linea += 1
    n.cumple(f"return document.querySelector(\".margen .para\")?.dataset.linea === '{linea}'", "la parada sigue junto a su línea")
    n.clic(".herramientas [aria-label=Ejecutar]")
    n.cumple(f"return document.querySelector('.margen .aqui')?.dataset.linea === '{linea}'", "se para en la línea", 20)
    datos = lambda: n.js("return document.querySelector('.depuracion .datos').innerText")
    assert "total" in datos() and "i" in datos(), datos()
    n.escribe(".depuracion input", "Calculos.Doble(i) + 100")
    n.clic(".depuracion button", "Ver")
    n.cumple("return document.querySelector('.depuracion').innerText.includes('102')", "calcula una expresión con las funciones del proyecto")
    n.captura("c4-parada")
    n.clic(".herramientas [aria-label='Paso a paso']")
    n.cumple("return document.querySelector('#modulo-nombre')?.value === 'Calculos' && document.querySelector('.margen .aqui')?.dataset.linea === '2'", "entra en la función del módulo")
    n.clic(".herramientas [aria-label='Paso a paso']")
    n.cumple("return document.querySelector('#codigo-objeto') && document.querySelector('.margen .aqui')", "y vuelve a quien la llamó")
    n.clic(".herramientas [aria-label=Continuar]")
    n.cumple(f"return document.querySelector('.margen .aqui')?.dataset.linea === '{linea}' && /\\b3\\b/.test(document.querySelector('.depuracion .datos').innerText)", "se para en la vuelta siguiente")
    # Sin la parada, sigue hasta el final.
    n.clic(f".margen [data-linea='{linea}']")
    n.clic(".herramientas [aria-label=Continuar]")
    n.cumple("return !document.querySelector('.margen .aqui') && !!document.querySelector('footer.probando')", "quitar la parada vale en marcha")
    time.sleep(1)
    assert not n.js("return document.querySelector('.depuracion').innerText.includes('Error')")
    n.clic(".herramientas [aria-label=Detener]")


def ide():
    n = Navegador(os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf"))
    try:
        usar_ide(n)
    except BaseException:
        traceback.print_exc()
        n.captura("fallo-ide")
        raise
    finally:
        n.cerrar()
    p = json.loads((TMP / "con-codigo/con-codigo.vcarf").read_text())
    assert p["modulos"][0]["nombre"] == "Calculos" and "programa" not in p, "el proyecto guarda lo escrito y no lo traducido"
    # La misma aplicación, sin depurar.
    n = Navegador(MOTOR, ["--proyecto", str(traducir(p, "listo.vcarf"))])
    try:
        n.cumple("return document.querySelector('[data-nombre=txtSuma] input')?.value === '12'", "Form_Load suma con la función del módulo")
        n.clic("[data-nombre=btnBoton] button")
        n.cumple("return document.querySelector('[data-nombre=txtSuma] input').value === '8'", "el botón hace lo escrito")
    finally:
        n.cerrar()
    print("Código en el IDE, con módulos, bloques y depurador: correcto")


if __name__ == "__main__":
    parte = os.environ.get("VCARF_PARTE")
    try:
        if parte != "ide":
            app()
        if parte != "app":
            ide()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
