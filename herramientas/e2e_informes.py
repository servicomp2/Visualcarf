#!/usr/bin/env python3
"""Prueba de los informes: se crean y diseñan en el IDE, se guardan en todos los formatos y se abren desde una aplicación.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_informes.py [carpeta para las capturas]
Necesita pdftotext y pdfinfo, y el motor y el IDE compilados sin --release: solo ellos guardan sin preguntar dónde.
VCARF_MOTOR y VCARF_IDE indican otros ejecutables. Con VCARF_PRUEBA_PG y VCARF_PRUEBA_MARIADB se abre también con esos servidores.
"""
import csv, json, os, re, shutil, sqlite3, subprocess, sys, time, traceback, zipfile
from pathlib import Path
from e2e import RAIZ, TMP, CTRL, Navegador
from e2e_logica import Editor

SALIDA = TMP / "guardados"
SALIDA.mkdir()
os.environ["VCARF_GUARDAR_EN"] = str(SALIDA)
MOTOR = os.environ.get("VCARF_MOTOR", RAIZ / "target/debug/vcarf-motor")
IDE = os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf")
CLIENTES = ["Ana Muñoz", "Bruno Peña", "Carla Ibáñez"]
VENTAS = [(1 + i % 3, f"2026-{1 + i // 40:02}-{1 + i % 28:02}", f"Artículo {i:03}", round(10 + i * 1.25, 2)) for i in range(100)]
TOTAL = round(sum(v[3] for v in VENTAS), 2)
plano = lambda s: re.sub(r"[^\d]", "", s)
"""Las cifras sin separadores: dependen del idioma del equipo."""


def archivo(nombre):
    fin = time.time() + 15
    r = SALIDA / nombre
    while not r.exists() or not r.stat().st_size:
        assert time.time() < fin, f"No se guarda {nombre}"
        time.sleep(0.05)
    time.sleep(0.2)
    return r


def pdf(nombre):
    r = archivo(nombre)
    paginas = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", r], capture_output=True, text=True, check=True).stdout)[1])
    return paginas, subprocess.run(["pdftotext", "-layout", r, "-"], capture_output=True, text=True, check=True).stdout


def guardar(n, formato, extension):
    n.clic(".visor .barra button", "Guardar como")
    n.clic("[role=menuitem]", formato)
    n.cumple(f"return [...document.querySelectorAll('.nota')].some(x => x.textContent.includes('.{extension}'))", f"avisa de que ha guardado {formato}")
    n.cumple("return [...document.querySelectorAll('.visor .barra button')].find(b => b.textContent === 'Guardar como').disabled === false", "se puede guardar otra vez")


