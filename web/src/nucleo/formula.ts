// Fórmulas como las de una hoja de cálculo: «={cantidad} * {precio} * (1 + {iva} / 100)».
// Se analizan aquí; nunca se ejecuta código.
import { mostrar } from './api'
import type { Lectura } from './acciones'
import type { Operador, Valor } from './modelo'
import { absoluto, comparar, Decimal, dividir, escribir, MODOS, modoDe, multiplicar, negar, potencia, raiz, redondear, restar, resto, sumar, truncar, type Num } from './decimal'
import { aDecimal, aNumero, esSi, Fallo, fechaDeHoy, guardado, leerFechaIso, probar } from './valores'

/** Durante el cálculo los números conservan todas sus cifras; al terminar se escriben como texto. */
type Dato = Valor | Decimal
type Leer = (nombre: string) => Lectura | undefined
export type Nodo =
  | { t: 'valor'; v: Valor }
  | { t: 'cita'; n: string }
  | { t: 'op'; op: string; a: Nodo; b: Nodo }
  | { t: 'menos'; a: Nodo }
  | { t: 'ciento'; a: Nodo }
  | { t: 'fn'; n: string; args: Nodo[] }

export const esFormula = (texto: string) => /^\s*=/.test(texto)

// ---- Funciones ----

interface Funcion {
  /** Lo que se lee en la ayuda: «REDONDEAR(número; decimales)». */
  uso: string
  ayuda: string
  min: number
  max: number
  hacer: (v: Dato[]) => Dato
}
const num = (v: Dato | undefined): Num => aDecimal(v ?? null)
/** Para posiciones y cantidades de letras. */
const cuantos = (v: Dato | undefined): number => Math.trunc(aNumero(v ?? null))
const txt = (v: Dato | undefined) => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(guardado(v)))
const dos = (x: number) => String(x).padStart(2, '0')
/** Fecha en horario local; con los días como números no hay saltos por el cambio de hora. */
function fecha(v: Dato | undefined): Date {
  const s = leerFechaIso(txt(v))
  if (!s) throw new Fallo(txt(v) ? `«${txt(v)}» no es una fecha.` : 'Falta la fecha.')
  return new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)))
}
/** La fecha, con la hora que tuviera la original. */
const aTexto = (d: Date, de: Dato | undefined) => `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}${leerFechaIso(txt(de))?.slice(10) ?? ''}`
const esFecha = (v: Dato) => typeof v === 'string' && leerFechaIso(v) !== null
function sumarDias(v: Dato | undefined, dias: number): string {
  const d = fecha(v)
  d.setUTCDate(d.getUTCDate() + dias)
  return aTexto(d, v)
}
const diasEntre = (a: Dato | undefined, b: Dato | undefined) => Math.round((fecha(b).getTime() - fecha(a).getTime()) / 864e5)
function sumarMeses(v: Dato | undefined, meses: number): string {
  const d = fecha(v)
  const dia = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + meses)
  // El 31 de enero más un mes es el último día de febrero.
  d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
  return aTexto(d, v)
}
const conDato = (v: Dato[]) => v.filter((x) => x !== null && x !== '')
const suma = (v: Dato[]): Num => v.reduce<Num>((s, x) => sumar(s, num(x)), 0)
const extremo = (v: Dato[], lado: number): Dato => (conDato(v).length && conDato(v).every(esFecha) ? conDato(v).map((x) => leerFechaIso(txt(x))!).reduce((a, b) => (a < b === lado < 0 ? a : b)) : conDato(v).length ? conDato(v).map(num).reduce((a, b) => (comparar(a, b) * lado >= 0 ? a : b)) : null)
const f = (uso: string, ayuda: string, min: number, max: number, hacer: Funcion['hacer']): Funcion => ({ uso, ayuda, min, max, hacer })

