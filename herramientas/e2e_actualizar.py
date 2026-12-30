#!/usr/bin/env python3
"""Prueba de la actualización completa: un VisualCarf 0.0.1 instalado encuentra la 0.0.2, la descarga, comprueba la firma,
la instala y vuelve a abrirse. Todo es real salvo `pkexec`, sustituido por uno que extrae el paquete en una carpeta
temporal en lugar de instalarlo en el sistema. La clave de firma se crea para la prueba.

Uso: xvfb-run -a -s "-screen 0 1440x900x24" herramientas/e2e_actualizar.py [carpeta para capturas]
"""
import http.server, json, os, shutil, subprocess, threading, time
from pathlib import Path

# Los paquetes ocupan demasiado para /tmp, que suele estar en la memoria.
os.environ["TMPDIR"] = str(Path(__file__).resolve().parent.parent / "target/tmp")
os.makedirs(os.environ["TMPDIR"], exist_ok=True)
from e2e import RAIZ, TMP, Navegador

PUERTO = 48917
pedidas, servidos = [], {}


class Servidor(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        pedidas.append(self.path)
        r = servidos.get(self.path.rsplit("/", 1)[-1])
        self.send_response(200 if r else 404)
        self.send_header("Content-Length", str(len(r or b"")))
        self.end_headers()
        self.wfile.write(r or b"")

    def log_message(self, *a):
        pass


def compilar(version, publica):
    conf = {"version": version, "bundle": {"resources": None}, "plugins": {"updater": {
        "endpoints": [f"http://127.0.0.1:{PUERTO}/{{{{current_version}}}}/latest.json"], "dangerousInsecureTransportProtocol": True, "pubkey": publica}}}
    destino = RAIZ / "target/e2e-actualizar"
    r = subprocess.run(["cargo", "tauri", "build", "--debug", "--bundles", "deb", "--config", json.dumps(conf)], cwd=RAIZ / "ide",
                       env={**os.environ, "CARGO_TARGET_DIR": str(destino), "CARGO_PROFILE_DEV_DEBUG": "0"}, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[-3000:]
    return shutil.copy(destino / f"debug/bundle/deb/VisualCarf_{version}_amd64.deb", TMP)


def firmar(archivo, version):
    subprocess.run(["cargo", "tauri", "signer", "sign", "-f", TMP / "clave", "-p", "", "--app-version", version, archivo], cwd=RAIZ, check=True, capture_output=True)
    return (TMP / (os.path.basename(archivo) + ".sig")).read_text()


def anunciar(version, firma):
    servidos["latest.json"] = json.dumps({"version": version, "notes": "- Una mejora de prueba", "platforms": {
        "linux-x86_64-deb": {"signature": firma, "url": f"http://127.0.0.1:{PUERTO}/nuevo.deb"}}}).encode()


def buscar(n):
    n.clic("button", "Acerca de VisualCarf")
    n.clic(".dialogo button", "Buscar ahora")


def main():
    n = None
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", PUERTO), Servidor)
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    try:
        subprocess.run(["cargo", "tauri", "signer", "generate", "--ci", "-p", "", "-w", TMP / "clave"], check=True, capture_output=True)
        publica = (TMP / "clave.pub").read_text().strip()
        viejo, nuevo = compilar("0.0.1", publica), compilar("0.0.2", publica)
        sistema, guion = TMP / "sistema", TMP / "bin/pkexec"
        subprocess.run(["dpkg-deb", "-x", viejo, sistema], check=True)
        guion.parent.mkdir()
        guion.write_text(f'#!/bin/sh\necho "$@" >> "{TMP}/pkexec.log"\n[ -f "{TMP}/negar" ] && exit 126\n'
                         f'for f; do :; done\nrm -rf "{sistema}/usr/bin" && exec dpkg-deb -x "$f" "{sistema}"\n')
        guion.chmod(0o755)
        os.environ["PATH"] = f"{guion.parent}:{os.environ['PATH']}"
        ide = sistema / "usr/bin/visualcarf"
        firma = firmar(nuevo, "0.0.2")
        servidos["nuevo.deb"] = open(nuevo, "rb").read()

        # Un paquete alterado se rechaza y al abrir no se molesta con el error.
        anunciar("0.0.2", firma)
        servidos["nuevo.deb"] += b"x"
        n = Navegador(ide)
        for _ in range(100):
            if "/nuevo.deb" in pedidas:
                break
            time.sleep(0.05)
        assert "/nuevo.deb" in pedidas, "al abrir se busca y se descarga sola"
        time.sleep(1)
        assert not n.busca(".actualizacion") and not n.busca(".nota .error")
        buscar(n)
        n.espera(".nota .error")
        assert "signature" in n.js("return document.querySelector('.nota').innerText").lower()
        print("Paquete alterado, rechazado: correcto")

        # Tampoco vale anunciar como nueva una versión firmada con otro número.
        servidos["nuevo.deb"] = servidos["nuevo.deb"][:-1]
        anunciar("0.0.9", firma)
        n.clic(".nota .cerrar")
        n.clic(".dialogo button", "Buscar ahora")
        n.espera(".nota .error")
        assert not n.busca(".actualizacion")
        n.captura("act-1-acerca-de")
        autor = n.js("return document.querySelector('.dialogo dl').innerText")
        assert "0.0.1" in autor and "Cesar Augusto Rojas Fuenmayor" in autor and "servicomp2/Visualcarf" in autor, autor
        n.cerrar()
        print("Versión falsa, rechazada: correcto")

        # Lo normal: se abre, aparece el aviso; si no se da permiso, todo sigue igual.
        anunciar("0.0.2", firma)
        (TMP / "negar").touch()
        n = Navegador(ide)
        n.espera(".actualizacion h2", "VisualCarf 0.0.2 está lista", 15)
        n.captura("act-2-aviso")
        n.clic(".actualizacion button", "Actualizar y reiniciar")
        n.espera(".nota .error span", "No se instaló la actualización: falta el permiso de administrador.")
        (TMP / "negar").unlink()
        antes = len(pedidas)
        try:
            n.clic(".actualizacion button", "Actualizar y reiniciar")
        except (OSError, RuntimeError):
            pass  # el IDE se cerró antes de responder
        for _ in range(200):
            if "/0.0.2/latest.json" in pedidas[antes:]:
                break
            time.sleep(0.1)
        assert "/0.0.2/latest.json" in pedidas[antes:], f"la versión nueva no se abrió sola: {pedidas[antes:]}"
        assert (TMP / "pkexec.log").read_text().startswith("apt-get install -y /"), "se instala con apt-get"
        print("Actualización y reinicio: correcto")
    finally:
        if n:
            try:
                n.cerrar()
            except (OSError, RuntimeError):
                pass
        subprocess.run(["pkill", "-f", f"^{TMP}/sistema/"])
        shutil.rmtree(TMP, ignore_errors=True)


main()
