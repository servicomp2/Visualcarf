#!/usr/bin/env python3
"""Toma las figuras del manual manejando VisualCarf de verdad: monta el proyecto «Mi Tienda» y fotografía cada paso.

Uso: GDK_SCALE=2 xvfb-run -a -s "-screen 0 2880x1800x24" docs/libro/capturas.py preparar carpeta
     y después, a la vez si se quiere, con cada grupo: docs/libro/capturas.py grupo carpeta
Los grupos están al final. `figuras.sh` lo hace todo. Necesita lo mismo que herramientas/e2e.py, el IDE y el motor de desarrollo.
"""
import base64, io, json, os, re, shutil, sqlite3, sys, time, traceback
from pathlib import Path
from PIL import Image, ImageDraw

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
sys.path.insert(0, str(RAIZ / "herramientas"))
(GRUPO, PREPARADO), sys.argv = sys.argv[1:3], sys.argv[:1]
from e2e import CTRL, TMP, Navegador, crear_tabla  # noqa: E402

FIGURAS = AQUI / "figuras"
os.environ["VCARF_GUARDAR_EN"] = str(TMP / "guardados")
(TMP / "guardados").mkdir()
IDE = os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf")
MOTOR = os.environ.get("VCARF_MOTOR", RAIZ / "target/debug/vcarf-motor")
CARPETA = TMP / "proyectos"
CARPETA.mkdir()
BASE = CARPETA / "mi-tienda/datos.db"
fallos = []

MARCAR = """
const capa = document.createElement('div'); capa.id = 'marcas-manual'
;document.body.append(capa)
for (const [n, s, lado] of arguments[0]) {
  const e = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length)
  if (!e) throw new Error('No hay ' + s)
  const r = e.getBoundingClientRect(), d = document.createElement('div')
  const [x, y] = { ai: [r.left, r.top], ad: [r.right, r.top], c: [r.left + r.width / 2, r.top + r.height / 2], i: [r.left, r.top + r.height / 2], d: [r.right, r.top + r.height / 2], b: [r.left + r.width / 2, r.bottom], a: [r.left + r.width / 2, r.top] }[lado ?? 'ai']
  d.textContent = n
  Object.assign(d.style, { position: 'fixed', left: Math.max(2, Math.min(innerWidth - 26, x - 12)) + 'px', top: Math.max(2, Math.min(innerHeight - 26, y - 12)) + 'px', width: '24px', height: '24px', borderRadius: '50%',
    background: '#FFBE45', color: '#162E33', font: '700 14px/24px "IBM Plex Sans"', textAlign: 'center', zIndex: 2147483647, boxShadow: '0 0 0 2px #fff, 0 1px 5px #0006', pointerEvents: 'none' })
  capa.append(d)
}"""


class Camara(Navegador):
    def foto(self, nombre, selector=None, marcas=(), margen=0, hasta=None):
        """Guarda la ventana, o solo lo que ocupan los elementos del selector."""
        # Sin avisos pasajeros ni cursor parpadeando.
        self.js("document.querySelectorAll('.nota .cerrar').forEach((b) => b.click())")
        time.sleep(0.45)
        if marcas:
            self.js(MARCAR, [list(m) for m in marcas])
            time.sleep(0.15)
        # Espera a que lo último esté pintado: si no, la captura puede salir con lo anterior.
        self.js("window.pintado = false; document.body.style.outline = '1px solid transparent'; requestAnimationFrame(() => requestAnimationFrame(() => { document.body.style.outline = ''; requestAnimationFrame(() => (window.pintado = true)) }))")
        self.cumple("return window.pintado", "el dibujo")
        self._pedir("GET", "/screenshot")
        time.sleep(0.15)
        img = Image.open(io.BytesIO(base64.b64decode(self._pedir("GET", "/screenshot")))).convert("RGB")
        ancho, alto = self.js("return [innerWidth, innerHeight]")
        escala = img.width / ancho
        if selector:
            x0, y0, x1, y1 = self.js("""const r = [...document.querySelectorAll(arguments[0])].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect())
                if (!r.length) throw new Error('No hay ' + arguments[0])
                return [Math.min(...r.map((q) => q.left)), Math.min(...r.map((q) => q.top)), Math.max(...r.map((q) => q.right)), Math.max(...r.map((q) => q.bottom))]""", selector)
            if hasta:
                y1 = min(y1, y0 + hasta)
            caja = [max(0, x0 - margen), max(0, y0 - margen), min(ancho, x1 + margen), min(alto, y1 + margen)]
            img = img.crop([round(v * escala) for v in caja])
            if selector == ".dialogo":  # Las esquinas redondas dejan ver el fondo oscuro.
                borde = Image.new("L", img.size, 0)
                ImageDraw.Draw(borde).rounded_rectangle((0, 0, img.width - 1, img.height - 1), 9 * escala, fill=255)
                img = Image.composite(img, Image.new("RGB", img.size, "white"), borde)
        if marcas:
            self.js("document.getElementById('marcas-manual')?.remove()")
        img.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(FIGURAS / f"{nombre}.png", optimize=True)
        print("  figura", nombre, img.size, flush=True)

    def menu(self, titulo, opcion):
        self.clic(".barra-menu button", titulo)
        self.clic("[role^=menuitem]", opcion)

    def control(self, nombre):
        """Elige un control en la lista de Propiedades. Vacío, el formulario."""
        if not nombre:
            return self.elige(".propiedades .objeto", "")
        v = self.cumple(f"return [...document.querySelectorAll('.propiedades .objeto option')].find((o) => o.textContent.startsWith('{nombre}:') || o.textContent === '{nombre}')?.value", nombre)
        self.elige(".propiedades .objeto", v)

    def pestana(self, cual):
        self.clic(f".propiedades button[aria-label={cual}], .propiedades button[title={cual}]")

    def hoja(self):
        return self.js("const r = document.querySelector('.hoja').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]")

    def suelta(self, pieza, x, y):
        hx, hy = self.hoja()
        self.arrastra(self.pieza(pieza), [hx + x, hy + y])

    def nombra(self, nombre, texto=None):
        self.escribe("#prop-nombre", nombre)
        self.js("document.activeElement.blur()")
        if texto is not None:
            self.escribe("#prop-texto", texto)
            self.js("document.activeElement.blur()")

    def quita_foco(self):
        self.js("document.activeElement?.blur()")


