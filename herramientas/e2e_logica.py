#!/usr/bin/env python3
"""Prueba de la lógica visual: condiciones, bucles, validación, errores, mensajes y peticiones de datos.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_logica.py [carpeta para las capturas]
VCARF_PARTE=app usa la lógica en una aplicación; VCARF_PARTE=editor la monta en el IDE y la ejecuta.
VCARF_MOTOR y VCARF_IDE indican otros ejecutables. Las notificaciones llegan a un escritorio simulado.
"""
import json, os, shutil, signal, sqlite3, subprocess, sys, time
from e2e import RAIZ, TMP, Navegador
from e2e_controles import MOTOR, c, poner, texto

ESCRITORIO = """
import sys, json
from gi.repository import Gio, GLib
xml = '''<node><interface name="org.freedesktop.Notifications"><method name="Notify">
<arg type="s" direction="in"/><arg type="u" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="s" direction="in"/>
<arg type="as" direction="in"/><arg type="a{sv}" direction="in"/><arg type="i" direction="in"/><arg type="u" direction="out"/></method></interface></node>'''
def llega(con, quien, ruta, interfaz, metodo, datos, invocacion):
    open(sys.argv[1], 'a').write(json.dumps([datos[0], datos[3], datos[4]]) + '\\n')
    invocacion.return_value(GLib.Variant('(u)', (1,)))
def listo(con, nombre): con.register_object('/org/freedesktop/Notifications', Gio.DBusNodeInfo.new_for_xml(xml).interfaces[0], llega, None, None)
Gio.bus_own_name(Gio.BusType.SESSION, 'org.freedesktop.Notifications', 0, listo, None, None)
GLib.MainLoop().run()
"""


def escritorio():
    """Un bus propio con un servicio de notificaciones que apunta lo que recibe."""
    r = subprocess.run(["dbus-daemon", "--session", "--fork", "--print-address=1", "--print-pid=1"], capture_output=True, text=True, check=True).stdout.split()
    os.environ["DBUS_SESSION_BUS_ADDRESS"] = r[0]
    servicio = subprocess.Popen([sys.executable, "-c", ESCRITORIO, str(TMP / "avisos.txt")])
    return lambda: (servicio.terminate(), servicio.wait(5), os.kill(int(r[1]), signal.SIGTERM))


def si(control, operador, con, entonces, sino=()):
    return {"tipo": "si", "condiciones": {"unir": "todas", "lista": [{"control": control, "operador": operador, "valor": con}]}, "entonces": list(entonces), "sino": list(sino)}


nota = lambda t, clase="exito": {"tipo": "notificar", "texto": t, "clase": clase}


