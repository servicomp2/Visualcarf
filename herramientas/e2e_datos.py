#!/usr/bin/env python3
"""Prueba de datos y lógica avanzada: líneas de detalle, tabla editable, otras tablas, transacciones, procedimientos,
variables de la aplicación, usuarios, copias de seguridad, controles nuevos, depurador e instaladores.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_datos.py [carpeta para las capturas]
VCARF_PARTE=app usa una aplicación de facturas; VCARF_PARTE=controles, los controles nuevos; VCARF_PARTE=ide, el IDE.
VCARF_MOTOR y VCARF_IDE indican otros ejecutables; tienen que ser los de desarrollo, que guardan sin preguntar.
"""
import json, os, shutil, sqlite3, subprocess, sys, time
from pathlib import Path
from e2e import RAIZ, TMP, CTRL, Navegador, crear_tabla
from e2e_controles import MOTOR, abrir, c, poner, texto
from e2e_logica import Editor, nota, si

TODAS = {"unir": "todas", "lista": []}
donde = lambda campo, operador, valor="": {"unir": "todas", "lista": [{"control": campo, "operador": operador, "valor": valor}]}
asigna = lambda **k: [{"nombre": n, "valor": v} for n, v in k.items()]
llamar = lambda id, control="", **k: {"tipo": "llamar", "procedimiento": id, "datos": asigna(**k), "control": control}


def base():
    con = sqlite3.connect(TMP / "datos.db")
    con.executescript("""
        CREATE TABLE productos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, precio REAL, existencia INTEGER NOT NULL DEFAULT 0);
        INSERT INTO productos (nombre, precio, existencia) VALUES ('Pan', 2.5, 10), ('Queso', 10, 3), ('Vino', 20.25, 0);
        CREATE TABLE facturas (id INTEGER PRIMARY KEY, cliente TEXT NOT NULL, total REAL);
        CREATE TABLE lineas (id INTEGER PRIMARY KEY, factura INTEGER NOT NULL REFERENCES facturas(id), producto INTEGER NOT NULL REFERENCES productos(id), cantidad REAL, precio REAL, importe REAL);
        CREATE TABLE zonas (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, dentro INTEGER REFERENCES zonas(id));
        INSERT INTO zonas (nombre, dentro) VALUES ('Norte', NULL), ('Puerto', 1), ('Sur', NULL);
    """)
    con.close()


def filas(sql):
    con = sqlite3.connect(TMP / "datos.db")
    try:
        return con.execute(sql).fetchall()
    finally:
        con.close()


def hay(sql, esperado, seg=8):
    """Espera a que la base tenga lo que se acaba de guardar."""
    fin = time.time() + seg
    while (v := filas(sql)) != esperado:
        assert time.time() < fin, f"{sql}: {v} en lugar de {esperado}"
        time.sleep(0.05)


def proyecto(formularios, inicio, **k):
    return {"formato": 1, "id": "e2e-datos", "nombre": "Facturas", "version": "1.2.0", "tema": {"acento": "#005961", "modo": "claro"}, "conexion": {"motor": "sqlite", "archivo": "datos.db"},
            "inicio": inicio, "formularios": formularios, **k}


def formulario(id, titulo, controles, tabla=None, **k):
    return {"id": id, "nombre": id, "titulo": titulo, "ancho": 760, "alto": 520, "enMenu": True, "tabla": tabla, "controles": controles, **k}