def escena(f):
    def hacer(n):
        print(f.__name__, flush=True)
        try:
            f(n)
        except BaseException as e:
            fallos.append(f.__name__)
            print("  FALLO", str(e).split("\n")[0], [q.lineno for q in traceback.extract_tb(e.__traceback__) if "capturas" in q.filename], flush=True)
            img = base64.b64decode(n._pedir("GET", "/screenshot"))
            (TMP.parent / f"manual-fallo-{f.__name__}.png").write_bytes(img)
            print("captura del fallo en", TMP.parent / f"manual-fallo-{f.__name__}.png", flush=True)
            if isinstance(e, KeyboardInterrupt):
                raise
    return hacer


def explorador(n, texto):
    n.clic(".explorador .item", texto)


def sql(*ordenes):
    con = sqlite3.connect(BASE)
    for o in ordenes:
        con.executescript(o)
    con.commit(), con.close()


@escena
def inicio(n):
    n.cumple("return document.querySelector('h1 img')?.complete", "el icono")
    n.foto("inicio", ".abrir, form", margen=24, marcas=[(1, ".abrir .btn", "i"), (2, ".abrir .btn:nth-of-type(2)", "i"), (3, "#nombre-proyecto", "i"), (4, "#carpeta-proyecto", "i"), (5, "form fieldset, form [type=radio]", "ai"), (6, "form .principal", "i")])
    n.escribe("#nombre-proyecto", "Mi Tienda")
    n.escribe("#carpeta-proyecto", str(CARPETA))
    n.clic("button", "Crear proyecto")
    n.espera(".explorador")
    n.foto("proyecto-vacio")


@escena
def tablas(n):
    n.clic("button", "Crear tabla")
    n.escribe("#tabla-nombre", "clientes")
    for i, (campo, tipo) in enumerate([("nombre", "texto"), ("telefono", "texto"), ("correo", "texto"), ("ciudad", "texto"), ("activo", "booleano")], start=2):
        if i > 2:
            n.clic("button", "Añadir campo")
        n.escribe(f"tbody tr:nth-child({i}) input[aria-label^=Nombre]", campo)
        n.elige(f"tbody tr:nth-child({i}) select[aria-label=Tipo]", tipo)
    n.clic("tbody tr:nth-child(2) input[aria-label=Obligatorio]")
    n.quita_foco()
    n.foto("tabla-nueva", ".editor form", marcas=[(1, "#tabla-nombre", "d"), (2, "tbody tr:nth-child(2) input", "i"), (3, "tbody tr:nth-child(2) select[aria-label=Tipo]", "a"), (4, "tbody tr:nth-child(2) input[aria-label=Obligatorio]", "a"), (5, ".editor form button.principal", "d")], margen=14)
    n.clic("button", "Crear tabla")
    n.espera(".editor h2", "clientes")
    n.clic(".datos button", "Agregar fila")
    fila = lambda i, c: f".datos tbody tr:nth-child({i}) [data-columna={c}] input"
    for c, v in (("nombre", "Ana Pérez"), ("telefono", "0414 555 1020"), ("correo", "ana@correo.com"), ("ciudad", "Mérida")):
        n.escribe(fila(1, c), v)
    n.quita_foco()
    time.sleep(0.6)
    n.foto("registros-primero", ".editor", hasta=260)


@escena
def primera_app(n):
    n.clic("button", "Generar pantallas")
    n.espera(".hoja [data-nombre=tblClientes]")
    n.foto("ide-partes", marcas=[(1, ".barra-menu button:last-of-type", "d"), (2, ".herramientas [aria-label='Enviar al fondo']", "d"), (3, "aside.izquierda h2 button", "i"), (4, ".documentos", "c"), (5, ".explora h2 button", "i"), (6, ".props h2 button", "i"), (7, ".ide > footer", "c")])
    n.foto("listado-diseno", ".ventana")
    explorador(n, "frmClientesFicha")
    n.espera(".hoja [data-nombre=txtNombre]")
    n.foto("ficha-diseno", ".ventana")
    n.clic(".herramientas [aria-label=Guardar]")


