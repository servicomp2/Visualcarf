// Los datos con los que trabaja el código y las funciones que los calculan. Nada de esto toca la pantalla ni la base.
import { absoluto, cadena, COMA, comparar as ordenar, Decimal, dividir, encajar, escribir, MODOS, modoDe, multiplicar, piso, potencia, raiz, redondear, restar, resto, signo, sumar, truncar, type Num } from '../decimal'
import { aDecimal, esSi, Fallo, fechaDeHoy, leerFechaIso, probar } from '../valores'

/** Fecha, con hora o sin ella: «2026-01-31» o «2026-01-31 18:30:00». */
export class Fecha {
  constructor(readonly iso: string) {}
}
/** Lista con posiciones, como `Dim nombres(10)`. */
export class Lista {
  constructor(public datos: Dato[], readonly tipo = '') {}
}
/** Grupo al que se añaden y quitan cosas, con o sin clave. */
export class Coleccion {
  datos: { clave: string | null; valor: Dato }[] = []
  private lugar(i: Dato): number {
    const k = typeof i === 'string' && !/^\d+$/.test(i) ? this.datos.findIndex((d) => d.clave?.toLowerCase() === i.toLowerCase()) : numero(i) - 1
    if (!this.datos[k]) throw new Fallo(typeof i === 'string' ? `No hay nada con la clave «${i}».` : `No hay un elemento ${texto(i)}: hay ${this.datos.length}.`)
    return k
  }
  leer(i: Dato) { return this.datos[this.lugar(i)].valor }
  quitar(i: Dato) { this.datos.splice(this.lugar(i), 1) }
  agregar(valor: Dato, clave: Dato = null) {
    const c = clave === null ? null : texto(clave)
    if (c !== null && this.datos.some((d) => d.clave?.toLowerCase() === c.toLowerCase())) throw new Fallo(`Ya hay algo con la clave «${c}».`)
    this.datos.push({ clave: c, valor })
  }
}
/** Objetos del formulario, de la base o de una clase: los conoce quien ejecuta. */
export type Dato = string | number | boolean | null | Fecha | Lista | Coleccion | object

/** Cómo se guarda una variable `Static` entre las de su unidad. Con un punto no se puede confundir con otra. */
export const fijaDe = (r: { nombre: string; clase: string }, n: string) => `${r.clase === 'let' ? '=' : ''}${r.nombre}.${n}`

const MESES = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 15))
const SEMANA = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i))

export const simple = (v: Dato): string | number | boolean | null => {
  if (v instanceof Fecha) return v.iso
  if (v instanceof Decimal) return cadena(v)
  if (v instanceof Lista || v instanceof Coleccion) throw new Fallo('Aquí hace falta un solo dato y hay una lista.')
  if (v !== null && typeof v === 'object') throw new Fallo('Aquí hace falta un dato y hay un objeto.')
  return v
}
const dos = (n: number) => String(n).padStart(2, '0')
export function texto(v: Dato): string {
  if (v instanceof Fecha) {
    const [d, h] = v.iso.split(' ')
    const [a, m, dia] = d.split('-')
    return `${dia}/${m}/${a}${h ? ` ${h.replace(/:00$/, '')}` : ''}`
  }
  if (esNumero(v)) return cadena(v).replace('.', COMA)
  const s = simple(v)
  if (s === null) return ''
  if (typeof s === 'boolean') return s ? 'Sí' : 'No'
  return String(s)
}
export const esNumero = (v: unknown): v is Num => typeof v === 'number' || v instanceof Decimal
/** El número, con todas sus cifras. */
export function decimal(v: Dato): Num {
  if (esNumero(v)) return v
  if (v instanceof Fecha) throw new Fallo(`«${texto(v)}» es una fecha y hace falta un número.`)
  return aDecimal(simple(v))
}
/** Para contar, medir o buscar una posición. Los importes se calculan con `decimal`. */
export const numero = (v: Dato): number => Number(decimal(v))
export const logico = (v: Dato): boolean => (esNumero(v) ? signo(v) !== 0 : esSi(simple(v)))