def proyecto():
    con = sqlite3.connect(TMP / "datos.db")
    con.executescript("CREATE TABLE productos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE, precio REAL, activo BOOLEAN);"
                      "INSERT INTO productos (nombre, precio, activo) VALUES ('Pan', 2.5, 1), ('Queso', 10, 1), ('Vino', 20.25, 0);")
    con.close()
    boton = lambda id, x, y, *acciones: c(id, "boton", x, y, 120, 32, texto=id, clic=list(acciones))
    controles = [
        c("txtNombre", "texto", 10, 10, campo="nombre", obligatorio=True, avisoVacio="Escribe el nombre", siVacio=[poner("lblEstado", "vacío")], siValido=[poner("lblEstado", "válido: {txtNombre}")]),
        c("numPrecio", "numero", 10, 70, campo="precio", siInvalido=[poner("lblEstado", "inválido")],
          reglas=[{"operador": "mayor", "valor": "{numMinimo}", "texto": "Más de lo mínimo"}]),
        c("numMinimo", "numero", 200, 70, 80, inicial="1"),
        c("lblEstado", "etiqueta", 200, 10, 300, texto="—"),
        c("lblTotal", "etiqueta", 200, 40, 300, texto="—"),
        boton("Sumar", 10, 130,
              poner("@total", "0"),
              {"tipo": "por_cada", "tabla": "productos", "filtro": {"unir": "todas", "lista": [{"control": "activo", "operador": "marcado", "valor": ""}, {"control": "precio", "operador": "mayor", "valor": "{numMinimo}"}]},
               "acciones": [{"tipo": "sumar", "control": "@total", "valor": "{productos.precio}"}]},
              {"tipo": "calcular", "control": "@iva", "a": "{total}", "operacion": "%", "b": "16"},
              poner("lblTotal", "{total} y {iva}")),
        boton("Pedir", 140, 130,
              {"tipo": "pedir", "texto": "¿Cuántas?", "entrada": "numero", "opciones": [], "inicial": "", "obligatorio": True, "control": "@n", "cancelar": [poner("lblEstado", "cancelado")]},
              si("@n", "mayor", "5", [{"tipo": "mensaje", "texto": "{n} son muchas", "clase": "aviso"}], [{"tipo": "repetir", "veces": "{n}", "acciones": [nota("vuelta {vuelta}")]}])),
        boton("Preguntar", 270, 130, {"tipo": "preguntar", "texto": "¿Seguro?", "si": "Claro", "no": "Nunca", "entonces": [poner("lblEstado", "aceptó")], "sino": [poner("lblEstado", "rechazó")]}),
        boton("Intentar", 10, 180, poner("txtNombre", "Pan"), {"tipo": "intentar", "acciones": [{"tipo": "guardar"}, nota("no debe verse")], "error": [poner("lblEstado", "Falló: {error}")]}),
        boton("Guardar", 140, 180, {"tipo": "guardar", "callado": True}),
        boton("Notificar", 270, 180, {"tipo": "notificar_sistema", "titulo": "Caja", "texto": "Van <{numMinimo}> & más"}),
        # Un bucle largo no bloquea la ventana: otro botón lo para.
        boton("Largo", 10, 230, poner("@seguir", "si"), {"tipo": "mientras", "condiciones": {"unir": "todas", "lista": [{"control": "@seguir", "operador": "igual", "valor": "si"}]}, "acciones": [{"tipo": "esperar", "ms": 5}]}, poner("lblEstado", "parado")),
        boton("Parar", 140, 230, poner("@seguir", "no")),
        boton("Cerrar", 270, 230, {"tipo": "cerrar"}),
    ]
    f = {"id": "f", "nombre": "f", "titulo": "Productos", "ancho": 520, "alto": 300, "enMenu": True, "tabla": "productos", "controles": controles,
         "antesGuardar": [si("txtNombre", "igual", "prohibido", [{"tipo": "marcar_error", "control": "txtNombre", "texto": "Ese no"}, {"tipo": "detener"}])],
         "alGuardar": [nota("Guardado {txtNombre}")],
         "alError": [{"tipo": "mensaje", "titulo": "Atención", "texto": "{error}", "clase": "error"}]}
    return {"formato": 1, "id": "e2e-logica", "nombre": "Tienda", "version": "1", "tema": {"acento": "#005961", "modo": "claro"}, "conexion": {"motor": "sqlite", "archivo": "datos.db"}, "inicio": "f", "formularios": [f]}


def usar_app(n):
    boton = lambda t: n.clic("[data-nombre] button", t)
    dialogo = lambda t: n.espera(".dialogo p", t)
    n.espera("[data-nombre=txtNombre]")

    # Al salir vacío actúa «Si queda vacío»; al escribir, «Si es válido».
    n.clic("[data-nombre=txtNombre] input")
    n.clic("[data-nombre=numPrecio] input")
    texto(n, "lblEstado", "vacío")
    n.escribe("[data-nombre=txtNombre] input", "Leche")
    n.clic("[data-nombre=numPrecio] input")
    texto(n, "lblEstado", "válido: Leche")
    # Una regla que depende de otro control, con su mensaje.
    n.escribe("[data-nombre=numPrecio] input", "1")
    n.clic("[data-nombre=txtNombre] input")
    texto(n, "lblEstado", "inválido")
    boton("Guardar")
    dialogo("Más de lo mínimo")
    assert n.busca(".dialogo h2", "Atención") and n.busca(".dialogo .error svg")
    n.captura("l1-error")
    n.clic(".dialogo button", "Aceptar")
    n.cumple("return document.querySelector('[data-nombre=numPrecio] input').ariaInvalid === 'true'", "el control queda marcado")
    n.clic("[data-nombre=numPrecio] input")
    n.espera("[data-nombre=numPrecio] .motivo", "Más de lo mínimo")
    n.captura("l2-regla")

    # Recorre los registros que cumplen el filtro: 2,5 + 10 y su 16 %.
    boton("Sumar")
    texto(n, "lblTotal", "12.5 y 2")

    # Pide un dato: no acepta letras ni vacío; según lo que se escriba, avisa o repite.
    boton("Pedir")
    dialogo("¿Cuántas?")
    n.clic(".dialogo button", "Aceptar")
    n.espera(".dialogo .fallo", "Este dato es obligatorio.")
    n.escribe(".dialogo .hoja input", "abc")
    n.clic(".dialogo button", "Aceptar")
    n.espera(".dialogo .fallo", "Escribe un número.")
    n.captura("l3-pedir")
    n.escribe(".dialogo .hoja input", "7,5")
    n.clic(".dialogo button", "Aceptar")
    dialogo("7.5 son muchas")
    n.clic(".dialogo button", "Aceptar")
    boton("Pedir")
    n.escribe(".dialogo .hoja input", "3")
    n.clic(".dialogo button", "Aceptar")
    for i in (1, 2, 3):
        n.espera(".nota .exito span", f"vuelta {i}")
    n.captura("l4-avisos")
    boton("Pedir")
    n.clic(".dialogo button", "Cancelar")
    texto(n, "lblEstado", "cancelado")

    boton("Preguntar")
    n.captura("l5-preguntar")
    n.clic(".dialogo button", "Nunca")
    texto(n, "lblEstado", "rechazó")
    boton("Preguntar")
    n.clic(".dialogo button", "Claro")
    texto(n, "lblEstado", "aceptó")

    # Un fallo de la base de datos lo atiende «Intentar».
    n.escribe("[data-nombre=numPrecio] input", "9")
    boton("Intentar")
    n.cumple("return document.querySelector('[data-nombre=lblEstado]').innerText.startsWith('Falló: ')", "Intentar atiende el error")
    print("  ", n.js("return document.querySelector('[data-nombre=lblEstado]').innerText"))
    assert not n.busca(".nota span", "no debe verse") and not n.busca(".dialogo")
    # «Antes de guardar» puede impedirlo.
    n.escribe("[data-nombre=txtNombre] input", "Prohibido")
    boton("Guardar")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] .motivo')?.textContent === 'Ese no'", "marca el error elegido")
    n.escribe("[data-nombre=txtNombre] input", "Leche")
    boton("Guardar")
    n.espera(".nota .exito span", "Guardado Leche")
    assert not n.busca(".nota span", "Guardado"), "«Avisar al terminar» está quitado"
    filas = sqlite3.connect(TMP / "datos.db").execute("SELECT nombre, precio FROM productos WHERE id > 3").fetchall()
    assert filas == [("Leche", 9.0)], filas

    boton("Largo")
    time.sleep(0.3)
    boton("Parar")
    texto(n, "lblEstado", "parado")

    boton("Notificar")
    fin = time.time() + 8
    while not (TMP / "avisos.txt").exists():
        assert time.time() < fin, "La notificación no llega al escritorio"
        time.sleep(0.05)
    assert json.loads((TMP / "avisos.txt").read_text()) == ["Tienda", "Caja", "Van &lt;1&gt; &amp; más"]
    assert not n.busca(".nota .informacion"), "no se repite dentro de la ventana"