@escena
def mas_tablas(n):
    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "productos", [("nombre", "texto", None), ("precio", "decimal", None), ("existencia", "entero", None)])
    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "facturas", [("cliente", None, "clientes"), ("fecha", "fecha", None), ("total", "decimal", None)])
    n.clic(".explorador [aria-label='Tabla nueva']")
    n.escribe("#tabla-nombre", "lineas")
    for i, (campo, tipo, otra) in enumerate([("factura", None, "facturas"), ("producto", None, "productos"), ("cantidad", "entero", None), ("precio", "decimal", None), ("importe", "decimal", None)], start=2):
        if i > 2:
            n.clic("button", "Añadir campo")
        n.escribe(f"tbody tr:nth-child({i}) input[aria-label^=Nombre]", campo)
        n.elige(f"tbody tr:nth-child({i}) select[aria-label^=Se]" if otra else f"tbody tr:nth-child({i}) select[aria-label=Tipo]", otra or tipo)
    n.quita_foco()
    n.foto("tabla-relacion", ".editor form", marcas=[(1, "tbody tr:nth-child(2) select[aria-label^=Se]", "d"), (2, "tbody tr:nth-child(3) select[aria-label^=Se]", "d")], margen=14)
    n.clic("button", "Crear tabla")
    n.espera(".editor h2", "lineas")
    n.clic(".pestanas button", "Estructura")
    n.espera(".estructura")
    n.foto("estructura", ".editor", marcas=[(1, ".pestanas button:nth-child(2)", "a"), (2, "[aria-label='Al borrar el relacionado de factura']", "a"), (3, "[aria-label='Campo nuevo']", "i"), (4, ".estructura .indice", "ai")])
    n.elige("[aria-label='Al borrar el relacionado de factura']", "cascada")
    time.sleep(0.8)
    sql("DELETE FROM clientes;",
        "INSERT INTO clientes (id,nombre,telefono,correo,ciudad,activo) VALUES (1,'Ana Pérez','0414 555 1020','ana@correo.com','Mérida',1),(2,'Luis Rojas','0412 555 3344','luis@correo.com','Caracas',1),(3,'Carla Ibáñez','0416 555 7788','carla@correo.com','Valencia',1),(4,'Bruno Peña','0424 555 9012','bruno@correo.com','Mérida',0),(5,'Marta Díaz','0414 555 6677','marta@correo.com','Maracay',1),(6,'José Lara','0412 555 2211','jose@correo.com','Caracas',1);",
        "INSERT INTO productos (id,nombre,precio,existencia) VALUES (1,'Café molido 500 g',6.5,40),(2,'Azúcar 1 kg',1.35,120),(3,'Harina de maíz 1 kg',1.2,200),(4,'Queso blanco 1 kg',7.9,15),(5,'Aceite 1 L',3.25,60),(6,'Chocolate 200 g',4.1,8);")
    con = sqlite3.connect(BASE)
    nl = 1
    precios = {1: 650, 2: 135, 3: 120, 4: 790, 5: 325, 6: 410}
    for i in range(1, 37):
        lineas = [(1 + (i * 5 + k * 2) % 6, 1 + (i + k) % 5) for k in range(1 + i % 3)]
        total = sum(precios[p] * c for p, c in lineas) / 100
        con.execute("INSERT INTO facturas VALUES (?,?,?,?)", (i, 1 + (i * 7) % 6, f"2026-{1 + (i - 1) // 3:02}-{1 + (i * 9) % 27:02}", total))
        for p, c in lineas:
            con.execute("INSERT INTO lineas VALUES (?,?,?,?,?,?)", (nl, i, p, c, precios[p] / 100, precios[p] * c / 100))
            nl += 1
    con.commit(), con.close()
    n.clic(".explorador [aria-label=Actualizar]")
    time.sleep(0.6)


@escena
def registros(n):
    n.clic("[data-tabla=clientes]")
    n.espera(".editor h2", "clientes")
    n.clic(".pestanas button", "Registros")
    n.cumple("return document.querySelectorAll('.datos tbody tr').length >= 6", "seis clientes")
    n.foto("registros", ".editor", marcas=[(1, ".datos [aria-label=Buscar]", "i"), (2, ".datos th button[title='Ordenar por ciudad']", "c"), (3, ".datos [aria-label='Filtrar ciudad']", "a"), (4, ".datos [aria-label='Marcar la fila 2']", "i")], hasta=430)
    n.clic(".datos [aria-label='Filtrar ciudad']")
    n.escribe(".filtro input", "Mérida")
    n.foto("filtro-columna", ".filtro")
    n.clic(".filtro button", "Filtrar")
    time.sleep(0.5)
    n.clic(".datos button", "Exportar…")
    n.espera("#exportar-formato")
    n.foto("exportar", ".dialogo")
    n.clic(".dialogo button", "Cancelar")
    n.clic(".datos .filtros button")
    n.clic(".editor header button", "Más ▾")
    n.foto("tabla-mas", "[role=menu]")
    n.js("document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))")
    n.js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))")


