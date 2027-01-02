#!/usr/bin/env python3
"""Reúne las licencias de terceros que hay que repartir con cada programa, en salida/terceros/{ide,motor}.txt."""
import json, re, subprocess
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
LICENCIA = re.compile(r"^(licen[cs]e|copying|notice|unlicense)", re.I)
TRIPLES = ("x86_64-unknown-linux-gnu", "x86_64-pc-windows-gnu")


def crates(paquete, *extra):
    vistos = {}
    for triple in TRIPLES:
        arbol = subprocess.run(["cargo", "tree", "-p", paquete, "--target", triple, "-e", "normal", "--prefix", "none", "-f", "{p}", *extra],
                               cwd=RAIZ, check=True, capture_output=True, text=True).stdout
        vistos.update({tuple(l.split()[:2]): None for l in arbol.splitlines() if l and "(/" not in l and "(*)" not in l})
    return vistos


def textos(carpeta):
    return [f.read_text(errors="replace").strip() for f in sorted(carpeta.iterdir()) if f.is_file() and LICENCIA.match(f.name)]


def main():
    datos = json.loads(subprocess.run(["cargo", "metadata", "--format-version", "1", "--all-features"], cwd=RAIZ, check=True, capture_output=True).stdout)
    fichas = {(p["name"], "v" + p["version"]): p for p in datos["packages"]}
    npm = []
    # Lo que acaba dentro de la interfaz compilada.
    for nombre in ("svelte", "echarts", "zrender", "tslib", "@tauri-apps/api", "@fontsource/ibm-plex-sans"):
        d = RAIZ / "web/node_modules" / nombre
        p = json.loads((d / "package.json").read_text())
        npm.append((nombre, p["version"], str(p["license"]), textos(d)))
    destino = RAIZ / "salida/terceros"
    destino.mkdir(parents=True, exist_ok=True)
    for programa, paquete, extra in (("ide", "visualcarf", []), ("motor", "vcarf-motor", ["--no-default-features", "--features", "sqlite,postgres,mariadb"])):
        todos = list(npm)
        # Las licencias de la aplicación cubren también su instalador.
        for clave in sorted({*crates(paquete, *extra), *(crates("vcarf-instalador") if programa == "motor" else [])}):
            p = fichas[clave]
            assert p["license"] or p["license_file"], f"{clave} no declara licencia"
            todos.append((p["name"], p["version"], p["license"] or "ver texto", textos(Path(p["manifest_path"]).parent)))
        # Va dentro de cada AppImage que se genera.
        todos.append(("AppImage type2-runtime", "", "MIT", textos(RAIZ / "crates/proyecto/appimage")))
        todos.append(("WebView2Loader.dll", "", "Microsoft Edge WebView2 SDK (solo en Windows)", []))
        por_texto = {}
        lineas = ["Componentes de terceros incluidos en este programa y sus licencias.", ""]
        for n, v, lic, tx in sorted(todos):
            lineas.append(f"{n} {v}: {lic}".replace(" :", ":"))
            for t in tx:
                por_texto.setdefault(t, []).append(n)
        comun = Path("/usr/share/common-licenses/Apache-2.0")
        if comun.exists():
            por_texto.setdefault(comun.read_text().strip(), []).append("los demás componentes con Apache-2.0")
        for t, quienes in por_texto.items():
            lineas += ["", "=" * 80, ", ".join(sorted(set(quienes))), "=" * 80, t]
        (destino / f"{programa}.txt").write_text("\n".join(lineas) + "\n")
        sin = [n for n, _, _, tx in todos if not tx]
        print(f"{programa}: {len(todos)} componentes, {(destino / f'{programa}.txt').stat().st_size // 1024} KB, sin texto propio: {', '.join(sin)}")


main()
