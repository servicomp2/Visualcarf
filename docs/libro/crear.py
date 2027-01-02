#!/usr/bin/env python3
"""Crea los manuales en PDF: el de usuario, de docs/libro/capitulos, y las referencias del lenguaje, de docs/libro/lenguaje/capitulos.

Uso: crear.py [lenguaje] [--borrador]. Con --borrador no comprueba los ejemplos.
Necesita Google Chrome o Chromium, poppler (pdfinfo) y python3-markdown.

En los capítulos, además de Markdown:
  ::: consejo Título … :::      recuadro (consejo, atencion, saber, ejemplo, practica, resumen, preguntas, ejercicios, objetivos)
  ::: soluciones … :::          va al apéndice de soluciones
  @fig nombre | pie | ancho     figura de docs/libro/figuras, numerada; el ancho es un porcentaje
  {fig:nombre} {cap:id}         referencia a una figura o a un capítulo
  {{término}} {{texto|entrada}} {{|entrada}}   entrada del índice alfabético
  [[Ctrl+S]]                    tecla
  @ref grupo                    tabla sacada del programa (ver referencia.mjs)
"""
import html
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

import markdown
from PIL import Image

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
VERSION = re.search(r'^version = "([^"]+)"', (RAIZ / "Cargo.toml").read_text(), re.M).group(1)
LENGUAJE = "lenguaje" in sys.argv
CARPETA = AQUI / "lenguaje" if LENGUAJE else AQUI
TMP = RAIZ / "target/libro" / ("lenguaje" if LENGUAJE else "")
SALIDA = RAIZ / "docs" / ("VisualCarf-Referencias-del-lenguaje.pdf" if LENGUAJE else "VisualCarf-Manual-de-usuario.pdf")
LIBRO = {"titulo": "Referencias del lenguaje VisualCarf", "portada": "Referencias<br>del lenguaje<br>VisualCarf", "sub": "Todas las órdenes, los tipos, las funciones y los objetos del código",
         "clase": "tres"} if LENGUAJE else {"titulo": "Manual de usuario de VisualCarf", "portada": "Manual<br>de usuario", "sub": "Crea aplicaciones de escritorio con base de datos, paso a paso", "clase": ""}
TITULOS = {"consejo": "Consejo", "atencion": "Atención", "saber": "Para saber más", "ejemplo": "Ejemplo", "practica": "Práctica guiada",
           "resumen": "Resumen", "preguntas": "Comprueba lo que sabes", "ejercicios": "Ejercicios"}
RESERVADAS = set("""and as boolean byval byte call case catch class collection const continue currency date decimal dim do double each else elseif end
error exit false finally for function get if in integer is let like long loop me mod new next not nothing null object on optional or private property
public raise recordset resume return select set single static step string sub then to true try until variant wend while with xor goto
""".split())

ref = {}
figuras, terminos, avisos, ejemplos = {}, {}, [], []
soluciones, contador = [], {"termino": 0}


def sin_acentos(t):
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if not unicodedata.combining(c))


def colorear(texto, idioma):
    """Colores del código. Devuelve HTML."""
    if idioma == "formula":
        regla = r'(?P<dato>\{[^}]*\})|(?P<texto>"[^"]*")|(?P<nota>→.*)|(?P<clave>\b[A-ZÁÉÍÓÚ]{2,}(?=\())'
    elif idioma == "sql":
        regla = r"(?P<texto>'[^']*')|(?P<nota>--.*)|(?P<clave>\b(?:SELECT|FROM|WHERE|GROUP|ORDER|BY|DESC|ASC|AS|INNER|OUTER|JOIN|LEFT|ON|UNION|ALL|DISTINCT|OFFSET|BETWEEN|EXISTS|CASE|WHEN|THEN|ELSE|END|TRUE|FALSE|COUNT|SUM|AVG|MIN|MAX|UPDATE|SET|DELETE|INSERT|INTO|VALUES|AND|OR|NOT|LIKE|HAVING|LIMIT|IN|IS|NULL)\b)"
    elif idioma == "vb":
        regla = r"""(?P<texto>"(?:[^"]|"")*")|(?P<nota>'.*)|(?P<clave>\b[A-Za-z]+\b)"""
    elif idioma == "forma":
        # Cómo se escribe una orden: lo fijo lleva mayúscula inicial; los signos de la notación, en gris.
        regla = r"(?P<clave>\b[A-Z][A-Za-z]*\b)|(?P<signo>\[|\]|\{|\}|…|(?<= )/(?= ))"
    else:
        return html.escape(texto)
    r, fin = [], 0
    for m in re.finditer(regla, texto):
        r.append(html.escape(texto[fin:m.start()], quote=False))
        t, clase = html.escape(m.group(), quote=False), m.lastgroup
        propia = idioma == "vb" and clase == "clave" and (m.group().lower() not in RESERVADAS or texto[m.start() - 1:m.start()] == ".")
        r.append(t if propia else f'<i class="{clase}">{t}</i>')
        fin = m.end()
    return "".join(r) + html.escape(texto[fin:], quote=False)


