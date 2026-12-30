import { CATALOGO, seVe, type Control, type Formulario } from './modelo'

export const PASO = 8

export const ajustar = (n: number, paso = PASO) => Math.round(n / paso) * paso

type Borde = { desde: 'inicio' | 'final'; n: number }
type Base = Pick<Formulario, 'ancho' | 'alto'> & { controles?: Control[] }

/** Bordes de un control en un eje, medidos desde el lado de la ventana al que siguen. */
function bordes(c: Control, f: Base, eje: 'x' | 'y', nivel = 0): [Borde, Borde] {
  const [medida, antes, despues] = eje === 'x' ? (['ancho', 'izquierda', 'derecha'] as const) : (['alto', 'arriba', 'abajo'] as const)
  const padre = nivel < 50 ? f.controles?.find((o) => o.id === c.dentro?.id) : undefined
  const [ini, fin]: [Borde, Borde] = padre ? bordes(padre, f, eje, nivel + 1) : [{ desde: 'inicio', n: 0 }, { desde: 'final', n: 0 }]
  const p0 = padre?.[eje] ?? 0
  const p1 = p0 + (padre ?? f)[medida]
  const c1 = c[eje] + c[medida]
  const correr = (b: Borde, d: number): Borde => ({ desde: b.desde, n: b.n + (b.desde === 'inicio' ? d : -d) })
  if (c.anclas[despues] && !c.anclas[antes]) {
    const b = correr(fin, c1 - p1)
    return [correr(b, -c[medida]), b]
  }
  const a = correr(ini, c[eje] - p0)
  return [a, c.anclas[despues] ? correr(fin, c1 - p1) : correr(a, c[medida])]
}

/** Posición CSS de un control según sus anclas, dentro de la ventana o de su contenedor. */
export function posicion(c: Control, f: Base): string {
  const css = (eje: 'x' | 'y') => {
    const [ini, fin, medida] = eje === 'x' ? ['left', 'right', 'width'] : ['top', 'bottom', 'height']
    const [a, b] = bordes(c, f, eje)
    if (a.desde === 'inicio' && b.desde === 'final') return `${ini}:${a.n}px;${fin}:${b.n}px`
    const largo = eje === 'x' ? c.ancho : c.alto
    return a.desde === 'inicio' ? `${ini}:${a.n}px;${medida}:${largo}px` : `${fin}:${b.n}px;${medida}:${largo}px`
  }
  return `${css('x')};${css('y')}`
}

/** Contenedor visible que queda bajo un punto, el más interior. */
export function contenedorEn(f: Formulario, x: number, y: number, fuera: Set<string>, pagina: (id: string) => number): Control['dentro'] {
  const c = f.controles.findLast(
    (c) => CATALOGO[c.tipo].contenedor && !fuera.has(c.id) && x >= c.x && y >= c.y && x < c.x + c.ancho && y < c.y + c.alto && seVe(f, c, pagina, () => true),
  )
  return c && { id: c.id, pagina: c.tipo === 'pestanas' ? pagina(c.id) : 0 }
}

export interface Caja {
  x: number
  y: number
  ancho: number
  alto: number
}

/**
 * Lleva los controles de un contenedor (o del formulario, sin `padre`) a su nueva caja,
 * respetando sus anclas como lo hará la aplicación.
 */
export function acomodar(controles: Control[], padre: string | undefined, antes: Caja, ahora: Caja) {
  const eje = (n: number, medida: number, ini: boolean, fin: boolean, d0: number, d1: number): [number, number] => {
    const a = ini || !fin ? n + d0 : n + d1
    return [a, ini && fin ? Math.max(8, medida + d1 - d0) : medida]
  }
  const dx = ahora.x - antes.x
  const dy = ahora.y - antes.y
  for (const c of controles) {
    if (c.dentro?.id !== padre || CATALOGO[c.tipo].bandeja) continue
    const vieja = { x: c.x, y: c.y, ancho: c.ancho, alto: c.alto }
    const { izquierda, derecha, arriba, abajo } = c.anclas
    ;[c.x, c.ancho] = eje(c.x, c.ancho, izquierda, derecha, dx, dx + ahora.ancho - antes.ancho)
    ;[c.y, c.alto] = eje(c.y, c.alto, arriba, abajo, dy, dy + ahora.alto - antes.alto)
    if (CATALOGO[c.tipo].contenedor) acomodar(controles, c.id, vieja, c)
  }
}

/** Mueve o cambia de tamaño un control junto con lo que lleva dentro. */
export function encajar(f: Formulario, c: Control, nueva: Partial<Caja>) {
  const antes = { x: c.x, y: c.y, ancho: c.ancho, alto: c.alto }
  Object.assign(c, nueva)
  if (CATALOGO[c.tipo].contenedor) acomodar(f.controles, c.id, antes, c)
}

/** Cambia la medida del formulario. */
export function redimensionar(f: Formulario, ancho: number, alto: number) {
  const antes = { x: 0, y: 0, ancho: f.ancho, alto: f.alto }
  f.ancho = ancho
  f.alto = alto
  acomodar(f.controles, undefined, antes, { x: 0, y: 0, ancho, alto })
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