/** `SI`, `Y`, `O` y `SIERROR` no están aquí: solo calculan lo que hace falta. */
const FUNCIONES: Record<string, Funcion> = {
  NO: f('NO(condición)', 'Lo contrario.', 1, 1, ([a]) => !esSi(a)),
  VACIO: f('VACIO(dato)', 'Sí, si no hay dato.', 1, 1, ([a]) => !txt(a).trim()),
  SIVACIO: f('SIVACIO(dato; otro)', 'El dato o, si está vacío, el otro.', 2, 2, ([a, b]) => (txt(a).trim() ? a : b)),
  SUMA: f('SUMA(números)', 'Suma todos. Con una tabla del formulario: SUMA({tblLineas.total}).', 1, 99, suma),
  PROMEDIO: f('PROMEDIO(números)', 'El promedio, sin contar los vacíos.', 1, 99, (v) => {
    const l = conDato(v)
    return l.length ? dividir(suma(l), l.length) : null
  }),
  MINIMO: f('MINIMO(números)', 'El más bajo.', 1, 99, (v) => extremo(v, -1)),
  MAXIMO: f('MAXIMO(números)', 'El más alto.', 1, 99, (v) => extremo(v, 1)),
  CONTAR: f('CONTAR(datos)', 'Cuántos no están vacíos.', 1, 99, (v) => conDato(v).length),
  REDONDEAR: f('REDONDEAR(número; decimales; modo)', `Redondea. Sin decimales, a entero. El modo puede ser ${Object.entries(MODOS).map(([k, t]) => `"${k}": ${t}`).join('; ')}.`, 1, 3, ([a, b, c]) => redondear(num(a), cuantos(b), c === undefined ? 'normal' : modoDe(txt(c)))),
  ENTERO: f('ENTERO(número)', 'Quita los decimales.', 1, 1, ([a]) => truncar(num(a))),
  ABSOLUTO: f('ABSOLUTO(número)', 'Sin signo.', 1, 1, ([a]) => absoluto(num(a))),
  RESTO: f('RESTO(número; divisor)', 'Lo que sobra de la división.', 2, 2, ([a, b]) => resto(num(a), num(b))),
  RAIZ: f('RAIZ(número)', 'Raíz cuadrada.', 1, 1, ([a]) => raiz(num(a))),
  ALEATORIO: f('ALEATORIO(desde; hasta)', 'Un entero al azar entre los dos.', 2, 2, ([a, b]) => Math.floor(Math.random() * (cuantos(b) - cuantos(a) + 1)) + cuantos(a)),
  MAYUSCULAS: f('MAYUSCULAS(texto)', 'Todo en mayúsculas.', 1, 1, ([a]) => txt(a).toLocaleUpperCase()),
  MINUSCULAS: f('MINUSCULAS(texto)', 'Todo en minúsculas.', 1, 1, ([a]) => txt(a).toLocaleLowerCase()),
  RECORTAR: f('RECORTAR(texto)', 'Quita los espacios sobrantes.', 1, 1, ([a]) => txt(a).trim().replace(/\s+/g, ' ')),
  LARGO: f('LARGO(texto)', 'Cuántos caracteres tiene.', 1, 1, ([a]) => [...txt(a)].length),
  IZQUIERDA: f('IZQUIERDA(texto; cuántos)', 'Los primeros caracteres.', 2, 2, ([a, b]) => [...txt(a)].slice(0, Math.max(0, cuantos(b))).join('')),
  DERECHA: f('DERECHA(texto; cuántos)', 'Los últimos caracteres.', 2, 2, ([a, b]) => (cuantos(b) > 0 ? [...txt(a)].slice(-cuantos(b)).join('') : '')),
  EXTRAER: f('EXTRAER(texto; desde; cuántos)', 'Una parte del texto. El primero es el 1.', 3, 3, ([a, b, c]) => [...txt(a)].slice(Math.max(0, cuantos(b) - 1), Math.max(0, cuantos(b) - 1) + Math.max(0, cuantos(c))).join('')),
  REEMPLAZAR: f('REEMPLAZAR(texto; buscado; nuevo)', 'Cambia una parte por otra.', 3, 3, ([a, b, c]) => (txt(b) ? txt(a).split(txt(b)).join(txt(c)) : txt(a))),
  RELLENAR: f('RELLENAR(texto; largo; carácter)', 'Completa por la izquierda: RELLENAR(7; 4; "0") es 0007.', 3, 3, ([a, b, c]) => txt(a).padStart(Math.min(1000, cuantos(b)), txt(c) || ' ')),
  CONTIENE: f('CONTIENE(texto; buscado)', 'Sí, si el texto lo contiene.', 2, 2, ([a, b]) => txt(a).toLocaleLowerCase().includes(txt(b).toLocaleLowerCase())),
  FORMATO: f('FORMATO(número; decimales)', 'El número escrito con separadores: 1.234,50.', 1, 2, ([a, b]) => {
    const d = Math.min(8, Math.max(0, b === undefined ? 2 : cuantos(b)))
    return escribir(num(a), d)
  }),
  FECHATEXTO: f('FECHATEXTO(fecha)', 'La fecha escrita para leerla.', 1, 1, ([a]) => {
    const s = leerFechaIso(txt(a)) ?? txt(a)
    return mostrar(s, s.length > 10 ? 'fecha_hora' : 'fecha')
  }),
  HOY: f('HOY()', 'La fecha de hoy.', 0, 0, () => fechaDeHoy()),
  SUMARDIAS: f('SUMARDIAS(fecha; días)', 'La fecha tantos días después. Con número negativo, antes.', 2, 2, ([a, b]) => sumarDias(a, cuantos(b))),
  SUMARMESES: f('SUMARMESES(fecha; meses)', 'La fecha tantos meses después.', 2, 2, ([a, b]) => sumarMeses(a, cuantos(b))),
  DIAS: f('DIAS(desde; hasta)', 'Días que hay entre dos fechas.', 2, 2, ([a, b]) => diasEntre(a, b)),
  EDAD: f('EDAD(fecha)', 'Años cumplidos hasta hoy.', 1, 1, ([a]) => {
    const d = fecha(a)
    const h = fecha(fechaDeHoy())
    const falta = h.getUTCMonth() * 100 + h.getUTCDate() < d.getUTCMonth() * 100 + d.getUTCDate()
    return h.getUTCFullYear() - d.getUTCFullYear() - (falta ? 1 : 0)
  }),
  ANIO: f('ANIO(fecha)', 'El año.', 1, 1, ([a]) => fecha(a).getUTCFullYear()),
  MES: f('MES(fecha)', 'El mes, del 1 al 12.', 1, 1, ([a]) => fecha(a).getUTCMonth() + 1),
  DIA: f('DIA(fecha)', 'El día del mes.', 1, 1, ([a]) => fecha(a).getUTCDate()),
}
const PEREZOSAS: Record<string, [string, string, number, number]> = {
  SI: ['SI(condición; valor; otro)', 'Un valor si se cumple y otro si no: SI({total} > 100; "Grande"; "Pequeño").', 2, 3],
  Y: ['Y(condiciones)', 'Sí, si se cumplen todas.', 1, 99],
  O: ['O(condiciones)', 'Sí, si se cumple alguna.', 1, 99],
  SIERROR: ['SIERROR(fórmula; otro)', 'El otro valor si la fórmula no se puede calcular.', 2, 2],
}