def app():
    cerrar = escritorio()
    ruta = TMP / "tienda.vcarf"
    ruta.write_text(json.dumps(proyecto()))
    n = Navegador(MOTOR, ["--proyecto", str(ruta)])
    try:
        usar_app(n)
    except BaseException:
        n.captura("fallo-app")
        raise
    finally:
        n.cerrar()
        cerrar()
    print("Lógica en la aplicación: correcto")


class Editor(Navegador):
    def espera(self, selector, texto=None, seg=8):
        """Los paneles se desplazan: lo que se va a usar queda en el centro."""
        for _ in range(5):
            e = super().espera(selector, texto, seg)
            try:
                self.js("arguments[0].scrollIntoView({block: 'center'})", e)
                return e
            except RuntimeError:
                # La pantalla se ha vuelto a dibujar entre una cosa y otra.
                time.sleep(0.1)
        raise AssertionError(f"No se queda quieto: {selector}")


def montar(n):
    """Monta en el IDE: si la edad es menor de 18, un aviso; si no, repetir tres veces una suma."""
    n.escribe("#nombre-proyecto", "Taller")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.clic(".herramientas [aria-label='Formulario nuevo']")
    n.espera(".ventana > .barra", "Formulario nuevo")
    # Las piezas también se añaden con el teclado.
    def pieza(id, nombre):
        n.js("const b = document.querySelector(`[data-control=${arguments[0]}]`); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}))", id)
        n.cumple(f"return document.querySelector('.propiedades #prop-nombre')?.value === '{nombre}'", f"se añade {nombre}")
    pieza("numero", "numNumero")
    n.clic("#prop-obligatorio")
    n.escribe("#prop-avisoVacio", "¿Qué edad?")
    n.clic(".reglas button", "Añadir regla")
    n.elige("[aria-label='Regla 1']", "mayor")
    n.escribe("[aria-label='Valor de la regla 1']", "0")
    n.escribe("[aria-label='Mensaje de la regla 1']", "Más de cero")
    n.captura("l6-reglas")
    pieza("etiqueta", "lblEtiqueta")
    pieza("boton", "btnBoton")
    n.clic(".propiedades button[aria-label=Eventos], .propiedades button[title=Eventos]")
    n.clic(".acciones button", "Añadir acción")
    n.elige("[aria-label='Acción 1']", "si")
    n.clic(".propiedades .ampliar")
    n.espera(".dialogo [data-accion='1']")
    n.clic(".dialogo .condiciones button", "Añadir condición")
    n.elige(".dialogo [aria-label='Comparación 1']", "menor")
    n.escribe(".dialogo [aria-label='Valor 1']", "18")
    n.clic(".dialogo [data-rama=entonces] button", "Añadir acción")
    n.escribe(".dialogo [data-rama=entonces] [aria-label=Mensaje]", "Eres menor")
    n.clic(".dialogo [data-rama=sino] button", "Añadir acción")
    n.elige(".dialogo [aria-label='Acción 1b.1']", "repetir")
    n.clic(".dialogo [data-accion='1b.1'] [data-rama=acciones] button", "Añadir acción")
    n.elige(".dialogo [aria-label='Acción 1b.1.1']", "sumar")
    # Una variable nueva, que después se puede insertar en los textos.
    n.elige(".dialogo [data-accion='1b.1.1'] [aria-label=Control]", "@")
    n.escribe(".dialogo [aria-label='Nombre de la variable']", "cuenta")
    n.js("document.activeElement.blur()")
    n.cumple("return document.querySelector(\".dialogo [data-accion='1b.1.1'] [aria-label=Control]\")?.value === '@cuenta'", "la variable queda elegida")
    n.clic(".dialogo .grande > .lista > button", "Añadir acción")
    n.elige(".dialogo [aria-label='Acción 2']", "poner")
    etiqueta = n.js("return [...document.querySelectorAll(\".dialogo [data-accion='2'] [aria-label=Control] option\")].find(o => o.textContent === 'lblEtiqueta').value")
    n.elige(".dialogo [data-accion='2'] [aria-label=Control]", etiqueta)
    n.elige(".dialogo [data-accion='2'] [aria-label^='Insertar un dato en: Valor']", "cuenta")
    n.cumple("return document.querySelector(\".dialogo [data-accion='2'] [aria-label=Valor]\").value === '{cuenta}'", "se inserta la cita")
    n.captura("l7-editor")
    # Mover: entra en el último hueco del bloque anterior y vuelve a salir.
    n.clic(".dialogo [aria-label='Subir acción 2']")
    n.espera(".dialogo [data-accion='1b.2']")
    n.clic(".dialogo [aria-label='Bajar acción 1b.2']")
    n.espera(".dialogo [data-accion='2']")
    n.clic(".dialogo button", "Listo")
    n.captura("l8-panel")
    # Al cambiar el nombre del número no se pierde la condición.
    n.js("const e = [...document.querySelectorAll('.propiedades .objeto option')].find(o => o.textContent.startsWith('numNumero')); const s = e.parentElement; s.value = e.value; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".propiedades button[aria-label=Propiedades], .propiedades button[title=Propiedades]")
    n.escribe("#prop-nombre", "numEdad")
    n.js("document.activeElement.blur()")
    n.espera(".hoja [data-nombre=numEdad]")
    n.clic(".herramientas [aria-label=Guardar], .herramientas [aria-label^='Guardar']")


def editor():
    n = Editor(os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf"))
    ruta = TMP / "taller/taller.vcarf"
    try:
        montar(n)
        fin = time.time() + 8
        while "numEdad" not in (ruta.read_text() if ruta.exists() else ""):
            assert time.time() < fin, "El proyecto no se guarda"
            time.sleep(0.05)
    except BaseException:
        n.captura("fallo-editor")
        raise
    finally:
        n.cerrar()
    p = json.loads(ruta.read_text())
    f = next(f for f in p["formularios"] if any(c["nombre"] == "numEdad" for c in f["controles"]))
    p["inicio"] = f["id"]
    ruta.write_text(json.dumps(p))
    n = Navegador(MOTOR, ["--proyecto", str(ruta)])
    try:
        n.escribe("[data-nombre=numEdad] input", "15")
        n.clic("[data-nombre=btnBoton] button")
        n.espera(".dialogo p", "Eres menor")
        n.clic(".dialogo button", "Aceptar")
        n.escribe("[data-nombre=numEdad] input", "30")
        n.clic("[data-nombre=btnBoton] button")
        texto(n, "lblEtiqueta", "3")
        n.escribe("[data-nombre=numEdad] input", "-1")
        n.clic("[data-nombre=btnBoton] button")
        n.cumple("return document.querySelector('[data-nombre=numEdad] .motivo')?.textContent === 'Más de cero'", "la regla del IDE funciona")
    except BaseException:
        n.captura("fallo-hecho")
        raise
    finally:
        n.cerrar()
    print("Lógica montada en el IDE y ejecutada: correcto")


if __name__ == "__main__":
    parte = os.environ.get("VCARF_PARTE")
    try:
        if parte != "editor":
            app()
        if parte != "app":
            editor()
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
