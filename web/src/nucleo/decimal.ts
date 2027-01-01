// Cálculo decimal exacto, como el de COBOL: se opera con cifras decimales, no con fracciones binarias.
// Sumas, restas y productos no pierden nada. Lo que no termina (1/3, raíces) se calcula con 50 cifras.
// Un número corriente de hasta 15 cifras se escribe igual que se leyó: solo los más largos necesitan un `Decimal`.

/** Algo no se pudo hacer. El mensaje es para la persona que usa la aplicación. */
export class Fallo extends Error {}

const CIFRAS = 50
/** Dos resultados que solo difieren más allá de aquí son el mismo: 1 / 3 * 3 es 1. */
const IGUALES = 40
const DECIMALES = 60
/** Los que se escriben, si tiene tantos. */
const ESCRITOS = 18

const potencias: bigint[] = [1n]
function diez(k: number): bigint {
  while (potencias.length <= k) potencias.push(potencias[potencias.length - 1] * 10n)
  return potencias[k]
}
const sinSigno = (n: bigint) => (n < 0n ? -n : n)
const cifras = (n: bigint) => sinSigno(n).toString().length
/** Los modos de redondeo de COBOL (`ROUNDED MODE`). */
export const MODOS = {
  normal: 'como a mano: la mitad sube (2,5 es 3)',
  par: 'la mitad va al par más cercano (2,5 es 2 y 3,5 es 4), como en la banca',
  cortar: 'quita lo que sobra',
  alejar: 'cualquier resto sube la cifra, también en los negativos',
  arriba: 'hacia el número mayor',
  abajo: 'hacia el número menor',
  exacto: 'no redondea: avisa si sobran cifras',
} as const
export type Modo = keyof typeof MODOS
export function modoDe(texto: string): Modo {
  const k = texto.trim().toLowerCase()
  if (Object.hasOwn(MODOS, k)) return k as Modo
  throw new Fallo(`«${texto}» no es una forma de redondear. Usa ${Object.keys(MODOS).map((m) => `"${m}"`).join(', ')}.`)
}
/** División entera que redondea una sola vez. */
function partir(a: bigint, b: bigint, modo: Modo = 'normal'): bigint {
  const negativo = a < 0n !== b < 0n
  const [x, y] = [sinSigno(a), sinSigno(b)]
  const c = x / y
  const sobra = x % y
  if (!sobra) return negativo ? -c : c
  if (modo === 'exacto') throw new Fallo('El número tiene más decimales de los pedidos.')
  const mitad = sobra * 2n - y
  const sube = modo === 'normal' ? mitad >= 0n : modo === 'par' ? mitad > 0n || (!mitad && c % 2n === 1n) : modo === 'alejar' ? true : modo === 'arriba' ? !negativo : modo === 'abajo' ? negativo : false
  const r = sube ? c + 1n : c
  return negativo ? -r : r
}

/** El número `n` entre 10 elevado a `e`. */
export class Decimal {
  constructor(readonly n: bigint, readonly e: number) {}
  toString(): string {
    if (!this.e) return String(this.n)
    const s = String(sinSigno(this.n)).padStart(this.e + 1, '0')
    return `${this.n < 0n ? '-' : ''}${s.slice(0, -this.e)}.${s.slice(-this.e)}`
  }
  toJSON() { return this.toString() }
}
export type Num = number | Decimal

/** Un número corriente si conserva todas las cifras; si no, un `Decimal`. */
function dar(n: bigint, e: number, maximo = CIFRAS): Num {
  let sobran = Math.max(0, e - DECIMALES, Math.min(e, cifras(n) - maximo))
  if (sobran) {
    n = partir(n, diez(sobran))
    e -= sobran
  }
  while (e > 0 && n % 10n === 0n) {
    n /= 10n
    e--
  }
  if (!e && n >= -9007199254740991n && n <= 9007199254740991n) return Number(n)
  const k = cifras(n)
  if (k > CIFRAS && !e) throw new Fallo('El resultado es demasiado grande.')
  const d = new Decimal(n, e)
  return k <= 15 ? Number(d.toString()) : d
}