def disenar(n):
    n.escribe("#nombre-proyecto", "Ventas")
    n.escribe("#carpeta-proyecto", str(TMP))
    n.clic("button", "Crear proyecto")
    n.espera(".explorador")
    base = next((TMP / "ventas").glob("*.db"))
    con = sqlite3.connect(base)
    con.executescript("CREATE TABLE clientes (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, ciudad TEXT);"
                      "CREATE TABLE ventas (id INTEGER PRIMARY KEY, cliente INTEGER REFERENCES clientes(id), fecha DATE, detalle TEXT, total NUMERIC);")
    con.executemany("INSERT INTO clientes (nombre, ciudad) VALUES (?, 'Mérida')", [(c,) for c in CLIENTES])
    con.executemany("INSERT INTO ventas (cliente, fecha, detalle, total) VALUES (?, ?, ?, ?)", VENTAS)
    con.commit(), con.close()
    n.clic(".explorador [aria-label=Actualizar]")
    n.espera("[data-tabla=ventas]")

    n.clic(".explorador [aria-label='Informe nuevo']")
    n.espera(".dialogo h2", "Informe nuevo")
    n.elige(".dialogo label select", "ventas")
    n.escribe(".dialogo label input.campo", "Ventas por cliente")
    n.clic(".dialogo .mas", "Añadir grupo")
    n.elige("[aria-label='Agrupar por 1']", "cliente")
    n.captura("i1-asistente")
    n.clic(".dialogo button", "Crear informe")
    n.espera(".informes .item", "infVentas")
    n.espera("[data-seccion=grupo0]")
    n.captura("i2-diseno")

    n.clic(".modo button", "Vista previa")
    n.espera(".visor [data-pagina='1']")
    n.captura("i3-previa")
    hojas = n.js("return document.querySelectorAll('.hoja').length")
    assert hojas > 1, hojas
    assert "Ana Muñoz" in n.js("return document.querySelector('[data-pagina=\"1\"]').textContent")
    n.elige(".visor [aria-label=Zoom]", "pagina")
    n.clic(".visor [aria-label='Página siguiente']")
    n.cumple("return document.querySelector('.visor [aria-label=Página]').value === '2'", "pasa a la página 2")
    n.captura("i4-pagina")

    for nombre, extension in (("PDF", "pdf"), ("Texto", "txt"), ("CSV", "csv"), ("Word", "docx"), ("Excel", "xlsx")):
        guardar(n, nombre, extension)
    paginas, texto = pdf("ventas-por-cliente.pdf")
    assert paginas == hojas, (paginas, hojas)
    for c in CLIENTES:
        assert f"Total {c}" in texto, texto[:1500]
    assert "Página 1 de" in texto and texto.count("Artículo ") == 100
    resumen = texto[texto.rindex("Registros:"):]
    assert "100" in resumen and plano(f"{TOTAL:.2f}") in plano(resumen), resumen
    assert archivo("ventas-por-cliente.txt").read_text().count("Artículo ") == 100
    filas = list(csv.reader(archivo("ventas-por-cliente.csv").read_text(encoding="utf-8-sig").splitlines(), delimiter=";"))
    assert sum("Artículo" in " ".join(f) for f in filas) == 100, filas[:4]
    for ext, parte in (("xlsx", "xl/worksheets/sheet1.xml"), ("docx", "word/document.xml")):
        z = zipfile.ZipFile(archivo(f"ventas-por-cliente.{ext}"))
        assert z.testzip() is None and len(z.read(parte)) > 5000, ext
    n.clic(".visor [aria-label='Cerrar la vista previa']")

    # Un campo de la tabla relacionada, con su título en el encabezado de página.
    n.js("const b = document.querySelector('[data-pieza=\"cliente.ciudad\"]'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}))")
    n.espera("[data-seccion=detalle] .elegido")
    n.captura("i5-campo")
    n.clic(".modo button", "Tabla, grupos, orden y filtro")
    # Se pide un dato y el filtro lo usa.
    n.clic(".lista .mas", "Pedir un dato")
    n.js("const e = document.querySelector(\"[aria-label='Nombre del dato 1']\"); e.value = 'desde'; e.dispatchEvent(new Event('change', {bubbles: true}))")
    n.elige("[aria-label='Clase de dato 1']", "fecha")
    n.clic(".condiciones .mas", "Solo los que cumplan…")
    n.elige("[aria-label='Campo 1']", "fecha")
    n.elige("[aria-label='Comparación 1']", "mayor_igual")
    n.elige("[aria-label^='Insertar un dato en: Valor 1']", "desde")
    n.captura("i6-filtro")
    # Resaltar los importes altos.
    n.js("const s = document.querySelector('.propiedades .objeto'); const o = [...s.options].find(o => o.textContent === 'Campo: total'); s.value = o.value; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".lista .mas", "Añadir formato")
    n.clic(".uno .condiciones .mas", "Añadir condición")
    n.elige("[aria-label='Campo 1']", "total")
    n.elige("[aria-label='Comparación 1']", "mayor")
    n.escribe("[aria-label='Valor 1']", "130")
    n.captura("i7-resalte")

    n.clic(".modo button", "Vista previa")
    n.espera(".dialogo p", "Escribe el dato")
    n.clic(".dialogo button", "Aceptar")
    n.espera(".visor [data-pagina='1']")
    n.espera(".visor .cuantos", "100 registros")
    n.elige(".visor [aria-label=Zoom]", "pagina")
    n.cumple("return [...document.querySelectorAll('.visor text')].some(t => t.textContent === 'Mérida')", "lee la tabla relacionada")
    n.cumple("return [...document.querySelectorAll('.visor text')].some(t => t.getAttribute('fill') === '#b02736')", "aplica el formato condicional")
    n.clic(".visor [aria-label='Cerrar la vista previa']")

    # Con el ratón, al final: después, WebKitWebDriver no escribe bien algunas letras.
    n.js("const s = document.querySelector('.propiedades .objeto'); s.value = ''; s.dispatchEvent(new Event('change', {bubbles: true}))")
    q = n.espera("[data-pieza=grafico]")
    n.js("arguments[0].scrollIntoView({block: 'center'})", q)
    n.js("document.querySelector('[data-seccion=resumen]').scrollIntoView({block: 'center'})")
    destino = n.js("const r = document.querySelector('[data-seccion=resumen]').getBoundingClientRect(); return [Math.round(r.x + 40), Math.round(r.bottom - 4)]")
    n.arrastra(n.centro(q), destino)
    n.espera("[data-seccion=resumen] [data-elemento=grafico]")
    n.elige("#prop-grupo", "cliente")
    n.elige("#prop-g-calculo", "sumar")
    n.elige("#prop-g-campo", "total")
    # Un elemento cambia de sección al arrastrarlo, y se deshace.
    t = n.espera("[data-seccion=titulo] [data-elemento=texto]")
    n.js("arguments[0].scrollIntoView({block: 'center'})", t)
    a = n.centro(t)
    b = n.js("const r = document.querySelector('[data-seccion=encabezado]').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + 12)]")
    antes = n.js("return document.querySelectorAll('[data-seccion=titulo] [data-elemento]').length")
    n.arrastra(a, b)
    n.cumple(f"return document.querySelectorAll('[data-seccion=titulo] [data-elemento]').length === {antes - 1}", "cambia de sección")
    n.clic(".herramientas [aria-label=Deshacer]")
    n.cumple(f"return document.querySelectorAll('[data-seccion=titulo] [data-elemento]').length === {antes}", "se deshace")
    alto = n.js("return document.querySelector('[data-seccion=titulo]').offsetHeight")
    borde = n.centro(n.espera("[data-alto=titulo]"))
    n.arrastra(borde, [borde[0], borde[1] + 40])
    n.cumple(f"return document.querySelector('[data-seccion=titulo]').offsetHeight === {alto + 40}", "la sección crece")
    n.captura("i8-ajustes")
    n.clic(".modo button", "Vista previa")
    n.clic(".dialogo button", "Aceptar")
    n.espera(".visor [data-pagina='1']")
    n.js("const b = document.querySelector('.visor [aria-label=Página]'); b.value = 999; b.dispatchEvent(new Event('change', {bubbles: true})); return 1")
    n.cumple("return document.querySelector('.visor image')?.getAttribute('href')?.startsWith('data:image/png')", "dibuja el gráfico")
    n.captura("i9-grafico")
    n.clic(".visor [aria-label='Cerrar la vista previa']")
    n.clic(".herramientas [aria-label='Lista de errores'], .herramientas [aria-label=Guardar]")


def cerrar(n):
    # La ventana se destruye al pulsar: el clic se da después de responder al controlador.
    n.js("setTimeout(() => document.querySelector(\".visor [aria-label='Cerrar la vista previa']\").click(), 100)")
    n.ventana(1)


def abrir_en_aplicacion(ruta):
    p = json.loads(ruta.read_text())
    i = p["informes"][0]
    filtro = lambda v: {"unir": "todas", "lista": [{"control": "cliente", "operador": "igual", "valor": v}]}
    boton = lambda id, x, *a: {"id": id, "tipo": "boton", "nombre": id, "x": x, "y": 80, "ancho": 120, "alto": 32, "visible": True, "activo": True, "texto": id,
                               "anclas": {"izquierda": True, "derecha": False, "arriba": True, "abajo": False}, "clic": list(a)}
    num = {**boton("numCliente", 10), "tipo": "numero", "y": 20, "inicial": "2"}
    num.pop("clic"), num.pop("texto")
    f = {"id": "f", "nombre": "frmInicio", "titulo": "Inicio", "ancho": 460, "alto": 200, "enMenu": True, "tabla": None, "controles": [
        num, boton("Ver", 10, {"tipo": "informe", "informe": i["id"], "modo": "ver", "filtro": filtro("{numCliente}")}),
        boton("Pdf", 140, {"tipo": "informe", "informe": i["id"], "modo": "pdf", "filtro": filtro("3")}),
        boton("Imprimir", 270, {"tipo": "informe", "informe": i["id"], "modo": "imprimir", "filtro": filtro("1")}),
        {**boton("VerCodigo", 10), "y": 120}, {**boton("PdfCodigo", 140), "y": 120}]}
    # Lo mismo, pedido desde el código.
    f["codigo"] = f"""Private Sub VerCodigo_Click()
    Reports.{i["nombre"]}.Where("cliente", "=", numCliente.Value).Show
End Sub

Private Sub PdfCodigo_Click()
    Reports.{i["nombre"]}.Where("cliente", "=", 3).Export "pdf"
End Sub
"""
    p.update(formularios=[f], inicio="f")
    escrito = ruta.with_suffix(".origen")
    escrito.write_text(json.dumps(p))
    subprocess.run(["node", RAIZ / "herramientas/traducir.mjs", escrito, ruta], check=True)
    n = Navegador(MOTOR, ["--proyecto", str(ruta)])
    try:
        for ver, en_pdf in (("Ver", "Pdf"), ("VerCodigo", "PdfCodigo")):
            n.clic("[data-nombre] button", ver)
            n.ventana(2)
            # El dato que se pide, junto con el filtro del botón.
            n.espera(".dialogo .hoja input")
            n.js("const e = document.querySelector('.dialogo .hoja input'); e.value = '2026-02-01'; e.dispatchEvent(new Event('input', {bubbles: true}))")
            n.clic(".dialogo button", "Aceptar")
            esperadas = sum(v[0] == 2 and v[1] >= "2026-02-01" for v in VENTAS)
            n.espera(".visor .cuantos", f"{esperadas} registros")
            t = n.js("return document.querySelector('.visor').textContent")
            assert "Bruno Peña" in t and "Ana Muñoz" not in t
            n.captura("i10-aplicacion")
            cerrar(n)
            (SALIDA / "ventas-por-cliente.pdf").unlink()
            n.clic("[data-nombre] button", en_pdf)
            n.ventana(2)
            n.clic(".dialogo button", "Aceptar")
            _, texto = pdf("ventas-por-cliente.pdf")
            assert "Carla Ibáñez" in texto and "Bruno" not in texto
            cerrar(n)
        # Lo que saldría por la impresora: las mismas páginas, a su medida.
        n.clic("[data-nombre] button", "Imprimir")
        n.ventana(2)
        n.clic(".dialogo button", "Aceptar")
        paginas, texto = pdf("impreso.pdf")
        assert paginas == n.js("return document.querySelectorAll('.hoja').length"), paginas
        assert "Ana Muñoz" in texto and "Bruno" not in texto and "Imprimir" not in texto, texto[:800]
        medida = subprocess.run(["pdfinfo", SALIDA / "impreso.pdf"], capture_output=True, text=True, check=True).stdout
        assert re.search(r"Page size:\s+612 x 792", medida), medida
        if len(sys.argv) > 1:
            subprocess.run(["pdftoppm", "-r", "60", "-png", SALIDA / "impreso.pdf", Path(sys.argv[1]) / "i11-impreso"], check=True)
            shutil.copy(SALIDA / "ventas-por-cliente.pdf", sys.argv[1])
        cerrar(n)
    except BaseException:
        traceback.print_exc()
        n.captura("fallo-aplicacion")
        raise
    finally:
        n.cerrar()


def con_servidor(ruta, motor, datos):
    """El mismo informe con los datos en un servidor: fechas, decimales y relaciones llegan de otra forma."""
    servidor, puerto, base, usuario, contrasena = datos.split(":")
    if motor == "postgres":
        orden, clave = ["psql", "-qX", "-v", "ON_ERROR_STOP=1", "-h", servidor, "-p", puerto, "-U", usuario, base], {"PGPASSWORD": contrasena}
    else:
        orden, clave = ["mariadb", "--skip-ssl", "--default-character-set=utf8mb4", "-h", servidor, "-P", puerto, "-u", usuario, base], {"MYSQL_PWD": contrasena}
    sql = lambda s: subprocess.run(orden, input=s, env={**os.environ, **clave}, check=True, capture_output=True, text=True)
    sql("CREATE TABLE clientes (id bigint PRIMARY KEY, nombre varchar(80) NOT NULL, ciudad varchar(80));"
        "CREATE TABLE ventas (id bigint PRIMARY KEY, cliente bigint, fecha date, detalle varchar(80), total numeric(18,4), FOREIGN KEY (cliente) REFERENCES clientes(id));"
        + "".join(f"INSERT INTO clientes VALUES ({i}, '{c}', 'Mérida');" for i, c in enumerate(CLIENTES, 1))
        + "".join(f"INSERT INTO ventas VALUES ({i}, {c}, '{f}', '{d}', {t});" for i, (c, f, d, t) in enumerate(VENTAS, 1)))
    try:
        p = json.loads(ruta.read_text())
        p["id"] = f"informes-{motor}"
        p["conexion"] = {"motor": motor, "servidor": servidor, "puerto": int(puerto), "base": base, "usuario": usuario, "cifrado": False}
        carpeta = TMP / motor
        carpeta.mkdir()
        (carpeta / "ventas.vcarf").write_text(json.dumps(p))
        n = Navegador(MOTOR, ["--proyecto", str(carpeta / "ventas.vcarf")])
        try:
            n.escribe("[type=password]", contrasena)
            n.clic("button", "Conectar")
            n.clic("[data-nombre] button", "Ver")
            n.ventana(2)
            n.espera(".dialogo .hoja input")
            n.js("const e = document.querySelector('.dialogo .hoja input'); e.value = '2026-02-01'; e.dispatchEvent(new Event('input', {bubbles: true}))")
            n.clic(".dialogo button", "Aceptar")
            suyas = [v for v in VENTAS if v[0] == 2 and v[1] >= "2026-02-01"]
            n.espera(".visor .cuantos", f"{len(suyas)} registros")
            (SALIDA / "ventas-por-cliente.pdf").unlink(missing_ok=True)
            guardar(n, "PDF", "pdf")
            _, texto = pdf("ventas-por-cliente.pdf")
            total = next(l for l in texto.splitlines() if "Total Bruno Peña" in l)
            assert plano(f"{sum(v[3] for v in suyas):.2f}") == plano(total), total
            assert "Mérida" in texto and re.search(r"\b13 feb", texto), texto[:800]
            n.captura(f"i12-{motor}")
            cerrar(n)
        except BaseException:
            traceback.print_exc()
            n.captura(f"fallo-{motor}")
            raise
        finally:
            n.cerrar()
    finally:
        sql("DROP TABLE ventas; DROP TABLE clientes;")
    print(f"Informe con {motor}: correcto")


def main():
    ruta = TMP / "ventas/ventas.vcarf"
    try:
        n = Editor(IDE)
        try:
            disenar(n)
            fin = time.time() + 8
            while "grafico" not in ruta.read_text():
                assert time.time() < fin, "El proyecto no se guarda"
                time.sleep(0.05)
        except BaseException:
            n.captura("fallo-ide")
            raise
        finally:
            n.cerrar()
        print("Informe diseñado en el IDE y guardado en cinco formatos: correcto")
        abrir_en_aplicacion(ruta)
        print("Informe abierto desde una aplicación: correcto")
        for motor, variable in (("postgres", "VCARF_PRUEBA_PG"), ("mariadb", "VCARF_PRUEBA_MARIADB")):
            if datos := os.environ.get(variable):
                con_servidor(ruta, motor, datos)
            else:
                print(f"{motor} sin probar: falta {variable}")
    finally:
        shutil.rmtree(TMP, ignore_errors=True)


if __name__ == "__main__":
    main()
