// Informe listo para usar a partir de una tabla.
import { relacionDe } from './generador'
import { aTitulo, nuevoId, type Columna, type Tabla } from './modelo'
import { agregarGrupo, anchoUtil, crearInforme, type Elemento, type GrupoInforme, type Informe, type Papel, type TipoSeccion } from './reporte'

export interface Encargo {
  nombre: string
  titulo: string
  tabla: Tabla
  campos: string[]
  grupos: { campo: string; periodo: GrupoInforme['periodo'] }[]
  /** Campos numéricos que se suman en cada grupo y al final. */
  totales: string[]
  papel: Papel
  horizontal: boolean
  acento: string
}

const numerica = (c: Columna) => (c.tipo === 'entero' || c.tipo === 'decimal') && !c.clave && !c.referencia
/** Campos que se proponen al elegir una tabla. */
export function sugerir(t: Tabla) {
  const campos = t.columnas.filter((c) => !c.automatica && c.tipo !== 'otro').slice(0, 7)
  return { campos: campos.map((c) => c.nombre), totales: campos.filter((c) => c.tipo === 'decimal' && numerica(c)).map((c) => c.nombre) }
}
export const sumables = (t: Tabla) => t.columnas.filter(numerica).map((c) => c.nombre)

export const elemento = (tipo: Elemento['tipo'], x: number, y: number, ancho: number, alto: number, extra: Partial<Elemento> = {}): Elemento => ({ id: nuevoId(), tipo, x, y, ancho, alto, ...extra })

export function informeDesdeTabla(e: Encargo, tablas: Tabla[]): Informe {
  const r = crearInforme(e.nombre, e.titulo, e.tabla.nombre)
  Object.assign(r, { papel: e.papel, horizontal: e.horizontal })
  if (e.papel === 'recibo') r.margenes = { arriba: 12, abajo: 12, izquierda: 12, derecha: 12 }
  const ancho = anchoUtil(r)
  const estrecho = ancho < 400
  for (const g of e.grupos) {
    const relacion = relacionDe(e.tabla.columnas.find((c) => c.nombre === g.campo)!, tablas)
    agregarGrupo(r, { campo: g.campo, periodo: g.periodo, descendente: false, repetir: true, ...(relacion && { relacion }) })
  }
  const en = (t: TipoSeccion, nivel?: number) => r.secciones.find((s) => s.tipo === t && (nivel === undefined || s.nivel === nivel))!

  const titulo = en('titulo')
  titulo.alto = estrecho ? 52 : 64
  titulo.elementos.push(
    elemento('texto', 0, 0, ancho, estrecho ? 28 : 36, { texto: e.titulo, tamano: estrecho ? 18 : 24, negrita: true, color: e.acento }),
    elemento('texto', 0, estrecho ? 28 : 36, ancho, 20, { texto: '{fecha} {hora}', tamano: 11, color: '#486166' }),
  )

  // Lo que ya encabeza un grupo no se repite en cada línea, salvo las fechas agrupadas por mes o año.
  const agrupados = e.grupos.filter((g) => !g.periodo).map((g) => g.campo)
  const cols = e.campos.filter((n) => !agrupados.includes(n)).map((n) => e.tabla.columnas.find((c) => c.nombre === n)!)
  const peso = (c: Columna) => (c.referencia || c.tipo === 'texto' ? 2.2 : c.tipo === 'texto_largo' ? 3.2 : c.tipo === 'booleano' ? 0.9 : c.tipo === 'fecha_hora' ? 1.7 : 1.2)
  const hueco = 8
  const libre = ancho - hueco * Math.max(0, cols.length - 1)
  const total = cols.reduce((s, c) => s + peso(c), 0)
  const sitio = new Map<string, { x: number; ancho: number }>()
  let x = 0
  for (const c of cols) {
    const w = Math.floor((libre * peso(c)) / total)
    sitio.set(c.nombre, { x, ancho: w })
    x += w + hueco
  }
  const tamano = estrecho ? 10 : 12
  const encabezado = en('encabezado')
  const detalle = en('detalle')
  encabezado.elementos.push(elemento('recuadro', 0, 2, ancho, 26, { fondo: e.acento, grosor: 0 }))
  detalle.alto = 22
  detalle.alterno = '#f1f6f6'
  for (const c of cols) {
    const s = sitio.get(c.nombre)!
    const derecha = numerica(c) ? ({ alineacion: 'derecha' } as const) : {}
    const relacion = relacionDe(c, tablas)
    encabezado.elementos.push(elemento('texto', s.x + 4, 4, s.ancho - 8, 22, { texto: aTitulo(c.nombre), tamano, negrita: true, color: '#ffffff', ...derecha }))
    detalle.elementos.push(elemento('campo', s.x + 4, 1, s.ancho - 8, 20, { campo: c.nombre, tamano, crece: c.tipo === 'texto_largo', ...(c.tipo === 'decimal' && { formato: 'numero', decimales: 2 }), ...(relacion && { relacion }), alineacion: numerica(c) ? 'derecha' : 'izquierda' }))
  }
  const suma = (n: string, y: number) => {
    const s = sitio.get(n)
    const decimal = e.tabla.columnas.find((c) => c.nombre === n)!.tipo === 'decimal'
    return s && elemento('total', s.x + 4, y, s.ancho - 8, 20, { campo: n, calculo: 'sumar', tamano, negrita: true, alineacion: 'derecha', ...(decimal && { formato: 'numero', decimales: 2 }) })
  }
  const linea = () => elemento('linea', 0, 2, ancho, 1, { color: '#77898b' })
  // El rótulo ocupa lo que hay antes del primer total.
  const primero = Math.min(ancho, ...e.totales.map((n) => sitio.get(n)?.x ?? ancho))
  const rotulo = Math.max(120, primero - hueco)
  e.grupos.forEach((_, nivel) => {
    const g = en('grupo', nivel)
    g.alto = 28
    g.elementos.push(elemento('texto', nivel * 12, 4, ancho - nivel * 12, 22, { texto: '{grupo}', tamano: 14 - nivel, negrita: true, color: e.acento }))
    const pie = en('pie_grupo', nivel)
    pie.alto = 30
    pie.visible = e.totales.length > 0
    pie.elementos.push(linea(), elemento('texto', nivel * 12, 5, rotulo - nivel * 12, 20, { texto: 'Total {grupo}', tamano }), ...e.totales.flatMap((n) => suma(n, 5) ?? []))
  })
  const resumen = en('resumen')
  resumen.elementos.push(
    linea(), ...e.totales.flatMap((n) => suma(n, 8) ?? []),
    elemento('texto', 0, 8, 60, 20, { texto: 'Registros:', tamano }), elemento('total', 64, 8, 56, 20, { calculo: 'contar', tamano, negrita: true, alineacion: 'izquierda' }),
  )
  en('pie').elementos.push(elemento('texto', 0, 10, ancho, 18, { texto: 'Página {pagina} de {paginas}', tamano: 10, alineacion: 'derecha', color: '#486166' }))
  return r
}