def facturas():
    boton = lambda id, x, y, *acciones, **k: c(id, "boton", x, y, 130, 32, texto=id, clic=list(acciones), **k)
    columnas = [
        {"campo": "producto", "titulo": "Producto", "relacion": {"tabla": "productos", "mostrar": "nombre"}, "ancho": 180},
        {"campo": "cantidad", "titulo": "Cantidad", "inicial": "1"},
        {"campo": "precio", "titulo": "Precio", "copiar": {"columna": "producto", "campo": "precio"}},
        {"campo": "importe", "titulo": "Importe", "formula": "={cantidad} * {precio}"},
    ]
    ficha = formulario("frmFactura", "Factura", [
        c("txtCliente", "texto", 20, 20, 240, campo="cliente", obligatorio=True),
        c("numTotal", "numero", 280, 20, 120, campo="total", calculo="=REDONDEAR(SUMA({tblLineas.importe}) * (1 + {$iva} / 100); 2)"),
        c("tblLineas", "rejilla", 20, 70, 700, 220, tabla="lineas", enlace="factura", editable=True, buscador=False, columnas=columnas),
        boton("Guardar", 20, 310, {"tipo": "guardar"}), boton("Nueva", 160, 310, {"tipo": "nuevo"}), boton("Borrar", 300, 310, {"tipo": "eliminar"}),
        # Todo o nada: descuenta lo vendido; si algo queda en negativo, se deshace entero.
        boton("Descontar", 440, 310, {"tipo": "transaccion", "acciones": [
            {"tipo": "por_cada", "tabla": "lineas", "filtro": donde("factura", "igual", "1"), "acciones": [
                {"tipo": "cambiar_registros", "tabla": "productos", "filtro": donde("id", "igual", "{lineas.producto}"), "valores": asigna(existencia="={productos.existencia} - {lineas.cantidad}")}]},
            {"tipo": "buscar", "tabla": "productos", "filtro": donde("existencia", "menor", "0"), "entonces": [poner("@malo", "{productos.nombre}"), {"tipo": "abrir", "formulario": "no-existe"}], "sino": []},
            poner("lblEstado", "descontado")], "error": [poner("lblEstado", "sin existencias de {malo}")]}),
        boton("Contar", 580, 310, {"tipo": "cuenta", "tabla": "lineas", "filtro": TODAS, "calculo": "sumar", "campo": "importe", "control": "@s"}, llamar("p-iva", "@con", base="{s}"), poner("lblEstado", "{s} y {con}")),
        boton("Alta", 20, 360, {"tipo": "crear_registro", "tabla": "productos", "valores": asigna(nombre="Té", precio="={$iva} / 4", existencia="5"), "control": "@$ultimo"}, poner("lblEstado", "n.º {$ultimo}")),
        boton("Detalle", 160, 360, {"tipo": "abrir", "formulario": "frmProducto", "clave": "2", "datos": asigna(lblNota="desde {txtCliente}")}),
        boton("Limpiar", 300, 360, {"tipo": "borrar_registros", "tabla": "productos", "filtro": donde("nombre", "igual", "Té")}, poner("lblEstado", "quitados {afectados}")),
        boton("Fallar", 440, 360, {"tipo": "transaccion", "acciones": [{"tipo": "borrar_registros", "tabla": "facturas", "filtro": TODAS}], "error": [nota("No se puede", "error")]}),
        boton("Respaldar", 580, 360, {"tipo": "respaldar"}), boton("Restaurar", 580, 400, {"tipo": "restaurar"}),
        boton("Usuarios", 20, 400, {"tipo": "usuarios"}), boton("Sesion", 160, 400, {"tipo": "cerrar_sesion"}), boton("Quien", 300, 400, poner("lblEstado", "{usuario} es {rol}")),
        c("lblEstado", "etiqueta", 20, 450, 500, texto="—"),
    ], "facturas")
    producto = formulario("frmProducto", "Producto", [c("txtNombre", "texto", 20, 20, campo="nombre"), c("lblNota", "etiqueta", 20, 60, 300, texto=""), c("btnListo", "boton", 20, 100, texto="Listo", clic=[{"tipo": "guardar"}, {"tipo": "cerrar"}])], "productos",
                          enMenu=False, ventana={"borde": "fija", "minimizar": False, "maximizar": False, "estado": "normal", "siempreEncima": False, "rotulo": "ambos", "apertura": "dentro", "modal": True}, alCerrarse=[poner("@$cerrado", "sí")])
    return proyecto([ficha, producto], "frmFactura",
                    variables=[{"nombre": "iva", "inicial": "16"}, {"nombre": "ultimo", "inicial": ""}, {"nombre": "cerrado", "inicial": "no"}],
                    procedimientos=[{"id": "p-iva", "nombre": "ConIva", "parametros": ["base"], "acciones": [{"tipo": "devolver", "valor": "=REDONDEAR({base} * (1 + {$iva} / 100); 2)"}]}],
                    roles=[{"id": "caja", "nombre": "Caja", "formularios": {"frmFactura": ["ver", "crear"], "frmProducto": []}, "informes": {}}])


