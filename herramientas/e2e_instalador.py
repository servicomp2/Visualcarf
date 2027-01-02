#!/usr/bin/env python3
"""Prueba del asistente que instala en Windows las aplicaciones generadas, dentro de un Wine aparte y con pulsaciones de verdad.

Uso: xvfb-run -a -s "-screen 0 800x600x24" herramientas/e2e_instalador.py [carpeta para las capturas]
VCARF_INSTALADOR indica otro programa instalador. Hacen falta Wine, libXtst e ImageMagick (para las capturas).
"""
import ctypes, gzip, io, json, os, shutil, struct, subprocess, sys, tarfile, tempfile, time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BASE = Path(os.environ.get("VCARF_INSTALADOR", RAIZ / "salida/motores/windows-x64/instalador.exe"))
CAPTURAS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
TMP = Path(tempfile.mkdtemp(prefix="vcarf-instala-"))

X = ctypes.CDLL("libX11.so.6")
T = ctypes.CDLL("libXtst.so.6")
X.XOpenDisplay.restype = ctypes.c_void_p
X.XStringToKeysym.restype = ctypes.c_ulong
X.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
X.XkbKeycodeToKeysym.argtypes = [ctypes.c_void_p, ctypes.c_uint8, ctypes.c_int, ctypes.c_int]
X.XkbKeycodeToKeysym.restype = ctypes.c_ulong
X.XFlush.argtypes = [ctypes.c_void_p]
T.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]
pantalla = X.XOpenDisplay(None)
NOMBRES = {"\\": "backslash", ":": "colon", "-": "minus", " ": "space"}


def tecla(nombre, con=()):
    simbolo = X.XStringToKeysym(nombre.encode())
    codigo = X.XKeysymToKeycode(pantalla, simbolo)
    if X.XkbKeycodeToKeysym(pantalla, codigo, 0, 0) != simbolo:
        con = (*con, "Shift_L")
    otras = [X.XKeysymToKeycode(pantalla, X.XStringToKeysym(k.encode())) for k in con]
    for k, abajo in [*[(k, 1) for k in otras], (codigo, 1), (codigo, 0), *[(k, 0) for k in reversed(otras)]]:
        T.XTestFakeKeyEvent(pantalla, k, abajo, 0)
        X.XFlush(pantalla)
        time.sleep(0.02)


def escribe(texto):
    for c in texto:
        tecla(NOMBRES.get(c, c))


def espera(que, comprobar, seg=15):
    fin = time.time() + seg
    while not (r := comprobar()):
        assert time.time() < fin, f"No se cumple: {que}"
        time.sleep(0.1)
    return r


def captura(nombre):
    time.sleep(0.5)
    if CAPTURAS:
        CAPTURAS.mkdir(parents=True, exist_ok=True)
        subprocess.run(["import", "-window", "root", str(CAPTURAS / f"{nombre}.png")], check=True)


def instalador(version, **mas):
    """Lo mismo que hace el IDE: el programa, la aplicación en un .tar.gz, su longitud y la marca."""
    ficha = {"id": "prueba-1", "nombre": "Mi Tienda", "version": version, "archivo": "mi-tienda", "autor": "Ana Ruiz", "web": "https://ejemplo.org", "condiciones": "", **mas}
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode="w") as t:
        for nombre, datos in [("aplicacion.json", json.dumps(ficha).encode()), ("mi-tienda.exe", BASE.read_bytes() + version.encode()), ("WebView2Loader.dll", b"x" * 300_000), ("LICENCIAS-DE-TERCEROS.txt", b"licencias")]:
            i = tarfile.TarInfo(nombre)
            i.size = len(datos)
            t.addfile(i, io.BytesIO(datos))
    paquete = gzip.compress(b.getvalue())
    ruta = TMP / f"mi-tienda-{version}-instalador.exe"
    ruta.write_bytes(BASE.read_bytes() + paquete + struct.pack("<Q", len(paquete)) + b"VCARF-INSTALA-01")
    return ruta