def tabla(filas, cabeza, clases=""):
    cuerpo = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in f) + "</tr>" for f in filas)
    return f'<table class="{clases}"><thead><tr>{"".join(f"<th>{c}</th>" for c in cabeza)}</tr></thead><tbody>{cuerpo}</tbody></table>'


def corto(t):
    """Explicaciones cortas de la referencia, con `código` y **negrita**."""
    t = html.escape(t or "", quote=False)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    return re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)


def explicada(p):
    o = p.get("opciones")
    return corto(p["ayuda"]) + (f' <span class="valores">{html.escape(" · ".join(o))}</span>' if o else "")


def comunes():
    veces = {}
    for c in ref["controles"]:
        for p in c["props"]:
            veces.setdefault(p["id"], []).append(p)
    return {k: v[0] for k, v in veces.items() if len(v) >= 24}


def referencia(que):
    """Las tablas de los apéndices. Todo sale del programa: nada se escribe dos veces."""
    c = lambda n: f"<code>{html.escape(n, quote=False)}</code>"
    dos = lambda l, a="Nombre", b="Para qué sirve", f=c: tabla([[f(x["nombre"]), explicada(x)] for x in l], [a, b], "ref")
    negrita = lambda n: f"<b>{html.escape(n, quote=False)}</b>"
    if que == "comunes":
        r = []
        grupos = {}
        for p in comunes().values():
            grupos.setdefault(p["cat"], []).append(p)
        for cat, l in grupos.items():
            r.append(f"<h3>{cat}</h3>" + dos(l, "Propiedad", "Qué decide", negrita))
        return "".join(r)
    if que == "controles":
        comun, r = comunes(), []
        for k in ref["controles"]:
            propias = [p for p in k["props"] if p["id"] not in comun]
            piezas = [p["nombre"] for p in k["piezas"]]
            otras = f'<p>En la caja de herramientas: {", ".join(piezas)}.</p>' if len(piezas) > 1 else ""
            eventos = ", ".join(e["nombre"] for e in k["eventos"])
            r.append(f'<section class="ficha"><h3>{k["nombre"]} <small>{k["prefijo"]}</small></h3><p>{corto(k["para"])}</p>{otras}'
                     + (dos(propias, "Propiedad", "Qué decide", negrita) if propias else "")
                     + (f'<p class="eventos"><b>Eventos:</b> {eventos}.</p>' if eventos else "") + "</section>")
        return "".join(r)
    if que == "formulario":
        return dos(ref["formulario"]["props"], "Propiedad", "Qué decide", negrita)
    if que == "eventos":
        vistos = {}
        for k in ref["controles"]:
            for e in k["eventos"]:
                vistos.setdefault((e["nombre"], e["codigo"]), [e["ayuda"], []])[1].append(k["nombre"])
        filas = []
        for (n, codigo), (ayuda, l) in vistos.items():
            donde = "Casi todos los controles" if len(l) >= 30 else ", ".join(l[:6]) + (f" y {len(l) - 6} más" if len(l) > 6 else "")
            filas.append([negrita(n), c(codigo) if codigo else "—", corto(ayuda) + f' <span class="valores">{donde}</span>'])
        form = [[negrita(e["nombre"]), c("Form_" + e["codigo"]), corto(e["ayuda"])] for e in ref["formulario"]["eventos"]]
        cab = ["Evento", "En el código", "Cuándo ocurre"]
        return "<h3>De los controles</h3>" + tabla(filas, cab, "ref tres") + "<h3>Del formulario</h3>" + tabla(form, cab, "ref tres")
    if que in ("acciones", "formulas"):
        return "".join(f'<h3>{g["grupo"]}</h3>' + dos(g["lista"], "Acción" if que == "acciones" else "Función", "Qué hace", negrita if que == "acciones" else c) for g in ref[que])
    if que == "sistema":
        return dos(ref["sistema"], "Dato", "Qué es")
    if que == "controles-codigo":
        comun = set.intersection(*(set(k["codigo"]) for k in ref["controles"] if "SetFocus" in k["codigo"]))
        filas = []
        for k in ref["controles"]:
            propios = [n for n in k["codigo"] if n not in comun or "SetFocus" not in k["codigo"]]
            eventos = [e["codigo"] for e in k["eventos"] if e["codigo"]]
            filas.append([negrita(k["nombre"]) + f' <span class="valores">{k["prefijo"]}</span>', " ".join(map(c, propios)) or "Solo los comunes", " ".join(map(c, eventos)) or "—"])
        return tabla(filas, ["Control", "Partes propias", "Eventos"], "ref tres controles")
    if que == "acceso":
        return tabla([[c(k), ref["acceso"][k], corto(v)] for k, v in ref["miembros"].items()], ["Se escribe", "Clase", "Qué es o qué hace"], "ref tres")
    if que == "reservadas":
        return f'<p class="palabras">{" ".join(map(c, ref["reservadas"]))}</p>'
    if que.startswith("mensajes-"):
        return f'<ul class="mensajes">{"".join(f"<li>{html.escape(m, quote=False)}</li>" for m in ref["mensajes"][que[9:]])}</ul>'
    if que == "miembros":
        return dos([{"nombre": k, "ayuda": v} for k, v in ref["miembros"].items()], "Se escribe", "Qué es o qué hace")
    if que.startswith("informe-"):
        return dos(ref["informe"][que[8:]], "Propiedad", "Qué decide", negrita)
    return dos(ref[que], "Se escribe", "Qué es o qué hace")


