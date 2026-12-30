#!/usr/bin/env python3
"""Prueba de los controles y las ventanas de las aplicaciones, con el motor real de Linux.

Uso: xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e_controles.py [carpeta para las capturas]
VCARF_MOTOR indica otro ejecutable del motor.
"""
import json, os, shutil, sqlite3, subprocess, time
from e2e import RAIZ, TMP, CTRL, Navegador

MOTOR = os.environ.get("VCARF_MOTOR", RAIZ / "salida/motores/linux-x64/sqlite/vcarf-motor")


def c(id, tipo, x=0, y=0, ancho=160, alto=32, anclas="ia", **k):
    lados = {"izquierda": "i" in anclas, "derecha": "d" in anclas, "arriba": "a" in anclas, "abajo": "b" in anclas}
    return {"id": id, "tipo": tipo, "nombre": id, "x": x, "y": y, "ancho": ancho, "alto": alto, "anclas": lados, "visible": True, "activo": True, **k}


def e(id, texto, acciones=(), hijos=(), **k):
    return {"id": id, "texto": texto, "activo": True, "acciones": list(acciones), "hijos": list(hijos), **k}


poner = lambda control, valor: {"tipo": "poner", "control": control, "valor": valor}
sobre = lambda tipo, control: {"tipo": tipo, "control": control}
abrir = lambda f: {"tipo": "abrir", "formulario": f}


def proyecto():
    con = sqlite3.connect(TMP / "datos.db")
    con.executescript("CREATE TABLE socios (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, cedula TEXT, activo BOOLEAN NOT NULL DEFAULT 0);"
                      "INSERT INTO socios (nombre) VALUES ('Ana'), ('Luis'), ('Eva');")
    con.close()
    dentro = lambda id, pagina=0: {"id": id, "pagina": pagina}
    principal = [
        c("mnu", "menu", elementos=[
            e("m1", "Archivo", hijos=[e("m11", "Marcar", [poner("lblMenu", "menú")], atajo="Ctrl+M", icono="correcto"), e("m12", "-"), e("m13", "Bloqueado", activo=False)]),
            e("m2", "Ver", hijos=[e("m21", "Más", hijos=[e("m211", "Profundo", [poner("lblMenu", "submenú")])])])]),
        c("bar", "barra_herramientas", elementos=[e("b1", "Socios", [abrir("socios")], icono="personas")]),
        c("est", "barra_estado", texto="Listo"),
        c("ctx", "menu_contextual", elementos=[e("x1", "Del botón derecho", [poner("lblMenu", "contextual")])]),
        c("tmr", "temporizador", intervalo=100, clic=[{"tipo": "sumar", "control": "numCuenta", "valor": "1"}]),
        c("lblMenu", "etiqueta", 10, 10, texto="—", aspecto={"colorTexto": "#ff0000", "negrita": True, "tamano": 20}, menu="ctx", cursor="help"),
        c("numCuenta", "numero", 200, 10, 80, inicial="0"),
        c("btnParar", "boton", 300, 10, 100, 32, "da", texto="Parar", clic=[sobre("desactivar", "tmr")]),
        c("txtCedula", "texto", 10, 50, formato="mascara", mascara="L-00.000.000", cambio=[poner("lblEco", "C={txtCedula}")]),
        c("lblEco", "etiqueta", 200, 50, 200, texto=""),
        c("txtNumeros", "texto", 10, 90, formato="solo_numeros", largo=4),
        c("txtLetras", "texto", 200, 90, formato="solo_texto", mayusculas="mayusculas"),
        c("txtClave", "texto", 10, 130, formato="contrasena"),
        c("intVer", "interruptor", 200, 130, texto="Avisos", inicial="true"),
        c("grp", "grupo", 10, 170, 380, 200, "idab", texto="Datos"),
        c("tab", "pestanas", 20, 195, 360, 165, "idab", paginas=["Uno", "Dos"], dentro=dentro("grp")),
        c("txtUno", "texto", 30, 240, 200, 32, "ida", dentro=dentro("tab", 0)),
        c("optDos", "opciones", 30, 240, 120, 80, opciones=["Rojo", "Verde"], dentro=dentro("tab", 1), cambio=[poner("proAvance", "75")]),
        c("proAvance", "progreso", 160, 250, 200, 16, dentro=dentro("tab", 1)),
    ]
    socios = [
        c("navSocios", "navegador", 10, 10, 280), c("txtNombre", "texto", 10, 60, campo="nombre", obligatorio=True),
        c("chkActivo", "casilla", 10, 100, texto="Activo", campo="activo")]
    fijo = {"borde": "fija", "minimizar": False, "maximizar": False, "estado": "normal", "siempreEncima": False, "rotulo": "ambos", "apertura": "dentro", "modal": True}
    ventana = {**fijo, "apertura": "ventana"}
    f = lambda id, titulo, ancho, alto, controles, **k: {"id": id, "nombre": id, "titulo": titulo, "ancho": ancho, "alto": alto, "enMenu": id == "principal", "tabla": None, "controles": controles, **k}
    return {"formato": 1, "id": "e2e-controles", "nombre": "Club", "version": "1", "tema": {"acento": "#005961", "modo": "claro"},
            "conexion": {"motor": "sqlite", "archivo": "datos.db"}, "inicio": "principal", "formularios": [
                f("principal", "Principal", 420, 380, principal, menu="ctx", colorFondo="#fff8e0"),
                f("socios", "Socios", 300, 160, socios, tabla="socios", ventana=fijo),
                f("aparte", "Aparte", 333, 144, [c("lblAparte", "etiqueta", 10, 10, texto="Hola")], ventana=ventana)]}


