// Lee de la base de datos lo que un informe necesita.
import { fechaDeHoy, probar, valorDeTexto } from './acciones'
import { valorDeFecha } from './valores'
import { claveDe, datos } from './api'
import type { Condicion, Condiciones, Fila, Tabla, Valor } from './modelo'
import { citasDe, elementosDe, type Fuente, type Informe, type Medir } from './reporte'

/** Más registros no caben con holgura en la memoria de la ventana. */
export const REGISTROS = 200_000

/** Valor del filtro ya resuelto. Un parámetro opcional que se deja vacío no filtra. */
function resolver(l: Condicion[], parametros: Record<string, Valor>, hoy: string): Condicion[] {
  return l.flatMap((k) => {
    let vacio = false
    const v = valorDeTexto(k.valor, (n) => {
      if (n === 'fecha') return { valor: hoy, visible: hoy }
      if (!(n in parametros)) return undefined
      const p = parametros[n]
      if (p === null || p === '') vacio = true
      return { valor: p, visible: String(p ?? '') }
    })
    if (vacio) return []
    const s = String(v ?? '')
    return [{ ...k, valor: ['hoy', 'ahora'].includes(s.toLowerCase()) ? hoy : s }]
  })
}

export async function leerFuente(i: Informe, tablas: Tabla[], extra: Condiciones | null, parametros: Record<string, Valor>, alAvanzar?: (leidos: number, total: number) => void): Promise<Fuente> {
  const tabla = tablas.find((t) => t.nombre === i.tabla)
  if (!tabla) throw new Error('El informe no tiene una tabla de la que leer.')
  const ahora = new Date()
  const hoy = fechaDeHoy(ahora)
  const propias = resolver(i.filtro.lista, parametros, hoy)
  const otras = extra?.lista ?? []
  // La base de datos une todas las condiciones de la misma forma: si no coinciden, una parte se comprueba aquí.
  const alguna = (c: Condiciones | null, l: Condicion[]) => c?.unir === 'alguna' && l.length > 1
  const mixto = propias.length > 0 && otras.length > 0 && (alguna(i.filtro, propias) || alguna(extra, otras))
  const enBase = mixto || !propias.length ? otras : [...propias, ...otras]
  const unirAlguna = mixto || !propias.length ? alguna(extra, otras) : alguna(i.filtro, propias)
  const condiciones = enBase.map((k) => ({ campo: k.control, operador: k.operador, valor: k.valor }))

  let filas: Fila[] = []
  for (;;) {
    const p = await datos.listar(tabla.nombre, { condiciones, alguna: unirAlguna, limite: 1000, desplazamiento: filas.length, orden: claveDe(tabla)?.nombre })
    if (p.total > REGISTROS) throw new Error(`El informe tiene ${p.total.toLocaleString()} registros. Usa un filtro: el máximo es ${REGISTROS.toLocaleString()}.`)
    filas.push(...p.filas)
    alAvanzar?.(filas.length, p.total)
    if (!p.filas.length || filas.length >= p.total) break
  }
  if (mixto) {
    const cumple = (q: Fila) => (k: Condicion) => probar(k.operador, q[k.control] ?? null, k.valor, hoy)
    filas = filas.filter((q) => (alguna(i.filtro, propias) ? propias.some(cumple(q)) : propias.every(cumple(q))))
  }

  // Tablas relacionadas: las de los campos y las que se citan como {cliente.nombre}.
  const usos = new Map<string, Set<string>>()
  const usar = (campo: string | undefined, otra: string | undefined) => {
    if (campo && otra) usos.set(otra, (usos.get(otra) ?? new Set()).add(campo))
  }
  for (const e of elementosDe(i)) {
    usar(e.campo, e.relacion?.tabla)
    usar(e.grafico?.grupo, e.grafico?.relacion?.tabla)
  }
  for (const g of i.grupos) usar(g.campo, g.relacion?.tabla)
  for (const c of citasDe(i)) if (c.includes('.')) usar(c.split('.')[0], tabla.columnas.find((k) => k.nombre === c.split('.')[0])?.referencia ?? undefined)
  const relacionados: Fuente['relacionados'] = {}
  for (const [otra, campos] of usos) relacionados[otra] = await leerRelacionados(tablas.find((t) => t.nombre === otra), filas, campos)
  return { tabla, tablas, filas, relacionados, parametros, ahora }
}

async function leerRelacionados(t: Tabla | undefined, filas: Fila[], campos: Set<string>): Promise<Map<string, Fila>> {
  const r = new Map<string, Fila>()
  const clave = claveDe(t)?.nombre
  if (!t || !clave) return r
  const claves = new Set<Valor>()
  for (const q of filas) for (const c of campos) if (q[c] !== null && q[c] !== undefined) claves.add(q[c])
  if (claves.size <= 40) {
    for (const f of await Promise.all([...claves].map((k) => datos.obtener(t.nombre, k)))) if (f) r.set(String(f[clave]), f)
    return r
  }
  for (let n = 0; ; ) {
    const p = await datos.listar(t.nombre, { limite: 1000, desplazamiento: n, orden: clave })
    for (const f of p.filas) if (claves.has(f[clave])) r.set(String(f[clave]), f)
    n += p.filas.length
    if (!p.filas.length || n >= p.total) return r
  }
}

export const LETRA = "'IBM Plex Sans', sans-serif"
/** Mide con la misma letra de la vista previa y del PDF. Hay que esperar a que esté cargada. */
export async function medidor(): Promise<Medir> {
  const muestra = 'añŁ'
  await Promise.all(['', 'bold ', 'italic ', 'italic bold '].map((e) => document.fonts.load(`${e}16px ${LETRA}`, muestra)))
  const lienzo = document.createElement('canvas').getContext('2d')!
  const guardadas = new Map<string, number>()
  return (texto, tamano, negrita, cursiva) => {
    const clave = `${negrita ? 1 : 0}${cursiva ? 1 : 0}${texto}`
    let ancho = guardadas.get(clave)
    if (ancho === undefined) {
      // A tamaño grande y luego en proporción: sin redondeos de pantalla.
      lienzo.font = `${cursiva ? 'italic ' : ''}${negrita ? 'bold ' : ''}100px ${LETRA}`
      ancho = lienzo.measureText(texto).width / 100
      if (guardadas.size > 50_000) guardadas.clear()
      guardadas.set(clave, ancho)
    }
    return ancho * tamano
  }
}

/** Valor de un parámetro según lo que se escribió. */
export function valorParametro(texto: string, entrada: string): Valor {
  const s = texto.trim()
  if (!s) return null
  if (entrada === 'fecha') return valorDeFecha(s)
  return entrada === 'numero' ? s.replace(',', '.') : s
}