def main():
    casa = TMP / "casa"
    casa.mkdir()
    env = {**os.environ, "HOME": str(casa), "WINEPREFIX": str(casa / "p"), "WINEDEBUG": "-all", "WINEDLLOVERRIDES": "winemenubuilder.exe=d;mscoree=d;mshtml=d", "LANG": "es_ES.UTF-8"}
    wine = lambda *a: subprocess.run(["wine", *map(str, a)], env=env, capture_output=True, timeout=90)
    c = casa / "p/drive_c"
    accesos = lambda: sorted(p.parent.name for p in (c / "users").rglob("Mi Tienda.lnk"))
    registro = lambda: wine("reg", "query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\VisualCarf-prueba-1").stdout.decode(errors="replace")
    abierto = None

    def abrir(ruta):
        nonlocal abierto
        abierto = subprocess.Popen(["wine", "explorer", "/desktop=prueba,800x600", str(ruta)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(4)

    try:
        wine("wineboot", "-i")
        # Nueva, con condiciones y en una carpeta elegida que ya tiene otras cosas.
        (c / "apps").mkdir()
        (c / "apps/ajeno.txt").write_text("x")
        abrir(instalador("1.0.0", condiciones="Puedes usarla libremente.\nSin garantía."))
        captura("i1-bienvenida")
        tecla("Return")
        captura("i2-condiciones")
        tecla("Return")  # Sin aceptar no se sigue.
        captura("i2b-sin-aceptar")
        tecla("a", ["Alt_L"])
        time.sleep(0.3)
        tecla("s", ["Alt_L"])
        captura("i3-carpeta")
        tecla("c", ["Alt_L"])
        tecla("a", ["Control_L"])
        escribe("no vale")
        tecla("s", ["Alt_L"])
        captura("i3b-carpeta-mala")
        tecla("Return")
        time.sleep(0.3)
        tecla("c", ["Alt_L"])
        tecla("a", ["Control_L"])
        escribe("C:\\apps")
        tecla("s", ["Alt_L"])
        captura("i4-accesos")
        tecla("e", ["Alt_L"])
        tecla("s", ["Alt_L"])
        captura("i5-resumen")
        assert not (c / "apps/mi-tienda").exists(), "antes de Instalar no se toca nada"
        tecla("i", ["Alt_L"])
        programa = c / "apps/mi-tienda"
        espera("se instala en la carpeta elegida", lambda: "prueba-1" in registro(), 30)
        captura("i6-final")
        assert sorted(p.name for p in programa.iterdir()) == ["LICENCIAS-DE-TERCEROS.txt", "WebView2Loader.dll", "aplicacion.json", "desinstalar.exe", "mi-tienda.exe"], list(programa.iterdir())
        assert accesos() == ["Programs"], accesos()
        r = registro()
        assert "Ana Ruiz" in r and r"C:\apps\mi-tienda" in r, r
        tecla("a", ["Alt_L"])  # Sin abrir nada al terminar.
        tecla("f", ["Alt_L"])
        espera("el asistente se cierra", lambda: abierto.poll() is not None)

        # La siguiente versión sigue en la misma carpeta, sin preguntarla, y respeta los accesos quitados.
        abrir(instalador("1.1.0"))
        captura("i7-actualizar")
        tecla("Return")
        captura("i8-accesos")
        tecla("Return")
        time.sleep(0.5)
        captura("i9-resumen")
        tecla("i", ["Alt_L"])
        espera("se actualiza", lambda: (programa / "mi-tienda.exe").read_bytes().endswith(b"1.1.0") and "1.1.0" in registro(), 30)
        assert accesos() == ["Programs"], accesos()
        time.sleep(0.5)
        tecla("a", ["Alt_L"])
        tecla("f", ["Alt_L"])
        espera("el asistente se cierra", lambda: abierto.poll() is not None)

        # Salir a medias no instala nada.
        abrir(instalador("1.2.0"))
        tecla("Escape")
        captura("i10-salir")
        tecla("Return")
        time.sleep(1)
        assert (programa / "mi-tienda.exe").read_bytes().endswith(b"1.1.0")
        espera("se cierra al salir", lambda: abierto.poll() is not None)

        # Sin preguntas, y quitarla: lo ajeno se queda.
        (programa / "mio.txt").write_text("x")
        assert wine(programa / "desinstalar.exe", "/S").returncode == 0
        espera("se quita", lambda: [p.name for p in programa.iterdir()] == ["mio.txt"] and not accesos(), 20)
        assert "prueba-1" not in registro() and (c / "apps/ajeno.txt").exists()
        assert wine(instalador("2.0.0"), "/S", r"/D=C:\otra").returncode == 0
        assert (c / "otra/mi-tienda.exe").exists() and accesos() == ["Desktop", "Programs"], accesos()
        print("Asistente de instalación: correcto")
    except BaseException:
        captura("i-fallo")
        raise
    finally:
        wine("wineboot", "-k")
        shutil.rmtree(TMP, ignore_errors=True)


main()