def valor(n, id):
    return n.js(f"return document.querySelector('[data-nombre={id}] :is(input, select)').value")


def texto(n, id, esperado):
    n.cumple(f"return document.querySelector('[data-nombre={id}]').innerText.trim() === {json.dumps(esperado)}", f"{id} dice {esperado!r}")


def usar(n):
    n.espera("[data-nombre=lblMenu]")
    # Medida: 420 × (380 + menú 30 + barra 40 + estado 26).
    n.cumple("return innerWidth === 420 && innerHeight === 476", "la ventana respeta la medida del formulario")
    hoja = n.js("const r = document.querySelector('.lienzo').getBoundingClientRect(); return [r.width, r.height]")
    assert hoja == [420, 380], hoja
    caja = "const r = document.querySelector('[data-nombre={}]').getBoundingClientRect(), l = document.querySelector('.lienzo').getBoundingClientRect(); return [r.x - l.x, r.y - l.y, r.width, r.height]"
    for id, esperado in {"btnParar": [300, 10, 100, 32], "txtUno": [30, 240, 200, 32], "tab": [20, 195, 360, 165]}.items():
        assert n.js(caja.format(id)) == esperado, (id, n.js(caja.format(id)))
    aspecto = n.js("const s = getComputedStyle(document.querySelector('[data-nombre=lblMenu] .etiqueta')); return [s.color, s.fontSize, s.cursor]")
    assert aspecto == ["rgb(255, 0, 0)", "20px", "help"], aspecto
    n.captura("c1-principal")

    # Temporizador: suma solo y se detiene con el botón.
    n.cumple("return Number(document.querySelector('[data-nombre=numCuenta] input').value) >= 3", "el temporizador suma")
    n.clic("[data-nombre=btnParar] button")
    time.sleep(0.2)
    antes = valor(n, "numCuenta")
    time.sleep(0.5)
    assert valor(n, "numCuenta") == antes, "el temporizador se detiene"

    # Menú, submenú y botón derecho.
    n.clic(".barra-menu button", "Archivo")
    n.captura("c2-menu")
    assert n.js("return document.querySelector('[data-id=m13]').disabled")
    n.clic("[data-id=m11]")
    texto(n, "lblMenu", "menú")
    n.clic(".barra-menu button", "Ver")
    n.clic("[data-id=m21]")
    n.clic("[data-id=m211]")
    texto(n, "lblMenu", "submenú")

    # Cajas con formato: se teclea de más y solo queda lo permitido.
    def teclea(id, que, esperado):
        el = n.espera(f"[data-nombre={id}] input")
        n._pedir("POST", f"/element/{list(el.values())[0]}/value", {"text": que})
        fin = time.time() + 5
        while valor(n, id) != esperado:
            assert time.time() < fin, f"{id}: {que!r} queda como {valor(n, id)!r} y no como {esperado!r}"
            time.sleep(0.05)
    teclea("txtCedula", "v12a345678", "v-12.345.678")
    texto(n, "lblEco", "C=" + valor(n, "txtCedula"))
    teclea("txtNumeros", "1a2b3c4d5", "1234")
    teclea("txtLetras", "ana 1ñ", "ANA Ñ")
    assert n.js("return document.querySelector('[data-nombre=txtClave] input').type") == "password"
    assert n.js("return document.querySelector('[data-nombre=intVer] input').checked")

    # Pestañas: lo de la segunda no se ve hasta elegirla.
    assert not n.busca("[data-nombre=optDos]") and n.busca("[data-nombre=txtUno]")
    n.clic("[role=tab]", "Dos")
    n.clic("[data-nombre=optDos] label", "Verde")
    n.cumple("return document.querySelector('[role=progressbar]').ariaValueNow === '75'", "elegir una opción mueve la barra de progreso")
    assert not n.busca("[data-nombre=txtUno]")
    n.captura("c3-pestanas")
    n.clic("[role=tab]", "Uno")

    # Formulario dentro de otro y navegador de registros.
    n.clic(".herramientas button", "Socios")
    n.clic(".dialogo [aria-label=Primero]")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] input').value === 'Ana'", "primer registro")
    n.clic(".dialogo [aria-label=Siguiente]")
    n.cumple("return document.querySelector('[data-nombre=txtNombre] input').value === 'Luis'", "siguiente registro")
    n.escribe("[data-nombre=txtNombre] input", "Luis Rojas")
    n.clic("[data-nombre=chkActivo] input")
    n.clic(".dialogo [aria-label=Guardar]")
    n.espera(".nota .exito")
    n.captura("c4-registros")
    n.clic(".dialogo .cerrar")
    assert sqlite3.connect(TMP / "datos.db").execute("SELECT nombre, activo FROM socios WHERE id = 2").fetchone() == ("Luis Rojas", 1)

    # Anclas: al agrandar la ventana, lo sujeto a dos bordes se estira.
    n._pedir("POST", "/window/rect", {"width": 620, "height": 576})
    n.cumple("return innerWidth === 620 && innerHeight === 576", "la ventana se agranda")
    for id, esperado in {"btnParar": [500, 10, 100, 32], "txtUno": [30, 240, 400, 32], "tab": [20, 195, 560, 265], "lblMenu": [10, 10, 160, 32]}.items():
        assert n.js(caja.format(id)) == esperado, (id, n.js(caja.format(id)))
    n.captura("c5-anclas")

    # Al final: después de usar «actions», WebKitWebDriver ya no envía bien eñes ni mayúsculas.
    x, y = n.centro(n.espera("[data-nombre=lblMenu]"))
    n.raton([{"type": "pointerMove", "duration": 0, "x": x, "y": y}, {"type": "pointerDown", "button": 2}, {"type": "pointerUp", "button": 2}])
    n.clic("[data-id=x1]")
    texto(n, "lblMenu", "contextual")
    n.teclas(CTRL, "m")
    texto(n, "lblMenu", "menú")