def figura(nombre, pie, ancho, capitulo):
    ruta = AQUI / "figuras" / f"{nombre}.png"
    if not ruta.exists():
        raise SystemExit(f"Falta la figura {nombre}")
    w, h = Image.open(ruta).size
    return f'''<figure id="fig-{nombre}"><img src="{ruta.as_uri()}" style="width:{ancho}%;aspect-ratio:{w}/{h}" alt="">
<figcaption><b>Figura {figuras[nombre]}</b> {pie}</figcaption></figure>'''


def en_linea(t):
    """Referencias, teclas y términos del índice."""
    def termino(m):
        texto, _, entrada = m.group(1).partition("|")
        entrada = html.unescape((entrada or texto).strip())
        contador["termino"] += 1
        ancla = f'ix-{contador["termino"]}'
        terminos.setdefault(entrada, []).append(ancla)
        return f'<a class="ancla" id="{ancla}"></a>{texto}'

    def cita_figura(m):
        if m.group(1) not in figuras:
            raise SystemExit(f"Se cita una figura que no está en el texto: {m.group(1)}")
        return f'<a href="#fig-{m.group(1)}">figura {figuras[m.group(1)]}</a>'

    def cita_capitulo(m):
        k = next((k for k in CAPITULOS if k["id"] == m.group(1)), None)
        if not k and "--borrador" in sys.argv:
            avisos.append(f"Falta el capítulo {m.group(1)}")
            return "capítulo 00"
        if not k:
            raise SystemExit(f"No hay ningún capítulo {m.group(1)}")
        return f'<a href="#{k["id"]}">{"capítulo" if k["num"].isdigit() else "apéndice"} {k["num"]}</a>'
    t = re.sub(r"\{\{([^{}]+)\}\}", termino, t)
    t = re.sub(r"\{fig:([\w-]+)\}", cita_figura, t)
    t = re.sub(r"\{cap:([\w-]+)\}", cita_capitulo, t)
    return re.sub(r"\[\[([^\[\]]+)\]\]", lambda m: " + ".join(f"<kbd>{html.escape(x)}</kbd>" for x in m.group(1).split("+")), t)


