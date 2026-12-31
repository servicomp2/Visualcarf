// Ramas de un árbol, a partir de registros que se señalan entre sí o de líneas con sangría.
import type { Fila, Valor } from './modelo'

export interface Rama {
  valor: Valor
  texto: string
  fila?: Fila
  hijos: Rama[]
}

export function deLineas(lineas: string[]): Rama[] {
  const raiz: Rama[] = []
  const camino: { sangria: number; hijos: Rama[] }[] = [{ sangria: -1, hijos: raiz }]
  for (const l of lineas) {
    const texto = l.trim()
    if (!texto) continue
    const sangria = l.length - l.trimStart().length
    while (camino.length > 1 && camino.at(-1)!.sangria >= sangria) camino.pop()
    const r: Rama = { valor: texto, texto, hijos: [] }
    camino.at(-1)!.hijos.push(r)
    camino.push({ sangria, hijos: r.hijos })
  }
  return raiz
}

/** Un registro cuyo padre no está, o que se señala en círculo, queda en el primer nivel: nada se pierde. */
export function deFilas(filas: Fila[], clave: string, padre: string | undefined, texto: (f: Fila) => string): Rama[] {
  const ramas = new Map(filas.map((f) => [String(f[clave]), { valor: f[clave], texto: texto(f), fila: f, hijos: [] } as Rama]))
  const raiz: Rama[] = []
  const de = (k: string) => {
    const p = padre ? ramas.get(k)?.fila?.[padre] : null
    return p === null || p === undefined ? undefined : String(p)
  }
  for (const [k, r] of ramas) {
    const vistos = new Set([k])
    let p = de(k)
    let circulo = false
    for (let s = p; s !== undefined && ramas.has(s); s = de(s)) {
      if (vistos.has(s)) {
        circulo = true
        break
      }
      vistos.add(s)
    }
    if (circulo) p = undefined
    ;(p !== undefined && ramas.has(p) ? ramas.get(p)!.hijos : raiz).push(r)
  }
  return raiz
}
