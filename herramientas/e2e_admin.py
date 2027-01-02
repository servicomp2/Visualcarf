#!/usr/bin/env python3
"""Prueba del administrador de datos del IDE: registros, estructura, consultas, diagrama, SQL, importar, exportar y mantenimiento.

Uso: xvfb-run -a -s "-screen 0 1700x900x24" herramientas/e2e_admin.py [carpeta para las capturas]
VCARF_PARTE=datos usa los registros, la estructura y los archivos; VCARF_PARTE=consultas, lo demás y una aplicación que lee una
consulta. Con VCARF_MOTOR_BASE=postgres o mariadb, las consultas van contra el servidor de VCARF_PRUEBA_PG o VCARF_PRUEBA_MARIADB.
Usa el IDE y el motor de desarrollo, que guardan sin preguntar.
"""
import json, os, shutil, sqlite3, subprocess, time, zipfile
from pathlib import Path
from e2e import RAIZ, TMP, CTRL, Navegador, crear_tabla
from e2e_logica import Editor

SALIDA = TMP / "salida"
celda = lambda fila, campo: f".datos tbody tr:nth-child({fila}) [data-columna={campo}] input"


def menu(n, titulo, opcion):
    n.clic(".barra-menu button", titulo)
    n.clic("[role^=menuitem]", opcion)


def filas(sql):
    con = sqlite3.connect(TMP / "tienda/datos.db")
    try:
        return con.execute(sql).fetchall()
    finally:
        con.close()


def queda(sql, esperado, leer=filas):
    fin = time.time() + 8
    while (r := leer(sql)) != esperado:
        assert time.time() < fin, f"{sql}\n  hay:     {r}\n  debería: {esperado}"
        time.sleep(0.05)


def marca(n, selector):
    """Pulsa una casilla o un botón sin moverse por la pantalla."""
    n.js("arguments[0].click()", n.espera(selector))


def cambia(n, selector, valor):
    """Escribe y confirma de una vez: vaciar antes un nombre hace que vuelva el anterior."""
    n.elige(selector, valor)


def valores(n, campo):
    return n.js("return [...document.querySelectorAll(`.datos tbody [data-columna=${arguments[0]}] input`)].map(e => e.value)", campo)


def pegar(n, texto):
    n.js("""const d = new DataTransfer(); d.setData('text/plain', arguments[0]);
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}))""", texto)


def copiado(n):
    return n.js("return window.copiado")


def espiar_copia(n):
    n.js("const de = document.execCommand.bind(document); document.execCommand = (o, ...r) => { if (o === 'copy') { window.copiado = document.activeElement.value; return true } return de(o, ...r) }")


def proyecto(n, campos=None):
    n.escribe("#nombre-proyecto", "Tienda")
    n.escribe("#carpeta-proyecto", str(TMP))
    if campos:
        motor, servidor, puerto, base, usuario, contrasena = campos
        n.clic(f"input[type=radio][value={motor}]")
        orden = [servidor, puerto, base, usuario, contrasena]
        n.js("""const l = [...document.querySelectorAll('form .par:not(span) input, form input[type=password]')];
            arguments[0].forEach((v, i) => { l[i].value = v; l[i].dispatchEvent(new Event('input', {bubbles: true})) })""", orden)
    n.clic("button", "Crear proyecto")
    n.espera("main button:not(:disabled), .lienzo button:not(:disabled), button.principal:not(:disabled)", "Crear tabla", 20)