const grupo = (titulo: string, ...l: string[]): [string, [string, string][]] => [titulo, l.map((k) => (PEREZOSAS[k] ? [PEREZOSAS[k][0], PEREZOSAS[k][1]] : [FUNCIONES[k].uso, FUNCIONES[k].ayuda]))]
/** Para el editor: uso y ayuda de cada función. */
export const AYUDA: [string, [string, string][]][] = [
  grupo('Condiciones', 'SI', 'Y', 'O', 'NO', 'VACIO', 'SIVACIO', 'SIERROR'),
  grupo('Números', 'SUMA', 'PROMEDIO', 'MINIMO', 'MAXIMO', 'CONTAR', 'REDONDEAR', 'ENTERO', 'ABSOLUTO', 'RESTO', 'RAIZ', 'ALEATORIO', 'FORMATO'),
  grupo('Texto', 'MAYUSCULAS', 'MINUSCULAS', 'RECORTAR', 'LARGO', 'IZQUIERDA', 'DERECHA', 'EXTRAER', 'REEMPLAZAR', 'RELLENAR', 'CONTIENE'),
  grupo('Fechas', 'HOY', 'SUMARDIAS', 'SUMARMESES', 'DIAS', 'EDAD', 'ANIO', 'MES', 'DIA', 'FECHATEXTO'),
]