@escena
def importar(n):
    (TMP / "guardados/importar.csv").write_text("Nombre;Teléfono;Correo;Ciudad\nRosa Gil;0414 555 8080;rosa@correo.com;Mérida\nPedro Sosa;0412 555 4040;pedro@correo.com;Coro\n", encoding="utf-8")
    n.menu("Base de datos", "Importar datos…")
    n.espera(".dialogo h2", "Importar datos")
    n.foto("importar-1", ".dialogo")
    n.clic(".dialogo button", "Elegir archivo…")
    n.espera("#importar-nombre")
    destino = n.js("return [...document.querySelectorAll('.dialogo select')].find((s) => [...s.options].some((o) => o.textContent.trim() === 'Una tabla nueva')).id")
    n.elige(f"#{destino}", "clientes")
    time.sleep(0.5)
    n.foto("importar-2", ".dialogo")


@escena
def diagrama(n):
    if n.busca(".dialogo .cerrar"):
        n.clic(".dialogo .cerrar")
    n.menu("Base de datos", "Diagrama de tablas")
    n.espera(".editor button", "Ordenar")
    n.clic(".editor button", "Ordenar")
    n.clic(".editor button", "Ver todo")
    time.sleep(0.4)
    n.foto("diagrama", ".editor", hasta=430)


@escena
def consulta(n):
    n.clic(".explorador [aria-label='Consulta nueva']")
    n.elige("[aria-label='Añadir una tabla']", "facturas")
    time.sleep(0.3)
    n.elige("[aria-label='Añadir una tabla']", "clientes")
    time.sleep(0.5)
    for t, c in (("clientes", "nombre"), ("facturas", "total")):
        n.js("[...document.querySelector(`.fuentes section[aria-label=${arguments[0]}]`).querySelectorAll('.campos label')].find((l) => l.textContent.trim() === arguments[1]).querySelector('input').click()", t, c)
        time.sleep(0.4)
    n.elige("[aria-label='Cálculo de total']", "sumar")
    n.js("const e = document.querySelector('[aria-label=\"Nombre de la consulta\"]'); e.value = 'compras_por_cliente'; e.dispatchEvent(new Event('change', {bubbles: true}))")
    time.sleep(1)
    n.foto("consulta", ".editor")


@escena
def base(n):
    n.menu("Base de datos", "Administrar la base de datos")
    n.espera(".editor button", "Compactar la base")
    n.foto("administrar", ".editor", hasta=640)


@escena
def disenar(n):
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    n.suelta("etiqueta", 40, 40)
    n.nombra("lblSaludo", "¿Cómo te llamas?")
    n.suelta("texto", 40, 72)
    n.nombra("txtNombre")
    n.suelta("boton", 40, 120)
    n.nombra("btnSaludar", "Saludar")
    n.foto("propiedades", ".propiedades", marcas=[(1, ".propiedades .objeto", "c"), (2, ".propiedades button[title=Propiedades], .propiedades button[aria-label=Propiedades]", "b"), (3, ".propiedades button[title=Eventos], .propiedades button[aria-label=Eventos]", "b")])
    n.foto("saludo-diseno", ".ventana", hasta=300)
    n.pestana("Eventos")
    n.foto("eventos", ".propiedades")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 1']", "mensaje")
    n.escribe("[data-accion='1'] [aria-label=Título]", "Saludo")
    n.escribe("[data-accion='1'] [aria-label=Mensaje]", "¡Hola, {txtNombre}!")
    n.quita_foco()
    n.foto("accion-mensaje", ".propiedades .acciones", hasta=230)
    n.control("")
    n.pestana("Propiedades")
    n.nombra("frmSaludo")
    n.escribe("#prop-titulo", "Saludo")
    n.elige("#prop-ancho", "420")
    n.elige("#prop-alto", "200")
    n.quita_foco()
    n.foto("propiedades-formulario", ".propiedades")


@escena
def alinear(n):
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    n.suelta("boton", 60, 60)
    n.suelta("texto", 60, 140)
    hx, hy = n.hoja()
    ir = lambda px, py: {"type": "pointerMove", "duration": 40, "x": hx + px, "y": hy + py}
    n.raton([ir(100, 150), {"type": "pointerDown", "button": 0}, ir(140, 160), ir(103, 200)])
    n.cumple("return document.querySelectorAll('.hoja .guia').length > 0", "las guías")
    n.foto("guias", ".ventana", hasta=330)
    n.raton([{"type": "pointerUp", "button": 0}])
    n.clic(".barra-menu button", "Formato")
    n.foto("menu-formato", ".barra-menu, [role=menu]", margen=4)
    n.js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))")
    n.js("document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))")