const ESCRITO = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i
/** El número de un texto con punto decimal, sin perder cifras. `null` si no lo es. */
export function leerNumero(texto: string): Num | null {
  const m = ESCRITO.exec(texto.trim())
  if (!m || (!m[2] && !m[3])) return null
  const potencia = Number(m[4] ?? 0)
  const suyas = m[3] ?? ''
  if (Math.abs(potencia) > 400 || m[2].length + suyas.length > 1000) throw new Fallo('El número es demasiado grande.')
  let n = BigInt(m[2] + suyas || '0')
  if (m[1] === '-') n = -n
  const e = suyas.length - potencia
  return e < 0 ? dar(n * diez(-e), 0) : dar(n, e)
}
function abrir(x: Num): Decimal {
  if (x instanceof Decimal) return x
  if (Number.isSafeInteger(x)) return new Decimal(BigInt(x), 0)
  if (!Number.isFinite(x)) throw new Fallo('El resultado no es un número.')
  const r = leerNumero(String(x))!
  if (r instanceof Decimal) return r
  const s = String(r)
  // Los muy pequeños se escriben con exponente.
  const m = ESCRITO.exec(s)!
  const suyas = m[3] ?? ''
  const e = suyas.length - Number(m[4] ?? 0)
  const n = BigInt(m[1] + m[2] + suyas)
  return e < 0 ? new Decimal(n * diez(-e), 0) : new Decimal(n, e)
}
/** Los dos con los mismos decimales. */
function parejos(a: Num, b: Num): [bigint, bigint, number] {
  const [x, y] = [abrir(a), abrir(b)]
  const e = Math.max(x.e, y.e)
  return [x.n * diez(e - x.e), y.n * diez(e - y.e), e]
}
const enteros = (a: Num, b: Num): boolean => Number.isSafeInteger(a) && Number.isSafeInteger(b)

export function sumar(a: Num, b: Num): Num {
  if (enteros(a, b)) {
    const r = (a as number) + (b as number)
    if (Number.isSafeInteger(r)) return r
  }
  const [x, y, e] = parejos(a, b)
  return dar(x + y, e)
}
export const negar = (a: Num): Num => (a instanceof Decimal ? new Decimal(-a.n, a.e) : a === 0 ? 0 : -a)
export const restar = (a: Num, b: Num): Num => sumar(a, negar(b))
export function multiplicar(a: Num, b: Num): Num {
  if (enteros(a, b)) {
    const r = (a as number) * (b as number)
    if (Number.isSafeInteger(r)) return r || 0
  }
  const [x, y] = [abrir(a), abrir(b)]
  return dar(x.n * y.n, x.e + y.e)
}
export const signo = (a: Num): number => (a instanceof Decimal ? (a.n > 0n ? 1 : a.n < 0n ? -1 : 0) : Math.sign(a) || 0)
const conDivisor = (b: Num) => {
  if (!signo(b)) throw new Fallo('No se puede dividir entre cero.')
}
export function dividir(a: Num, b: Num): Num {
  conDivisor(b)
  const [x, y] = parejos(a, b)
  // Cifras de sobra, para redondear una sola vez al final.
  const mas = Math.max(0, CIFRAS + 10 - cifras(x) + cifras(y))
  const n = x * diez(mas)
  return dar(n % y === 0n ? n / y : partir(n, y), mas)
}
export function resto(a: Num, b: Num): Num {
  conDivisor(b)
  const [x, y, e] = parejos(a, b)
  return dar(x % y, e)
}
export function comparar(a: Num, b: Num): number {
  if (enteros(a, b)) return Math.sign((a as number) - (b as number))
  const ajustar = (x: Num) => (x instanceof Decimal && cifras(x.n) > IGUALES ? dar(x.n, x.e, IGUALES) : x)
  const [x, y] = parejos(ajustar(a), ajustar(b))
  return x < y ? -1 : x > y ? 1 : 0
}
export const absoluto = (a: Num): Num => (signo(a) < 0 ? negar(a) : a)
/** Redondea como a mano: 2,5 es 3 y -2,5 es -3. Con decimales negativos, a decenas, centenas… */
export function redondear(a: Num, d = 0, modo: Modo = 'normal'): Num {
  const x = abrir(a)
  if (d >= x.e) return a
  const sobran = x.e - d
  if (sobran > 400) throw new Fallo('Son demasiados decimales.')
  const n = partir(x.n, diez(sobran), modo)
  return d < 0 ? dar(n * diez(-d), 0) : dar(n, d)
}
/** Quita los decimales. */
export const truncar = (a: Num): Num => {
  const x = abrir(a)
  return x.e ? dar(x.n / diez(x.e), 0) : a
}
/** Un dato con medida fija, como `PIC S9(8)V99`: se redondea a sus decimales y, si no cabe, avisa. Nunca se pierde la parte alta. */
export function encajar(a: Num, cifrasTotales: number, decimales: number): Num {
  const r = redondear(a, decimales)
  const enteras = cifrasTotales - decimales
  if (sinSigno(abrir(truncar(r)).n) >= diez(enteras)) throw new Fallo(`${cadena(r).replace('.', COMA)} no cabe: el máximo son ${enteras} ${enteras === 1 ? 'cifra entera' : 'cifras enteras'}${decimales ? ` y ${decimales} decimales` : ''}.`)
  return r
}
/** El entero de abajo: el de -2,5 es -3. */
export const piso = (a: Num): Num => {
  const t = truncar(a)
  return comparar(t, a) > 0 ? restar(t, 1) : t
}
export const esEntero = (a: Num): boolean => (a instanceof Decimal ? !a.e : Number.isInteger(a))

