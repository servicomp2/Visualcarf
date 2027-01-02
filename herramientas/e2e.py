#!/usr/bin/env python3
"""Prueba de extremo a extremo en Linux: maneja el IDE real, genera una aplicación y la usa.

Requiere xvfb-run y WebKitWebDriver (paquete webkitgtk-webdriver), en el PATH o en VCARF_WEBDRIVER.
Uso: xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e.py [carpeta para las capturas]
VCARF_PARTE=ide o VCARF_PARTE=servidores ejecuta solo esa parte, para hacerlas a la vez.
"""
import base64, json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CAPTURAS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
ELEMENTO = "element-6066-11e4-a52e-4f735466cecf"
TMP = Path(tempfile.mkdtemp(prefix="vcarf-e2e-"))


class Navegador:
    def __init__(self, binario, args=()):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.puerto = s.getsockname()[1]
        env = {**os.environ, "TAURI_WEBVIEW_AUTOMATION": "true", "GDK_BACKEND": "x11", "LIBGL_ALWAYS_SOFTWARE": "1",
               "XDG_CONFIG_HOME": str(TMP / "config"), "XDG_DATA_HOME": str(TMP / "data"), "XDG_CACHE_HOME": str(TMP / "cache")}
        env.pop("WAYLAND_DISPLAY", None)
        driver = os.environ.get("VCARF_WEBDRIVER") or shutil.which("WebKitWebDriver")
        assert driver, "Falta WebKitWebDriver"
        self.proceso = subprocess.Popen([driver, f"--port={self.puerto}"], env=env, stdout=subprocess.DEVNULL, stderr=None if os.environ.get("VCARF_VER") else subprocess.DEVNULL)
        self.base = f"http://127.0.0.1:{self.puerto}"
        for _ in range(50):
            try:
                urllib.request.urlopen(self.base + "/status", timeout=2)
                break
            except OSError:
                time.sleep(0.1)
        r = self._pedir("POST", "/session", {"capabilities": {"alwaysMatch": {
            "webkitgtk:browserOptions": {"binary": str(binario), "args": list(args)}}}})
        self.base += "/session/" + r["sessionId"]

    def _pedir(self, metodo, ruta, cuerpo=None):
        datos = None if cuerpo is None else json.dumps(cuerpo).encode()
        p = urllib.request.Request(self.base + ruta, datos, {"Content-Type": "application/json"}, method=metodo)
        try:
            return json.load(urllib.request.urlopen(p, timeout=30))["value"]
        except urllib.error.HTTPError as e:
            raise RuntimeError(json.load(e)["value"]["message"]) from None

    def js(self, codigo, *args):
        return self._pedir("POST", "/execute/sync", {"script": codigo, "args": list(args)})

    def busca(self, selector, texto=None):
        """Elemento visible por CSS y, si se indica, por su texto exacto."""
        return self.js("""return [...document.querySelectorAll(arguments[0])].filter(n => n.offsetParent !== null || n.tagName === 'BODY')
            .find(n => arguments[1] === null || n.textContent.trim() === arguments[1]) ?? null""", selector, texto)

    def espera(self, selector, texto=None, seg=8):
        fin = time.time() + seg
        while time.time() < fin:
            if e := self.busca(selector, texto):
                return e
            time.sleep(0.05)
        self.captura("fallo")
        raise AssertionError(f"No aparece {selector} {texto or ''}\n{self.js('return document.body.innerText')[:1500]}")

    def cumple(self, codigo, que, seg=8):
        fin = time.time() + seg
        while time.time() < fin:
            if v := self.js(codigo):
                return v
            time.sleep(0.05)
        self.captura("fallo")
        raise AssertionError(f"No se cumple: {que}\n{self.js('return document.body.innerText')[:1500]}")

    def clic(self, selector, texto=None):
        e = self.espera(selector, texto)
        # Un botón apagado no hace nada: «Crear tabla» lo está hasta que la base se conecta.
        fin = time.time() + 8
        while self.js("return !!arguments[0].disabled", e):
            assert time.time() < fin, f"Sigue apagado {selector} {texto or ''}"
            time.sleep(0.05)
        self._pedir("POST", f"/element/{e[ELEMENTO]}/click", {})

    def escribe(self, selector, valor):
        e = self.espera(selector)
        self._pedir("POST", f"/element/{e[ELEMENTO]}/clear", {})
        self._pedir("POST", f"/element/{e[ELEMENTO]}/value", {"text": valor})
        # WebKit responde antes de procesar la última tecla.
        fin = time.time() + 8
        while self.js(LEER, e) != valor:
            assert time.time() < fin, f"No se escribió {valor!r} en {selector}: {self.js(LEER, e)!r}"
            time.sleep(0.02)

    def elige(self, selector, valor):
        self.espera(selector)
        self.js("""const s = document.querySelector(arguments[0]); s.value = arguments[1];
            if (s.value !== arguments[1]) throw new Error('Sin opción ' + arguments[1]);
            s.dispatchEvent(new Event('change', {bubbles: true}))""", selector, valor)

    def raton(self, pasos):
        self._pedir("POST", "/actions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"}, "actions": pasos}]})

    def centro(self, elemento):
        return self.js("const r = arguments[0].getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]", elemento)

    def pieza(self, id):
        """Centro de un control de la caja de herramientas, desplazándola hasta él."""
        e = self.espera(f"[data-control={id}]")
        self.js("arguments[0].scrollIntoView({block: 'center'})", e)
        return self.centro(e)

    def arrastra(self, desde, hasta):
        ir = lambda p: {"type": "pointerMove", "duration": 40, "x": p[0], "y": p[1]}
        medio = [(desde[0] + hasta[0]) // 2, (desde[1] + hasta[1]) // 2]
        self.raton([ir(desde), {"type": "pointerDown", "button": 0}, ir(medio), ir(hasta), {"type": "pointerUp", "button": 0}])

    def doble(self, punto):
        t = [{"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}]
        self.raton([{"type": "pointerMove", "duration": 0, "x": punto[0], "y": punto[1]}, *t, *t])

    def ventana(self, cuantas):
        """Espera a que haya ese número de ventanas y pasa a la última."""
        if not hasattr(self, "conocidas"):
            self.conocidas = [self._pedir("GET", "/window")]
        fin = time.time() + 10
        while len(v := self._pedir("GET", "/window/handles")) != cuantas:
            assert time.time() < fin, f"Hay {len(v)} ventanas y no {cuantas}"
            time.sleep(0.05)
        self.conocidas = [h for h in self.conocidas if h in v]
        self.conocidas += [h for h in v if h not in self.conocidas]
        self._pedir("POST", "/window", {"handle": self.conocidas[-1]})

    def teclas(self, *teclas):
        a = [{"type": "keyDown", "value": t} for t in teclas] + [{"type": "keyUp", "value": t} for t in reversed(teclas)]
        self._pedir("POST", "/actions", {"actions": [{"type": "key", "id": "k", "actions": a}]})

    def captura(self, nombre):
        if CAPTURAS:
            CAPTURAS.mkdir(parents=True, exist_ok=True)
            (CAPTURAS / f"{nombre}.png").write_bytes(base64.b64decode(self._pedir("GET", "/screenshot")))

    def cerrar(self):
        try:
            self._pedir("DELETE", "")
        except Exception:
            pass
        self.proceso.terminate()
        self.proceso.wait(10)


CTRL = "\ue009"
LEER = "return arguments[0].value"


def crear_tabla(n, nombre, campos):
    n.escribe("#tabla-nombre", nombre)
    for i, (campo, tipo, relacion) in enumerate(campos, start=2):
        if i > 2:
            n.clic("button", "Añadir campo")
        fila = f"tbody tr:nth-child({i})"
        n.escribe(f"{fila} input[aria-label^=Nombre]", campo)
        if relacion:
            n.elige(f"{fila} select[aria-label^=Se]", relacion)
        else:
            n.elige(f"{fila} select[aria-label=Tipo]", tipo)
    n.clic("button", "Crear tabla")
    n.espera(".editor h2", nombre)


def usar_ide(n):
    n.cumple("const i = document.querySelector('h1 img'); return !!i?.complete && i.naturalWidth > 0", "el icono carga")
    n.captura("1-inicio")
    n.escribe("#nombre-proyecto", "Mi Tienda")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.clic("button", "Crear tabla")
    crear_tabla(n, "clientes", [("nombre", "texto", None), ("ciudad", "texto", None), ("activo", "booleano", None)])
    n.clic("button", "Generar pantallas")
    n.espera(".hoja [data-nombre=tblClientes]")
    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "ventas", [("cliente", None, "clientes"), ("fecha", "fecha", None), ("total", "decimal", None), ("notas", "texto_largo", None)])
    n.captura("2-tabla")
    n.clic("button", "Generar pantallas")
    n.espera(".hoja [data-nombre=tblVentas]")
    n.captura("3-listado")
    n.clic(".formularios .item", "frmVentasFicha")
    n.espera(".hoja [data-nombre=lstCliente]")
    n.captura("4-ficha")

    # Diseño a mano: arrastrar desde la caja, mover, estirar y deshacer.
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    x, y = n.js("const r = document.querySelector('.hoja').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]")
    n.arrastra(n.pieza("boton"), [x + 43, y + 45])
    caja = "const s = document.querySelector('[data-nombre={}]')?.style; return s && [s.left, s.top, s.width, s.height].map(parseFloat)"
    boton = caja.format("btnBoton")
    assert n.cumple(boton, "el botón soltado") == [40, 48, 120, 32], n.js(boton)
    n.arrastra([x + 100, y + 60], [x + 150, y + 85])
    assert n.js(boton) == [88, 72, 120, 32], n.js(boton)
    n.arrastra(n.centro(n.espera(".asa.se")), [x + 88 + 120 + 40, y + 72 + 32 + 16])
    assert n.js(boton) == [88, 72, 160, 48], n.js(boton)
    n.teclas(CTRL, "z")
    assert n.js(boton) == [88, 72, 120, 32], n.js(boton)
    n.teclas(CTRL, "z")
    n.teclas(CTRL, "z")
    n.cumple("return !document.querySelector('[data-nombre=btnBoton]')", "deshacer quita el botón")
    n.teclas(CTRL, "y")
    n.cumple("return !!document.querySelector('[data-nombre=btnBoton]')", "rehacer lo devuelve")
    n.arrastra([x + 60, y + 60], [x + 60, y + 60])
    n.teclas("\ue017")
    n.cumple("return !document.querySelector('[data-nombre=btnBoton]')", "Supr lo elimina")

    # Un contenedor lleva consigo lo que se le pone dentro.
    n.arrastra(n.pieza("panel"), [x + 24, y + 24])
    n.arrastra(n.pieza("solo_numeros"), [x + 48, y + 64])
    assert n.cumple(caja.format("txtCaja"), "la caja de texto") [:2] == [48, 64]
    n.arrastra([x + 40, y + 160], [x + 104, y + 192])
    assert n.js(caja.format("pnlPanel"))[:2] == [88, 56] and n.js(caja.format("txtCaja"))[:2] == [112, 96], (n.js(caja.format("pnlPanel")), n.js(caja.format("txtCaja")))
    n.teclas(CTRL, "c")
    n.teclas(CTRL, "v")
    assert n.js(caja.format("pnlPanel2"))[:2] == [104, 72] and n.js(caja.format("txtCaja2"))[:2] == [128, 112]
    n.teclas("\ue017")
    n.cumple("return !document.querySelector('[data-nombre=txtCaja2]') && !!document.querySelector('[data-nombre=txtCaja]')", "eliminar el panel copiado elimina su contenido")
    n.teclas(CTRL, "a")
    n.teclas("\ue017")
    n.cumple("return !document.querySelector('.hoja [data-nombre]')", "el formulario queda vacío")

    # Menú, con su editor, y propiedades de la ventana.
    n.arrastra(n.pieza("menu"), [x + 100, y + 100])
    n.clic(".dialogo button", "Empezar con los habituales")
    n.captura("5a-menu")
    n.clic(".dialogo button", "Aceptar")
    n.espera(".franja .menus span", "Archivo")
    n.espera(".bandeja button", "mnuMenu")
    n.js("document.querySelector('.hoja').focus()")
    n.clic(".propiedades .objeto")
    n.elige(".propiedades .objeto", "")
    n.escribe("#prop-titulo", "Resumen")
    n.elige("#prop-ancho", "700")
    n.js("document.activeElement.blur()")
    n.cumple("return document.querySelector('.hoja').clientWidth === 700", "la medida cambia en el diseñador")
    n.elige("#prop-ventana-borde", "fija")
    n.cumple("return !document.querySelector('.ventana .max')", "una ventana fija no se maximiza")
    x, y = n.js("const r = document.querySelector('.hoja').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]")

    # Gráfico: total vendido por mes.
    n.arrastra(n.pieza("grafico"), [x + 24, y + 24])
    n.espera(".hoja [data-nombre=graGrafico]")
    n.escribe("#prop-texto", "Ventas por mes")
    for rotulo, valor in [("tabla", "ventas"), ("grafico-grupo", "fecha"), ("grafico-calculo", "sumar"), ("grafico-campo", "total")]:
        n.elige(f"#prop-{rotulo}", valor)
        time.sleep(0.1)
    n.espera(".zona p", "Todavía no hay datos.")
    n.captura("5-grafico")

    # Configuración: el nombre de la aplicación y el tema del IDE.
    n.clic(".herramientas [aria-label=Configuración]")
    n.elige("#pref-modo", "oscuro")
    n.cumple("return document.documentElement.dataset.modo === 'oscuro' && document.querySelector('.ventana').dataset.modo === 'claro'", "el tema del IDE no cambia el de la aplicación")
    n.captura("5b-oscuro")
    n.elige("#pref-modo", "claro")
    n.clic(".dialogo nav button", "Base de datos")
    n.espera(".dialogo label b", "MariaDB")
    n.clic(".dialogo .cerrar")

    # Ejecutar abre la aplicación de verdad y Detener la cierra.
    n.clic(".herramientas button", "Ejecutar")
    n.espera("footer span", "Aplicación en marcha")
    time.sleep(1.5)
    n.espera("footer span", "Aplicación en marcha")
    n.clic(".herramientas [aria-label=Detener]")
    n.cumple("return !document.querySelector('footer').innerText.includes('en marcha')", "la prueba se detiene")

    # Se generan las aplicaciones, con los motores de verdad.
    n.clic("button", "Generar aplicación")
    n.escribe("#carpeta-salida", str(TMP / "salida"))
    n.clic(".dialogo button", "Generar")
    n.cumple("return document.querySelectorAll('.hecho').length === 5 || document.querySelector('.dialogo .error')", "la generación termina", 30)
    n.captura("6-generar")
    assert not n.busca(".dialogo .error"), n.js("return document.querySelector('.dialogo').innerText")
    print(n.js("return [...document.querySelectorAll('.hecho')].map(h => h.innerText).join('\\n')"))
    assert "contrasena" not in (TMP / "mi-tienda/mi-tienda.vcarf").read_text()


def alta(n, valores):
    n.clic("main button", "Nuevo")
    n.ventana(2)
    for control, valor in valores.items():
        s = f"[aria-label={control}]"
        n.espera(s)
        if control.startswith("lst"):
            n.cumple(f"return document.querySelector('{s}').options.length > 1", "las opciones de la lista")
            clave = n.js("return [...document.querySelector(arguments[0]).options].find(o => o.text === arguments[1]).value", s, valor)
            n.elige(s, clave)
        elif control.startswith("fec"):
            n.js("const i = document.querySelector(arguments[0]); i.value = arguments[1]; i.dispatchEvent(new Event('change', {bubbles: true}))", s, valor)
        else:
            n.escribe(s, valor)
    if len(valores) > 2:
        n.captura("7-app-ficha")
    n.clic("main button", "Guardar")
    n.ventana(1)


def usar_aplicacion(n):
    n.espera("nav strong", "Mi Tienda")
    # 212 de navegación y 800 × 560 del formulario.
    n.cumple("return innerWidth === 1012 && innerHeight === 560", "la ventana respeta la medida del formulario")
    for c in ("Ana Pérez", "Luis Rojas"):
        alta(n, {"txtNombre": c, "txtCiudad": "Mérida"})
    n.cumple("return document.querySelectorAll('tbody tr').length === 2", "dos clientes en el listado")
    n.clic("nav button", "Ventas")
    n.espera("main .etiqueta.titulo", "Ventas")
    for c, f, t in (("Ana Pérez", "2026-10-05", "150.5"), ("Luis Rojas", "2026-11-12", "80"), ("Ana Pérez", "2026-12-01", "220.25")):
        alta(n, {"lstCliente": c, "fecFecha": f, "numTotal": t})
    n.cumple("return document.querySelectorAll('tbody tr').length === 3", "tres ventas")
    n.cumple("return document.querySelector('tbody td').innerText === 'Ana Pérez'", "el listado enseña el nombre, no la clave")
    marcada = n.js("return document.querySelector('nav [aria-current=page]')?.innerText ?? document.querySelector('nav').outerHTML")
    assert marcada == "Ventas", f"el menú marca la sección: {marcada!r}"
    n.captura("8-app-listado")

    # Editar con doble clic y buscar.
    n.doble(n.centro(n.espera("tbody tr:nth-child(2) td")))
    n.ventana(2)
    n.cumple("return document.querySelector('[aria-label=numTotal]')?.value === '80'", "la ficha carga el registro")
    n.escribe("[aria-label=numTotal]", "95")
    n.clic("main button", "Guardar")
    n.ventana(1)
    n.cumple("return document.querySelector('tbody tr:nth-child(2)').innerText.includes('95')", "el cambio se ve en el listado")

    n.clic("nav button", "Resumen")
    n.cumple("return innerWidth === 912 && innerHeight === 590", "la ventana toma la medida del formulario")
    n.espera(".barra-menu button", "Archivo")
    n.cumple("return document.querySelectorAll('.lienzo svg path').length > 3 && document.querySelector('.lienzo svg').textContent.includes('2026')", "el gráfico dibuja los meses")
    time.sleep(0.6)
    n.captura("9-app-grafico")

    n.clic("nav button", "Clientes")
    n.cumple("return document.querySelectorAll('tbody tr').length === 2", "vuelve a clientes")
    n.escribe("[type=search]", "luis")
    n.cumple("return document.querySelectorAll('tbody tr').length === 1", "la búsqueda filtra")
    n.doble(n.centro(n.espera("tbody tr td")))
    n.ventana(2)
    n.clic("main button", "Eliminar")
    n.clic(".encima button", "Eliminar")
    n.espera(".nota .error")
    assert "relacionado" in n.js("return document.querySelector('.nota').innerText")


def usar_servidor(motor, datos):
    """Aplicación contra un servidor: pide la contraseña, la recuerda y guarda registros."""
    servidor, puerto, base, usuario, contrasena = datos.split(":")
    if motor == "postgres":
        orden, clave = ["psql", "-qAtX", "-h", servidor, "-p", puerto, "-U", usuario, base, "-c"], {"PGPASSWORD": contrasena}
        id = "bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY"
    else:
        orden, clave = ["mariadb", "--skip-ssl", "-N", "-B", "-h", servidor, "-P", puerto, "-u", usuario, base, "-e"], {"MYSQL_PWD": contrasena}
        id = "bigint AUTO_INCREMENT PRIMARY KEY"
    sql = lambda s: subprocess.run([*orden, s], env={**os.environ, **clave}, check=True, capture_output=True, text=True).stdout.strip().replace("\t", "|")
    sql(f"CREATE TABLE e2e_productos (id {id}, nombre varchar(80) NOT NULL, precio numeric(18,4))")
    try:
        anclas = {"izquierda": True, "derecha": False, "arriba": True, "abajo": False}
        c = lambda i, tipo, nombre, y, **k: {"id": str(i), "tipo": tipo, "nombre": nombre, "x": 24, "y": y, "ancho": 240, "alto": 32,
                                             "anclas": anclas, "visible": True, "activo": True, **k}
        proyecto = {"formato": 1, "id": f"e2e-{motor}", "nombre": "Servidor", "version": "1", "tema": {"acento": "#7a3e00", "modo": "oscuro"},
                    "conexion": {"motor": motor, "servidor": servidor, "puerto": int(puerto), "base": base, "usuario": usuario, "cifrado": False},
                    "inicio": None, "formularios": [{"id": "f", "nombre": "f", "titulo": "Productos", "ancho": 400, "alto": 300, "enMenu": True,
                    "tabla": "e2e_productos", "controles": [c(1, "texto", "txtNombre", 24, campo="nombre", obligatorio=True), c(2, "numero", "numPrecio", 72, campo="precio"),
                                                            c(3, "boton", "btnGuardar", 120, texto="Guardar", estilo="principal", clic=[{"tipo": "guardar"}])]}]}
        carpeta = TMP / motor
        carpeta.mkdir()
        ruta = carpeta / "servidor.vcarf"
        ruta.write_text(json.dumps(proyecto))
        programa = RAIZ / "salida/motores/linux-x64" / motor / "vcarf-motor"
        n = Navegador(programa, ["--proyecto", str(ruta)])
        try:
            n.escribe("[type=password]", "mala")
            n.clic("button", "Conectar")
            n.espera("form .error")
            n.escribe("[type=password]", contrasena)
            n.clic("button", "Conectar")
            n.clic("button", "Guardar")
            n.cumple("return document.querySelector('[aria-invalid=true]')?.ariaLabel === 'txtNombre'", "avisa del campo obligatorio")
            n.escribe("[aria-label=txtNombre]", "Café 'molido'")
            n.escribe("[aria-label=numPrecio]", "3.75")
            n.clic("button", "Guardar")
            n.espera(".nota .exito")
            n.captura(f"10-app-{motor}")
        finally:
            n.cerrar()
        assert sql("SELECT nombre, precio FROM e2e_productos") == "Café 'molido'|3.7500"
        assert (carpeta / "conexion.json").stat().st_mode & 0o777 == 0o600
        n = Navegador(programa, ["--proyecto", str(ruta)])
        try:
            n.espera("[aria-label=txtNombre]")
        finally:
            n.cerrar()
        print(f"Aplicación con {motor}: correcto")
    finally:
        sql("DROP TABLE e2e_productos")


def servidores():
    for motor, variable in (("postgres", "VCARF_PRUEBA_PG"), ("mariadb", "VCARF_PRUEBA_MARIADB")):
        if datos := os.environ.get(variable):
            usar_servidor(motor, datos)
        else:
            print(f"{motor} sin probar: falta {variable}")


def instaladores(salida):
    """El .deb se extrae con dpkg-deb; el de Windows instala, actualiza y quita dentro de un Wine aparte.
    El asistente de Windows se prueba en e2e_instalador.py."""
    deb = next(salida.glob("*_amd64.deb"))
    subprocess.run(["dpkg-deb", "-x", deb, TMP / "deb"], check=True)
    instalado = next((TMP / "deb/usr/lib").glob("*/mi-tienda"))
    assert instalado.read_bytes() == (salida / "mi-tienda-linux/mi-tienda").read_bytes()
    # El AppImage se abre de verdad: extrae lo que lleva y dentro está el mismo programa.
    unico = next(salida.glob("*-x86_64.AppImage"))
    subprocess.run([unico, "--appimage-extract"], cwd=TMP, check=True, capture_output=True)
    dentro = TMP / "squashfs-root"
    assert (dentro / "usr/bin/mi-tienda").read_bytes() == instalado.read_bytes() and (dentro / "vcarf-mi-tienda.desktop").exists()
    if not shutil.which("wine"):
        print("Instalador de Windows sin probar: falta Wine")
        return instalado
    exe = next(salida.glob("*-instalador.exe"))
    # Una carpeta personal y un Wine nuevos: no se toca nada de quien hace la prueba.
    casa = TMP / "wine"
    casa.mkdir()
    env = {**os.environ, "HOME": str(casa), "WINEPREFIX": str(casa / "p"), "WINEDEBUG": "-all", "WINEDLLOVERRIDES": "winemenubuilder.exe=d;mscoree=d;mshtml=d"}
    wine = lambda *a: subprocess.run(["wine", *map(str, a)], env=env, capture_output=True, timeout=90)
    try:
        r = wine(exe, "/S")
        assert r.returncode == 0, r
        programa = next((casa / "p/drive_c/users").glob("*/AppData/Local/Programs/mi-tienda"))
        esta = lambda: sorted(p.name for p in programa.iterdir())
        assert esta() == ["LICENCIAS-DE-TERCEROS.txt", "WebView2Loader.dll", "aplicacion.json", "desinstalar.exe", "mi-tienda.exe"], esta()
        assert (programa / "mi-tienda.exe").read_bytes() == (salida / "mi-tienda-windows/mi-tienda.exe").read_bytes()
        accesos = lambda: [p for p in (casa / "p/drive_c/users").rglob("*.lnk") if "Tienda" in p.name]
        assert len(accesos()) == 2, accesos()
        clave = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall"
        assert "Mi Tienda" in wine("reg", "query", clave, "/s").stdout.decode(errors="replace")
        # Encima de la anterior: respeta el acceso que se quitó y lo que haya en la carpeta.
        next(a for a in accesos() if "Desktop" in str(a)).unlink()
        (programa / "mio.txt").write_text("x")
        assert wine(exe, "/S").returncode == 0
        assert len(accesos()) == 1, accesos()
        assert wine(programa / "desinstalar.exe", "/S").returncode == 0
        fin = time.time() + 20
        while esta() != ["mio.txt"] or accesos():
            assert time.time() < fin, (esta(), accesos())
            time.sleep(0.2)
        assert "Mi Tienda" not in wine("reg", "query", clave, "/s").stdout.decode(errors="replace")
    finally:
        wine("wineboot", "-k")
    print("Instaladores: correcto")
    return instalado


def main():
    sesion = None
    parte = os.environ.get("VCARF_PARTE")
    try:
        if parte == "servidores":
            return servidores()
        (TMP / "salida").mkdir()
        sesion = Navegador(os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf"))
        usar_ide(sesion)
        sesion.cerrar()
        print("IDE: correcto")
        app = instaladores(TMP / "salida")
        sesion = Navegador(app)
        usar_aplicacion(sesion)
        sesion.cerrar()
        sesion = Navegador(app)
        sesion.cumple("return document.querySelectorAll('tbody tr').length === 2", "los datos siguen al volver a abrir")
        sesion.cerrar()
        print("Aplicación generada: correcto")
        if parte != "ide":
            servidores()
    finally:
        if sesion:
            sesion.cerrar()
        if os.environ.get("VCARF_CONSERVAR"):
            print("Archivos en", TMP)
        else:
            shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()