@escena
def controles(n):
    """Un formulario con cada familia de controles, para las figuras del capítulo de controles."""
    grupos = {
        "comunes": [("boton", 24, 24), ("etiqueta", 24, 72), ("enlace", 24, 104), ("casilla", 24, 136), ("interruptor", 24, 176), ("opciones", 232, 24), ("lista_visible", 232, 128), ("casillas", 456, 24), ("lista", 456, 200), ("combo", 24, 272), ("archivo", 456, 272)],
        "textos": [("texto", 24, 24), ("solo_numeros", 24, 72), ("contrasena", 24, 120), ("mascara", 24, 168), ("correo", 24, 216), ("telefono", 24, 264), ("texto_largo", 320, 24), ("texto_rico", 320, 144)],
        "numeros": [("numero", 24, 24), ("deslizador", 24, 72), ("progreso", 24, 120), ("fecha", 24, 160), ("hora", 24, 208), ("fecha_hora", 24, 256), ("color", 24, 304), ("calendario", 320, 24)],
        "contenedores": [("panel", 24, 24), ("grupo", 376, 24), ("pestanas", 24, 248)],
    }
    for nombre, piezas in grupos.items():
        n.clic(".herramientas [aria-label='Formulario nuevo']")
        n.espera(".ventana > .barra")
        time.sleep(0.3)
        n.control("")
        n.elige("#prop-alto", "560" if nombre == "contenedores" else "360")
        n.quita_foco()
        for id, x, y in piezas:
            n.suelta(id, x, y)
            time.sleep(0.05)
        n.control("")
        n.foto(f"controles-{nombre}", ".ventana")
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra")
    time.sleep(0.3)
    n.suelta("menu", 100, 100)
    n.clic(".dialogo button", "Empezar con los habituales")
    n.foto("editor-menu", ".dialogo")
    n.clic(".dialogo button", "Aceptar")
    n.suelta("barra_estado", 100, 100)
    n.suelta("temporizador", 100, 100)
    n.control("")
    n.foto("bandeja", ".ventana, .bandeja")


@escena
def factura(n):
    n.clic("[data-tabla=facturas]")
    n.espera(".editor h2", "facturas")
    n.elige("[aria-label='Tabla de detalle']", "lineas")
    n.foto("generar-lineas", ".editor header")
    n.clic("button", "Generar pantallas")
    explorador(n, "frmFacturasFicha")
    n.espera(".hoja [data-nombre=tblLineas]")
    n.foto("factura-diseno", ".ventana")
    n.control("tblLineas")
    n.clic(".propiedades button", "Orden, medida y fórmulas…")
    n.espera(".dialogo h2")
    n.foto("columnas", ".dialogo")
    n.clic(".dialogo button", "Listo")
    n.clic("[data-tabla=productos]")
    n.espera(".editor h2", "productos")
    n.clic("button", "Generar pantallas")
    n.espera(".hoja [data-nombre=tblProductos]")


@escena
def logica(n):
    explorador(n, "frmProductosFicha")
    n.espera(".hoja [data-nombre=numExistencia]")
    n.control("numExistencia")
    n.pestana("Propiedades")
    n.clic(".propiedades button", "Añadir regla")
    n.elige("[aria-label='Regla 1']", "mayor_igual")
    n.escribe("[aria-label='Valor de la regla 1']", "0")
    n.escribe("[aria-label='Mensaje de la regla 1']", "La existencia no puede ser negativa.")
    n.quita_foco()
    n.js("document.querySelector(\"[aria-label='Regla 1']\").scrollIntoView({block: 'center'})")
    n.foto("regla", ".propiedades")
    # Si… si no…, en la ventana grande.
    explorador(n, "frmSaludo")
    n.espera(".hoja [data-nombre=btnSaludar]")
    n.control("btnSaludar")
    n.pestana("Eventos")
    n.clic(".propiedades button", "Editar en una ventana")
    n.elige(".dialogo [aria-label='Acción 1']", "si")
    if not n.busca(".dialogo [data-accion='1'] [aria-label='Dato 1']"):
        n.clic(".dialogo [data-accion='1'] .condiciones .mas")
    dato = n.cumple("return [...document.querySelectorAll(\".dialogo [data-accion='1'] [aria-label='Dato 1'] option\")].find((o) => o.textContent === 'txtNombre')?.value", "txtNombre")
    n.elige(".dialogo [data-accion='1'] [aria-label='Dato 1']", dato)
    n.elige(".dialogo [data-accion='1'] [aria-label='Comparación 1']", "vacio")
    n.clic(".dialogo [data-accion='1'] [data-rama=entonces] button.mas")
    n.elige(".dialogo [aria-label='Acción 1a.1']", "mensaje")
    n.escribe(".dialogo [data-accion='1a.1'] [aria-label=Mensaje]", "Escribe tu nombre.")
    n.clic(".dialogo [data-accion='1'] [data-rama=sino] button.mas")
    n.elige(".dialogo [aria-label='Acción 1b.1']", "mensaje")
    n.escribe(".dialogo [data-accion='1b.1'] [aria-label=Mensaje]", "¡Hola, {txtNombre}!")
    n.quita_foco()
    n.foto("si-sino", ".dialogo")
    n.clic(".dialogo button", "Listo")


@escena
def formula(n):
    explorador(n, "frmSaludo")
    n.espera(".hoja [data-nombre=lblSaludo]")
    n.control("lblSaludo")
    n.pestana("Propiedades")
    n.js("""const b = [...document.querySelectorAll('.propiedades button')].find((b) => /fórmula|fx/i.test((b.title || '') + (b.ariaLabel || '') + b.textContent)); b.click()""")
    n.espera(".dialogo .signos")
    n.foto("editor-formula", ".dialogo")
    n.clic(".dialogo button", "Cancelar")


