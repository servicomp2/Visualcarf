// Medidas y colocación de las tablas en el diagrama.
import type { Tabla } from '../nucleo/modelo'

export const CAJA = { ancho: 200, titulo: 30, campo: 22, maximo: 14 }
export interface Punto { x: number; y: number }

export const camposVistos = (t: Tabla) => t.columnas.slice(0, CAJA.maximo)
export const altoCaja = (t: Tabla) => CAJA.titulo + (camposVistos(t).length + (t.columnas.length > CAJA.maximo ? 1 : 0)) * CAJA.campo + 4

/** Cada tabla, a la derecha de aquellas de las que depende. Las que ya tienen sitio no se mueven. */
export function colocarTablas(tablas: Tabla[], sitios: Record<string, Punto> = {}): Record<string, Punto> {
  const nivel = new Map<string, number>()
  const de = (t: Tabla, camino: string[]): number => {
    const ya = nivel.get(t.nombre)
    if (ya !== undefined) return ya
    const padres = t.columnas.map((c) => tablas.find((o) => o.nombre === c.referencia)).filter((o): o is Tabla => !!o && o !== t && !camino.includes(o.nombre))
    const n = padres.length ? Math.max(...padres.map((o) => de(o, [...camino, t.nombre]))) + 1 : 0
    nivel.set(t.nombre, n)
    return n
  }
  const r: Record<string, Punto> = {}
  for (const t of tablas) if (sitios[t.nombre]) r[t.nombre] = sitios[t.nombre]
  const choca = (x: number, y: number, alto: number) =>
    tablas.find((o) => r[o.nombre] && x < r[o.nombre].x + CAJA.ancho + 20 && r[o.nombre].x < x + CAJA.ancho + 20 && y < r[o.nombre].y + altoCaja(o) + 20 && r[o.nombre].y < y + alto + 20)
  for (const t of tablas) {
    if (r[t.nombre]) continue
    const x = 32 + de(t, []) * (CAJA.ancho + 100)
    let y = 32
    for (let o = choca(x, y, altoCaja(t)); o; o = choca(x, y, altoCaja(t))) y = r[o.nombre].y + altoCaja(o) + 28
    r[t.nombre] = { x, y }
  }
  return r
}

export interface Linea { tabla: string; campo: string; con: string; d: string; fin: Punto; derecha: boolean }
/** Líneas desde el campo que guarda la relación hasta la clave de la otra tabla. */
export function lineas(tablas: Tabla[], sitios: Record<string, Punto>): Linea[] {
  const altura = (t: Tabla, campo: string) => {
    const i = camposVistos(t).findIndex((c) => c.nombre === campo)
    return CAJA.titulo + (i < 0 ? camposVistos(t).length : i) * CAJA.campo + CAJA.campo / 2
  }
  return tablas.flatMap((t) => t.columnas.flatMap((c) => {
    const o = c.referencia ? tablas.find((q) => q.nombre === c.referencia) : undefined
    const [a, b] = [sitios[t.nombre], o && sitios[o.nombre]]
    if (!o || !a || !b) return []
    const clave = o.columnas.find((k) => k.clave)?.nombre ?? ''
    const [ya, yb] = [a.y + altura(t, c.nombre), b.y + altura(o, clave)]
    // Sale por el lado más cercano a la otra; si están una sobre otra, las dos por la derecha.
    const aDerecha = b.x > a.x + CAJA.ancho / 2 || Math.abs(a.x - b.x) <= CAJA.ancho / 2
    const bDerecha = a.x > b.x + CAJA.ancho / 2 || Math.abs(a.x - b.x) <= CAJA.ancho / 2
    const [xa, xb] = [a.x + (aDerecha ? CAJA.ancho : 0), b.x + (bDerecha ? CAJA.ancho : 0)]
    const curva = Math.max(36, Math.abs(xa - xb) / 2)
    return [{ tabla: t.nombre, campo: c.nombre, con: o.nombre, d: `M${xa} ${ya}C${xa + (aDerecha ? curva : -curva)} ${ya} ${xb + (bDerecha ? curva : -curva)} ${yb} ${xb} ${yb}`, fin: { x: xb, y: yb }, derecha: bDerecha }]
  }))
}