def celda(n, fila, columna):
    return f"[data-nombre=tblLineas] tbody tr:nth-child({fila}) [data-columna={columna}] input"


def boton(n, t):
    n.clic("[data-nombre] button", t)


def etiqueta(n, t, valor, selector="input"):
    """Escribe en el campo de una etiqueta de los formularios propios del motor."""
    n.js("document.querySelectorAll('[data-e2e]').forEach(e => e.removeAttribute('data-e2e'))")
    n.cumple(f"const l = [...document.querySelectorAll('label')].find(l => l.firstChild.textContent.trim() === '{t}'); l?.querySelector('{selector}')?.setAttribute('data-e2e', '1'); return !!l", f"el campo {t}")
    if selector == "select":
        n.elige("[data-e2e]", valor)
    else:
        n.escribe("[data-e2e]", valor)


def usar_app(n):
    # La primera vez se crea quien administra.
    for t, v in (("Usuario", "jefa"), ("Nombre", "Marta"), ("Contraseña", "secreta1"), ("Repite la contraseña", "secreta1")):
        etiqueta(n, t, v)
    n.captura("d1-primero")
    n.clic("button", "Crear y entrar")
    n.espera("[data-nombre=txtCliente] input")
    boton(n, "Quien")
    texto(n, "lblEstado", "jefa es Administración")

    n.escribe("[data-nombre=txtCliente] input", "Ana")
    # Primera línea: al elegir el producto llega su precio y se calcula el importe.
    n.clic("[data-nombre=tblLineas] button", "Agregar fila")
    n.escribe(celda(n, 1, "producto"), "Que")
    n.clic(".opciones-combo [role=option]", "Queso")
    n.cumple(f"return document.querySelector(`{celda(n, 1, 'precio')}`).value === '10'", "el precio viene del producto")
    n.escribe(celda(n, 1, "cantidad"), "2")
    n.cumple(f"return document.querySelector(`{celda(n, 1, 'importe')}`).value.startsWith('20')", "el importe se calcula")
    n.cumple("return document.querySelector('[data-nombre=numTotal] input').value.replace(',', '.') === '23.2'", "el total suma las líneas con el IVA")
    n.clic("[data-nombre=tblLineas] button", "Agregar fila")
    n.escribe(celda(n, 2, "producto"), "Pan")
    n.clic(".opciones-combo [role=option]", "Pan")
    n.cumple("return document.querySelector('[data-nombre=numTotal] input').value.replace(',', '.') === '26.1'", "el total sigue a las líneas")
    n.captura("d2-factura")
    boton(n, "Guardar")
    n.espera(".nota .exito span")
    hay("SELECT cliente, total FROM facturas", [("Ana", 26.1)])
    hay("SELECT factura, producto, cantidad, precio, importe FROM lineas", [(1, 2, 2, 10, 20), (1, 1, 1, 2.5, 2.5)])

    # Los ceros intermedios no se pierden al teclear.
    n.escribe(celda(n, 1, "precio"), "10,05")
    n.escribe(celda(n, 1, "precio"), "10")
    # Cambiar una línea y quitar otra se guarda con la factura.
    n.escribe(celda(n, 1, "cantidad"), "3")
    n.clic("[data-nombre=tblLineas] tbody tr:nth-child(2) .accion button")
    boton(n, "Guardar")
    n.cumple("return document.querySelector('[data-nombre=numTotal] input').value.replace(',', '.') === '34.8'", "el total baja y sube")
    hay("SELECT cantidad, importe FROM lineas", [(3, 30)])

    boton(n, "Descontar")
    texto(n, "lblEstado", "descontado")
    assert filas("SELECT existencia FROM productos WHERE id = 2") == [(0,)]
    boton(n, "Descontar")
    texto(n, "lblEstado", "sin existencias de Queso")
    assert filas("SELECT existencia FROM productos WHERE id = 2") == [(0,)], "la transacción no se deshizo"
    boton(n, "Contar")
    texto(n, "lblEstado", "30 y 34.8")
    boton(n, "Alta")
    texto(n, "lblEstado", "n.º 4")
    assert filas("SELECT nombre, precio, existencia FROM productos WHERE id = 4") == [("Té", 4, 5)]
    boton(n, "Fallar")
    n.espera(".nota .error span", "No se puede")
    assert len(filas("SELECT 1 FROM facturas")) == 1

    # Otro formulario, con su registro y un dato.
    boton(n, "Detalle")
    n.espera("[data-nombre=lblNota]")
    texto(n, "lblNota", "desde Ana")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] input').value === 'Queso'", "abre el registro pedido")
    n.escribe("[data-nombre=txtNombre] input", "Queso duro")
    boton(n, "Listo")
    n.espera("[data-nombre=txtCliente] input")
    hay("SELECT nombre FROM productos WHERE id = 2", [("Queso duro",)])

    # La copia devuelve lo que se borre después.
    boton(n, "Respaldar")
    n.cumple("return [...document.querySelectorAll('.nota .exito')].some(e => e.textContent.includes('Copia guardada'))", "avisa de la copia")
    copias = list(Path(os.environ["VCARF_GUARDAR_EN"]).iterdir())
    assert len(copias) == 1 and copias[0].stat().st_size > 100, copias
    boton(n, "Limpiar")
    texto(n, "lblEstado", "quitados 1")
    boton(n, "Restaurar")
    n.captura("d3-restaurar")
    n.clic(".dialogo button.peligro, .dialogo .botones .principal")
    n.cumple("return [...document.querySelectorAll('.nota .exito')].some(e => e.textContent.includes('Copia restaurada'))", "avisa al restaurar")
    hay("SELECT COUNT(*) FROM productos", [(4,)])

    # Un usuario con menos permisos.
    n.espera("[data-nombre] button", "Usuarios")
    boton(n, "Usuarios")
    n.clic("button", "Usuario nuevo")
    etiqueta(n, "Usuario", "luis")
    etiqueta(n, "Contraseña", "secreta2")
    etiqueta(n, "Rol", "caja", "select")
    n.captura("d4-usuario")
    n.clic(".botones button", "Guardar")
    n.espera("td", "luis")
    n.captura("d5-usuarios")
    n.clic(".dialogo header button")
    boton(n, "Sesion")
    etiqueta(n, "Usuario", "luis")
    etiqueta(n, "Contraseña", "mala")
    n.clic("button", "Entrar")
    n.espera("[role=alert]")
    etiqueta(n, "Contraseña", "secreta2")
    n.clic("button", "Entrar")
    n.espera("[data-nombre=txtCliente] input")
    boton(n, "Quien")
    texto(n, "lblEstado", "luis es Caja")
    boton(n, "Detalle")
    n.espera(".dialogo p, .nota .error span, .nota .aviso span")
    n.captura("d6-sin-permiso")
    assert not n.busca("[data-nombre=lblNota]"), "el rol no puede ver ese formulario"
    claves = [f[0] for f in filas("SELECT name FROM sqlite_master WHERE name LIKE '%usuarios%' AND type = 'table'")]
    guardada = str(filas(f"SELECT * FROM {claves[0]}"))
    assert "secreta" not in guardada and "$argon2" in guardada, guardada


