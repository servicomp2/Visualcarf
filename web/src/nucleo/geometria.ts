import type { Control, Formulario } from './modelo'

export const PASO = 8

export const ajustar = (n: number, paso = PASO) => Math.round(n / paso) * paso

/** Posición CSS de un control según sus anclas, como en los formularios de escritorio. */
export function posicion(c: Control, f: Pick<Formulario, 'ancho' | 'alto'>): string {
  const { izquierda, derecha, arriba, abajo } = c.anclas
  const der = f.ancho - c.x - c.ancho
  const aba = f.alto - c.y - c.alto
  const h = derecha ? (izquierda ? `left:${c.x}px;right:${der}px` : `right:${der}px;width:${c.ancho}px`) : `left:${c.x}px;width:${c.ancho}px`
  const v = abajo ? (arriba ? `top:${c.y}px;bottom:${aba}px` : `bottom:${aba}px;height:${c.alto}px`) : `top:${c.y}px;height:${c.alto}px`
  return `${h};${v}`
}

export interface Caja {
  x: number
  y: number
  ancho: number
  alto: number
}

export type Asa = 'no' | 'n' | 'ne' | 'e' | 'se' | 's' | 'so' | 'o'

/** Nueva caja al arrastrar un asa. El lado opuesto queda fijo. */
export function estirar(c: Caja, asa: Asa, dx: number, dy: number, paso = PASO, minimo = 16): Caja {
  let izq = c.x
  let der = c.x + c.ancho
  let arr = c.y
  let aba = c.y + c.alto
  const oeste = asa === 'o' || asa === 'no' || asa === 'so'
  const este = asa === 'e' || asa === 'ne' || asa === 'se'
  const norte = asa === 'n' || asa === 'no' || asa === 'ne'
  const sur = asa === 's' || asa === 'so' || asa === 'se'
  if (oeste) izq = Math.max(0, Math.min(ajustar(izq + dx, paso), der - minimo))
  if (este) der = Math.max(ajustar(der + dx, paso), izq + minimo)
  if (norte) arr = Math.max(0, Math.min(ajustar(arr + dy, paso), aba - minimo))
  if (sur) aba = Math.max(ajustar(aba + dy, paso), arr + minimo)
  return { x: izq, y: arr, ancho: der - izq, alto: aba - arr }
}

/** Desplaza un grupo sin deformarlo ni sacarlo por arriba o por la izquierda. */
export function mover(cajas: Caja[], dx: number, dy: number, paso = PASO): Caja[] {
  if (!cajas.length) return []
  const x = Math.min(...cajas.map((c) => c.x))
  const y = Math.min(...cajas.map((c) => c.y))
  const mx = Math.max(0, ajustar(x + dx, paso)) - x
  const my = Math.max(0, ajustar(y + dy, paso)) - y
  return cajas.map((c) => ({ ...c, x: c.x + mx, y: c.y + my }))
}

export const seTocan = (a: Caja, b: Caja) =>
  a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto
