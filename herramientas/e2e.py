#!/usr/bin/env python3
"""Prueba de extremo a extremo en Linux: maneja el IDE real, genera una aplicación y la usa.

Requiere xvfb-run y WebKitWebDriver (paquete webkitgtk-webdriver), en el PATH o en VCARF_WEBDRIVER.
Uso: xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e.py [carpeta para las capturas]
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
        self.proceso = subprocess.Popen([driver, f"--port={self.puerto}"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
        self._pedir("POST", f"/element/{e[ELEMENTO]}/click", {})

    def escribe(self, selector, valor):
        e = self.espera(selector)
        self._pedir("POST", f"/element/{e[ELEMENTO]}/clear", {})
        self._pedir("POST", f"/element/{e[ELEMENTO]}/value", {"text": valor})
        # WebKit responde antes de procesar la última tecla.
        fin = time.time() + 8
        while self.js("return arguments[0].value", e) != valor:
            assert time.time() < fin, f"No se escribió {valor!r} en {selector}"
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

    def arrastra(self, desde, hasta):
        ir = lambda p: {"type": "pointerMove", "duration": 40, "x": p[0], "y": p[1]}
        medio = [(desde[0] + hasta[0]) // 2, (desde[1] + hasta[1]) // 2]
        self.raton([ir(desde), {"type": "pointerDown", "button": 0}, ir(medio), ir(hasta), {"type": "pointerUp", "button": 0}])

    def doble(self, punto):
        t = [{"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}]
        self.raton([{"type": "pointerMove", "duration": 0, "x": punto[0], "y": punto[1]}, *t, *t])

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
    n.clic("aside .mas", "Nueva")
    crear_tabla(n, "ventas", [("cliente", None, "clientes"), ("fecha", "fecha", None), ("total", "decimal", None), ("notas", "texto_largo", None)])
    n.captura("2-tabla")
    n.clic("button", "Generar pantallas")
    n.espera(".hoja [data-nombre=tblVentas]")
    n.captura("3-listado")
    n.clic(".formularios .item", "frmVentasFicha")
    n.espera(".hoja [data-nombre=lstCliente]")
    n.captura("4-ficha")

    # Diseño a mano: arrastrar desde la caja, mover, estirar y deshacer.
    n.clic("aside .mas", "Nuevo")
    n.espera(".barra", "Formulario nuevo")
    x, y = n.js("const r = document.querySelector('.hoja').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]")
    n.arrastra(n.centro(n.espera("[data-control=boton]")), [x + 43, y + 45])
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

    # Gráfico: total vendido por mes.
    n.arrastra(n.centro(n.espera("[data-control=grafico]")), [x + 24, y + 24])
    n.espera(".hoja [data-nombre=graGrafico]")
    n.escribe("#prop-texto", "Ventas por mes")
    for rotulo, valor in [("Tabla", "ventas"), ("Agrupar por", "fecha"), ("Calcular", "sumar"), ("Del campo", "total")]:
        n.js("""const l = [...document.querySelectorAll('.propiedades label')].find(l => l.firstChild.textContent.trim() === arguments[0]);
            const s = l.querySelector('select'); s.value = arguments[1]; s.dispatchEvent(new Event('change', {bubbles: true}))""", rotulo, valor)
        time.sleep(0.1)
    n.espera(".zona p", "Todavía no hay datos.")
    n.captura("5-grafico")

    # Se generan las aplicaciones, con los motores de verdad.
    n.clic("button", "Generar aplicación")
    n.escribe("#carpeta-salida", str(TMP / "salida"))
    n.clic(".dialogo button", "Generar")
    n.cumple("return document.querySelectorAll('.hecho').length === 2 || document.querySelector('.dialogo .error')", "la generación termina", 20)
    n.captura("6-generar")
    assert not n.busca(".dialogo .error"), n.js("return document.querySelector('.dialogo').innerText")
    print(n.js("return [...document.querySelectorAll('.hecho')].map(h => h.innerText).join('\\n')"))
    assert "contrasena" not in (TMP / "mi-tienda/mi-tienda.vcarf").read_text()


def alta(n, valores):
    n.clic("main button", "Nuevo")
    for control, valor in valores.items():
        s = f".dialogo [aria-label={control}]"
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
    n.clic(".dialogo button", "Guardar")
    n.cumple("return !document.querySelector('.dialogo')", "la ficha se cierra al guardar")


def usar_aplicacion(n):
    n.espera("nav strong", "Mi Tienda")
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
    n.cumple("return document.querySelector('.dialogo [aria-label=numTotal]')?.value === '80'", "la ficha carga el registro")
    n.escribe(".dialogo [aria-label=numTotal]", "95")
    n.clic(".dialogo button", "Guardar")
    n.cumple("return document.querySelector('tbody tr:nth-child(2)').innerText.includes('95')", "el cambio se ve en el listado")

    n.clic("nav button", "Formulario nuevo")
    n.cumple("return document.querySelectorAll('.lienzo svg path').length > 3 && document.querySelector('.lienzo svg').textContent.includes('2026')", "el gráfico dibuja los meses")
    time.sleep(0.6)
    n.captura("9-app-grafico")

    n.clic("nav button", "Clientes")
    n.cumple("return document.querySelectorAll('tbody tr').length === 2", "vuelve a clientes")
    n.escribe("[type=search]", "luis")
    n.cumple("return document.querySelectorAll('tbody tr').length === 1", "la búsqueda filtra")
    n.doble(n.centro(n.espera("tbody tr td")))
    n.clic(".dialogo button", "Eliminar")
    n.clic(".encima button", "Eliminar")
    n.espera(".nota .error")
    assert "relacionado" in n.js("return document.querySelector('.nota').innerText")


def usar_postgres(datos):
    """Aplicación contra un servidor: pide la contraseña, la recuerda y guarda registros."""
    servidor, puerto, base, usuario, contrasena = datos.split(":")
    psql = lambda sql: subprocess.run(["psql", "-qAtX", "-h", servidor, "-p", puerto, "-U", usuario, base, "-c", sql],
                                      env={**os.environ, "PGPASSWORD": contrasena}, check=True, capture_output=True, text=True).stdout.strip()
    psql("CREATE TABLE e2e_productos (id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, nombre varchar(80) NOT NULL, precio numeric(18,4))")
    try:
        anclas = {"izquierda": True, "derecha": False, "arriba": True, "abajo": False}
        c = lambda i, tipo, nombre, y, **k: {"id": str(i), "tipo": tipo, "nombre": nombre, "x": 24, "y": y, "ancho": 240, "alto": 32,
                                             "anclas": anclas, "visible": True, "activo": True, **k}
        proyecto = {"formato": 1, "id": "e2e-postgres", "nombre": "Servidor", "version": "1", "tema": {"acento": "#7a3e00", "modo": "oscuro"},
                    "conexion": {"motor": "postgres", "servidor": servidor, "puerto": int(puerto), "base": base, "usuario": usuario, "cifrado": False},
                    "inicio": None, "formularios": [{"id": "f", "nombre": "f", "titulo": "Productos", "ancho": 400, "alto": 300, "enMenu": True,
                    "tabla": "e2e_productos", "controles": [c(1, "texto", "txtNombre", 24, campo="nombre", obligatorio=True), c(2, "numero", "numPrecio", 72, campo="precio"),
                                                            c(3, "boton", "btnGuardar", 120, texto="Guardar", estilo="principal", clic=[{"tipo": "guardar"}])]}]}
        ruta = TMP / "servidor.vcarf"
        ruta.write_text(json.dumps(proyecto))
        motor = RAIZ / "salida/motores/linux-x64/postgres/vcarf-motor"
        n = Navegador(motor, ["--proyecto", str(ruta)])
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
            n.captura("10-app-postgres")
        finally:
            n.cerrar()
        assert psql("SELECT nombre, precio FROM e2e_productos") == "Café 'molido'|3.7500"
        assert (TMP / "conexion.json").stat().st_mode & 0o777 == 0o600
        n = Navegador(motor, ["--proyecto", str(ruta)])
        try:
            n.espera("[aria-label=txtNombre]")
        finally:
            n.cerrar()
        print("Aplicación con PostgreSQL: correcto")
    finally:
        psql("DROP TABLE e2e_productos")


def main():
    sesion = None
    try:
        (TMP / "salida").mkdir()
        sesion = Navegador(os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf"))
        usar_ide(sesion)
        sesion.cerrar()
        print("IDE: correcto")
        app = TMP / "salida/mi-tienda-linux/mi-tienda"
        sesion = Navegador(app)
        usar_aplicacion(sesion)
        sesion.cerrar()
        sesion = Navegador(app)
        sesion.cumple("return document.querySelectorAll('tbody tr').length === 2", "los datos siguen al volver a abrir")
        sesion.cerrar()
        print("Aplicación generada: correcto")
        if datos := os.environ.get("VCARF_PRUEBA_PG"):
            usar_postgres(datos)
        else:
            print("PostgreSQL sin probar: falta VCARF_PRUEBA_PG")
    finally:
        if sesion:
            sesion.cerrar()
        if os.environ.get("VCARF_CONSERVAR"):
            print("Archivos en", TMP)
        else:
            shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()