def ejecutar(p, usar, nombre):
    ruta = TMP / f"{nombre}.vcarf"
    ruta.write_text(json.dumps(p))
    n = Navegador(MOTOR, ["--proyecto", str(ruta)])
    try:
        usar(n)
    except BaseException:
        n.captura(f"fallo-{nombre}")
        raise
    finally:
        n.cerrar()


def nuevos():
    ver = lambda t: [poner("lblVe", t)]
    controles = [
        c("arbZonas", "arbol", 20, 20, 200, 160, tabla="zonas", mostrar="nombre", padre="dentro", elegirFila=ver("árbol {arbZonas.nombre}")),
        c("visProductos", "vista_lista", 240, 20, 240, 160, tabla="productos", mostrar="nombre", detalle="precio", modo="tarjetas", icono="caja", filtro=donde("precio", "mayor", "3"), elegirFila=ver("lista {visProductos.nombre}")),
        c("casColores", "casillas", 500, 20, 160, 100, opciones=["Rojo", "Verde", "Azul"], cambio=ver("casillas {casColores}")),
        c("cmbCiudad", "combo", 500, 130, 160, opciones=["Caracas", "Mérida"], cambio=ver("combo {cmbCiudad}")),
        c("txtRico", "texto_rico", 20, 200, 300, 140, cambio=ver("rico {txtRico}")),
        c("arcFoto", "archivo", 340, 200, 300, tipos=["png"], cambio=ver("archivo")),
        c("webPagina", "web", 340, 250, 300, 100, direccion=""),
        c("divPartes", "divisor", 20, 360, 460, 100, vertical=True, division=200),
        c("btnIzq", "boton", 30, 370, 100, 32, "iad", texto="Izq", dentro={"id": "divPartes", "pagina": 0}),
        c("btnDer", "boton", 240, 370, 100, texto="Der", dentro={"id": "divPartes", "pagina": 1}, ratonEntrar=ver("ratón"), arrastrable=True),
        c("lblDestino", "etiqueta", 500, 420, 160, texto="Suelta aquí", alSoltar=ver("soltado {soltado}")),
        c("btnAbrir", "boton", 640, 20, 100, texto="Abrir", clic=[abrir("frmCierre")]),
        c("txtTecla", "texto", 500, 370, 160, tecla=ver("tecla {tecla}")),
        c("lblVe", "etiqueta", 20, 480, 500, texto="—"),
    ]
    pie = {"izquierda": False, "arriba": False, "derecha": True, "abajo": True}
    base = formulario("frmBase", "Base", [c("btnBase", "boton", 640, 470, 100, 32, texto="Base", clic=ver("de la base"))], enMenu=False, alAbrirse=ver("abierto"))
    base["controles"][0]["anclas"] = pie
    f = formulario("frm", "Controles", controles, base="frmBase")
    f["alto"] = 560
    base["alAbrirse"], base["controles"][0]["clic"] = [], [poner("txtTecla", "de la base")]
    # No deja cerrar hasta que se marca la casilla.
    cierre = formulario("frmCierre", "Cierre", [c("chkListo", "casilla", 20, 20, texto="Listo"), c("lblCierre", "etiqueta", 20, 60, 200, texto="—"),
                                               c("btnCierre", "boton", 20, 100, texto="Cerrar", clic=[{"tipo": "cerrar"}])],
                        enMenu=False, alCerrarse=[si("chkListo", "no_marcado", "", [poner("lblCierre", "falta marcar"), {"tipo": "detener"}])],
                        ventana={"apertura": "dentro"})
    return proyecto([base, f, cierre], "frm", bandeja="cerrar")