/** Con los días como números no hay saltos por el cambio de hora. */
const aDia = (f: Fecha) => {
  const [a, m, d, h, n, s] = f.iso.split(/[- :]/).map(Number)
  return new Date(Date.UTC(a, m - 1, d, h || 0, n || 0, s || 0))
}
const deDia = (d: Date, hora: boolean) =>
  new Fecha(`${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}${hora ? ` ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())}` : ''}`)
const conHora = (f: Fecha) => f.iso.length > 10

/** Entiende 31/12/2026 y 2026-12-31, con hora o sin ella. */
export function leerFecha(s: string): Fecha | null {
  const iso = leerFechaIso(s)
  return iso ? new Fecha(iso) : null
}
/** Una fecha o un texto que se lee como fecha: «"31/12/2026"». */
const deFecha = (v: Dato): Fecha | null => (v instanceof Fecha ? v : typeof v === 'string' ? leerFecha(v) : null)
export function fecha(v: Dato): Fecha {
  const f = deFecha(v)
  if (!f) throw new Fallo(texto(v) ? `«${texto(v)}» no es una fecha.` : 'Falta la fecha.')
  return f
}

const entero = (v: Dato) => Number(redondear(decimal(v)))

export function operar(op: string, a: Dato, b: Dato): Dato {
  switch (op) {
    case '&': return texto(a) + texto(b)
    case '+': {
      // Dos textos se unen; si alguno es un número, se suman.
      if (typeof a === 'string' && typeof b === 'string') return a + b
      const [x, y] = [deFecha(a), deFecha(b)]
      if (x && y) throw new Fallo('Dos fechas no se pueden sumar. A una fecha se le suman días.')
      if (x) return sumarFecha('d', numero(b), x)
      if (y) return sumarFecha('d', numero(a), y)
      return sumar(decimal(a), decimal(b))
    }
    case '-': {
      const [x, y] = [deFecha(a), deFecha(b)]
      if (x && y) return diferencia('d', y, x)
      if (x) return sumarFecha('d', -numero(b), x)
      return restar(decimal(a), decimal(b))
    }
    case '*': return multiplicar(decimal(a), decimal(b))
    case '^': return potencia(decimal(a), decimal(b))
    case '/': return dividir(decimal(a), decimal(b))
    case '\\': return truncar(dividir(decimal(a), decimal(b)))
    case 'mod': return resto(decimal(a), decimal(b))
    case 'xor': return logico(a) !== logico(b)
    case 'is': return a === b
    case 'like': return comoPatron(texto(b)).test(texto(a))
  }
  return comparar(op, a, b)
}
const COMPARA = { '=': 'igual', '<>': 'distinto', '<': 'menor', '>': 'mayor', '<=': 'menor_igual', '>=': 'mayor_igual' } as const
/** Igual que en los bloques: «a» y «A» son el mismo texto. */
function comparar(op: string, a: Dato, b: Dato): boolean {
  // Un dato vacío cuenta como 0 junto a un número, igual que al sumar. Para distinguirlo está IsNull.
  if (a === null && esNumero(b)) a = 0
  else if (b === null && esNumero(a)) b = 0
  if (esNumero(a) && esNumero(b)) {
    const r = ordenar(a, b)
    return op === '=' ? !r : op === '<>' ? !!r : op === '<' ? r < 0 : op === '>' ? r > 0 : op === '<=' ? r <= 0 : r >= 0
  }
  const objeto = (v: Dato) => v !== null && typeof v === 'object' && !(v instanceof Fecha) && !(v instanceof Decimal)
  if (objeto(a) || objeto(b)) {
    if (op !== '=' && op !== '<>') throw new Fallo('Los objetos no se pueden ordenar.')
    return (a === b) === (op === '=')
  }
  // Con una fecha, lo otro también tiene que serlo para saber cuál va antes.
  if (op !== '=' && op !== '<>' && (a instanceof Fecha || b instanceof Fecha) && texto(a).trim() && texto(b).trim()) [a, b] = [fecha(a), fecha(b)]
  const llano = (v: Dato) => (v instanceof Decimal ? v : simple(v))
  const [x, y] = [llano(a), llano(b)]
  // «5 > dato»: la comparación mira primero qué es el de la izquierda.
  if (typeof y === 'boolean' && typeof x !== 'boolean') return probar(COMPARA[op as '='], y, x)
  return probar(COMPARA[op as '='], x, y)
}
/** `*` es cualquier texto, `?` una letra y `#` una cifra. */
function comoPatron(p: string): RegExp {
  const r = p.replace(/\[!?[^\]]*\]|[\s\S]/g, (c) => (c === '*' ? '[\\s\\S]*' : c === '?' ? '[\\s\\S]' : c === '#' ? '\\d' : c.length > 1 ? c.replace('[!', '[^').replaceAll('\\', '\\\\') : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  return new RegExp(`^${r}$`, 'iu')
}

// ---- Tipos ----

const TIPOS: Record<string, { inicial: () => Dato; pasar: (v: Dato) => Dato }> = {
  string: { inicial: () => '', pasar: texto },
  integer: { inicial: () => 0, pasar: (v) => redondear(decimal(v)) },
  double: { inicial: () => 0, pasar: decimal },
  currency: { inicial: () => 0, pasar: (v) => redondear(decimal(v), 4) },
  boolean: { inicial: () => false, pasar: logico },
  date: { inicial: () => null, pasar: (v) => (v === null || v === '' ? null : fecha(v)) },
  variant: { inicial: () => null, pasar: (v) => v },
}
const IGUALES: Record<string, string> = { '': 'variant', long: 'integer', byte: 'integer', longlong: 'integer', single: 'double', decimal: 'double', object: 'variant', recordset: 'variant' }
/** El tipo con su nombre corriente, o `null` si no es de los que vienen de serie. */
export const tipoBasico = (t: string): string | null => {
  const k = t.toLowerCase()
  const r = IGUALES[k] ?? k
  return TIPOS[r] || CON_MEDIDA.test(r) ? r : null
}
/** `Decimal(12, 2)`: doce cifras, dos de ellas decimales. */
const CON_MEDIDA = /^decimal\((\d+),(\d+)\)$/
export const inicial = (t: string): Dato => (CON_MEDIDA.test(t) ? 0 : (TIPOS[t]?.inicial() ?? null))
export function pasar(t: string, v: Dato): Dato {
  if (TIPOS[t]) return TIPOS[t].pasar(v)
  const m = CON_MEDIDA.exec(t)
  return m ? encajar(decimal(v), +m[1], +m[2]) : v
}

// ---- Fechas y formatos ----

function sumarFecha(que: string, n: number, f: Fecha): Fecha {
  const d = aDia(f)
  const k = que.toLowerCase()
  if (['h', 'n', 's'].includes(k)) {
    d.setTime(d.getTime() + Math.round(n) * (k === 'h' ? 36e5 : k === 'n' ? 6e4 : 1e3))
    return deDia(d, true)
  }
  if (['d', 'y', 'w', 'ww'].includes(k)) d.setUTCDate(d.getUTCDate() + Math.round(n) * (k === 'ww' ? 7 : 1))
  else if (['m', 'q', 'yyyy'].includes(k)) {
    const dia = d.getUTCDate()
    d.setUTCDate(1)
    d.setUTCMonth(d.getUTCMonth() + Math.round(n) * (k === 'm' ? 1 : k === 'q' ? 3 : 12))
    // El 31 de enero más un mes es el último día de febrero.
    d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
  } else throw new Fallo(`«${que}» no es una medida de tiempo. Usa "d" (días), "m" (meses), "yyyy" (años), "h" (horas), "n" (minutos) o "s" (segundos).`)
  return deDia(d, conHora(f))
}
function diferencia(que: string, a: Fecha, b: Fecha): number {
  const [x, y] = [aDia(a), aDia(b)]
  const meses = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth()
  const dias = Math.round((Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate()) - Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate())) / 864e5)
  switch (que.toLowerCase()) {
    case 'd': case 'y': return dias
    case 'w': case 'ww': return Math.trunc(dias / 7)
    case 'm': return meses
    case 'q': return Math.floor(y.getUTCMonth() / 3) - Math.floor(x.getUTCMonth() / 3) + (y.getUTCFullYear() - x.getUTCFullYear()) * 4
    case 'yyyy': return y.getUTCFullYear() - x.getUTCFullYear()
    case 'h': return Math.trunc((y.getTime() - x.getTime()) / 36e5)
    case 'n': return Math.trunc((y.getTime() - x.getTime()) / 6e4)
    case 's': return Math.trunc((y.getTime() - x.getTime()) / 1e3)
  }
  throw new Fallo(`«${que}» no es una medida de tiempo. Usa "d", "m", "yyyy", "h", "n" o "s".`)
}