def usar_datos(n):
    espiar_copia(n)
    proyecto(n)
    n.clic("button", "Crear tabla")
    crear_tabla(n, "clientes", [("nombre", "texto", None), ("ciudad", "texto", None), ("saldo", "decimal", None), ("alta", "fecha", None)])

    # Se pegan seis filas copiadas de una hoja de cálculo, con sus títulos.
    n.clic(".datos button", "Agregar fila")
    n.espera(celda(1, "nombre"))
    n.js("arguments[0].focus()", n.espera(celda(1, "nombre")))
    pegar(n, "nombre\tciudad\tsaldo\talta\r\nAna\tLima\t1.250,50\t31/12/2025\r\nLuis\tQuito\t20\t1/2/2026\r\nEva\tLima\t300\t\r\nPaz\t\t5,25\t3/2/2026\r\nIker\tBogotá\t70\t4/2/2026\r\nNoa\tLima\t1\t5/2/2026\r\n")
    n.espera(".encima p", "Se añadirán 6. No se puede deshacer.")
    n.clic(".encima button", "Pegar")
    queda("SELECT nombre, ciudad, saldo, alta FROM clientes WHERE id < 3 OR nombre = 'Eva'", [("Ana", "Lima", 1250.5, "2025-12-31"), ("Luis", "Quito", 20.0, "2026-02-01"), ("Eva", "Lima", 300.0, None)])
    n.cumple("return document.querySelectorAll('.datos tbody tr').length === 6", "se ven las seis filas")
    n.captura("a1-registros")

    # Un dato malo no cambia nada.
    n.js("arguments[0].focus()", n.espera(celda(1, "ciudad")))
    pegar(n, "Cali\tmucho\nCali\t3")
    n.espera(".encima h2", "Hay datos que no valen")
    n.clic(".encima button", "Aceptar")
    n.js("arguments[0].focus()", n.espera(celda(1, "ciudad")))
    pegar(n, "Cusco\t10\nLoja\t20")
    n.espera(".encima p", "Se cambiarán 2 registros. No se puede deshacer.")
    n.clic(".encima button", "Pegar")
    queda("SELECT ciudad, saldo FROM clientes ORDER BY id LIMIT 2", [("Cusco", 10.0), ("Loja", 20.0)])

    # Ordenar y filtrar por columnas.
    n.clic(".datos th button[title='Ordenar por saldo']")
    n.cumple("return document.querySelector('.datos tbody [data-columna=nombre] input').value === 'Noa'", "ordena de menor a mayor")
    n.clic(".datos th button[title='Ordenar por saldo']")
    n.cumple("return document.querySelector('.datos tbody [data-columna=nombre] input').value === 'Eva'", "ordena de mayor a menor")
    n.clic(".datos [aria-label='Filtrar ciudad']")
    n.escribe("[aria-label='Valor del filtro']", "lim")
    n.clic(".filtro button", "Filtrar")
    n.cumple("return document.querySelectorAll('.datos tbody tr').length === 2", "filtra")
    assert valores(n, "nombre") == ["Eva", "Noa"], valores(n, "nombre")
    n.captura("a2-filtro")

    # Exportar lo filtrado, en los dos formatos.
    n.clic(".datos button", "Exportar…")
    n.elige("#exportar-formato", "csv")
    n.clic(".dialogo button", "Exportar")
    n.cumple("return !document.querySelector('.dialogo')", "se exporta a CSV")
    assert (SALIDA / "clientes.csv").read_bytes().decode("utf-8-sig") == "id;nombre;ciudad;saldo;alta\r\n3;Eva;Lima;300;\r\n6;Noa;Lima;1;2026-02-05\r\n"
    n.clic(".datos button", "Exportar…")
    n.clic(".dialogo button", "Exportar")
    n.cumple("return !document.querySelector('.dialogo')", "se exporta a Excel")
    with zipfile.ZipFile(SALIDA / "clientes.xlsx") as z:
        assert "Eva" in z.read("xl/worksheets/sheet1.xml").decode()
    n.clic(".datos .filtros button")

    # Copiar y borrar varias a la vez.
    n.cumple("return document.querySelectorAll('.datos tbody tr').length === 6", "sin filtro")
    marca(n, "[aria-label='Marcar la fila 1']")
    marca(n, "[aria-label='Marcar la fila 2']")
    n.clic(".datos button", "Copiar con títulos")
    n.cumple("return window.copiado", "se copia")
    assert copiado(n).split("\n")[0] == "id\tnombre\tciudad\tsaldo\talta" and copiado(n).count("\n") == 2, copiado(n)
    n.clic(".datos button", "Eliminar 2")
    n.clic(".encima button", "Eliminar")
    queda("SELECT COUNT(*) FROM clientes", [(4,)])

    # Estructura: valor por defecto, obligatorio, sin repetir, tipo y nombre.
    n.clic(".pestanas button", "Estructura")
    cambia(n, "[aria-label='Valor por defecto de ciudad']", "Lima")
    defecto = lambda sql: [c[4] for c in filas(sql) if c[1] == "ciudad"]
    queda("PRAGMA table_info(clientes)", ["'Lima'"], defecto)
    n.cumple("return document.querySelector(\"[aria-label='Valor por defecto de ciudad']\")?.value === 'Lima'", "se ve el valor por defecto")
    marca(n, "[aria-label='ciudad: obligatorio']")
    queda("SELECT COUNT(*) FROM clientes WHERE ciudad = 'Lima'", [(filas("SELECT COUNT(*) FROM clientes WHERE ciudad = 'Lima'")[0][0],)])
    queda("PRAGMA table_info(clientes)", [1], lambda sql: [c[3] for c in filas(sql) if c[1] == "ciudad"])
    n.cumple("return document.querySelector(\"[aria-label='nombre: sin repetir']:not(:disabled)\")", "la base responde")
    marca(n, "[aria-label='nombre: sin repetir']")
    n.cumple("return document.querySelector('.indices')", "se ve el índice")
    n.js("const s = document.querySelector(\"[aria-label='Tipo de nombre']\"); s.value = 'entero'; s.dispatchEvent(new Event('change', {bubbles: true}))")
    n.clic(".encima button", "Cambiar")
    n.espera(".encima h2", "No se ha podido hacer")
    n.clic(".encima button", "Aceptar")
    n.cumple("return document.querySelector(\"[aria-label='Tipo de nombre']\").value === 'texto'", "el tipo vuelve a ser el que era")
    cambia(n, "[aria-label='Nombre del campo saldo']", "deuda")
    n.espera("[aria-label='Nombre del campo deuda']")
    # Cifras del campo: no deja perder ninguna al estrecharlo y redondea lo que se guarda después.
    marcado = lambda quien, valor: n.cumple(f"return document.querySelector(\"[aria-label='deuda: {quien}']:not(:disabled)\")?.value === '{valor}'", f"deuda: {quien} {valor}")
    marcado("decimales", 4)
    cambia(n, "[aria-label='deuda: decimales']", "0")
    n.cumple("return document.querySelector('.encima p')?.innerText.includes('no cabe sin perder cifras: «5.25»')", "avisa de lo que se perdería")
    n.clic(".encima button", "Aceptar")
    marcado("decimales", 4)
    cambia(n, "[aria-label='deuda: decimales']", "2")
    marcado("decimales", 2)
    queda("PRAGMA table_info(clientes)", ["NUMERIC(16,2)"], lambda sql: [c[2] for c in filas(sql) if c[1] == "deuda"])
    n.captura("a3-estructura")

    # Duplicar, cambiar el nombre y vaciar.
    n.clic(".editor header button", "Más ▾")
    n.clic("[role^=menuitem]", "Duplicar…")
    n.clic(".encima button", "Seguir")
    n.clic(".encima button", "Duplicar")
    n.espera(".editor h2", "clientes_copia")
    queda("SELECT COUNT(*) FROM clientes_copia", [(4,)])
    n.clic(".editor header button", "Más ▾")
    n.clic("[role^=menuitem]", "Cambiar el nombre…")
    n.escribe(".encima input", "antiguos")
    n.clic(".encima button", "Cambiar")
    n.espera(".editor h2", "antiguos")
    n.clic(".editor header button", "Más ▾")
    n.clic("[role^=menuitem]", "Vaciar…")
    n.clic(".encima button", "Vaciar")
    queda("SELECT COUNT(*) FROM antiguos", [(0,)])

    # Importar: tabla nueva desde un CSV de Windows, y después sobre ella actualizando.
    (SALIDA / "importar.csv").write_bytes("Código;Artículo;Precio;Vence\r\n7;Piña;1.234,50;31/01/2027\r\n8;Café;3,5;\r\n".encode("cp1252"))
    menu(n, "Base de datos", "Importar datos…")
    n.clic(".dialogo button", "Elegir archivo…")
    n.espera("[aria-label='Campo de Artículo']")
    assert n.js("return [...document.querySelectorAll('.dialogo tbody select')].map(s => s.value)") == ["entero", "texto", "decimal", "fecha"]
    n.escribe("#importar-nombre", "articulos")
    n.escribe("[aria-label='Campo de Código']", "id")
    n.captura("a4-importar")
    n.clic(".dialogo button", "Importar 2 registros")
    n.espera(".editor h2", "articulos")
    queda("SELECT id, articulo, precio, vence FROM articulos", [(7, "Piña", 1234.5, "2027-01-31"), (8, "Café", 3.5, None)])
    (SALIDA / "importar.csv").write_text("id,articulo,precio\n8,Café molido,4.75\n9,Té,abc\n")
    n.clic(".datos button", "Importar…")
    n.clic(".dialogo button", "Elegir archivo…")
    n.elige("#importar-repetidos", "actualizar")
    n.clic(".dialogo button", "Importar 2 registros")
    n.espera(".dialogo .fallos")
    n.captura("a5-fallos")
    (SALIDA / "importar.csv").write_text("id,articulo,precio\n8,Café molido,4.75\n9,Té,2\n")
    n.clic(".dialogo button", "Elegir archivo…")
    n.cumple("return !document.querySelector('.dialogo .fallos')", "se vuelve a leer")
    n.elige("#importar-repetidos", "actualizar")
    n.clic(".dialogo button", "Importar 2 registros")
    n.cumple("return !document.querySelector('.dialogo')", "termina de importar")
    queda("SELECT id, articulo, precio, vence FROM articulos", [(7, "Piña", 1234.5, "2027-01-31"), (8, "Café molido", 4.75, None), (9, "Té", 2.0, None)])

    # La base entera, a órdenes de otro motor.
    menu(n, "Base de datos", "Exportar a SQL…")
    n.elige("#exportar-motor", "mariadb")
    n.clic(".dialogo button", "Exportar")
    n.cumple("return !document.querySelector('.dialogo')", "se exporta a SQL")
    sql = (SALIDA / "Tienda.sql").read_text()
    assert 'CREATE TABLE "articulos"' in sql and "ANSI_QUOTES" in sql and "Café molido" in sql, sql[:600]

    # Un archivo de Excel, a una tabla nueva. Es el que se exportó antes, con dos clientes de Lima.
    (SALIDA / "clientes.xlsx").rename(SALIDA / "importar.xlsx")
    menu(n, "Base de datos", "Importar datos…")
    n.clic(".dialogo button", "Elegir archivo…")
    n.espera("[aria-label='Campo de nombre']")
    n.escribe("#importar-nombre", "limeños")
    n.clic(".dialogo button", "Importar 2 registros")
    n.cumple("return !document.querySelector('.dialogo')", "se importa el Excel")
    queda('SELECT nombre, saldo, alta FROM "limeños" ORDER BY nombre', [("Eva", 300, None), ("Noa", 1, "2026-02-05")])

    # Órdenes SQL: se avisa, y si una falla no queda ninguna.
    (SALIDA / "importar.xlsx").unlink()
    orden = "CREATE TABLE zonas (id INTEGER PRIMARY KEY, nombre TEXT);\nINSERT INTO zonas (nombre) VALUES ('Norte; centro'), ('Sur');\n"
    for texto in (orden + "INSERT INTO no_existe VALUES (1);", orden):
        (SALIDA / "importar.sql").write_text(texto)
        menu(n, "Base de datos", "Importar datos…")
        n.clic(".dialogo button", "Elegir archivo…")
        n.clic(".encima button", "Importar")
        if "no_existe" in texto:
            n.cumple("return document.body.innerText.includes('no_existe')", "dice qué falla")
            assert filas("SELECT name FROM sqlite_master WHERE name = 'zonas'") == []
            if n.busca(".encima button", "Aceptar"):
                n.clic(".encima button", "Aceptar")
            if n.busca(".dialogo .cerrar"):
                n.clic(".dialogo .cerrar")
        n.cumple("return !document.querySelector('.dialogo')", "se cierra")
    queda("SELECT nombre FROM zonas", [("Norte; centro",), ("Sur",)])

    # Eliminar una tabla desde el explorador.
    n.js("arguments[0].dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 900, clientY: 200}))", n.espera("[data-tabla=antiguos]"))
    n.clic("[role^=menuitem]", "Eliminar…")
    n.clic(".encima button", "Eliminar tabla")
    queda("SELECT name FROM sqlite_master WHERE name = 'antiguos'", [])