def ventana_aparte(ruta, p):
    """Un formulario en su propia ventana, de tamaño fijo. Se mide con el servidor gráfico."""
    # La página principal lo abre sola: así no depende de que el controlador maneje la segunda ventana.
    p["formularios"][0]["alAbrirse"] = [abrir("aparte")]
    ruta.write_text(json.dumps(p))
    n = Navegador(MOTOR, ["--proyecto", str(ruta)])
    try:
        n.espera("[data-nombre=lblMenu]")
        fin = time.time() + 8
        while True:
            r = subprocess.run(["xwininfo", "-name", "Aparte - Club"], capture_output=True, text=True).stdout
            if "Width: 333" in r and "Height: 144" in r:
                break
            assert time.time() < fin, "La segunda ventana no respeta su medida:\n" + r + subprocess.run(["xwininfo", "-root", "-tree"], capture_output=True, text=True).stdout
            time.sleep(0.1)
        fija = subprocess.run(["xprop", "-name", "Aparte - Club", "WM_NORMAL_HINTS"], capture_output=True, text=True).stdout
        assert "minimum size: 333 by 144" in fija and "maximum size: 333 by 144" in fija, fija
        icono = subprocess.run(["xprop", "-len", "8", "-name", "Aparte - Club", "_NET_WM_ICON"], capture_output=True, text=True).stdout
        assert "256, 256" in icono or "256 x 256" in icono, icono[:200]
    finally:
        n.cerrar()


def main():
    try:
        p = proyecto()
        # Un icono propio, de 256 píxeles como los que prepara el IDE, para comprobar que llega a la ventana.
        import base64
        p["icono"] = "data:image/png;base64," + base64.b64encode((RAIZ / "marca/iconos/128x128@2x.png").read_bytes()).decode()
        ruta = TMP / "club.vcarf"
        ruta.write_text(json.dumps(p))
        n = Navegador(MOTOR, ["--proyecto", str(ruta)])
        try:
            usar(n)
        except BaseException:
            n.captura("fallo")
            raise
        finally:
            n.cerrar()
        print("Controles: correcto")
        ventana_aparte(ruta, p)
        print("Ventana aparte, de tamaño fijo: correcto")
    finally:
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()