function formatoFecha(f: Fecha, p: string): string {
  const corto: Record<string, string> = { 'short date': 'dd/mm/yyyy', 'long date': 'd" de "mmmm" de "yyyy', 'short time': 'hh:nn', 'long time': 'hh:nn:ss', 'general date': conHora(f) ? 'dd/mm/yyyy hh:nn' : 'dd/mm/yyyy' }
  const d = aDia(f)
  const [dia, mes, a, h] = [d.getUTCDate(), d.getUTCMonth(), d.getUTCFullYear(), d.getUTCHours()]
  const patron = corto[p.toLowerCase()] ?? p
  const doce = /am\/pm/i.test(patron)
  let tras = false
  return patron.replace(/"([^"]*)"|am\/pm|d{1,4}|m{1,4}|y{2,4}|h{1,2}|n{1,2}|s{1,2}/gi, (c, literal: string | undefined) => {
    if (literal !== undefined) return literal
    const k = c.toLowerCase()
    const hora = doce ? h % 12 || 12 : h
    // «mm» detrás de la hora son minutos.
    const minutos = k[0] === 'n' || (k[0] === 'm' && k.length < 3 && tras)
    tras = k[0] === 'h'
    if (k === 'am/pm') return h < 12 ? 'AM' : 'PM'
    if (minutos) return k.length > 1 ? dos(d.getUTCMinutes()) : String(d.getUTCMinutes())
    switch (k[0]) {
      case 'd': return k.length > 2 ? SEMANA[d.getUTCDay()].toLocaleDateString('es', { weekday: k.length > 3 ? 'long' : 'short' }) : k.length > 1 ? dos(dia) : String(dia)
      case 'm': return k.length > 2 ? MESES[mes].toLocaleDateString('es', { month: k.length > 3 ? 'long' : 'short' }) : k.length > 1 ? dos(mes + 1) : String(mes + 1)
      case 'y': return k.length > 2 ? String(a) : dos(a % 100)
      case 'h': return k.length > 1 ? dos(hora) : String(hora)
      default: return k.length > 1 ? dos(d.getUTCSeconds()) : String(d.getUTCSeconds())
    }
  })
}
function formatoNumero(x: Num, p: string): string {
  const nombres: Record<string, string> = { standard: '#,##0.00', currency: '#,##0.00', fixed: '0.00', percent: '0.00%', 'general number': '' }
  const patrones = (nombres[p.toLowerCase()] ?? p).split(';')
  const patron = (signo(x) < 0 && patrones[1] ? patrones[1] : !signo(x) && patrones[2]) || patrones[0]
  if (!patron) return texto(x)
  const m = /[#0][#0,]*(?:\.[#0]*)?|\.[#0]+/.exec(patron)
  if (!m) return patron.replaceAll('"', '')
  const [ent, dec = ''] = m[0].split('.')
  const n = multiplicar(absoluto(x), patron.includes('%') ? 100 : 1)
  const s = escribir(n, (dec.match(/0/g) ?? []).length, dec.length, ent.includes(','), Math.max(1, (ent.match(/0/g) ?? []).length))
  const menos = signo(x) < 0 && !patrones[1] && /[1-9]/.test(s) ? '-' : ''
  return menos + patron.slice(0, m.index).replaceAll('"', '') + s + patron.slice(m.index + m[0].length).replaceAll('"', '')
}

// ---- Funciones ----

export interface Funcion {
  uso: string
  ayuda: string
  min: number
  max: number
  hacer: (v: Dato[]) => Dato
}
const f = (uso: string, ayuda: string, min: number, max: number, hacer: Funcion['hacer']): Funcion => ({ uso, ayuda, min, max, hacer })
const letras = (v: Dato) => [...texto(v)]
const cuantos = (v: Dato) => {
  const n = entero(v)
  if (n < 0) throw new Fallo('La cantidad de letras no puede ser negativa.')
  return n
}
const ahora = () => {
  const d = new Date()
  return new Fecha(`${fechaDeHoy(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`)
}
const parte = (que: 'getUTCFullYear' | 'getUTCDate' | 'getUTCHours' | 'getUTCMinutes' | 'getUTCSeconds') => ([v]: Dato[]) => aDia(fecha(v))[que]()
const lista = (v: Dato): Lista => {
  if (!(v instanceof Lista)) throw new Fallo('Esto tiene que ser una lista.')
  return v
}
const buscar = (donde: string, que: string, desde: number) => donde.toLocaleLowerCase().indexOf(que.toLocaleLowerCase(), desde)

/** Los datos uno a uno, también los de dentro de una lista, sin los vacíos. */
const conDato = (v: Dato[]): Dato[] => v.flatMap((x) => (x instanceof Lista ? x.datos : [x])).filter((x) => x !== null && x !== '')
const sumarTodos = (v: Dato[]) => v.reduce<Num>((s, x) => sumar(s, decimal(x)), 0)
const extremo = (v: Dato[], lado: 1 | -1): Dato => {
  const todos = conDato(v)
  if (todos.length && todos.every(deFecha)) return todos.map(fecha).reduce((a, b) => (a.iso < b.iso === lado < 0 ? a : b))
  const l = todos.map(decimal)
  return l.length ? l.reduce((a, b) => (ordenar(a, b) * lado >= 0 ? a : b)) : null
}

/** Por su nombre en minúsculas. */
export const FUNCIONES: Record<string, Funcion> = {
  len: f('Len(texto)', 'Cuántas letras tiene.', 1, 1, ([a]) => letras(a).length),
  left: f('Left(texto, cuántas)', 'Las primeras letras.', 2, 2, ([a, b]) => letras(a).slice(0, cuantos(b)).join('')),
  right: f('Right(texto, cuántas)', 'Las últimas letras.', 2, 2, ([a, b]) => (cuantos(b) ? letras(a).slice(-cuantos(b)).join('') : '')),
  mid: f('Mid(texto, desde, cuántas)', 'Una parte del texto. La primera letra es la 1.', 2, 3, ([a, b, c]) => {
    const i = entero(b)
    if (i < 1) throw new Fallo('La primera letra de un texto es la 1.')
    return letras(a).slice(i - 1, c === undefined ? undefined : i - 1 + cuantos(c)).join('')
  }),
  trim: f('Trim(texto)', 'Quita los espacios de los lados.', 1, 1, ([a]) => texto(a).trim()),
  ltrim: f('LTrim(texto)', 'Quita los espacios de la izquierda.', 1, 1, ([a]) => texto(a).trimStart()),
  rtrim: f('RTrim(texto)', 'Quita los espacios de la derecha.', 1, 1, ([a]) => texto(a).trimEnd()),
  ucase: f('UCase(texto)', 'En mayúsculas.', 1, 1, ([a]) => texto(a).toLocaleUpperCase()),
  lcase: f('LCase(texto)', 'En minúsculas.', 1, 1, ([a]) => texto(a).toLocaleLowerCase()),
  instr: f('InStr(texto, buscado)', 'En qué letra empieza lo buscado, o 0 si no está.', 2, 3, (v) => {
    const [desde, a, b] = v.length === 3 ? [entero(v[0]), texto(v[1]), texto(v[2])] : [1, texto(v[0]), texto(v[1])]
    return buscar(a, b, Math.max(0, desde - 1)) + 1
  }),
  instrrev: f('InStrRev(texto, buscado)', 'Como InStr, pero busca desde el final.', 2, 2, ([a, b]) => texto(a).toLocaleLowerCase().lastIndexOf(texto(b).toLocaleLowerCase()) + 1),
  replace: f('Replace(texto, buscado, nuevo)', 'Cambia una parte por otra.', 3, 3, ([a, b, c]) => (texto(b) ? texto(a).split(texto(b)).join(texto(c)) : texto(a))),
  space: f('Space(cuántos)', 'Tantos espacios.', 1, 1, ([a]) => ' '.repeat(Math.min(1e5, cuantos(a)))),
  string: f('String(cuántas, letra)', 'La misma letra repetida.', 2, 2, ([a, b]) => (letras(b)[0] ?? '').repeat(Math.min(1e5, cuantos(a)))),
  padleft: f('PadLeft(texto, largo, letra)', 'Completa por la izquierda: PadLeft(7, 4, "0") es 0007.', 2, 3, ([a, b, c]) => texto(a).padStart(Math.min(1e5, cuantos(b)), c === undefined ? ' ' : texto(c) || ' ')),
  strreverse: f('StrReverse(texto)', 'El texto al revés.', 1, 1, ([a]) => letras(a).reverse().join('')),
  chr: f('Chr(código)', 'La letra de ese código.', 1, 1, ([a]) => String.fromCodePoint(Math.min(0x10ffff, cuantos(a)))),
  asc: f('Asc(texto)', 'El código de la primera letra.', 1, 1, ([a]) => {
    if (!texto(a)) throw new Fallo('El texto está vacío.')
    return texto(a).codePointAt(0)!
  }),
  split: f('Split(texto, separador)', 'Parte un texto en una lista.', 1, 2, ([a, b]) => new Lista(texto(a) ? texto(a).split(b === undefined ? ' ' : texto(b)) : [], 'string')),
  join: f('Join(lista, separador)', 'Une una lista en un texto.', 1, 2, ([a, b]) => lista(a).datos.map(texto).join(b === undefined ? ' ' : texto(b))),
  format: f('Format(dato, formato)', 'Escribe un número o una fecha: Format(total, "#,##0.00"), Format(Date, "dd/mm/yyyy").', 1, 2, ([a, b]) => {
    if (a === null || a === '') return ''
    const p = b === undefined ? '' : texto(b)
    const dia = deFecha(a)
    if (dia) return p ? formatoFecha(dia, p) : texto(dia)
    return formatoNumero(decimal(a), p)
  }),
  val: f('Val(texto)', 'El número con el que empieza el texto, o 0.', 1, 1, ([a]) => {
    if (esNumero(a)) return a
    const s = texto(a).trim()
    try {
      return aDecimal(s)
    } catch {
      return aDecimal(/^-?\d+([.,]\d+)?/.exec(s)?.[0] ?? 0)
    }
  }),
  cstr: f('CStr(dato)', 'Lo pasa a texto.', 1, 1, ([a]) => texto(a)),
  cint: f('CInt(dato)', 'Lo pasa a número entero, redondeando.', 1, 1, ([a]) => redondear(decimal(a))),
  clng: f('CLng(dato)', 'Lo pasa a número entero, redondeando.', 1, 1, ([a]) => redondear(decimal(a))),
  cdbl: f('CDbl(dato)', 'Lo pasa a número.', 1, 1, ([a]) => decimal(a)),
  ccur: f('CCur(dato)', 'Lo pasa a número con cuatro decimales como mucho.', 1, 1, ([a]) => pasar('currency', a)),
  cbool: f('CBool(dato)', 'Lo pasa a verdadero o falso.', 1, 1, ([a]) => logico(a)),
  cdate: f('CDate(texto)', 'Lo pasa a fecha.', 1, 1, ([a]) => fecha(a)),
  int: f('Int(número)', 'El entero de abajo.', 1, 1, ([a]) => piso(decimal(a))),
  fix: f('Fix(número)', 'Quita los decimales.', 1, 1, ([a]) => truncar(decimal(a))),
  abs: f('Abs(número)', 'Sin signo.', 1, 1, ([a]) => absoluto(decimal(a))),
  sgn: f('Sgn(número)', '1, 0 o -1, según el signo.', 1, 1, ([a]) => signo(decimal(a))),
  sqr: f('Sqr(número)', 'Raíz cuadrada.', 1, 1, ([a]) => raiz(decimal(a))),
  round: f('Round(número, decimales, modo)', `Redondea. El modo puede ser ${Object.entries(MODOS).map(([k, t]) => `"${k}": ${t}`).join('; ')}.`, 1, 3, ([a, b, c]) => redondear(decimal(a), b === undefined ? 0 : entero(b), c === undefined ? 'normal' : modoDe(texto(c)))),
  rnd: f('Rnd()', 'Un número al azar entre 0 y 1.', 0, 1, () => Math.random()),
  min: f('Min(números)', 'El más bajo, sin contar los vacíos. También de una lista.', 1, 99, (v) => extremo(v, -1)),
  max: f('Max(números)', 'El más alto, sin contar los vacíos. También de una lista.', 1, 99, (v) => extremo(v, 1)),
  sum: f('Sum(números)', 'La suma. También de una lista: Sum(tblLineas.Column("total")).', 1, 99, (v) => sumarTodos(conDato(v))),
  avg: f('Avg(números)', 'El promedio, sin contar los vacíos. También de una lista.', 1, 99, (v) => {
    const l = conDato(v)
    return l.length ? dividir(sumarTodos(l), l.length) : null
  }),
  counta: f('CountA(datos)', 'Cuántos no están vacíos. También de una lista.', 1, 99, (v) => conDato(v).length),
  date: f('Date', 'La fecha de hoy.', 0, 0, () => new Fecha(fechaDeHoy())),
  now: f('Now', 'La fecha y la hora.', 0, 0, ahora),
  time: f('Time', 'La hora, como texto.', 0, 0, () => ahora().iso.slice(11)),
  year: f('Year(fecha)', 'El año.', 1, 1, parte('getUTCFullYear')),
  month: f('Month(fecha)', 'El mes, del 1 al 12.', 1, 1, ([a]) => aDia(fecha(a)).getUTCMonth() + 1),
  day: f('Day(fecha)', 'El día del mes.', 1, 1, parte('getUTCDate')),
  hour: f('Hour(fecha)', 'La hora.', 1, 1, parte('getUTCHours')),
  minute: f('Minute(fecha)', 'El minuto.', 1, 1, parte('getUTCMinutes')),
  second: f('Second(fecha)', 'El segundo.', 1, 1, parte('getUTCSeconds')),
  weekday: f('Weekday(fecha)', 'Día de la semana: 1 es domingo y 7, sábado.', 1, 1, ([a]) => aDia(fecha(a)).getUTCDay() + 1),
  monthname: f('MonthName(mes)', 'El nombre del mes.', 1, 1, ([a]) => {
    const m = MESES[entero(a) - 1]
    if (!m) throw new Fallo('El mes va del 1 al 12.')
    return m.toLocaleDateString('es', { month: 'long' })
  }),
  dateadd: f('DateAdd("m", cuántos, fecha)', 'Suma tiempo: "d" días, "m" meses, "yyyy" años, "h" horas, "n" minutos.', 3, 3, ([a, b, c]) => sumarFecha(texto(a), numero(b), fecha(c))),
  datediff: f('DateDiff("d", desde, hasta)', 'El tiempo que hay entre dos fechas.', 3, 3, ([a, b, c]) => diferencia(texto(a), fecha(b), fecha(c))),
  dateserial: f('DateSerial(año, mes, día)', 'La fecha de esos números. El día 0 es el último del mes anterior.', 3, 3, ([a, b, c]) => deDia(new Date(Date.UTC(entero(a), entero(b) - 1, entero(c))), false)),
  isdate: f('IsDate(dato)', 'Si es una fecha.', 1, 1, ([a]) => !!deFecha(a)),
  isnumeric: f('IsNumeric(dato)', 'Si es un número.', 1, 1, ([a]) => {
    if (a instanceof Fecha || typeof a === 'boolean' || a === null || a === '') return false
    try {
      return decimal(a), true
    } catch {
      return false
    }
  }),
  isnull: f('IsNull(dato)', 'Si no hay dato.', 1, 1, ([a]) => a === null),
  isempty: f('IsEmpty(dato)', 'Si está vacío.', 1, 1, ([a]) => a === null || (typeof a === 'string' && !a.trim())),
  array: f('Array(datos)', 'Una lista con esos datos.', 0, 999, (v) => new Lista([...v])),
  ubound: f('UBound(lista)', 'La última posición de la lista. Si está vacía, -1.', 1, 1, ([a]) => lista(a).datos.length - 1),
  lbound: f('LBound(lista)', 'La primera posición: siempre 0.', 1, 1, ([a]) => (lista(a), 0)),
}

export const CONSTANTES: Record<string, string | number> = {
  vbcrlf: '\r\n', vbnewline: '\n', vblf: '\n', vbcr: '\r', vbtab: '\t', vbnullstring: '',
  vbokonly: 0, vbokcancel: 1, vbyesnocancel: 3, vbyesno: 4, vbcritical: 16, vbquestion: 32, vbexclamation: 48, vbinformation: 64, vbsuccess: 80,
  vbok: 1, vbcancel: 2, vbyes: 6, vbno: 7,
}