@escena
def procedimiento(n):
    n.clic(".explorador [aria-label='Procedimiento nuevo']")
    n.elige("#proc-nombre", "PrecioConIva")
    n.clic("button", "Añadir dato")
    n.elige("[aria-label='Dato 1']", "precio")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 1']", "devolver")
    n.escribe("[data-accion='1'] input.campo", "=REDONDEAR({precio} * 1,16; 2)")
    n.quita_foco()
    n.foto("procedimiento", ".editor", hasta=380)
    explorador(n, "frmSaludo")
    n.espera(".hoja [data-nombre=btnSaludar]")
    n.control("btnSaludar")
    n.pestana("Eventos")
    n.clic("[aria-label='Pausar en la acción 1']")
    n.control("")
    n.pestana("Propiedades")


@escena
def grafico(n):
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    time.sleep(0.3)
    n.pestana("Propiedades")
    n.nombra("frmResumen")
    n.escribe("#prop-titulo", "Resumen")
    n.elige("#prop-ancho", "760")
    n.elige("#prop-alto", "360")
    n.quita_foco()
    n.suelta("grafico", 24, 24)
    n.escribe("#prop-texto", "Ventas por mes")
    for rotulo, valor in [("tabla", "facturas"), ("grafico-grupo", "fecha"), ("grafico-calculo", "sumar"), ("grafico-campo", "total")]:
        n.elige(f"#prop-{rotulo}", valor)
        time.sleep(0.15)
    n.elige("#prop-ancho", "712")
    n.elige("#prop-alto", "312")
    n.quita_foco()
    time.sleep(1)
    n.foto("grafico", ".ventana, .propiedades")