def a_html(md, cap):
    """Markdown con las marcas propias del libro."""
    guardado = []
    if LENGUAJE:
        # Cada función u orden que tiene su propio título entra sola en el índice.
        md = re.sub(r"^### `(([\w.]+)[^`\n]*)`$", r"### {{`\1`|\2}}", md, flags=re.M)

    def guardar(h):
        guardado.append(h)
        return f"\n\nGUARDADO{len(guardado) - 1}FIN\n\n"

    def codigo(m):
        idioma, info, cuerpo = m.group(1), m.group(2).strip(), m.group(3)
        if idioma in ("vb", "formula", "sql"):
            ejemplos.append({"capitulo": cap["num"], "idioma": idioma, "info": info, "texto": cuerpo})
        rotulo = {"modulo": "Módulo", "clase": "Clase"}.get(info.split(" ")[0])
        cabeza = f'<div class="rotulo">{rotulo} {info.split(" ")[1]}</div>' if rotulo else ""
        largo = " largo" if cuerpo.count("\n") > 24 else ""
        return guardar(f'<div class="codigo {idioma}{largo}">{cabeza}<pre>{colorear(cuerpo.rstrip(), idioma)}</pre></div>')
    md = re.sub(r"^```(\w*)([^\n]*)\n(.*?)^```$", codigo, md, flags=re.S | re.M)
    fijos = []

    def fijo(m):
        # Dentro del código también se marcan entradas del índice: `{{Left}}(texto)`.
        partes = re.split(r"(\{\{[^{}]+\}\})", m.group(1))
        fijos.append("<code>" + "".join(en_linea(html.escape(x, quote=False)) if x.startswith("{{") else html.escape(x, quote=False) for x in partes) + "</code>")
        return f"CODIGO{len(fijos) - 1}FIN"
    md = re.sub(r"`([^`\n]+)`", fijo, md)

    def recuadro(m):
        clase, titulo, cuerpo = m.group(1), m.group(2).strip(), m.group(3)
        if clase == "soluciones":
            soluciones.append((cap, cuerpo, fijos, guardado))
            return ""
        dentro = markdown.markdown(en_linea(cuerpo), extensions=["tables", "attr_list"])
        if clase == "objetivos":
            cap["objetivos"] = dentro
            return ""
        rotulo = TITULOS[clase]
        cabeza = f'<div class="cabeza"><span>{rotulo}</span>{f" <b>{titulo}</b>" if titulo else ""}</div>'
        return guardar(f'<div class="caja {clase}">{cabeza}<div class="dentro">{dentro}</div></div>')
    md = re.sub(r"^::: (\w+)([^\n]*)\n(.*?)^:::$", recuadro, md, flags=re.S | re.M)
    md = re.sub(r"^@fig ([\w-]+) \| ([^|\n]+)(?:\| *(\d+))?$", lambda m: guardar(figura(m.group(1), markdown.markdown(en_linea(m.group(2).strip()))[3:-4], int(m.group(3) or 100), cap)), md, flags=re.M)
    md = re.sub(r"^@ref ([\w-]+)$", lambda m: guardar(referencia(m.group(1))), md, flags=re.M)
    h = markdown.markdown(en_linea(md), extensions=["tables", "attr_list", "def_list"])
    return reponer(h, fijos, guardado)


def reponer(h, fijos, guardado):
    # De fuera adentro: un recuadro puede llevar código y figuras.
    for _ in range(4):
        h = re.sub(r"(?:<p>)?\s*GUARDADO(\d+)FIN\s*(?:</p>)?", lambda m: guardado[int(m.group(1))], h)
    return re.sub(r"CODIGO(\d+)FIN", lambda m: fijos[int(m.group(1))], h)


CAPITULOS, PARTES = [], []


