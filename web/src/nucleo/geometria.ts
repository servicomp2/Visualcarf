import { ANCHO_BARRA, cajaInterior, CATALOGO, divisionDe, seVe, type Control, type Formulario } from './modelo'

export const PASO = 8

export const ajustar = (n: number, paso = PASO) => Math.round(n / paso) * paso

type Borde = { desde: 'inicio' | 'final'; n: number }
type Base = Pick<Formulario, 'ancho' | 'alto'> & {
  controles?: Control[]
  /** Divisores que se han movido con la aplicación en marcha. */
  divisiones?: Record<string, number>
}

/** Bordes de un control en un eje, medidos desde el lado de la ventana al que siguen. */
function bordes(c: Control, f: Base, eje: 'x' | 'y', nivel = 0): [Borde, Borde] {
  const [medida, antes, despues] = eje === 'x' ? (['ancho', 'izquierda', 'derecha'] as const) : (['alto', 'arriba', 'abajo'] as const)
  const padre = nivel < 50 ? f.controles?.find((o) => o.id === c.dentro?.id) : undefined
  let [ini, fin]: [Borde, Borde] = padre ? bordes(padre, f, eje, nivel + 1) : [{ desde: 'inicio', n: 0 }, { desde: 'final', n: 0 }]
  const correr = (b: Borde, d: number): Borde => ({ desde: b.desde, n: b.n + (b.desde === 'inicio' ? d : -d) })
  const caja = padre && cajaInterior(padre, c.dentro!.pagina)
  const p0 = caja?.[eje] ?? 0
  const p1 = p0 + (caja ?? f)[medida]
  const c1 = c[eje] + c[medida]
  if (padre?.tipo === 'divisor' && (eje === 'x') === !!padre.vertical) {
    const d = f.divisiones?.[padre.id] ?? divisionDe(padre)
    if (c.dentro!.pagina) ini = correr(ini, d + ANCHO_BARRA)
    else fin = correr(ini, d)
  }
  if (c.anclas[despues] && !c.anclas[antes]) {
    const b = correr(fin, c1 - p1)
    return [correr(b, -c[medida]), b]
  }
  const a = correr(ini, c[eje] - p0)
  return [a, c.anclas[despues] ? correr(fin, c1 - p1) : correr(a, c[medida])]
}

/** Distancia desde el principio de la ventana o desde su final. */
const enCss = (b: Borde) => (b.desde === 'inicio' ? `${b.n}px` : `calc(100% - ${b.n}px)`)