def usar_nuevos(n):
    n.espera("[data-nombre=arbZonas] [role=treeitem]")
    assert n.js("return [...document.querySelectorAll('[data-nombre=arbZonas] [role=treeitem]')].map(e => [e.textContent.trim(), e.ariaLevel])") == [["Norte", "1"], ["Puerto", "2"], ["Sur", "1"]]
    n.captura("d7-controles")
    # Lo que hereda se acomoda a esta medida y puede usar sus controles.
    assert n.js("const r = document.querySelector('[data-nombre=btnBase]').getBoundingClientRect(); return [r.x, r.y]") == [640, 510]
    n.clic("[data-nombre=btnBase] button")
    n.cumple("return document.querySelector('[data-nombre=txtTecla] input').value === 'de la base'", "la acción heredada")
    n.clic("[data-nombre=arbZonas] [role=treeitem]:nth-child(2)")
    texto(n, "lblVe", "árbol Puerto")
    n.clic("[data-nombre=arbZonas] [role=treeitem]:nth-child(1) button")
    n.cumple("return document.querySelectorAll('[data-nombre=arbZonas] [role=treeitem]').length === 2", "la rama se pliega")
    n.clic("[data-nombre=visProductos] [role=option] b", "Vino")
    texto(n, "lblVe", "lista Vino")
    assert n.js("return document.querySelectorAll('[data-nombre=visProductos] [role=option]').length") == 2
    n.clic("[data-nombre=casColores] label:nth-of-type(3)")
    n.clic("[data-nombre=casColores] label:nth-of-type(1)")
    texto(n, "lblVe", "casillas Rojo; Azul")
    n.escribe("[data-nombre=cmbCiudad] input", "mer")
    n.clic(".opciones-combo [role=option]", "Mérida")
    texto(n, "lblVe", "combo Mérida")
    n.clic("[data-nombre=txtRico] [role=textbox]")
    n.js("document.execCommand('insertText', false, 'Hola'); document.execCommand('selectAll')")
    n.clic("[data-nombre=txtRico] [role=toolbar] button:nth-child(1)")
    n.cumple("return !!document.querySelector('[data-nombre=txtRico] [role=textbox] :is(b, strong)')", "la negrita se aplica")
    texto(n, "lblVe", "rico <b>Hola</b>")
    # El divisor se mueve también con el teclado.
    ancho = "return document.querySelector('[data-nombre=btnIzq]').getBoundingClientRect().width"
    antes = n.js(ancho)
    n.js("const b = document.querySelector('[data-nombre=divPartes] .barra-divisor'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}))")
    n.cumple(f"{ancho} > {antes}", "el contenido sigue al divisor")
    n.clic("[data-nombre=btnAbrir] button")
    n.clic("[data-nombre=btnCierre] button")
    texto(n, "lblCierre", "falta marcar")
    n.clic(".dialogo .cerrar")
    time.sleep(0.3)
    n.clic("[data-nombre=chkListo] input")
    n.clic("[data-nombre=btnCierre] button")
    n.cumple("return !document.querySelector('[data-nombre=btnCierre]')", "el formulario se cierra")
    n.escribe("[data-nombre=txtTecla] input", "a")
    texto(n, "lblVe", "tecla a")
    x, y = n.centro(n.espera("[data-nombre=btnDer] button"))
    n.raton([{"type": "pointerMove", "duration": 0, "x": 5, "y": 5}, {"type": "pointerMove", "duration": 40, "x": x, "y": y}])
    texto(n, "lblVe", "ratón")
    x, y = n.centro(n.espera("[data-nombre=divPartes] .barra-divisor"))
    n.arrastra([x, y], [x + 60, y])
    n.cumple(f"{ancho} > {antes} + 50", "el divisor se arrastra")
    n.captura("d8-divisor")
    n.arrastra(n.centro(n.espera("[data-nombre=btnDer] button")), n.centro(n.espera("[data-nombre=lblDestino]")))
    texto(n, "lblVe", "soltado Der")