def leer():
    """El orden de los capítulos es el de sus archivos: 04-primera-aplicacion.md, a1-controles.md…"""
    partes = json.loads((CARPETA / "partes.json").read_text())
    for ruta in sorted((CARPETA / "capitulos").glob("*.md"), key=lambda r: (r.name[0] == "a", int(re.match(r"a?(\d+)", r.name)[1]))):
        texto = ruta.read_text().replace("%VERSION%", VERSION)
        prefijo, _, ident = ruta.stem.partition("-")
        num = str(int(prefijo)) if prefijo.isdigit() else chr(64 + int(prefijo[1:]))
        m = re.match(r"# ([^\n]+)\n\n(.+?)\n\n", texto + "\n", re.S)
        CAPITULOS.append({"id": ident, "num": num, "titulo": m.group(1), "entrada": m.group(2), "texto": texto[m.end():], "objetivos": "", "secciones": []})
    ids = [k["id"] for k in CAPITULOS]
    assert len(ids) == len(set(ids)), f"Dos capítulos se llaman igual: {sorted({i for i in ids if ids.count(i) > 1})}"
    for p in partes:
        l = [k for k in CAPITULOS if k["num"] in p["capitulos"]]
        if l:
            PARTES.append({**p, "lista": l})
    sueltos = [k["num"] for k in CAPITULOS if not any(k in p["lista"] for p in PARTES)]
    assert not sueltos, f"Capítulos sin parte: {sueltos}"
    for k in CAPITULOS:
        for n, f in enumerate(re.findall(r"^@fig ([\w-]+)", k["texto"], re.M), 1):
            assert f not in figuras, f"La figura {f} sale dos veces"
            figuras[f] = f'{k["num"]}.{n}'
    faltan = {r.stem for r in (AQUI / "figuras").glob("*.png")} - set(figuras)
    if faltan and not LENGUAJE:
        avisos.append(f"Figuras sin usar: {', '.join(sorted(faltan))}")


def cuerpo_capitulo(k):
    h = a_html(k["texto"], k)
    if k["id"] == "soluciones":
        for cap, texto, fijos, guardado in soluciones:
            h += f'<h2>Capítulo {cap["num"]}. {cap["titulo"]}</h2>' + reponer(markdown.markdown(en_linea(texto), extensions=["tables"]), fijos, guardado)
    if k["id"] == "indice":
        h += "%%INDICE%%"
    n = 0

    def seccion(m):
        nonlocal n
        n += 1
        ancla = f'{k["id"]}-{n}'
        k["secciones"].append((ancla, re.sub(r"<[^>]+>", "", m.group(1))))
        num = f'<span class="n">{k["num"]}.{n}</span> ' if k["num"].isdigit() else ""
        return f'<h2 id="{ancla}">{num}{m.group(1)}</h2>'
    return re.sub(r"<h2>(.*?)</h2>", seccion, h)


def indice_alfabetico(paginas, repetidas=False):
    grupos = {}
    for entrada, anclas in terminos.items():
        principal, _, sub = entrada.partition(", ")
        vistas, enlaces = set(), []
        for a in anclas:
            p = paginas.get(a, 0)
            if p not in vistas or repetidas:
                vistas.add(p)
                enlaces.append((p, f'<a href="#{a}">{p or "000"}</a>'))
        letra = sin_acentos(entrada).lstrip("«¿.")[0].upper()
        grupos.setdefault(letra if letra.isalpha() else "Signos", []).append((sin_acentos(entrada), entrada, ", ".join(e for _, e in sorted(enlaces))))
    r = []
    for letra in sorted(grupos, key=lambda l: (len(l) == 1, l)):
        r.append(f'<div class="letra">{letra}</div>')
        r += [f"<p>{corto(e)} {n}</p>" for _, e, n in sorted(grupos[letra])]
    return f'<div class="alfabetico">{"".join(r)}</div>'


