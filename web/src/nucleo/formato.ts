// Formato de las cajas de texto y comprobación de los valores.
import { comparar, leerNumero } from './decimal'
import type { Aspecto, Control, Regla, Valor } from './modelo'

const TOKEN: Record<string, RegExp> = { '0': /\d/, L: /\p{L}/u, A: /[\p{L}\d]/u }

/** Encaja lo escrito en la máscara: «V12345678» en «L-00.000.000» da «V-12.345.678». */
export function enmascarar(mascara: string, texto: string): string {
  let i = 0
  let r = ''
  for (const m of mascara) {
    const regla = TOKEN[m]
    if (!regla) {
      if (i >= texto.length) return r
      if (texto[i] === m) i++
      r += m
      continue
    }
    while (i < texto.length && !regla.test(texto[i])) i++
    if (i >= texto.length) {
      // Sin más caracteres, los signos fijos del final sobran.
      while (r && !/[\p{L}\d]$/u.test(r)) r = r.slice(0, -1)
      return r
    }
    r += texto[i++]
  }
  return r
}

const FUERA: Partial<Record<NonNullable<Control['formato']>, RegExp>> = {
  solo_texto: /[^\p{L}\p{M}\s.'’-]/gu,
  solo_numeros: /\D/g,
  alfanumerico: /[^\p{L}\p{M}\d]/gu,
  telefono: /[^\d+()\s-]/g,
  correo: /\s/g,
}

/** Lo que queda de lo escrito según el formato de la caja. */
export function limpiar(c: Control, texto: string): string {
  let s = texto
  if (c.formato === 'mascara' && c.mascara) s = enmascarar(c.mascara, s)
  else if (c.formato && FUERA[c.formato]) s = s.replace(FUERA[c.formato]!, '')
  if (c.mayusculas) s = c.mayusculas === 'mayusculas' ? s.toUpperCase() : s.toLowerCase()
  return c.largo ? s.slice(0, c.largo) : s
}

/** Motivo por el que un valor no se puede guardar, o `null` si está bien. Un dato vacío solo incumple si es obligatorio. */
export function fallo(c: Control, v: Valor, cumple: (r: Regla) => boolean = () => true): string | null {
  if (v === null || !String(v).trim()) return c.obligatorio ? c.avisoVacio || 'Este dato es obligatorio.' : null
  const malo = deFormato(c, v)
  if (malo) return c.avisoInvalido || malo
  const regla = c.reglas?.find((r) => !cumple(r))
  return regla ? regla.texto || c.avisoInvalido || 'El valor no es válido.' : null
}

function deFormato(c: Control, v: Valor): string | null {
  const s = String(v)
  if (c.tipo === 'texto') {
    if (c.formato === 'correo' && !/^[^@\s]+@[^@\s]+\.[^@\s.]+$/.test(s)) return 'El correo no es válido.'
    if (c.formato === 'mascara' && c.mascara && s.length !== c.mascara.length) return `Falta completar el dato: ${c.mascara}`
  }
  if (c.tipo === 'numero') {
    const n = leerNumero(s) ?? 0
    if (c.minimo !== undefined && comparar(n, c.minimo) < 0) return `El valor mínimo es ${c.minimo}.`
    if (c.maximo !== undefined && comparar(n, c.maximo) > 0) return `El valor máximo es ${c.maximo}.`
  }
  return null
}

const BORDES = { ninguno: 'none', solido: 'solid', guiones: 'dashed', puntos: 'dotted', doble: 'double', hundido: 'inset', relieve: 'outset' }
const LADOS = { izquierda: ['left', 'flex-start'], centro: ['center', 'center'], derecha: ['right', 'flex-end'] }
const SOMBRAS = { ninguna: 'none', suave: '0 2px 8px rgb(0 0 0 / 0.18)', fuerte: '0 8px 24px rgb(0 0 0 / 0.32)' }

/** CSS del aspecto elegido. Lo que no se indica no se toca. */
export function estilo(a: Aspecto | undefined, cursor?: string): string {
  const r: string[] = []
  if (cursor) r.push(`cursor:${cursor}`)
  if (!a) return r.join(';')
  if (a.colorTexto) r.push(`color:${a.colorTexto}`)
  if (a.colorFondo) r.push(`background-color:${a.colorFondo}`)
  if (a.fuente) r.push(`font-family:${a.fuente}`)
  if (a.tamano) r.push(`font-size:${a.tamano}px`, 'line-height:1.35')
  if (a.negrita !== undefined) r.push(`font-weight:${a.negrita ? 700 : 400}`)
  if (a.cursiva) r.push('font-style:italic')
  if (a.subrayado) r.push('text-decoration:underline')
  if (a.alineacion) r.push(`text-align:${LADOS[a.alineacion][0]}`, `justify-content:${LADOS[a.alineacion][1]}`)
  if (a.borde) r.push(`border-style:${BORDES[a.borde]}`, `border-width:${a.anchoBorde ?? (a.borde === 'doble' ? 3 : 1)}px`)
  else if (a.anchoBorde !== undefined) r.push(`border-style:solid;border-width:${a.anchoBorde}px`)
  if (a.colorBorde) r.push(`border-color:${a.colorBorde}`)
  if (a.redondeo !== undefined) r.push(`border-radius:${a.redondeo}px`)
  if (a.sombra) r.push(`box-shadow:${SOMBRAS[a.sombra]}`)
  if (a.opacidad !== undefined) r.push(`opacity:${a.opacidad / 100}`)
  if (a.relleno !== undefined) r.push(`padding:${a.relleno}px`)
  return r.join(';')
}

/** «Ctrl+N» coincide con la tecla pulsada. */
export function esAtajo(atajo: string, e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
  const partes = atajo.toLowerCase().split('+').map((p) => p.trim())
  const tecla = { supr: 'delete', intro: 'enter', esc: 'escape' }[partes.at(-1)!] ?? partes.at(-1)!
  const tiene = (...n: string[]) => n.some((k) => partes.slice(0, -1).includes(k))
  return (
    e.key.toLowerCase() === tecla && (e.ctrlKey || e.metaKey) === tiene('ctrl', 'control') && e.altKey === tiene('alt') &&
    e.shiftKey === tiene('mayús', 'mayus', 'shift')
  )
}