def menu(n, titulo, opcion):
    n.clic(".barra-menu button", titulo)
    n.clic("[role^=menuitem]", opcion)


def usar_ide(n):
    n.escribe("#nombre-proyecto", "Tienda")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.clic("button", "Crear tabla")
    crear_tabla(n, "productos", [("nombre", "texto", None), ("precio", "decimal", None)])
    # Los registros se escriben en la propia tabla.
    n.clic(".datos button", "Agregar fila")
    fila = lambda i, c: f".datos tbody tr:nth-child({i}) [data-columna={c}] input"
    n.escribe(fila(1, "nombre"), "Pan")
    n.escribe(fila(1, "precio"), "2,5")
    n.js("document.activeElement.blur()")
    fin = time.time() + 8
    while sqlite3.connect(TMP / "tienda/datos.db").execute("SELECT nombre, precio FROM productos").fetchall() != [("Pan", 2.5)]:
        assert time.time() < fin, "El registro escrito en el IDE no se guarda"
        time.sleep(0.05)
    n.captura("d10-registros")

    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "facturas", [("cliente", "texto", None), ("total", "decimal", None)])
    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "lineas", [("factura", None, "facturas"), ("producto", None, "productos"), ("cantidad", "decimal", None), ("precio", "decimal", None), ("importe", "decimal", None)])
    n.clic("[data-tabla=facturas]")
    n.espera(".editor h2", "facturas")
    n.elige("[aria-label='Tabla de detalle']", "lineas")
    n.clic("button", "Generar pantallas")
    n.clic(".formularios .item", "frmFacturasFicha")
    n.espera(".hoja [data-nombre=tblLineas]")
    n.captura("d11-ficha")

    # Procedimiento con un dato y un resultado, con una parada para depurar.
    n.clic(".explorador [aria-label='Procedimiento nuevo']")
    n.elige("#proc-nombre", "Doble")
    n.clic("button", "Añadir dato")
    n.elige("[aria-label='Dato 1']", "cifra")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 1']", "poner")
    n.elige("[data-accion='1'] [aria-label=Control]", "@")
    n.escribe("[aria-label='Nombre de la variable']", "r")
    n.js("document.activeElement.blur()")
    n.escribe("[data-accion='1'] [aria-label=Valor]", "={cifra} * 2")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 2']", "devolver")
    n.escribe("[data-accion='2'] [aria-label^=Valor], [data-accion='2'] input", "{r}")
    n.clic("[aria-label='Pausar en la acción 2']")
    n.espera("[aria-label='Pausar en la acción 2'][aria-pressed=true]")
    n.captura("d12-procedimiento")

    menu(n, "Proyecto", "Variables de la aplicación")
    n.clic(".dialogo button", "Añadir variable")
    n.elige("[aria-label='Nombre de la variable 1']", "total")
    n.escribe("[aria-label='Valor inicial de total']", "7")
    n.clic(".dialogo .cerrar")

    # El formulario inicial usa el procedimiento al abrirse.
    n.clic(".formularios .item", "frmFacturas")
    n.espera(".hoja [data-nombre=tblFacturas]")
    n.elige(".propiedades .objeto", "")
    n.clic(".propiedades button[title=Eventos], .propiedades button[aria-label=Eventos]")
    n.clic(".propiedades .acciones button", "Añadir acción")
    n.elige(".propiedades [aria-label='Acción 1']", "llamar")
    n.escribe(".propiedades [data-accion='1'] [aria-label=cifra]", "{$total}")
    n.clic(".herramientas button", "Ejecutar")
    n.cumple("return document.querySelector('.depuracion .donde')?.textContent.includes('Antes de 2')", "se detiene en la segunda acción", 15)
    n.captura("d13-depurador")
    datos = n.js("return document.querySelector('.depuracion .datos').innerText")
    assert "cifra" in datos and "14" in datos and "$total" in datos, datos
    n.escribe("[aria-label='Consultar un dato o una fórmula']", "{cifra} + 1")
    n.clic(".depuracion button", "Ver")
    n.espera(".consulta b", "8")
    n.clic(".herramientas [aria-label='Paso a paso']")
    n.clic(".herramientas [aria-label=Continuar], .herramientas [aria-label=Ejecutar]")
    n.cumple("return !document.querySelector('.depuracion .donde')", "la aplicación sigue")
    n.clic(".herramientas [aria-label=Detener]")
    n.cumple("return document.querySelector('.herramientas [aria-label=Detener]').disabled", "la aplicación se detiene")

    # Columnas de las líneas.
    n.clic(".formularios .item", "frmFacturasFicha")
    n.espera(".hoja [data-nombre=tblLineas]")
    lineas = n.js("return [...document.querySelectorAll('.propiedades .objeto option')].find(o => o.textContent.startsWith('tblLineas')).value")
    n.elige(".propiedades .objeto", lineas)
    n.clic(".propiedades button[title=Propiedades], .propiedades button[aria-label=Propiedades]")
    n.clic(".propiedades button", "Orden, medida y fórmulas…")
    n.elige(".dialogo [aria-label='Añadir columna']", "=")
    n.espera(".dialogo .signos")
    n.captura("d14-formula")
    n.clic(".dialogo button", "Cancelar")
    n.captura("d15-columnas")
    n.clic(".dialogo [aria-label='Quitar calculo1']")
    n.clic(".dialogo button", "Listo")

    # Un grupo de controles se guarda y se vuelve a colocar.
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    x, y = n.js("const r = document.querySelector('.hoja').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]")
    n.arrastra(n.pieza("boton"), [x + 40, y + 48])
    n.arrastra(n.pieza("boton"), [x + 40, y + 168])
    ir = lambda px, py: {"type": "pointerMove", "duration": 40, "x": px, "y": py}
    # A tres puntos del borde de otro control, la guía lo encaja.
    n.raton([ir(x + 90, y + 180), {"type": "pointerDown", "button": 0}, ir(x + 200, y + 200), ir(x + 93, y + 220)])
    n.cumple("return document.querySelectorAll('.hoja .guia').length > 0", "se ven las guías")
    n.captura("d16-guias")
    n.raton([{"type": "pointerUp", "button": 0}])
    izquierda = "return document.querySelector('[data-nombre={}]').style.left"
    assert n.js(izquierda.format("btnBoton2")) == n.js(izquierda.format("btnBoton")), "la guía no alinea"
    n.js("document.querySelector('.hoja').focus()")
    n.teclas(CTRL, "a")
    menu(n, "Formato", "Guardar como control propio…")
    n.escribe("#nombre-plantilla", "Par")
    n.clic(".dialogo button", "Guardar")
    n.doble(n.centro(n.espera("[data-plantilla=Par]")))
    n.cumple("return document.querySelectorAll('.hoja [data-nombre^=btnBoton]').length === 4", "el control propio se coloca")

    # Otro formulario hereda del que tiene el control propio, y uno nuevo no repite sus nombres.
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.cumple("return document.querySelectorAll('.hoja [data-nombre]').length === 0", "el formulario vacío")
    n.clic(".propiedades button[title=Propiedades], .propiedades button[aria-label=Propiedades]")
    n.elige("#prop-base", n.js("return [...document.querySelectorAll('#prop-base option')].find(o => o.textContent === 'frmNuevo').value"))
    n.cumple("return document.querySelectorAll('.hoja [data-heredado]').length === 4", "se ven los controles heredados")
    n.doble(n.centro(n.espera("[data-control=boton]")))
    nuevo = n.cumple("return document.querySelector('.hoja [data-nombre]')?.dataset.nombre", "el botón propio")
    assert nuevo not in n.js("return [...document.querySelectorAll('.hoja [data-heredado]')].map(e => e.dataset.heredado)"), nuevo
    n.captura("d18-herencia")

    menu(n, "Proyecto", "Usuarios y permisos")
    n.clic("#con-usuarios")
    n.clic(".dialogo [aria-label='Eliminar: frmFacturasFicha']")
    n.captura("d17-permisos")
    n.clic(".dialogo .cerrar")
    n.clic(".herramientas [aria-label=Guardar]")
    fin = time.time() + 8
    ruta = TMP / "tienda/tienda.vcarf"
    while not (p := json.loads(ruta.read_text())).get("roles"):
        assert time.time() < fin, "El proyecto no se guarda"
        time.sleep(0.05)
    ficha = next(f for f in p["formularios"] if f["nombre"] == "frmFacturasFicha")
    assert p["roles"][0]["formularios"] == {ficha["id"]: ["ver", "crear", "cambiar"]}, p["roles"]
    lineas = next(k for k in ficha["controles"] if k["nombre"] == "tblLineas")
    assert lineas["editable"] and lineas["enlace"] == "factura", lineas
    assert p["variables"] == [{"nombre": "total", "inicial": "7"}] and p["procedimientos"][0]["parametros"] == ["cifra"], p["procedimientos"]


if __name__ == "__main__":
    os.environ["VCARF_GUARDAR_EN"] = str(TMP / "salida")
    (TMP / "salida").mkdir()
    parte = os.environ.get("VCARF_PARTE")
    try:
        if parte in (None, "app"):
            base()
            ejecutar(facturas(), usar_app, "facturas")
            print("Facturas con líneas, transacciones, procedimientos, usuarios y copias: correcto")
        if parte in (None, "controles"):
            (TMP / "datos.db").unlink(missing_ok=True)
            base()
            ejecutar(nuevos(), usar_nuevos, "controles")
            print("Controles nuevos: correcto")
        if parte in (None, "ide"):
            n = Editor(os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf"))
            try:
                usar_ide(n)
            except BaseException:
                n.captura("fallo-ide")
                raise
            finally:
                n.cerrar()
            print("Procedimientos, depurador, permisos, guías y control propio en el IDE: correcto")
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
