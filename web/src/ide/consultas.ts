// Consultas visuales: se guardan en el proyecto y VisualCarf las publica en la base como vistas.
import { claveDe } from '../nucleo/api'
import { nuevoId, type Calculo, type Consulta, type FuenteConsulta, type Periodo, type SalidaConsulta, type Tabla, type Tipo } from '../nucleo/modelo'

export const CALCULOS: [Calculo, string][] = [['contar', 'Contar'], ['sumar', 'Sumar'], ['promedio', 'Promedio'], ['minimo', 'Mínimo'], ['maximo', 'Máximo']]
export const PERIODOS: [Periodo, string][] = [['dia', 'Por día'], ['mes', 'Por mes'], ['anio', 'Por año']]

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const libre = (base: string, usados: string[]) => {
  let n = base
  for (let i = 2; usados.some((u) => igual(u, n)); i++) n = `${base}${i}`
  return n
}

export const nombreConsulta = (base: string, consultas: Consulta[], tablas: Tabla[]) => libre(base, [...consultas, ...tablas].map((o) => o.nombre))

export const crearConsulta = (nombre: string): Consulta =>
  ({ id: nuevoId(), nombre, fuentes: [], campos: [], filtros: [], alguna: false, orden: [], limite: 0, distintos: false, version: 0 })

/** Une una tabla con alguna de las anteriores, por la relación que tengan. */
export function unir(c: Consulta, i: number, tablas: Tabla[]) {
  const f = c.fuentes[i]
  const t = tablas.find((t) => t.nombre === f.tabla)
  if (i === 0) return void delete f.union
  for (const otra of c.fuentes.slice(0, i)) {
    const o = tablas.find((t) => t.nombre === otra.tabla)
    const suya = o?.columnas.find((k) => k.referencia === f.tabla)
    // Un registro sin ese dato opcional no desaparece de la consulta.
    if (suya && claveDe(t)) return void (f.union = { campo: claveDe(t)!.nombre, con: otra.id, con_campo: suya.nombre, todos: !suya.obligatoria })
    const propia = t?.columnas.find((k) => k.referencia === otra.tabla)
    if (propia && claveDe(o)) return void (f.union = { campo: propia.nombre, con: otra.id, con_campo: claveDe(o)!.nombre, todos: false })
  }
  f.union = { campo: '', con: c.fuentes[0].id, con_campo: '', todos: false }
}

export function agregarFuente(c: Consulta, tabla: string, tablas: Tabla[]): FuenteConsulta {
  c.fuentes.push({ id: nuevoId(), tabla })
  unir(c, c.fuentes.length - 1, tablas)
  return c.fuentes.at(-1)!
}

export function quitarFuente(c: Consulta, id: string, tablas: Tabla[]) {
  for (const s of c.campos.filter((s) => s.de === id)) quitarSalida(c, s)
  c.filtros = c.filtros.filter((f) => f.de !== id)
  c.fuentes = c.fuentes.filter((f) => f.id !== id)
  // Las que dependían de ella buscan otra a la que unirse.
  c.fuentes.forEach((f, i) => {
    if (i === 0 || f.union?.con === id || !f.union) unir(c, i, tablas)
  })
}

/** Nombre de la tabla en la consulta; si está dos veces, con su número. */
export function nombreFuente(c: Consulta, id: string): string {
  const f = c.fuentes.find((f) => f.id === id)
  if (!f) return ''
  const mismas = c.fuentes.filter((o) => o.tabla === f.tabla)
  return mismas.length > 1 ? `${f.tabla} (${mismas.indexOf(f) + 1})` : f.tabla
}

export function agregarSalida(c: Consulta, de: string, campo: string, extra: Partial<SalidaConsulta> = {}) {
  const tabla = c.fuentes.find((f) => f.id === de)?.tabla ?? ''
  const usados = c.campos.map((s) => s.nombre)
  const base = extra.total === 'contar' && !campo ? 'cantidad' : campo
  const nombre = usados.some((u) => igual(u, base)) ? libre(`${base}_${tabla}`, usados) : base
  c.campos.push({ de, campo, nombre, ...extra })
}
export function quitarSalida(c: Consulta, s: SalidaConsulta) {
  c.campos = c.campos.filter((o) => o !== s && !(o.nombre === s.nombre && o.de === s.de))
  c.orden = c.orden.filter((o) => o.nombre !== s.nombre)
}
/** Cambia el nombre de una columna del resultado. Devuelve por qué no se puede. */
export function renombrarSalida(c: Consulta, s: SalidaConsulta, nombre: string): string {
  if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nombre)) return 'Usa letras, números y guion bajo, empezando por letra.'
  if (c.campos.some((o) => o !== s && o.nombre !== s.nombre && igual(o.nombre, nombre))) return `Ya hay una columna que se llama «${nombre}».`
  for (const o of c.orden) if (o.nombre === s.nombre) o.nombre = nombre
  s.nombre = nombre
  return ''
}

export const conTotales = (c: Consulta) => c.campos.some((s) => s.total) || c.filtros.some((f) => f.total)
export const calculosDe = (tipo: Tipo | undefined) =>
  CALCULOS.filter(([k]) => k === 'contar' || tipo === 'entero' || tipo === 'decimal' || ((k === 'minimo' || k === 'maximo') && !!tipo?.startsWith('fecha')))

/** Sin la versión, que no es parte de lo que se consulta. */
const contenido = ({ version: _, ...c }: Consulta) => JSON.stringify(c)
/** Cada cambio lleva un número mayor: una aplicación antigua no repone su consulta sobre la de una más nueva. */
export function sellar(antes: Consulta[], ahora: Consulta[], hora = Date.now()) {
  for (const c of ahora) {
    const a = antes.find((o) => o.id === c.id)
    if (a && contenido(a) === contenido(c)) c.version = a.version
    else c.version = Math.max(hora, (a?.version ?? 0) + 1, c.version)
  }
}