/** Posición CSS de un control según sus anclas, dentro de la ventana o de su contenedor. */
export function posicion(c: Control, f: Base): string {
  const css = (eje: 'x' | 'y') => {
    const [ini, fin, medida] = eje === 'x' ? ['left', 'right', 'width'] : ['top', 'bottom', 'height']
    const [a, b] = bordes(c, f, eje)
    if (a.desde === 'inicio' && b.desde === 'final') return `${ini}:${a.n}px;${fin}:${b.n}px`
    // Entre dos bordes del mismo lado, la medida puede no ser la del diseño: depende del divisor.
    if (c.dentro && a.desde === b.desde) return `${ini}:${enCss(a)};${medida}:${Math.max(0, a.desde === 'inicio' ? b.n - a.n : a.n - b.n)}px`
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
  if (!c) return undefined
  const segunda = c.tipo === 'divisor' && (c.vertical ? x - c.x : y - c.y) > divisionDe(c)
  return { id: c.id, pagina: c.tipo === 'pestanas' ? pagina(c.id) : segunda ? 1 : 0 }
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
export function acomodar(controles: Control[], padre: string | undefined, antes: Caja, ahora: Caja, pagina?: number) {
  const eje = (n: number, medida: number, ini: boolean, fin: boolean, d0: number, d1: number): [number, number] => {
    const a = ini || !fin ? n + d0 : n + d1
    return [a, ini && fin ? Math.max(8, medida + d1 - d0) : medida]
  }
  const dx = ahora.x - antes.x
  const dy = ahora.y - antes.y
  for (const c of controles) {
    if (c.dentro?.id !== padre || (pagina !== undefined && c.dentro?.pagina !== pagina) || CATALOGO[c.tipo].bandeja) continue
    const vieja = { ...c }
    const { izquierda, derecha, arriba, abajo } = c.anclas
    ;[c.x, c.ancho] = eje(c.x, c.ancho, izquierda, derecha, dx, dx + ahora.ancho - antes.ancho)
    ;[c.y, c.alto] = eje(c.y, c.alto, arriba, abajo, dy, dy + ahora.alto - antes.alto)
    if (CATALOGO[c.tipo].contenedor) acomodarDentro(controles, vieja, c)
  }
}

/** Lo de dentro de un contenedor que ha cambiado de sitio o de medida. */
function acomodarDentro(controles: Control[], antes: Control, ahora: Control) {
  if (ahora.tipo !== 'divisor') return acomodar(controles, ahora.id, antes, ahora)
  for (const n of [0, 1]) acomodar(controles, ahora.id, cajaInterior(antes, n), cajaInterior(ahora, n), n)
}

/** Mueve o cambia de tamaño un control junto con lo que lleva dentro. */
export function encajar(f: Formulario, c: Control, nueva: Partial<Caja> & { division?: number }) {
  const antes = { ...c }
  Object.assign(c, nueva)
  if (CATALOGO[c.tipo].contenedor) acomodarDentro(f.controles, antes, c)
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

// ---- Guías de alineación ----

/** Línea que une dos bordes alineados, o la medida de un hueco igual a otro. */
export interface Guia {
  eje: 'x' | 'y'
  /** Sitio de la línea en su eje. */
  en: number
  desde: number
  hasta: number
  /** Separación en píxeles, si la guía es de distancia. */
  hueco?: number
}

const cerca = (l: { d: number; g: Guia }[], tope: number) => {
  let mejor: { d: number; g: Guia } | undefined
  for (const o of l) if (Math.abs(o.d) <= tope && (!mejor || Math.abs(o.d) < Math.abs(mejor.d))) mejor = o
  return mejor?.d
}

/** Separación recomendada entre controles vecinos. */
export const SEPARACION = 8

/**
 * Cuánto hay que correr una caja para que encaje con las demás, y las guías que lo explican.
 * `lados` limita los bordes que se mueven, al cambiar de tamaño.
 */
export function guias(caja: Caja, otras: Caja[], marco: Caja, tope = 5, lados?: { x: ('ini' | 'med' | 'fin')[]; y: ('ini' | 'med' | 'fin')[] }): { dx: number; dy: number; lineas: Guia[] } {
  const ejes = { x: ['x', 'ancho', 'y', 'alto'], y: ['y', 'alto', 'x', 'ancho'] } as const
  const buscar = (eje: 'x' | 'y') => {
    const [p, m, q, n] = ejes[eje]
    const usa = lados?.[eje] ?? ['ini', 'med', 'fin']
    const puntos = (c: Caja) => ({ ini: c[p], med: c[p] + c[m] / 2, fin: c[p] + c[m] })
    const mios = puntos(caja)
    const r: { d: number; g: Guia }[] = []
    for (const o of otras) {
      const suyos = puntos(o)
      const linea = (en: number): Guia => ({ eje, en, desde: Math.min(caja[q], o[q]), hasta: Math.max(caja[q] + caja[n], o[q] + o[n]) })
      for (const a of usa)
        for (const b of a === 'med' ? (['med'] as const) : (['ini', 'fin'] as const)) r.push({ d: suyos[b] - mios[a], g: linea(suyos[b]) })
      // Vecinos en la misma fila o columna: la separación habitual.
      if (caja[q] < o[q] + o[n] && o[q] < caja[q] + caja[n]) {
        const medio = (Math.max(caja[q], o[q]) + Math.min(caja[q] + caja[n], o[q] + o[n])) / 2
        const junto = (en: number, a: number, b: number): Guia => ({ eje, en, desde: a, hasta: b, hueco: SEPARACION })
        if (usa.includes('ini')) r.push({ d: suyos.fin + SEPARACION - mios.ini, g: junto(medio, suyos.fin, suyos.fin + SEPARACION) })
        if (usa.includes('fin')) r.push({ d: suyos.ini - SEPARACION - mios.fin, g: junto(medio, suyos.ini - SEPARACION, suyos.ini) })
      }
    }
    // Centro del formulario o del contenedor.
    if (usa.includes('med')) r.push({ d: marco[p] + marco[m] / 2 - mios.med, g: { eje, en: marco[p] + marco[m] / 2, desde: marco[q], hasta: marco[q] + marco[n] } })
    const d = cerca(r, tope)
    if (d === undefined) return { d: 0, l: [] }
    // Todas las que se cumplen a la vez, sin repetir.
    const l: Guia[] = []
    for (const o of r) {
      if (Math.abs(o.d - d) > 0.01) continue
      const ya = l.find((g) => g.en === o.g.en && g.hueco === o.g.hueco && (g.hueco === undefined || g.desde === o.g.desde))
      if (ya) Object.assign(ya, { desde: Math.min(ya.desde, o.g.desde), hasta: Math.max(ya.hasta, o.g.hasta) })
      else l.push({ ...o.g })
    }
    return { d, l }
  }
  const [h, v] = [buscar('x'), buscar('y')]
  return { dx: h.d, dy: v.d, lineas: [...h.l, ...v.l] }
}