// ---- Análisis ----

const PIEZA = /\s*(?:(\d+(?:[.,]\d+)?)|"((?:[^"]|"")*)"|\{([^{}]+)\}|([\p{L}_][\p{L}\p{N}_]*)|(<=|>=|<>|[-+*/^&=<>()%;,]))/uy
type Pieza = { t: 'num' | 'txt' | 'cita' | 'nom' | 'signo'; v: string }

function separar(s: string): Pieza[] {
  const r: Pieza[] = []
  PIEZA.lastIndex = 0
  while (s.slice(PIEZA.lastIndex).trim()) {
    const desde = PIEZA.lastIndex
    const m = PIEZA.exec(s)
    if (!m) throw new Fallo(`No se entiende la fórmula a partir de «${s.slice(desde).trim().slice(0, 20)}».`)
    const i = [1, 2, 3, 4, 5].find((k) => m[k] !== undefined)!
    r.push({ t: (['num', 'txt', 'cita', 'nom', 'signo'] as const)[i - 1], v: m[i] })
  }
  return r
}
const NIVELES = [['=', '<>', '<', '>', '<=', '>='], ['&'], ['+', '-'], ['*', '/'], ['^']]
/** Sin tildes ni mayúsculas: «Máximo» y «MAXIMO» son la misma función. */
const llano = (s: string) => s.normalize('NFD').replace(/(?<=[aeiouAEIOU])[\u0300-\u036f]/g, '').normalize('NFC').toUpperCase()

const analizadas = new Map<string, Nodo>()
function analizar(texto: string): Nodo {
  const ya = analizadas.get(texto)
  if (ya) return ya
  const l = separar(texto.replace(/^\s*=/, ''))
  let i = 0
  let fondo = 0
  const es = (v: string) => l[i]?.t === 'signo' && l[i].v === v
  const pedir = (v: string) => {
    if (!es(v)) throw new Fallo(l[i] ? `Se esperaba «${v}» antes de «${l[i].v}».` : `Falta «${v}» al final de la fórmula.`)
    i++
  }
  const nivel = (k: number): Nodo => {
    if (k === NIVELES.length) return unario()
    let a = nivel(k + 1)
    while (l[i]?.t === 'signo' && NIVELES[k].includes(l[i].v)) {
      const op = l[i++].v
      a = { t: 'op', op, a, b: nivel(k + 1) }
    }
    return a
  }
  const unario = (): Nodo => {
    if (++fondo > 200) throw new Fallo('La fórmula es demasiado larga.')
    if (es('-')) {
      i++
      const a = unario()
      fondo--
      return { t: 'menos', a }
    }
    if (es('+')) i++
    let a = simple()
    while (es('%')) {
      i++
      a = { t: 'ciento', a }
    }
    fondo--
    return a
  }
  const simple = (): Nodo => {
    const p = l[i++]
    if (!p) throw new Fallo('La fórmula está incompleta.')
    if (p.t === 'num') return { t: 'valor', v: p.v.replace(',', '.') }
    if (p.t === 'txt') return { t: 'valor', v: p.v.replaceAll('""', '"') }
    if (p.t === 'cita') return { t: 'cita', n: p.v }
    if (p.t === 'nom') {
      const nombre = llano(p.v)
      if (!es('(')) {
        if (nombre === 'VERDADERO' || nombre === 'FALSO') return { t: 'valor', v: nombre === 'VERDADERO' }
        throw new Fallo(`«${p.v}» no se reconoce. Los datos van entre llaves: {${p.v}}. Los textos, entre comillas.`)
      }
      const [min, max] = PEREZOSAS[nombre]?.slice(2) as [number, number] ?? (FUNCIONES[nombre] ? [FUNCIONES[nombre].min, FUNCIONES[nombre].max] : [-1, -1])
      if (min < 0) throw new Fallo(`No existe la función «${p.v}».`)
      i++
      const args: Nodo[] = []
      while (!es(')')) {
        args.push(nivel(0))
        if (es(';') || es(',')) i++
        else break
      }
      pedir(')')
      if (args.length < min || args.length > max) throw new Fallo(`Revisa los datos de la función: ${PEREZOSAS[nombre]?.[0] ?? FUNCIONES[nombre].uso}.`)
      return { t: 'fn', n: nombre, args }
    }
    if (p.v === '(') {
      const a = nivel(0)
      pedir(')')
      return a
    }
    throw new Fallo(`«${p.v}» está fuera de sitio en la fórmula.`)
  }
  const r = nivel(0)
  if (i < l.length) throw new Fallo(`«${l[i].v}» está fuera de sitio en la fórmula.`)
  if (analizadas.size > 500) analizadas.clear()
  analizadas.set(texto, r)
  return r
}