// ---- Raíces y potencias ----

function raizEntera(n: bigint): bigint {
  if (n < 2n) return n
  let x = diez(Math.ceil(cifras(n) / 2))
  for (;;) {
    const y = (x + n / x) >> 1n
    if (y >= x) return x
    x = y
  }
}
export function raiz(a: Num): Num {
  if (signo(a) < 0) throw new Fallo('Un número negativo no tiene raíz cuadrada.')
  const x = abrir(a)
  const e = CIFRAS + 10 + Math.ceil(x.e / 2)
  return dar(raizEntera(x.n * diez(2 * e - x.e)), e)
}
/** Logaritmos y exponenciales, con 80 decimales fijos. */
const F = 80
const UNO = 10n ** BigInt(F)
function logaritmo(x: bigint): bigint {
  let veces = 0n
  while (x * 10n > UNO * 11n || x * 10n < UNO * 9n) {
    x = raizEntera(x * UNO)
    veces++
  }
  const y = ((x - UNO) * UNO) / (x + UNO)
  const y2 = (y * y) / UNO
  let suma = 0n
  for (let t = y, k = 1n; t; t = (t * y2) / UNO, k += 2n) suma += t / k
  return (suma * 2n) << veces
}
function exponencial(x: bigint): bigint {
  let veces = 0
  while (sinSigno(x) * 10n > UNO) {
    x /= 2n
    veces++
  }
  let suma = UNO
  for (let t = x, k = 2n; t; t = (t * x) / (UNO * k), k++) suma += t
  while (veces--) suma = (suma * suma) / UNO
  return suma
}
export function potencia(a: Num, b: Num): Num {
  const s = signo(b)
  if (!s) return 1
  if (!signo(a)) {
    if (s < 0) conDivisor(a)
    return 0
  }
  if (esEntero(b) && comparar(absoluto(b), 100_000) <= 0) {
    // De negativo, se invierte al final: 2 ^ -1 es 0,5 exacto.
    let r: Num = 1
    let base = a
    for (let k = Math.abs(Number(b)); k; k = Math.floor(k / 2)) {
      if (k % 2) r = multiplicar(r, base)
      if (k > 1) base = multiplicar(base, base)
    }
    if (!signo(r) && s < 0) throw new Fallo('El resultado es demasiado grande.')
    return s < 0 ? dividir(1, r) : r
  }
  if (signo(a) < 0) throw new Fallo('Un número negativo solo se puede elevar a un número entero.')
  const fijar = (x: Num) => {
    const d = abrir(x)
    return d.n * diez(F - d.e)
  }
  const v = (logaritmo(fijar(a)) * fijar(b)) / UNO
  if (v > UNO * 116n) throw new Fallo('El resultado es demasiado grande.')
  if (v < UNO * -140n) return 0
  return dar(exponencial(v), F, IGUALES)
}

// ---- Escribirlos ----

/** Con todas las cifras, sin exponente: para compararlo. */
export const plena = (a: Num): string => abrir(a).toString()
/** Con punto decimal y sin ceros de más, para guardarlo o seguir calculando. */
export const cadena = (a: Num): string => {
  const x = abrir(a)
  const r = x.e > ESCRITOS ? abrir(redondear(x, ESCRITOS)) : x
  return r.toString()
}
/** Con tantos decimales justos: `fijo(1.005, 2)` es «1.01». */
export function fijo(a: Num, d: number): string {
  const x = abrir(redondear(a, d))
  return d > 0 ? new Decimal(x.n * diez(d - x.e), d).toString() : x.toString()
}
const comas = new Map<string, Intl.NumberFormat>()
function escritor(agrupar: boolean | string): Intl.NumberFormat {
  const k = String(agrupar)
  if (!comas.has(k)) comas.set(k, new Intl.NumberFormat(undefined, { useGrouping: agrupar as never, maximumFractionDigits: 0 }))
  return comas.get(k)!
}
export const COMA = new Intl.NumberFormat(undefined).formatToParts(0.5).find((p) => p.type === 'decimal')?.value ?? '.'
/** Para leerlo, con la coma y los separadores de la persona: 1.234,50. */
export function escribir(a: Num, minimo = 0, maximo = minimo, agrupar: boolean | 'always' = true, cifrasEnteras = 1): string {
  const s = fijo(a, maximo)
  const negativo = s.startsWith('-')
  const [entera, dec = ''] = s.replace('-', '').split('.')
  let d = dec
  while (d.length > minimo && d.endsWith('0')) d = d.slice(0, -1)
  const e = agrupar ? escritor(agrupar).format(BigInt(entera)) : entera
  return `${negativo ? '-' : ''}${e.padStart(cifrasEnteras, '0')}${d ? COMA + d : ''}`
}
