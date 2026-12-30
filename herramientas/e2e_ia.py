#!/usr/bin/env python3
"""Prueba del asistente en el IDE real: una API simulada y la conexión MCP. Con --codex, además,
una petición de verdad a Codex, que gasta de la suscripción de quien la ejecuta.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_ia.py [carpeta para capturas] [--codex]
"""
import http.server, json, os, subprocess, sys, threading
con_codex = "--codex" in sys.argv
sys.argv = [a for a in sys.argv if a != "--codex"]
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import e2e
from e2e import TMP, Navegador, RAIZ

IDE = os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf")
peticiones = []
control = lambda **k: {"op": "agregar_control", "formulario": "frmPanel", "tipo": "grafico", "nombre": "", "x": 24, "y": 24, "ancho": 400, "alto": 280,
                       "texto": "Citas por mes", "campo": "", "tabla": "citas", "estilo": "normal", "estirar": False, "abrir": "", "acciones": [],
                       "grafico": {"forma": "area", "grupo": "fecha", "periodo": "mes", "calculo": "contar", "campo": ""}, **k}
campo = lambda n, t="texto", r="": {"nombre": n, "tipo": t, "obligatorio": False, "relacion": r}
PLAN = {"respuesta": "Te propongo esto.", "operaciones": [
    {"op": "crear_tabla", "nombre": "pacientes", "campos": [campo("nombre")]},
    {"op": "crear_tabla", "nombre": "citas", "campos": [campo("paciente", "entero", "pacientes"), campo("fecha", "fecha")]},
    {"op": "generar_pantallas", "tabla": "citas"},
    {"op": "crear_formulario", "nombre": "frmPanel", "titulo": "Resumen", "tabla": "", "en_menu": True, "ancho": 600, "alto": 400}, control()]}


class Api(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        cuerpo = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        peticiones.append((self.path, self.headers.get("Authorization"), cuerpo))
        plan = PLAN if len(peticiones) == 1 else {"respuesta": "Mal", "operaciones": [{"op": "generar_pantallas", "tabla": "inventada"}]}
        r = json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(plan)}}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(r)))
        self.end_headers()
        self.wfile.write(r)

    def log_message(self, *a):
        pass


def elegir(n, via):
    n.js("const r = document.querySelector(`input[value=${arguments[0]}]`); r.click()", via)


def pedir(n, texto):
    n.escribe("#ia-texto", texto)
    n.clic(".asistente button", "Enviar")


def por_api(n, puerto):
    n.escribe("#nombre-proyecto", "Consultorio")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.clic("header button", "Asistente")
    elegir(n, "compatible")
    n.escribe("#ia-url", f"http://127.0.0.1:{puerto}/v1")
    n.escribe("#ia-modelo", "simulado")
    n.cumple("return document.querySelector('#ia-clave') !== null", "los ajustes")
    n.captura("ia-1-ajustes")
    n.clic(".ajustes > button", "Listo")
    pedir(n, "Quiero llevar las citas de mis pacientes")
    n.espera(".mensaje ol")
    n.captura("ia-2-propuesta")
    assert not n.js("return document.querySelectorAll('.formularios .linea').length"), "nada se aplica sin permiso"
    n.clic("button", "Aplicar cambios")
    n.espera("p", "Todavía no hay datos.")
    formularios = n.js("return document.querySelector('.formularios').innerText")
    assert all(f in formularios for f in ("frmCitas", "frmCitasFicha", "frmPanel")), formularios
    n.captura("ia-3-aplicado")
    ruta, clave, cuerpo = peticiones[0]
    assert ruta == "/v1/chat/completions" and clave is None and cuerpo["model"] == "simulado"

    # Una propuesta imposible no cambia nada.
    pedir(n, "Otra cosa")
    n.cumple("return document.querySelectorAll('.mensaje ol').length === 2", "la segunda propuesta")
    assert "Estado: aplicado" in json.dumps(peticiones[1][2]), "la IA sabe que su propuesta se aplicó"
    n.clic("button", "Aplicar cambios")
    n.espera(".charla .error", "Paso 1: La tabla «inventada» no existe.")
    n.clic("button", "Descartar")


def por_mcp(n):
    n.clic(".via")
    elegir(n, "claude_code")
    n.clic(".ajustes > button", "Listo")
    n.espera(".charla summary")
    proyecto = TMP / "consultorio/consultorio.vcarf"
    contexto = proyecto.parent / ".visualcarf/contexto.json"
    n.js("document.querySelector('.charla details').open = true")
    n.captura("ia-4-claude-code")
    mcp = subprocess.Popen([str(IDE), "--mcp", str(proyecto)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def llama(i, metodo, **params):
        mcp.stdin.write(json.dumps({"jsonrpc": "2.0", "id": i, "method": metodo, "params": params}) + "\n")
        mcp.stdin.flush()

    def lee(i):
        r = json.loads(mcp.stdout.readline())
        assert r["id"] == i, r
        return r["result"]

    try:
        llama(1, "initialize", protocolVersion="2025-06-18", capabilities={}, clientInfo={"name": "e2e", "version": "1"})
        assert lee(1)["serverInfo"]["name"] == "visualcarf"
        llama(2, "tools/call", name="ver_proyecto", arguments={})
        r = lee(2)
        assert not r["isError"] and "frmPanel" in r["content"][0]["text"], r
        plan = {"respuesta": "Añado el teléfono.", "operaciones": [{"op": "agregar_campo", "tabla": "pacientes", "campo": campo("telefono")}]}
        llama(3, "tools/call", name="proponer_cambios", arguments=plan)
        n.clic("button", "Aplicar cambios")
        r = lee(3)
        assert "aceptó" in r["content"][0]["text"], r
        n.cumple("return [...document.querySelectorAll('.campo-tabla')].some(b => b.textContent === 'telefono')", "el campo nuevo aparece")
    finally:
        mcp.stdin.close()
        mcp.wait(5)
    n.clic(".asistente header .cerrar")
    for _ in range(40):
        if not contexto.exists():
            break
        e2e.time.sleep(0.1)
    assert not contexto.exists(), "al cerrar el panel se retira el proyecto"


def por_codex(n):
    n.clic("header button", "Asistente")
    n.clic(".via")
    elegir(n, "codex")
    n.clic(".ajustes > button", "Listo")
    previas = n.js("return document.querySelectorAll('.mensaje').length")
    pedir(n, "Añade a pacientes un campo para la fecha de nacimiento. Nada más.")
    n.cumple(f"return document.querySelectorAll('.mensaje').length > {previas + 1} || document.querySelector('.charla .error')", "Codex responde", 170)
    n.captura("ia-5-codex")
    print("Codex:", n.js("return [...document.querySelectorAll('.mensaje')].at(-1).innerText"))
    assert not n.busca(".charla .error"), n.js("return document.querySelector('.charla .error').innerText")
    n.clic("button", "Aplicar cambios")
    n.cumple("return [...document.querySelectorAll('.campo-tabla')].some(b => b.textContent.includes('nacimiento'))", "el campo de Codex aparece")


def main():
    api = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Api)
    threading.Thread(target=api.serve_forever, daemon=True).start()
    n = Navegador(IDE)
    try:
        por_api(n, api.server_port)
        print("Asistente por API: correcto")
        por_mcp(n)
        print("Asistente por MCP: correcto")
        if con_codex:
            por_codex(n)
            print("Asistente con Codex: correcto")
    finally:
        n.cerrar()
        e2e.shutil.rmtree(TMP, ignore_errors=True)


main()