// ---- Cálculo ----

const COMPARA: Record<string, Operador> = { '=': 'igual', '<>': 'distinto', '<': 'menor', '>': 'mayor', '<=': 'menor_igual', '>=': 'mayor_igual' }

const CALCULA: Record<string, (a: Num, b: Num) => Num> = { '+': sumar, '-': restar, '*': multiplicar, '/': dividir, '^': potencia }

function calcular(k: Nodo, leer: Leer): Dato {
  switch (k.t) {
    case 'valor': return k.v
    case 'cita': {
      const l = leer(k.n)
      if (!l) throw new Fallo(`No existe el dato «${k.n}».`)
      return l.valor
    }
    case 'menos': return negar(num(calcular(k.a, leer)))
    case 'ciento': return dividir(num(calcular(k.a, leer)), 100)
    case 'op': {
      const a = calcular(k.a, leer)
      const b = calcular(k.b, leer)
      if (COMPARA[k.op]) return probar(COMPARA[k.op], a, b)
      if (k.op === '&') return txt(a) + txt(b)
      // «{vence} + 30» es otra fecha; «{vence} - HOY()», los días que faltan.
      if (k.op === '-' && esFecha(a) && esFecha(b)) return diasEntre(b, a)
      if (k.op === '+' && esFecha(b) && !esFecha(a)) return sumarDias(b, cuantos(a))
      if ((k.op === '+' || k.op === '-') && esFecha(a) && !esFecha(b)) return sumarDias(a, k.op === '+' ? cuantos(b) : -cuantos(b))
      return CALCULA[k.op](num(a), num(b))
    }
    case 'fn': {
      const de = (i: number) => (k.args[i] ? calcular(k.args[i], leer) : null)
      if (k.n === 'SI') return esSi(de(0)) ? de(1) : de(2)
      if (k.n === 'Y') return k.args.every((_, i) => esSi(de(i)))
      if (k.n === 'O') return k.args.some((_, i) => esSi(de(i)))
      if (k.n === 'SIERROR') {
        try {
          return de(0)
        } catch (e) {
          if (e instanceof Fallo) return de(1)
          throw e
        }
      }
      // Una columna de una tabla del formulario da todos sus valores.
      return FUNCIONES[k.n].hacer(k.args.flatMap((a) => (a.t === 'cita' ? (leer(a.n)?.lista ?? [calcular(a, leer)]) : [calcular(a, leer)])))
    }
  }
}

export const evaluar = (formula: string, leer: Leer): Valor => guardado(calcular(analizar(formula), leer))

/** La fórmula por partes, para escribirla de otra manera. */
export const arbolDe = (formula: string): Nodo => analizar(formula)

/** Motivo por el que una fórmula no está bien escrita, o `null`. */
export function errorDeFormula(formula: string): string | null {
  try {
    analizar(formula)
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}