def documento(cuerpos, paginas, medir=False):
    pag = lambda a: str(paginas.get(a, "000"))
    version = VERSION
    logo = (RAIZ / "marca/logotipo.svg").as_uri()
    oscuro = (RAIZ / "marca/logotipo-oscuro.svg").as_uri()
    reglas, r = [], []
    r.append(f'''<section class="portada {LIBRO["clase"]}"><img class="logo" src="{oscuro}" alt="VisualCarf"><div class="pieza"></div>
<h1>{LIBRO["portada"]}</h1><p class="sub">{LIBRO["sub"]}</p>
<p class="autor">Cesar Augusto Rojas Fuenmayor</p><p class="edicion">Versión {version}</p></section>''')
    r.append(f'''<section class="creditos"><div><img src="{logo}" alt="VisualCarf">
<p><b>{LIBRO["titulo"]}</b><br>Corresponde a la versión {version} del programa.</p>
<p>© 2027 Cesar Augusto Rojas Fuenmayor.</p>
<p>VisualCarf es de uso gratuito, también en empresas, con la licencia PolyForm Shield 1.0.0: no se puede vender ni usar para hacerle competencia sin permiso del autor. Las aplicaciones que creas con él son tuyas y puedes venderlas.</p>
<p>Las personas, los teléfonos, los correos y las ventas de los ejemplos son inventados.</p>
<p>Las demás marcas que se citan pertenecen a sus dueños y solo se nombran para identificar sus productos.</p>
<p>Repositorio y descargas: github.com/servicomp2/Visualcarf</p></div></section>''')
    lineas = []
    for p in PARTES:
        lineas.append(f'<div class="parte"><a href="#{p["id"]}"><span>{p["rotulo"]}</span> {p["titulo"]}</a></div>')
        for k in p["lista"]:
            lineas.append(f'<div class="cap"><a href="#{k["id"]}"><b>{k["num"]}</b><span>{k["titulo"]}</span><i>{pag(k["id"])}</i></a></div>')
            if k["num"].isdigit():
                lineas += [f'<div class="sec"><a href="#{a}"><span>{t}</span><i>{pag(a)}</i></a></div>' for a, t in k["secciones"]]
    r.append(f'<section class="contenido"><h1 id="contenido">Contenido</h1>{"".join(lineas)}</section>')
    for p in PARTES:
        lista = "".join(f'<li><a href="#{k["id"]}"><b>{k["num"]}</b><span>{k["titulo"]}</span><i>{pag(k["id"])}</i></a></li>' for k in p["lista"])
        r.append(f'<section class="abre-parte" id="{p["id"]}"><div class="pieza"></div><p>{p["rotulo"]}</p><h1>{p["titulo"]}</h1><div class="intro">{p["entrada"]}</div><ul>{lista}</ul></section>')
        for k in p["lista"]:
            numerado = k["num"].isdigit()
            nombre = f'cap{k["num"]}'
            corrido = f'{"Capítulo" if numerado else "Apéndice"} {k["num"]}'
            reglas.append(f'''@page {nombre}:left {{ @top-left {{ content: "{corrido}"; }} @bottom-left {{ content: counter(page); }} @bottom-right {{ content: "{LIBRO["titulo"]}"; font-weight: 400; color: #486166; }} }}
@page {nombre}:right {{ @top-right {{ content: "{k["titulo"]}"; }} @bottom-right {{ content: counter(page); }} }}''')
            if numerado:
                sec = "".join(f'<li><a href="#{a}"><span>{t}</span><i>{pag(a)}</i></a></li>' for a, t in k["secciones"])
                r.append(f'''<section class="abre" id="{k["id"]}"><div class="banda"><div class="num">{k["num"]}</div><div class="pieza"></div><h1>{k["titulo"]}</h1></div>
<div class="bajo"><p class="entrada">{markdown.markdown(en_linea(k["entrada"]))[3:-4]}</p><div class="{"dos" if k["objetivos"] else "una"}">{f'<div><h4>Al terminar sabrás</h4>{k["objetivos"]}</div>' if k["objetivos"] else ""}<div><h4>En este capítulo</h4><ul class="secciones">{sec}</ul></div></div></div></section>''')
                r.append(f'<section class="cuerpo" style="page:{nombre}">{cuerpos[k["id"]]}</section>')
            else:
                r.append(f'<section class="cuerpo apendice" style="page:{nombre}"><div class="titulo-apendice" id="{k["id"]}"><span>Apéndice {k["num"]}</span><h1>{k["titulo"]}</h1><p>{markdown.markdown(en_linea(k["entrada"]))[3:-4]}</p></div>{cuerpos[k["id"]]}</section>')
    h = "".join(r).replace("%%INDICE%%", indice_alfabetico(paginas, medir))
    estilo = (AQUI / "estilo.css").read_text()
    return f'<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>{LIBRO["titulo"]} {version}</title><meta name="author" content="Cesar Augusto Rojas Fuenmayor"><style>{estilo}{"".join(reglas)}</style></head><body>{h}</body></html>'