def servidor(motor):
    datos = os.environ["VCARF_PRUEBA_PG" if motor == "postgres" else "VCARF_PRUEBA_MARIADB"].split(":")
    servidor, puerto, base, usuario, contrasena = datos
    orden = ["psql", "-qAtX", "-h", servidor, "-p", puerto, "-U", usuario, base, "-c"] if motor == "postgres" else ["mariadb", "--skip-ssl", "-N", "-B", "-h", servidor, "-P", puerto, "-u", usuario, base, "-e"]
    def leer(sql):
        t = subprocess.run([*orden, sql], env={**os.environ, "PGPASSWORD": contrasena, "MYSQL_PWD": contrasena}, check=True, capture_output=True, text=True).stdout.strip()
        return [tuple(l.replace("\t", "|").split("|")) for l in t.splitlines()]
    return [motor, *datos], leer


def usar_consultas(n, motor):
    campos, leer = servidor(motor) if motor != "sqlite" else (None, lambda sql: [tuple("" if v is None else str(v) for v in f) for f in filas(sql)])
    espiar_copia(n)
    proyecto(n, campos)
    n.clic("button", "Crear tabla")
    crear_tabla(n, "clientes", [("nombre", "texto", None)])
    n.clic(".explorador [aria-label='Tabla nueva']")
    crear_tabla(n, "ventas", [("fecha", "fecha", None), ("total", "decimal", None)])

    # En el diagrama, arrastrar la clave crea el campo que guarda la relación.
    menu(n, "Base de datos", "Diagrama de tablas")
    n.espera("[data-caja=ventas]")
    n.arrastra(n.centro(n.espera("[data-caja=clientes] [data-campo=id]")), n.centro(n.espera("[data-caja=ventas] h3")))
    n.espera("#relacion-campo")
    assert n.js("return document.querySelector('#relacion-campo').value") == "cliente"
    n.clic(".dialogo button", "Relacionar")
    n.espera(".relacion")
    desde = n.centro(n.espera("[data-caja=clientes] h3"))
    antes = n.js("return document.querySelector('[data-caja=clientes]').style.top")
    n.arrastra(desde, [desde[0], desde[1] + 160])
    n.cumple(f"return document.querySelector('[data-caja=clientes]').style.top !== '{antes}'", "la tabla se mueve")
    n.captura(f"b1-diagrama-{motor}")
    n.js("document.querySelector('.relacion').dispatchEvent(new MouseEvent('click', {bubbles: true}))")
    n.elige("#relacion-borrar", "cascada")
    n.clic(".dialogo button", "Guardar")
    n.cumple("return !document.querySelector('.dialogo')", "la relación se cambia")

    # El editor SQL está oculto hasta que se activa.
    n.clic(".barra-menu button", "Base de datos")
    assert not n.busca("[role^=menuitem]", "Órdenes SQL")
    n.clic(".barra-menu button", "Base de datos")
    menu(n, "Herramientas", "Configuración")
    n.js("[...document.querySelectorAll('.dialogo label')].find(e => e.textContent.includes('órdenes SQL')).querySelector('input').click()")
    n.clic(".dialogo .cerrar")
    menu(n, "Base de datos", "Órdenes SQL")
    insertar = ("INSERT INTO clientes (nombre) VALUES ('Ana'), ('Luis'), ('Eva');\n"
                "INSERT INTO ventas (cliente, fecha, total) VALUES (1, '2026-01-10', 100), (1, '2026-02-10', 50.5), (2, '2026-02-11', 20), (NULL, '2026-02-12', 5)")
    n.js("const t = document.querySelector('textarea'); t.value = arguments[0]; t.dispatchEvent(new Event('input', {bubbles: true}))", insertar)
    n.clic(".editor button", "Ejecutar")
    n.espera(".encima h2", "Esto cambia la base de datos")
    n.clic(".encima button", "Ejecutar")
    n.cumple("return document.querySelectorAll('.resultados section').length === 2", "dos órdenes hechas")
    n.js("const t = document.querySelector('textarea'); t.value = arguments[0]; t.dispatchEvent(new Event('input', {bubbles: true}))", "SELECT nombre FROM clientes ORDER BY id")
    n.clic(".editor button", "Ejecutar")
    n.cumple("return document.querySelectorAll('.resultados tbody tr').length === 3", "el resultado se ve")
    # Lo que solo vale en una base se dice antes de hacer nada, y se puede usar si se pide.
    n.js("const t = document.querySelector('textarea'); t.value = arguments[0]; t.dispatchEvent(new Event('input', {bubbles: true}))", "DROP TABLE ventas")
    n.clic(".editor button", "Ejecutar")
    n.cumple("return document.querySelector('.editor p.error')?.textContent.startsWith('DROP se escribe de otra manera en cada base')", "dice que es propio de cada base")
    n.js("document.querySelector('.comun input').click()")
    n.clic(".editor button", "Ejecutar")
    n.espera(".encima h2", "Esto puede borrar datos")
    n.clic(".encima button", "Cancelar")
    n.js("document.querySelector('.comun input').click()")
    # Las fechas, entre comillas dobles y con el día delante, en cualquier base.
    n.js("const t = document.querySelector('textarea'); t.value = arguments[0]; t.dispatchEvent(new Event('input', {bubbles: true}))",
         'SELECT fecha, DATEADD("m", 1, fecha) AS vence FROM ventas WHERE "1/2/2026" <= fecha AND fecha < "12/02/2026" ORDER BY fecha')
    n.clic(".editor button", "Ejecutar")
    n.cumple("return [...document.querySelectorAll('.resultados tbody td')].map(c => c.textContent.slice(0, 10)).join() === '2026-02-10,2026-03-10,2026-02-11,2026-03-11'", "las fechas")
    n.clic(".editor button", "Historial")
    n.cumple("return document.querySelectorAll('.historial button').length === 4", "el historial")
    n.captura(f"b2-sql-{motor}")

    # Consulta con dos tablas, totales, filtro y orden.
    n.clic(".explorador [aria-label='Consulta nueva']")
    n.elige("[aria-label='Añadir una tabla']", "ventas")
    n.elige("[aria-label='Añadir una tabla']", "clientes")
    n.js("[...document.querySelectorAll('section[aria-label=clientes] .campos label')].find(e => e.textContent.trim() === 'nombre').querySelector('input').click()")
    n.js("[...document.querySelectorAll('section[aria-label=ventas] .campos label')].find(e => e.textContent.trim() === 'total').querySelector('input').click()")
    n.elige("[aria-label='Cálculo de total']", "sumar")
    cambia(n, "[aria-label='Nombre de la columna 2']", "comprado")
    n.clic(".editor button", "Contar registros")
    n.elige("[aria-label='Orden de comprado']", "desc")
    n.clic(".editor button", "Añadir filtro")
    n.elige("[aria-label='Campo del filtro 1']", n.js("return [...document.querySelectorAll(\"[aria-label='Campo del filtro 1'] option\")].find(o => o.textContent === 'total').value"))
    n.elige("[aria-label='Comparación del filtro 1']", "mayor")
    n.escribe("[aria-label='Valor del filtro 1']", "10")
    cambia(n, "#consulta-nombre", "compras")
    n.cumple("return [...document.querySelectorAll('.previa tbody tr')].map(r => r.cells[0].textContent).join() === 'Ana,Luis'", "la vista previa")
    n.captura(f"b3-consulta-{motor}")
    fin = time.time() + 8
    while True:
        try:
            if leer("SELECT nombre, cantidad FROM compras") == [("Ana", "2"), ("Luis", "1")]:
                break
        except (sqlite3.Error, subprocess.CalledProcessError):
            pass
        assert time.time() < fin, "la consulta no llega a la base"
        time.sleep(0.1)

    # Lo que usa una consulta no se puede eliminar, y cambiar su nombre la actualiza.
    n.clic(".tablas .item[data-tabla=ventas]")
    n.clic(".pestanas button", "Estructura")
    marca(n, "[aria-label='Eliminar campo total']")
    n.clic(".encima button", "Eliminar campo")
    n.cumple("return document.querySelector('.encima')?.innerText.includes('compras')", "avisa de la consulta")
    n.clic(".encima button", "Aceptar")
    cambia(n, "[aria-label='Nombre del campo total']", "importe")
    n.espera("[aria-label='Nombre del campo importe']")
    queda("SELECT nombre, cantidad FROM compras", [("Ana", "2"), ("Luis", "1")], leer)

    # Un formulario que la enseña, soltándola en él.
    n.clic(".explorador [aria-label='Formulario nuevo']")
    hoja = n.centro(n.espera(".hoja"))
    n.arrastra(n.centro(n.espera("[data-consulta=compras]")), hoja)
    n.cumple("return document.querySelector('.hoja [data-nombre]')", "la tabla de datos se coloca")
    n.cumple("return document.querySelector('.hoja').innerText.includes('Ana')", "la vista previa enseña la consulta")
    n.captura(f"b4-formulario-{motor}")

    # Mantenimiento: comprobar, compactar, copiar y restaurar.
    menu(n, "Base de datos", "Administrar la base de datos")
    n.cumple("return [...document.querySelectorAll('.editor tbody tr')].some(r => r.cells[0].innerText === 'ventas' && r.cells[1].innerText === '4')", "los recuentos")
    n.captura(f"b5-base-{motor}")
    n.clic(".editor button", "Comprobar la base")
    n.espera(".nota span", "La base de datos está bien")
    n.clic(".editor button", "Compactar la base")
    n.clic(".encima button", "Compactar")
    n.cumple("return [...document.querySelectorAll('.nota span')].some(e => e.textContent.startsWith('Base compactada'))", "se compacta", 20)
    n.clic(".editor button", "Hacer una copia…")
    n.cumple("return [...document.querySelectorAll('.nota span')].some(e => e.textContent.startsWith('Copia guardada'))", "se copia")
    menu(n, "Base de datos", "Órdenes SQL")
    n.js("const t = document.querySelector('textarea'); t.value = 'DELETE FROM ventas'; t.dispatchEvent(new Event('input', {bubbles: true}))")
    n.clic(".editor button", "Ejecutar")
    n.clic(".encima button", "Ejecutar")
    queda("SELECT COUNT(*) FROM ventas", [("0",)], leer)
    menu(n, "Base de datos", "Administrar la base de datos")
    n.clic(".editor button", "Restaurar una copia…")
    n.clic(".encima button", "Restaurar")
    n.cumple("return [...document.querySelectorAll('.nota span')].some(e => e.textContent.startsWith('Copia restaurada'))", "se restaura", 20)
    queda("SELECT COUNT(*) FROM ventas", [("4",)], leer)
    queda("SELECT nombre, cantidad FROM compras", [("Ana", "2"), ("Luis", "1")], leer)

    # Los libros de Ayuda se abren de los archivos que van con el programa.
    for texto in ("Manual de usuario", "Referencias del lenguaje"):
        menu(n, "Ayuda", texto)
    fin = time.time() + 8
    abiertos = TMP / "abierto.txt"
    while not abiertos.exists() or len(abiertos.read_text().splitlines()) < 2:
        assert time.time() < fin, "los libros no se abren"
        time.sleep(0.1)
    libros = [Path(r) for r in abiertos.read_text().splitlines()]
    assert sorted(r.name for r in libros) == ["VisualCarf-Manual-de-usuario.pdf", "VisualCarf-Referencias-del-lenguaje.pdf"] and all(r.read_bytes()[:4] == b"%PDF" for r in libros), libros

    n.clic(".herramientas [aria-label=Guardar]")
    ruta = TMP / "tienda/tienda.vcarf"
    fin = time.time() + 8
    while not (p := json.loads(ruta.read_text())).get("consultas"):
        assert time.time() < fin, "El proyecto no se guarda"
        time.sleep(0.05)
    assert [t["nombre"] for t in p["esquema"]] == ["clientes", "ventas"], p["esquema"]
    assert p["consultas"][0]["campos"][1]["campo"] == "importe" and p["diagrama"]["clientes"], p["consultas"]
    return ruta


