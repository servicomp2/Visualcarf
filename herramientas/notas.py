#!/usr/bin/env python3
"""Lo que cambia en una versión, según CAMBIOS.md: es el texto del aviso. Uso: notas.py X.Y.Z

Las versiones pares no se publican: sus cambios salen en el aviso de la impar siguiente.
"""
import re
import sys
from pathlib import Path

texto = (Path(__file__).resolve().parent.parent / "CAMBIOS.md").read_text()
secciones = re.findall(r"^## (\d+\.\d+\.\d+) .*?\n(.*?)(?=^## |\Z)", texto, re.M | re.S)
versiones = [v for v, _ in secciones]
if len(sys.argv) != 2 or sys.argv[1] not in versiones:
    sys.exit(f"CAMBIOS.md no tiene la versión {sys.argv[1:]}.")
i = versiones.index(sys.argv[1])
partes = [secciones[i][1].strip()]
for version, cambios in secciones[i + 1:]:
    if int(version.split(".")[2]) % 2:
        break
    partes.append(cambios.strip())
if not partes[0]:
    sys.exit("La versión no dice qué cambia.")
print("\n".join(partes))