def imprimir(h, destino):
    (TMP / "manual.html").write_text(h)
    chrome = next((c for c in ("google-chrome", "chromium", "chromium-browser") if shutil.which(c)), None) or sys.exit("Falta Google Chrome o Chromium")
    destino.unlink(missing_ok=True)
    # Chrome abre un socket en la carpeta temporal, y su ruta no puede pasar de 108 letras.
    r = subprocess.run([chrome, "--headless=new", "--no-sandbox", f"--user-data-dir={TMP / 'chrome'}", "--no-pdf-header-footer", "--generate-pdf-document-outline",
                        f"--print-to-pdf={destino}", (TMP / "manual.html").as_uri()], capture_output=True, text=True, timeout=280,
                       env={**os.environ, "TMPDIR": "/tmp"})
    assert destino.exists(), r.stderr[-2000:]
    salida = subprocess.run(["pdfinfo", "-dests", str(destino)], capture_output=True, text=True).stdout
    return {m.group(2): int(m.group(1)) for m in re.finditer(r'^\s*(\d+) \[.*?\] "([^"]+)"', salida, re.M)}


def completo(cuerpos):
    """Que no falte nada: todo lo que el lenguaje admite tiene que estar explicado fuera de las listas que salen solas."""
    texto = " ".join(k["texto"] for k in CAPITULOS if k["num"].isdigit())
    escrito = {p.lower() for t in re.findall(r"`([^`\n]+)`|^```\w*[^\n]*\n(.*?)^```$", texto, re.S | re.M) for p in re.findall(r"[A-Za-z_]\w*", " ".join(t))}
    faltan = sorted({n for n in ref["todo"] if n.lower() not in escrito})
    titulos = {t.lower() for t in re.findall(r"^### `([\w.]+)", texto, re.M)}
    faltan += sorted(f"{n} (sin título propio)" for n in ref["conTitulo"] if n.lower() not in titulos)
    if faltan:
        raise SystemExit(f"Sin explicar: {', '.join(faltan)}")
    print(f'{len(ref["todo"])} palabras, funciones y partes del lenguaje: todas están explicadas')


def main():
    TMP.mkdir(parents=True, exist_ok=True)
    datos = TMP / "referencia.json"
    subprocess.run(["node", str(AQUI / "referencia.mjs"), str(datos)], check=True)
    ref.update(json.loads(datos.read_text()))
    leer()
    cuerpos = {k["id"]: cuerpo_capitulo(k) for k in CAPITULOS}
    (TMP / "ejemplos.json").write_text(json.dumps(ejemplos, ensure_ascii=False, indent=1))
    if "--borrador" not in sys.argv:
        subprocess.run(["node", str(AQUI / "comprobar.mjs"), str(TMP / "ejemplos.json")], check=True)
    if LENGUAJE:
        completo(cuerpos)
    # Los números de página pueden mover alguna línea: se repite hasta que coincidan. El PDF solo da la página de lo que tiene
    # un enlace, y el índice no repite páginas: para medir, las lleva todas. Va al final, así que no mueve nada.
    paginas = imprimir(documento(cuerpos, {}, True), TMP / "pasada.pdf")
    for _ in range(5):
        final = imprimir(documento(cuerpos, paginas, True), TMP / "pasada.pdf")
        if final == paginas:
            break
        paginas = final
    else:
        raise SystemExit("Los números de página no se estabilizan")
    ultima = imprimir(documento(cuerpos, paginas), TMP / "pasada.pdf")
    assert all(paginas.get(a) == n for a, n in ultima.items()), "El índice ha movido alguna página"
    pedidas = {a for l in terminos.values() for a in l} | {k["id"] for k in CAPITULOS}
    assert not pedidas - set(final), f"Sin página: {sorted(pedidas - set(final))[:5]}"
    destino = TMP / "borrador.pdf" if "--borrador" in sys.argv else SALIDA
    shutil.copy(TMP / "pasada.pdf", destino)
    n = re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(destino)], capture_output=True, text=True).stdout).group(1)
    for a in avisos:
        print("Aviso:", a)
    print(f"{destino}: {n} páginas, {destino.stat().st_size // 1024} KB, {len(figuras)} figuras, {len(ejemplos)} ejemplos, {len(terminos)} términos")


if __name__ == "__main__":
    main()
