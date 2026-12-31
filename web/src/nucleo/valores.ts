// Números, fechas y comparaciones, iguales en acciones, reglas y fórmulas.
import type { Operador, Valor } from './modelo'

/** Algo no se pudo hacer. El mensaje es para la persona que usa la aplicación. */
export class Fallo extends Error {}

const NUMERO = /^-?(\d+([.,]\d+)?|[.,]\d+)$/
/** «1.234,5» y «1234.5» son el mismo número. Vacío es 0. */
export function aNumero(v: Valor): number {
  let s = v === null ? '' : String(v).trim()
  if (!s) return 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replaceAll('.', '')
  s = s.replace(',', '.')
  const n = Number(s)
  if (!Number.isFinite(n)) throw new Fallo(`«${v}» no es un número.`)
  return n
}
export const esSi = (v: Valor) => v === true || ['true', 'sí', 'si', '1'].includes(String(v ?? '').trim().toLowerCase())
/** Evita que 0,1 + 0,2 deje decimales sobrantes. */
export const redondo = (n: number) => String(Number(n.toFixed(8)))

function aFecha(s: string, hoy: string): string {
  if (['hoy', 'ahora'].includes(s.toLowerCase())) return hoy
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.replace('T', ' ')
}

/** Compara un dato con un valor. «valido» y «no_valido» no llegan aquí: dependen del control. */
export function probar(op: Operador, dato: Valor, con: Valor, hoy = fechaDeHoy()): boolean {
  let a = dato === null ? '' : String(dato).trim()
  let b = con === null ? '' : String(con).trim()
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
  if (NUMERO.test(a) && NUMERO.test(b) && !(op === 'igual' && (codigo(a) || codigo(b)))) orden = aNumero(a) - aNumero(b)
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