def usar_aplicacion(ruta):
    """En un equipo nuevo, la aplicación crea las tablas y la consulta, y la enseña."""
    p = json.loads(ruta.read_text())
    otra = TMP / "otra"
    otra.mkdir()
    (otra / "app.vcarf").write_text(json.dumps({**p, "id": "otra"}))
    programa = os.environ.get("VCARF_MOTOR", RAIZ / "target/debug/vcarf-motor")
    n = Navegador(programa, ["--proyecto", str(otra / "app.vcarf")])
    try:
        n.espera("table")
        n.cumple("return document.body.innerText.includes('Comprado')", "se ven sus columnas")
    finally:
        n.cerrar()
    con = sqlite3.connect(otra / "datos.db")
    con.executescript("INSERT INTO clientes (nombre) VALUES ('Zoe'); INSERT INTO ventas (cliente, importe) VALUES (1, 30);")
    con.close()
    n = Navegador(programa, ["--proyecto", str(otra / "app.vcarf")])
    try:
        n.cumple("return document.querySelector('tbody')?.innerText.includes('Zoe')", "la consulta se lee en la aplicación")
        n.captura("b6-aplicacion")
    finally:
        n.cerrar()


if __name__ == "__main__":
    os.environ["VCARF_GUARDAR_EN"] = str(SALIDA)
    SALIDA.mkdir()
    parte = os.environ.get("VCARF_PARTE")
    motor = os.environ.get("VCARF_MOTOR_BASE", "sqlite")
    ide = os.environ.get("VCARF_IDE", RAIZ / "target/debug/visualcarf")
    try:
        for nombre in ("datos", "consultas"):
            if parte not in (None, nombre):
                continue
            shutil.rmtree(TMP / "tienda", ignore_errors=True)
            # En lugar del lector de PDF, un guion que apunta lo que se le pide abrir.
            abridor = TMP / "abridor/xdg-open"
            abridor.parent.mkdir(exist_ok=True)
            abridor.write_text(f'#!/bin/sh\necho "$1" >> "{TMP}/abierto.txt"\n')
            abridor.chmod(0o755)
            if str(abridor.parent) not in os.environ["PATH"]:
                os.environ["PATH"] = f"{abridor.parent}:{os.environ['PATH']}"
            n = Editor(ide)
            try:
                ruta = usar_datos(n) if nombre == "datos" else usar_consultas(n, motor)
            except BaseException:
                n.captura(f"fallo-{nombre}-{motor}")
                raise
            finally:
                n.cerrar()
            if nombre == "consultas" and motor == "sqlite":
                usar_aplicacion(ruta)
            print({"datos": "Registros, estructura, importar y exportar: correcto", "consultas": f"Diagrama, SQL, consultas y mantenimiento con {motor}: correcto"}[nombre])
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
