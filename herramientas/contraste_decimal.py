#!/usr/bin/env python3
"""Compara el cálculo de VisualCarf con el módulo `decimal` de Python, que no comparte nada con él.

Uso: herramientas/contraste_decimal.py [operaciones]
"""
import json, random, subprocess, sys
from decimal import (Decimal as D, ROUND_CEILING, ROUND_DOWN, ROUND_FLOOR, ROUND_HALF_EVEN, ROUND_HALF_UP, ROUND_UP, getcontext)
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
MODOS = {"normal": ROUND_HALF_UP, "par": ROUND_HALF_EVEN, "cortar": ROUND_DOWN, "alejar": ROUND_UP, "arriba": ROUND_CEILING, "abajo": ROUND_FLOOR}
JS = """
const d = await import(%s)
let s = ''
for await (const t of process.stdin) s += t
const n = (x) => d.leerNumero(x)
const hacer = { '+': d.sumar, '-': d.restar, '*': d.multiplicar, '/': d.dividir, '%%': d.resto, '^': d.potencia, 'raiz': d.raiz }
console.log(JSON.stringify(JSON.parse(s).map(([op, a, b, c]) => d.plena(op === 'redondear' ? d.redondear(n(a), b, c) : hacer[op](n(a), b === null ? undefined : n(b))))))
"""


def azar(r, cifras=16):
    return D(r.randint(-10 ** r.randint(1, cifras), 10 ** r.randint(1, cifras))).scaleb(-r.randint(0, 8))


def main(cuantas):
    r = random.Random(2027)
    getcontext().prec = 120
    casos = []
    for i in range(cuantas):
        a, b = azar(r), azar(r)
        op = r.choice(["+", "-", "*", "/", "%", "redondear", "redondear"])
        if op == "redondear":
            # La mitad, en el punto justo donde los modos no coinciden.
            d = r.randint(0, 6)
            a = a.quantize(D(1).scaleb(-d), ROUND_DOWN) + (D(5).scaleb(-d - 1) * r.choice([1, -1]) if r.random() < .5 else azar(r, 3).scaleb(-d))
            casos.append((op, a, d, r.choice(list(MODOS))))
        elif b or op not in "/%":
            casos.append((op, a, b, None))
    casos += [("raiz", abs(azar(r)), None, None) for _ in range(cuantas // 100)]
    casos += [("^", D(r.randint(1, 10 ** 5)).scaleb(-3), D(r.randint(-5000, 5000)).scaleb(-3), None) for _ in range(cuantas // 200)]
    datos = json.dumps([[o, format(a, "f"), b if o == "redondear" else None if b is None else format(b, "f"), c] for o, a, b, c in casos])
    sale = subprocess.run(["node", "--experimental-transform-types", "--input-type=module", "-e", JS % json.dumps((WEB / "src/nucleo/decimal.ts").as_uri())], input=datos, capture_output=True, text=True)
    if sale.returncode:
        sys.exit(sale.stderr)
    cuenta = {}
    for (o, a, b, c), s in zip(casos, json.loads(sale.stdout), strict=True):
        real = {"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b, "/": lambda: a / b, "%": lambda: a % b, "^": lambda: a ** b, "raiz": lambda: a.sqrt(),
                "redondear": lambda: a.quantize(D(1).scaleb(-b), MODOS[c])}[o]()
        # Exacto, salvo lo que no termina: ahí se exigen 38 cifras.
        margen = abs(real) * D("1e-38") + D("1e-59") if o in ("/", "^", "raiz") else 0
        if abs(D(s) - real) > margen:
            sys.exit(f"{o} {a} {b} {c}: da {s} y es {real}")
        cuenta[o] = cuenta.get(o, 0) + 1
    print("Coinciden:", ", ".join(f"{n} de {o}" for o, n in cuenta.items()))


main(int(sys.argv[1]) if len(sys.argv) > 1 else 50000)
