// Números, fechas y comparaciones, iguales en acciones, reglas y fórmulas.
import { cadena, comparar, Decimal, Fallo, leerNumero, plena, type Num } from './decimal'
import type { Operador, Valor } from './modelo'
export { Fallo }

const NUMERO = /^-?(\d+([.,]\d+)?|[.,]\d+)$/
/** «1.234,5» y «1234.5» son el mismo número. Vacío es 0. */
export function aDecimal(v: Valor | Decimal): Num {
  if (v instanceof Decimal) return v
  let s = v === null ? '' : String(v).trim()
  if (!s) return 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replaceAll('.', '')
  s = s.replace(',', '.')
  const n = leerNumero(s)
  if (n === null) throw new Fallo(`«${v}» no es un número.`)
  return n
}
/** Para contar o medir. Los importes se calculan con `aDecimal`, que no pierde cifras. */
export const aNumero = (v: Valor | Decimal): number => Number(aDecimal(v))
export const esSi = (v: Valor | Decimal) => v === true || ['true', 'sí', 'si', '1'].includes(String(v ?? '').trim().toLowerCase())
/** Un resultado, como lo guardan los bloques. */
export const guardado = (v: Valor | Decimal): Valor => (typeof v === 'number' || v instanceof Decimal ? cadena(v) : v)

function aFecha(s: string, hoy: string): string {
  if (['hoy', 'ahora'].includes(s.toLowerCase())) return hoy
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.replace('T', ' ')
}

/** Compara un dato con un valor. «valido» y «no_valido» no llegan aquí: dependen del control. */
export function probar(op: Operador, dato: Valor | Decimal, con: Valor | Decimal, hoy = fechaDeHoy()): boolean {
  const escrito = (v: Valor | Decimal) => (v === null ? '' : typeof v === 'number' || v instanceof Decimal ? plena(v) : String(v).trim())
  let a = escrito(dato)
  let b = escrito(con)
  switch (op) {
    case 'vacio': return !a
    case 'no_vacio': return !!a
    case 'marcado': return esSi(dato)
    case 'no_marcado': return !esSi(dato)
    case 'distinto': return !probar('igual', dato, con, hoy)
    case 'no_contiene': return !probar('contiene', dato, con, hoy)
    case 'contiene': return a.toLocaleLowerCase().includes(b.toLocaleLowerCase())
    case 'empieza': return a.toLocaleLowerCase().startsWith(b.toLocaleLowerCase())
    case 'termina': return a.toLocaleLowerCase().endsWith(b.toLocaleLowerCase())
  }
  if (typeof dato === 'boolean') return op === 'igual' && dato === esSi(con)
  if (/^\d{4}-\d\d-\d\d/.test(a)) {
    b = aFecha(b, hoy)
    // Frente a una fecha sin hora, la hora no cuenta.
    a = a.replace('T', ' ').slice(0, b.length || undefined)
  }
  let orden: number
  // «0414» y «414» son códigos distintos, aunque como números sean iguales.
  const codigo = (s: string) => /^-?0\d/.test(s)
  if (a.length < 400 && b.length < 400 && NUMERO.test(a) && NUMERO.test(b) && !(op === 'igual' && (codigo(a) || codigo(b)))) orden = comparar(aDecimal(a), aDecimal(b))
  else orden = a.localeCompare(b, undefined, { sensitivity: 'accent' })
  if (op === 'igual') return orden === 0
  // Un dato vacío no es mayor ni menor que otro.
  if (!a || !b) return false
  return op === 'mayor' ? orden > 0 : op === 'mayor_igual' ? orden >= 0 : op === 'menor' ? orden < 0 : orden <= 0
}

const dos = (n: number) => String(n).padStart(2, '0')
export function fechaDeHoy(d = new Date()): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