@escena
def informe(n):
    n.clic(".explorador [aria-label='Informe nuevo']")
    n.espera(".dialogo h2", "Informe nuevo")
    n.elige(".dialogo label select", "facturas")
    n.escribe(".dialogo label input.campo", "Ventas por cliente")
    n.clic(".dialogo .mas", "Añadir grupo")
    n.elige("[aria-label='Agrupar por 1']", "cliente")
    n.foto("informe-asistente", ".dialogo")
    n.clic(".dialogo button", "Crear informe")
    n.espera("[data-seccion=grupo0]")
    n.foto("informe-diseno", marcas=[(1, ".modo", "i"), (2, "[data-seccion=titulo]", "ai"), (3, "[data-seccion=grupo0]", "ai"), (4, "[data-seccion=detalle]", "ai"), (5, ".explorador", "i")])
    n.clic(".modo button", "Vista previa")
    n.espera(".visor [data-pagina='1']")
    time.sleep(0.6)
    n.foto("informe-previa", ".visor")
    n.clic(".visor [aria-label='Cerrar la vista previa']")
    n.clic(".modo button", "Tabla, grupos, orden y filtro")
    n.clic(".lista .mas", "Pedir un dato")
    n.js("const e = document.querySelector(\"[aria-label='Nombre del dato 1']\"); e.value = 'desde'; e.dispatchEvent(new Event('change', {bubbles: true}))")
    n.elige("[aria-label='Clase de dato 1']", "fecha")
    n.js("const e = document.querySelector(\"[aria-label='Pregunta 1']\"); e.value = '¿Desde qué fecha?'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".condiciones .mas", "Solo los que cumplan…")
    n.elige("[aria-label='Campo 1']", "fecha")
    n.elige("[aria-label='Comparación 1']", "mayor_igual")
    n.elige("[aria-label^='Insertar un dato en: Valor 1']", "desde")
    n.quita_foco()
    n.foto("informe-datos", ".propiedades")


@escena
def usuarios(n):
    n.menu("Proyecto", "Usuarios y permisos")
    n.espera(".dialogo")
    n.js("document.querySelector('.dialogo section input[type=checkbox]').click()")
    time.sleep(0.3)
    n.clic(".dialogo button", "Rol nuevo")
    time.sleep(0.3)
    n.foto("usuarios", ".dialogo")
    n.clic(".dialogo nav button", "Variables")
    n.clic(".dialogo button", "Añadir variable")
    n.elige("[aria-label='Nombre de la variable 1']", "iva")
    n.escribe("[aria-label='Valor inicial de iva']", "16")
    n.quita_foco()
    n.foto("variables", ".dialogo")
    n.clic(".dialogo nav button", "Aplicación")
    n.foto("config-aplicacion", ".dialogo")
    n.clic(".dialogo nav button", "Diseñador")
    n.foto("config-disenador", ".dialogo")
    n.clic(".dialogo nav button", "Base de datos")
    n.js("document.querySelector('.dialogo input[type=radio][value=postgres]').click()")
    time.sleep(0.3)
    n.foto("config-conexion", ".dialogo")
    n.clic(".dialogo nav button", "Entorno")
    n.foto("config-entorno", ".dialogo", marcas=[(1, ".dialogo fieldset:last-of-type", "ai")])
    n.clic(".dialogo .cerrar")


@escena
def ordenes_sql(n):
    n.menu("Base de datos", "Órdenes SQL")
    n.escribe("[aria-label='Orden SQL']", "SELECT ciudad, COUNT(*) AS cuantos FROM clientes GROUP BY ciudad ORDER BY cuantos DESC")
    n.clic(".editor button", "Ejecutar")
    n.cumple("return document.querySelectorAll('.editor table tbody tr').length > 2", "el resultado")
    n.foto("sql", ".editor", hasta=420)


@escena
def codigo(n):
    n.clic(".modulos .item", "Módulo nuevo")
    n.espera("#codigo")
    teclea = lambda t: n._pedir("POST", f"/element/{n.espera('#codigo')['element-6066-11e4-a52e-4f735466cecf']}/value", {"text": t.replace("\n", "\ue007")})
    teclea("Public Function ConIva(precio As Decimal) As Decimal\nReturn Round(precio * 1.16, 2)")
    n.elige("#modulo-nombre", "Calculos")
    n.quita_foco()
    time.sleep(0.6)
    n.foto("codigo-modulo", ".editor-codigo", hasta=200)
    explorador(n, "frmProductosFicha")
    n.espera(".hoja [data-nombre=numPrecio]")
    n.suelta("boton", 300, 40)
    n.nombra("btnIva", "Precio con IVA")
    n.js("document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'F7', bubbles: true, cancelable: true}))")
    n.cumple("return document.querySelector('#codigo')?.value.includes('btnIva_Click')", "la rutina del botón")
    teclea("Dim total As Decimal(12, 2)\nIf numPrecio.Value = 0 Then\nMsgBox \"Escribe el precio.\"\nExit Sub\nEnd If\ntotal = Calculos.ConIva(numPrecio.Value)\nMsgB")
    n.espera(".opciones [aria-selected=true]")
    n.foto("codigo-editor", ".editor-codigo", marcas=[(1, "#codigo-objeto", "b"), (2, "#codigo-evento", "b"), (3, ".margen [data-linea='5']", "c"), (4, ".opciones", "ad")], hasta=400)
    teclea("\n \"Con IVA: \" & Format(total, \"#,##0.00\")")
    time.sleep(0.6)
    linea = n.js("return document.querySelector('#codigo').value.split('\\n').findIndex((l) => l.includes('Calculos.ConIva')) + 1")
    n.clic(f".margen [data-linea='{linea}']")
    n.clic(".herramientas [aria-label=Guardar]")
    time.sleep(0.6)


@escena
def depurar(n):
    explorador(n, "frmSaludo")
    n.espera(".hoja [data-nombre=btnSaludar]")
    n.control("")
    n.pestana("Eventos")
    n.js("document.querySelector('.propiedades .acciones button:last-of-type').scrollIntoView()")
    n.clic(".propiedades .acciones button", "Añadir acción")
    n.elige(".propiedades [aria-label='Acción 1']", "poner")
    time.sleep(0.2)
    n.js("""const s = document.querySelector(".propiedades [data-accion='1'] [aria-label=Control]"); s.value = [...s.options].find((o) => o.textContent === 'txtNombre').value; s.dispatchEvent(new Event('change', {bubbles: true}))""")
    n.escribe(".propiedades [data-accion='1'] [aria-label=Valor]", "Ana")
    n.clic(".propiedades [aria-label='Pausar en la acción 1']")
    n.pestana("Propiedades")
    n.js("const e = document.querySelector('#prop-inicio'); if (!e.checked) e.click()")
    n.clic(".herramientas button", "Ejecutar")
    n.cumple("return !!document.querySelector('.depuracion .donde')", "la parada", 20)
    time.sleep(0.5)
    n.foto("depurador", marcas=[(1, ".herramientas [aria-label=Continuar]", "b"), (2, ".herramientas [aria-label='Paso a paso']", "b"), (3, ".depuracion .datos", "ai"), (4, ".depuracion form", "ai"), (5, ".depuracion .salida", "ai")])
    n.clic(".herramientas [aria-label=Detener]")
    time.sleep(0.5)


@escena
def generar(n):
    n.clic("button", "Generar aplicación")
    n.espera("#carpeta-salida")
    n.escribe("#carpeta-salida", "/home/ana/Aplicaciones")
    n.quita_foco()
    n.foto("generar", ".dialogo")
    n.js("[...document.querySelectorAll('.dialogo summary')].forEach((s) => s.click())")
    time.sleep(0.3)
    n.foto("generar-datos", ".dialogo")
    n.clic(".dialogo .cerrar")


@escena
def asistente(n):
    n.menu("Herramientas", "Asistente")
    n.espera("[aria-label=Asistente]")
    time.sleep(0.5)
    n.foto("asistente", ".asiste", hasta=320)
    n.menu("Herramientas", "Asistente")
    n.menu("Ver", "Lista de errores")
    time.sleep(0.5)
    n.foto("errores")
    n.menu("Ayuda", "Acerca de VisualCarf")
    n.foto("acerca", ".dialogo")
    n.clic(".dialogo .cerrar")


def aplicacion():
    """La tienda y el saludo, en marcha."""
    guardado = CARPETA / "mi-tienda/mi-tienda.vcarf"
    p = json.loads(guardado.read_text())
    f = lambda nombre: next(f for f in p["formularios"] if f["nombre"] == nombre)
    for o in p["formularios"]:
        o["enMenu"] = o["nombre"] in ("frmClientes", "frmProductos", "frmFacturas", "frmResumen")
    p["inicio"] = f("frmClientes")["id"]
    from e2e_codigo import traducir
    shutil.copy(BASE, TMP / "datos.db")
    ruta = traducir(p, "tienda.vcarf")

    def abrir(ruta):
        n = Camara(MOTOR, ["--proyecto", str(ruta)])
        n.espera("main button, .hoja button, button")
        return n
    n = abrir(ruta)
    try:
        n.cumple("return document.querySelectorAll('tbody tr').length >= 6", "los clientes")
        n.foto("app-listado")
        n.clic("nav button", "Facturas")
        n.cumple("return document.querySelectorAll('tbody tr').length > 5", "las facturas")
        n.doble(n.centro(n.espera("tbody tr:nth-child(3) td")))
        n.ventana(2)
        n.cumple("return document.querySelectorAll('[data-nombre=tblLineas] tbody tr').length > 0", "las líneas")
        time.sleep(0.5)
        n.foto("app-factura")
        n.js("setTimeout(() => [...document.querySelectorAll('button')].find((b) => /Cerrar|Cancelar|Volver/.test(b.textContent)).click(), 100)")
        n.ventana(1)
        n.clic("nav button", "Resumen")
        time.sleep(1.8)
        n.foto("app-resumen")
        n.clic("nav button", "Productos")
        n.cumple("return document.querySelectorAll('tbody tr').length >= 6", "los productos")
        n.clic("main button", "Nuevo")
        n.ventana(2)
        n.escribe("[aria-label=numExistencia], [data-nombre=numExistencia] input", "-4")
        n.clic("button", "Guardar")
        # El motivo se ve con el cursor en el control; sin gestor de ventanas, la aplicación no llega a tenerlo.
        n.js("document.querySelector('.motivo').style.display = 'block'")
        time.sleep(0.6)
        n.foto("app-validacion")
    except BaseException:
        traceback.print_exc()
        fallos.append("aplicacion")
        n.foto("../fallo-app")
    finally:
        n.cerrar()
    p["inicio"] = f("frmSaludo")["id"]
    for o in p["formularios"]:
        o["enMenu"] = o["nombre"] == "frmSaludo"
    for c in f("frmSaludo")["controles"]:
        for a in c.get("clic") or []:
            a.pop("pausa", None)
    n = abrir(traducir(p, "saludo.vcarf"))
    try:
        n.escribe("[data-nombre=txtNombre] input", "Ana")
        n.clic("button", "Saludar")
        n.espera(".dialogo p")
        n.foto("app-saludo")
    except BaseException:
        traceback.print_exc()
        fallos.append("saludo")
    finally:
        n.cerrar()


def activar(n, *que):
    """Las opciones avanzadas de Configuración: el código y las órdenes SQL."""
    n.clic(".herramientas [aria-label=Configuración]")
    for q in que:
        n.js("const e = [...document.querySelectorAll('.dialogo label')].find((l) => l.textContent.includes(arguments[0])).querySelector('input'); if (!e.checked) e.click()", q)
    n.clic(".dialogo .cerrar")


GRUPOS = {
    "preparar": (inicio, tablas, primera_app, mas_tablas, factura, disenar, logica, grafico),
    "datos": (registros, importar, diagrama, consulta, base, ordenes_sql),
    "diseno": (alinear, controles),
    "logica": (formula, procedimiento, depurar),
    "informes": (informe, usuarios),
    "codigo": (codigo, generar, asistente),
}


def main():
    FIGURAS.mkdir(exist_ok=True)
    if GRUPO != "preparar":
        shutil.copytree(PREPARADO, CARPETA, dirs_exist_ok=True)
    if GRUPO == "aplicacion":
        aplicacion()
    else:
        if GRUPO != "preparar":
            recientes = TMP / "config/app.visualcarf.ide/recientes.json"
            recientes.parent.mkdir(parents=True)
            recientes.write_text(json.dumps([str(CARPETA / "mi-tienda/mi-tienda.vcarf")]))
        n = Camara(IDE)
        try:
            if GRUPO != "preparar":
                n.clic(".abrir li button")
                n.espera("[data-tabla=clientes]")
                activar(n, *{"datos": ["Editor de órdenes SQL"], "codigo": ["Escribir código"]}.get(GRUPO, []))
            for f in GRUPOS[GRUPO]:
                f(n)
                # Un fallo no deja un cuadro abierto para la escena siguiente.
                n.js("document.querySelectorAll('.dialogo .cerrar').forEach((b) => b.click())")
            n.js("const b = document.querySelector('.herramientas [aria-label=Guardar]'); if (!b.disabled) b.click()")
            time.sleep(1.2)
        finally:
            n.cerrar()
        if GRUPO == "preparar":
            shutil.copytree(CARPETA, PREPARADO, dirs_exist_ok=True)
    shutil.rmtree(TMP, ignore_errors=True)
    print(GRUPO, "con fallos:" if fallos else "correcto", ", ".join(fallos))
    sys.exit(bool(fallos))


main()
