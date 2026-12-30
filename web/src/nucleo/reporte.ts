// Informes por secciones. Primero se resuelven los datos (`desplegar`) y luego se reparten en páginas (`paginar`).
// La vista previa, la impresión y todos los archivos salen de ese mismo resultado.
// Las medidas son píxeles de 1/96 de pulgada, como en los formularios.
import { aNumero, fechaDeHoy, probar, valorDeTexto, type Lectura } from './acciones'
import { mostrar } from './api'
import type { Caja } from './geometria'
import { aTitulo, nuevoId, type Condiciones, type Entrada, type Fila, type Grafico, type Operacion, type Relacion, type Tabla, type Tipo, type Valor } from './modelo'

export const PAPELES = {
  a4: { nombre: 'A4', ancho: 794, alto: 1123 },
  carta: { nombre: 'Carta', ancho: 816, alto: 1056 },
  oficio: { nombre: 'Oficio', ancho: 816, alto: 1344 },
  a5: { nombre: 'A5', ancho: 559, alto: 794 },
  recibo: { nombre: 'Recibo de 80 mm', ancho: 302, alto: 1123 },
} as const
export type Papel = keyof typeof PAPELES

export type TipoSeccion = 'titulo' | 'encabezado' | 'grupo' | 'detalle' | 'pie_grupo' | 'resumen' | 'pie'
export type Calculo = 'sumar' | 'promedio' | 'contar' | 'minimo' | 'maximo'
export type FormatoValor = 'automatico' | 'entero' | 'numero' | 'moneda' | 'porcentaje' | 'fecha' | 'fecha_larga' | 'hora' | 'mayusculas'

/** Cambia el aspecto si se cumple la condición. */
export interface Resalte {
  condiciones: Condiciones
  color?: string
  fondo?: string
  negrita?: boolean
}

export interface Elemento extends Caja {
  id: string
  tipo: 'texto' | 'campo' | 'total' | 'formula' | 'linea' | 'recuadro' | 'imagen' | 'grafico'
  /** Texto: puede citar {campo}, {pagina}, {paginas}, {fecha}, {hora}, {grupo}, {registro} y los parámetros. */
  texto?: string
  campo?: string
  /** Si el campo guarda la clave de otra tabla, qué se lee de ella. */
  relacion?: Relacion
  calculo?: Calculo
  /** Total que crece registro a registro, en lugar del total de la sección. */
  acumulado?: boolean
  /** Fórmula: dos datos y una operación. */
  a?: string
  operacion?: Operacion
  b?: string
  formato?: FormatoValor
  decimales?: number
  simbolo?: string
  tamano?: number
  negrita?: boolean
  cursiva?: boolean
  subrayado?: boolean
  color?: string
  fondo?: string
  alineacion?: 'izquierda' | 'centro' | 'derecha'
  /** Texto largo: ocupa las líneas que necesite y empuja lo de debajo. */
  crece?: boolean
  grosor?: number
  colorBorde?: string
  vertical?: boolean
  imagen?: string
  grafico?: Grafico
  resaltes?: Resalte[]
  /** No aparece si se cumple. */
  ocultar?: Condiciones
}

export interface Seccion {
  tipo: TipoSeccion
  /** Nivel de grupo, desde 0. */
  nivel?: number
  alto: number
  visible: boolean
  fondo?: string
  /** Color de los registros pares, en el detalle. */
  alterno?: string
  saltoAntes?: boolean
  saltoDespues?: boolean
  ocultar?: Condiciones
  elementos: Elemento[]
}

export interface GrupoInforme {
  campo: string
  relacion?: Relacion
  periodo: 'dia' | 'mes' | 'anio' | null
  descendente: boolean
  /** El encabezado se repite si el grupo sigue en otra página. */
  repetir: boolean
}

/** Dato que se pide antes de abrir el informe. Se usa en los filtros y en los textos como {nombre}. */
export interface Parametro {
  nombre: string
  texto: string
  entrada: Entrada
  opciones: string[]
  inicial: string
  obligatorio: boolean
}

export interface Informe {
  id: string
  nombre: string
  titulo: string
  tabla: string | null
  papel: Papel
  horizontal: boolean
  margenes: { arriba: number; abajo: number; izquierda: number; derecha: number }
  parametros: Parametro[]
  filtro: Condiciones
  orden: { campo: string; descendente: boolean }[]
  grupos: GrupoInforme[]
  secciones: Seccion[]
}

export function medidaPapel(r: Pick<Informe, 'papel' | 'horizontal'>) {
  const { ancho, alto } = PAPELES[r.papel]
  return r.horizontal ? { ancho: alto, alto: ancho } : { ancho, alto }
}
/** Ancho entre los márgenes: es el de todas las secciones. */
export const anchoUtil = (r: Pick<Informe, 'papel' | 'horizontal' | 'margenes'>) => medidaPapel(r).ancho - r.margenes.izquierda - r.margenes.derecha

const ORDEN: TipoSeccion[] = ['titulo', 'encabezado', 'grupo', 'detalle', 'pie_grupo', 'resumen', 'pie']
/** De arriba abajo, como en el diseñador. Los pies de grupo van del nivel más interior al exterior. */
export function ordenarSecciones(l: Seccion[]): Seccion[] {
  const n = (s: Seccion) => (s.tipo === 'pie_grupo' ? -(s.nivel ?? 0) : (s.nivel ?? 0))
  return [...l].sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || n(a) - n(b))
}
export function nombreSeccion(r: Pick<Informe, 'grupos'>, s: Seccion): string {
  const g = r.grupos[s.nivel ?? 0]
  const de = g ? `: ${aTitulo(g.campo)}` : ''
  return {
    titulo: 'Encabezado del informe', encabezado: 'Encabezado de página', grupo: `Encabezado de grupo${de}`, detalle: 'Detalles',
    pie_grupo: `Pie de grupo${de}`, resumen: 'Pie del informe', pie: 'Pie de página',
  }[s.tipo]
}
export const crearSeccion = (tipo: TipoSeccion, alto: number, nivel?: number): Seccion => ({ tipo, alto, visible: true, elementos: [], ...(nivel !== undefined && { nivel }) })
export function crearInforme(nombre: string, titulo: string, tabla: string | null): Informe {
  return {
    id: nuevoId(), nombre, titulo, tabla, papel: 'carta', horizontal: false,
    margenes: { arriba: 48, abajo: 48, izquierda: 48, derecha: 48 },
    parametros: [], filtro: { unir: 'todas', lista: [] }, orden: [], grupos: [],
    secciones: [crearSeccion('titulo', 64), crearSeccion('encabezado', 32), crearSeccion('detalle', 24), crearSeccion('resumen', 40), crearSeccion('pie', 32)],
  }
}
export function agregarGrupo(r: Informe, g: GrupoInforme) {
  const nivel = r.grupos.push(g) - 1
  r.secciones = ordenarSecciones([...r.secciones, crearSeccion('grupo', 32, nivel), crearSeccion('pie_grupo', 32, nivel)])
}
export function quitarGrupo(r: Informe, nivel: number) {
  r.grupos.splice(nivel, 1)
  r.secciones = r.secciones.filter((s) => s.nivel !== nivel)
  for (const s of r.secciones) if (s.nivel !== undefined && s.nivel > nivel) s.nivel--
}

export const elementosDe = (r: Informe): Elemento[] => r.secciones.flatMap((s) => s.elementos)
/** Todo lo que los textos, fórmulas y condiciones del informe citan entre llaves o por su nombre. */
export function citasDe(r: Informe): string[] {
  const citas = new Set<string>()
  const de = (t: string | undefined) => { for (const m of (t ?? '').matchAll(/\{([^{}]+)\}/g)) citas.add(m[1]) }
  const si = (k: Condiciones | undefined) => k?.lista.forEach((q) => (citas.add(q.control), de(q.valor)))
  for (const s of r.secciones) si(s.ocultar)
  for (const e of elementosDe(r)) {
    if (e.tipo === 'texto') de(e.texto)
    if (e.tipo === 'formula') (de(e.a), de(e.b))
    si(e.ocultar)
    e.resaltes?.forEach((q) => si(q.condiciones))
  }
  for (const k of r.filtro.lista) de(k.valor)
  return [...citas]
}

// ---- Datos ----

export interface Fuente {
  tabla: Tabla | undefined
  tablas: Tabla[]
  filas: Fila[]
  /** Registros de otras tablas, por su clave: `clientes` → `7` → registro. */
  relacionados: Record<string, Map<string, Fila>>
  parametros: Record<string, Valor>
  ahora: Date
}

/** Un elemento con su contenido ya resuelto. */
export interface Pieza extends Caja {
  de: Elemento
  texto: string
  /** El dato sin dar formato: números y fechas de verdad para Excel y CSV. */
  valor: Valor
  clase: Tipo
  color?: string
  fondo?: string
  negrita?: boolean
}
export interface Tramo {
  seccion: Seccion
  piezas: Pieza[]
  /** Posición del registro en los datos, solo en el detalle. */
  registro?: number
  /** Para resolver al paginar lo que depende de la página. */
  contexto: Contexto
}
export interface Contexto {
  fila: Fila | undefined
  /** Registros a los que se refieren los totales. */
  alcance: Fila[]
  /** Los leídos hasta aquí. */
  hasta: Fila[]
  registro: number
  grupo: string
}
export interface Desplegado {
  informe: Informe
  fuente: Fuente
  tramos: Tramo[]
  encabezado?: Seccion
  pie?: Seccion
}

const tipoDe = (f: Fuente, e: Pick<Elemento, 'campo' | 'relacion'>): Tipo =>
  (e.relacion
    ? f.tablas.find((t) => t.nombre === e.relacion!.tabla)?.columnas.find((c) => c.nombre === e.relacion!.mostrar)
    : f.tabla?.columnas.find((c) => c.nombre === e.campo))?.tipo ?? 'texto'

function leerCampo(f: Fuente, fila: Fila | undefined, campo: string, relacion?: Relacion): Valor {
  const v = fila?.[campo] ?? null
  if (!relacion || v === null) return v
  return f.relacionados[relacion.tabla]?.get(String(v))?.[relacion.mostrar] ?? null
}

/** «ventas.cliente» no hace falta: basta «cliente». «cliente.ciudad» lee el campo de la tabla relacionada. */
function citado(f: Fuente, fila: Fila | undefined, nombre: string): Lectura | undefined {
  const [campo, otro] = nombre.split('.')
  const c = f.tabla?.columnas.find((k) => k.nombre === campo)
  if (!c) return undefined
  const relacion = otro && c.referencia ? { tabla: c.referencia, mostrar: otro } : undefined
  if (otro && !relacion) return undefined
  const valor = leerCampo(f, fila, campo, relacion)
  return { valor, visible: mostrar(valor, tipoDe(f, { campo, relacion })) }
}

function lector(f: Fuente, c: Contexto, pagina?: { n: number; total: number }) {
  const texto = (v: Valor): Lectura => ({ valor: v, visible: String(v ?? '') })
  return (n: string): Lectura | undefined => {
    if (n === 'pagina') return pagina && texto(pagina.n)
    if (n === 'paginas') return pagina && texto(pagina.total)
    if (n === 'fecha') return { valor: fechaDeHoy(f.ahora), visible: mostrar(fechaDeHoy(f.ahora), 'fecha') }
    if (n === 'hora') return texto(f.ahora.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))
    if (n === 'registro') return texto(c.registro)
    if (n === 'grupo') return texto(c.grupo)
    if (n in f.parametros) {
      const v = f.parametros[n]
      return { valor: v, visible: /^\d{4}-\d\d-\d\d$/.test(String(v)) ? mostrar(v, 'fecha') : String(v ?? '') }
    }
    return citado(f, c.fila, n)
  }
}

export function cumpleInforme(k: Condiciones | undefined, f: Fuente, c: Contexto): boolean {
  if (!k?.lista.length) return false
  const leer = lector(f, c)
  const una = (q: Condiciones['lista'][number]) => probar(q.operador, leer(q.control)?.valor ?? null, valorDeTexto(q.valor, leer), fechaDeHoy(f.ahora))
  return k.unir === 'todas' ? k.lista.every(una) : k.lista.some(una)
}

/** Suma con enteros: miles de importes no acumulan errores de decimales. */
function sumar(l: string[]): string {
  const dec = Math.max(0, ...l.map((s) => (s.split('.')[1] ?? '').length))
  const total = l.reduce((t, s) => {
    const [e, d = ''] = s.replace('-', '').split('.')
    const n = BigInt((e || '0') + d.padEnd(dec, '0'))
    return s.startsWith('-') ? t - n : t + n
  }, 0n)
  if (!dec) return String(total)
  const s = String(total < 0n ? -total : total).padStart(dec + 1, '0')
  return `${total < 0n ? '-' : ''}${s.slice(0, -dec)}.${s.slice(-dec)}`
}
export function calcular(calculo: Calculo, valores: Valor[]): Valor {
  const hay = valores.filter((v) => v !== null && v !== '')
  if (calculo === 'contar') return hay.length
  if (!hay.length) return calculo === 'sumar' ? 0 : null
  if (calculo === 'minimo' || calculo === 'maximo') {
    const signo = calculo === 'minimo' ? 1 : -1
    return hay.reduce((a, b) => (comparar(a, b) * signo <= 0 ? a : b))
  }
  const llanos = hay.map((v) => (/^-?\d+(\.\d+)?$/.test(String(v)) ? String(v) : null))
  const suma = llanos.every((s) => s !== null) ? Number(sumar(llanos as string[])) : hay.reduce<number>((t, v) => t + aNumero(v), 0)
  return calculo === 'sumar' ? suma : suma / hay.length
}

const colador = new Intl.Collator(undefined, { numeric: false, sensitivity: 'base' })
/** Los vacíos van primero. */
export function comparar(a: Valor, b: Valor): number {
  const va = a === null || a === ''
  const vb = b === null || b === ''
  if (va || vb) return va === vb ? 0 : va ? -1 : 1
  const na = Number(a)
  const nb = Number(b)
  return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : colador.compare(String(a), String(b))
}

const CORTE = { dia: 10, mes: 7, anio: 4 }
function claveGrupo(f: Fuente, g: GrupoInforme, fila: Fila): string {
  const v = String(leerCampo(f, fila, g.campo, g.relacion) ?? '')
  return g.periodo ? v.slice(0, CORTE[g.periodo]) : g.relacion ? `${v}\u0000${fila[g.campo] ?? ''}` : v
}
function rotuloGrupo(f: Fuente, g: GrupoInforme, fila: Fila): string {
  const v = leerCampo(f, fila, g.campo, g.relacion)
  if (v === null || v === '') return '(vacío)'
  if (!g.periodo) return mostrar(v, tipoDe(f, g))
  const [a, m, d] = String(v).slice(0, 10).split('-').map(Number)
  if (g.periodo === 'anio') return String(a)
  const s = new Intl.DateTimeFormat(undefined, g.periodo === 'mes' ? { month: 'long', year: 'numeric' } : { dateStyle: 'long' }).format(new Date(a, m - 1, g.periodo === 'mes' ? 1 : d))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function darFormato(v: Valor, clase: Tipo, e: Elemento): string {
  if (v === null || v === '') return ''
  const f = e.formato ?? 'automatico'
  if (f === 'mayusculas') return mostrar(v, clase).toUpperCase()
  if (f === 'fecha' || f === 'fecha_larga' || f === 'hora') {
    const s = String(v)
    const d = new Date(/^\d{4}-\d\d-\d\d$/.test(s) ? `${s}T00:00` : s.replace(' ', 'T'))
    if (Number.isNaN(d.getTime())) return s
    return new Intl.DateTimeFormat(undefined, f === 'hora' ? { timeStyle: 'short' } : { dateStyle: f === 'fecha' ? 'short' : 'long' }).format(d)
  }
  const n = Number(v)
  if (typeof v === 'boolean' || !Number.isFinite(n)) return mostrar(v, clase)
  if (f === 'automatico') return clase === 'entero' && e.decimales === undefined ? String(v) : clase === 'entero' || clase === 'decimal' ? numero(n, e.decimales ?? 0, e.decimales ?? 6) : mostrar(v, clase)
  const dec = f === 'entero' ? 0 : (e.decimales ?? 2)
  if (f === 'porcentaje') return `${numero(n, dec, dec)} %`
  // El signo va delante del símbolo: «-$ 5,00».
  return f === 'moneda' ? `${n < 0 ? '-' : ''}${e.simbolo ?? '$'} ${numero(Math.abs(n), dec, dec)}` : numero(n, dec, dec)
}
const numero = (n: number, min: number, max: number) => new Intl.NumberFormat(undefined, { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' as never }).format(n)

const DE_PAGINA = /\{paginas?\}/

function resolver(f: Fuente, s: Seccion, c: Contexto, pagina?: { n: number; total: number }): Pieza[] {
  const leer = lector(f, c, pagina)
  const r: Pieza[] = []
  for (const e of s.elementos) {
    if (cumpleInforme(e.ocultar, f, c)) continue
    let valor: Valor = null
    let clase: Tipo = 'texto'
    let texto = ''
    if (e.tipo === 'texto') {
      texto = (e.texto ?? '').replace(/\{([^{}]+)\}/g, (todo, n: string) => leer(n)?.visible ?? todo)
      valor = texto
    } else if (e.tipo === 'campo') {
      clase = tipoDe(f, e)
      valor = leerCampo(f, c.fila, e.campo ?? '', e.relacion)
      texto = darFormato(valor, clase, e)
    } else if (e.tipo === 'total') {
      const calculo = e.calculo ?? 'sumar'
      valor = calcular(calculo, (e.acumulado ? c.hasta : c.alcance).map((q) => (e.campo ? leerCampo(f, q, e.campo, e.relacion) : true)))
      const propio = tipoDe(f, e)
      clase = calculo === 'contar' ? 'entero' : calculo === 'promedio' ? 'decimal' : propio
      texto = darFormato(valor, clase, e)
    } else if (e.tipo === 'formula') {
      clase = 'decimal'
      valor = operar(e, leer)
      texto = darFormato(valor, clase, e)
    }
    const resalte = e.resaltes?.find((q) => cumpleInforme(q.condiciones, f, c))
    r.push({ de: e, x: e.x, y: e.y, ancho: e.ancho, alto: e.alto, texto, valor, clase, color: resalte?.color ?? e.color, fondo: resalte?.fondo ?? e.fondo, negrita: resalte?.negrita ?? e.negrita })
  }
  return r
}

/** Con un dato vacío, no numérico o una división entre cero, el resultado queda vacío: un registro no debe impedir el informe. */
function operar(e: Elemento, leer: (n: string) => Lectura | undefined): Valor {
  try {
    const [va, vb] = [e.a ?? '', e.b ?? ''].map((t) => valorDeTexto(t, leer))
    if (va === null || va === '' || vb === null || vb === '') return null
    const [a, b] = [aNumero(va), aNumero(vb)]
    const n = { '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': (a * b) / 100 }[e.operacion ?? '*']
    return Number.isFinite(n) ? Number(n.toFixed(6)) : null
  } catch {
    return null
  }
}

/** Todas las secciones con sus datos, en orden y sin repartir en páginas. */
export function desplegar(informe: Informe, fuente: Fuente): Desplegado {
  const f = fuente
  const seccion = (t: TipoSeccion, nivel?: number) => informe.secciones.find((s) => s.tipo === t && s.visible && (nivel === undefined || s.nivel === nivel))
  const filas = [...f.filas].sort((a, b) => {
    for (const g of informe.grupos) {
      const n = comparar(claveGrupo(f, g, a), claveGrupo(f, g, b))
      if (n) return g.descendente ? -n : n
    }
    for (const o of informe.orden) {
      const n = comparar(a[o.campo] ?? null, b[o.campo] ?? null)
      if (n) return o.descendente ? -n : n
    }
    return 0
  })
  const tramos: Tramo[] = []
  const poner = (s: Seccion | undefined, contexto: Contexto, registro?: number) => {
    if (!s || cumpleInforme(s.ocultar, f, contexto)) return
    tramos.push({ seccion: s, piezas: resolver(f, s, contexto), contexto, ...(registro !== undefined && { registro }) })
  }
  const general = (fila: Fila | undefined, hasta: Fila[]): Contexto => ({ fila, alcance: filas, hasta, registro: hasta.length, grupo: '' })
  poner(seccion('titulo'), general(filas[0], []))

  const claves = filas.map((q) => informe.grupos.map((g) => claveGrupo(f, g, q)))
  /** Primer registro que ya no pertenece al grupo de `i` en ese nivel. */
  const fin = (i: number, nivel: number) => {
    let j = i + 1
    while (j < filas.length && claves[j].slice(0, nivel + 1).every((k, n) => k === claves[i][n])) j++
    return j
  }
  const detalle = seccion('detalle')
  const recorrer = (desde: number, hasta: number, nivel: number) => {
    if (nivel === informe.grupos.length) {
      const alcance = filas.slice(desde, hasta)
      const grupo = nivel ? rotuloGrupo(f, informe.grupos[nivel - 1], filas[desde]) : ''
      for (let i = desde; i < hasta; i++) poner(detalle, { fila: filas[i], alcance, hasta: filas.slice(desde, i + 1), registro: i + 1, grupo }, i)
      return
    }
    for (let i = desde; i < hasta; ) {
      const j = fin(i, nivel)
      const grupo = rotuloGrupo(f, informe.grupos[nivel], filas[i])
      const alcance = filas.slice(i, j)
      poner(seccion('grupo', nivel), { fila: filas[i], alcance, hasta: [], registro: i + 1, grupo })
      recorrer(i, j, nivel + 1)
      poner(seccion('pie_grupo', nivel), { fila: filas[j - 1], alcance, hasta: alcance, registro: j, grupo })
      i = j
    }
  }
  if (filas.length) recorrer(0, filas.length, 0)
  poner(seccion('resumen'), general(filas.at(-1), filas))
  return { informe, fuente, tramos, encabezado: seccion('encabezado'), pie: seccion('pie') }
}

// ---- Páginas ----

/** Ancho de un texto en píxeles. */
export type Medir = (texto: string, tamano: number, negrita: boolean, cursiva: boolean) => number

export type Trazo =
  | { que: 'texto'; x: number; /** Línea base. */ y: number; ancho: number; texto: string; tamano: number; negrita: boolean; cursiva: boolean; subrayado: boolean; color: string; alineacion: 'izquierda' | 'centro' | 'derecha' }
  | { que: 'recuadro'; x: number; y: number; ancho: number; alto: number; fondo?: string; borde?: string; grosor: number }
  | { que: 'imagen'; x: number; y: number; ancho: number; alto: number; imagen: string }
  | { que: 'grafico'; x: number; y: number; ancho: number; alto: number; elemento: Elemento; filas: Fila[] }
export interface Pagina {
  ancho: number
  alto: number
  trazos: Trazo[]
}

export const INTERLINEA = 1.3
export const TAMANO = 12
const TINTA = '#1d2529'

/** Reparte un texto en líneas. Una palabra más ancha que el espacio se corta. */
export function partir(texto: string, ancho: number, mide: (s: string) => number): string[] {
  const r: string[] = []
  for (const parrafo of texto.split('\n')) {
    let linea = ''
    for (let palabra of parrafo.split(' ')) {
      const junta = linea ? `${linea} ${palabra}` : palabra
      if (mide(junta) <= ancho) {
        linea = junta
        continue
      }
      if (linea) r.push(linea)
      while (palabra.length > 1 && mide(palabra) > ancho) {
        let n = 1
        while (n < palabra.length && mide(palabra.slice(0, n + 1)) <= ancho) n++
        r.push(palabra.slice(0, n))
        palabra = palabra.slice(n)
      }
      linea = palabra
    }
    r.push(linea)
  }
  return r
}
function recortar(texto: string, ancho: number, mide: (s: string) => number): string {
  if (mide(texto) <= ancho) return texto
  let n = texto.length
  while (n > 0 && mide(`${texto.slice(0, n)}…`) > ancho) n--
  return `${texto.slice(0, n)}…`
}

/** Dibuja una sección desde su propio origen. Los textos que crecen empujan lo que tienen debajo. */
function dibujar(s: Seccion, piezas: Pieza[], alcance: Fila[], ancho: number, medir: Medir): { trazos: Trazo[]; alto: number } {
  const trazos: Trazo[] = []
  const crecidos: { fondo: number; extra: number }[] = []
  let alto = s.alto
  for (const p of [...piezas].sort((a, b) => a.y - b.y)) {
    const e = p.de
    const baja = Math.max(0, ...crecidos.filter((q) => q.fondo <= p.y).map((q) => q.extra))
    const y = p.y + baja
    let altoPieza = p.alto
    if (e.tipo === 'linea') {
      const g = e.grosor ?? 1
      trazos.push({ que: 'recuadro', x: p.x, y, ancho: e.vertical ? g : p.ancho, alto: e.vertical ? p.alto : g, fondo: p.color ?? TINTA, grosor: 0 })
    } else if (e.tipo === 'recuadro') {
      trazos.push({ que: 'recuadro', x: p.x, y, ancho: p.ancho, alto: p.alto, fondo: p.fondo, borde: e.colorBorde ?? TINTA, grosor: e.grosor ?? 1 })
    } else if (e.tipo === 'imagen') {
      if (e.imagen) trazos.push({ que: 'imagen', x: p.x, y, ancho: p.ancho, alto: p.alto, imagen: e.imagen })
    } else if (e.tipo === 'grafico') {
      trazos.push({ que: 'grafico', x: p.x, y, ancho: p.ancho, alto: p.alto, elemento: e, filas: alcance })
    } else {
      const tamano = e.tamano ?? TAMANO
      const paso = tamano * INTERLINEA
      const letra = { tamano, negrita: !!p.negrita, cursiva: !!e.cursiva }
      const mide = (t: string) => medir(t, tamano, letra.negrita, letra.cursiva)
      let lineas = partir(p.texto, p.ancho, mide)
      const caben = Math.max(1, Math.floor((p.alto + 1) / paso))
      if (e.crece) altoPieza = Math.max(p.alto, Math.ceil(lineas.length * paso))
      else if (lineas.length > caben) lineas = [...lineas.slice(0, caben - 1), recortar(lineas.slice(caben - 1).join(' '), p.ancho, mide)]
      if (p.fondo) trazos.push({ que: 'recuadro', x: p.x, y, ancho: p.ancho, alto: altoPieza, fondo: p.fondo, grosor: 0 })
      // Una sola línea queda centrada en su caja, como en el diseñador.
      const arriba = lineas.length === 1 ? Math.max(0, (p.alto - paso) / 2) : 0
      const numerico = p.clase === 'entero' || p.clase === 'decimal'
      lineas.forEach((texto, i) => {
        if (texto)
          trazos.push({ que: 'texto', x: p.x, y: y + arriba + i * paso + tamano, ancho: p.ancho, texto, ...letra, subrayado: !!e.subrayado, color: p.color ?? TINTA, alineacion: e.alineacion ?? (numerico ? 'derecha' : 'izquierda') })
      })
    }
    if (altoPieza > p.alto) crecidos.push({ fondo: p.y + p.alto, extra: baja + altoPieza - p.alto })
    alto = Math.max(alto, y + altoPieza + (altoPieza > p.alto ? Math.max(0, s.alto - p.y - p.alto) : 0))
  }
  if (s.fondo) trazos.unshift({ que: 'recuadro', x: 0, y: 0, ancho, alto, fondo: s.fondo, grosor: 0 })
  return { trazos, alto }
}

/** Trozo de un dibujo más alto que la página. Las líneas de texto no se parten. */
function trozo(l: Trazo[], desde: number, hasta: number): Trazo[] {
  return l.flatMap((t): Trazo[] => {
    if (t.que === 'texto') return t.y > desde && t.y <= hasta ? [{ ...t, y: t.y - desde }] : []
    const a = Math.max(t.y, desde)
    const b = Math.min(t.y + t.alto, hasta)
    if (t.que === 'recuadro') return b > a ? [{ ...t, y: a - desde, alto: b - a }] : []
    return t.y >= desde && t.y < hasta ? [{ ...t, y: t.y - desde }] : []
  })
}

export const PAGINAS = 5000

export function paginar(d: Desplegado, medir: Medir): Pagina[] {
  const r = d.informe
  const papel = medidaPapel(r)
  const ancho = anchoUtil(r)
  const fondo = papel.alto - r.margenes.abajo - (d.pie?.alto ?? 0)
  const tope = r.margenes.arriba
  const hojas: { trazos: Trazo[]; filas: Fila[]; contexto: Contexto; encabezadoEn?: number }[] = []
  const vacio: Contexto = { fila: undefined, alcance: [], hasta: [], registro: 0, grupo: '' }
  let y = tope
  const hoja = () => hojas[hojas.length - 1]
  const mover = (l: Trazo[], dy: number) => l.map((t) => ({ ...t, x: t.x + r.margenes.izquierda, y: t.y + dy }))
  const nueva = () => {
    if (hojas.length >= PAGINAS) throw new Error(`El informe pasa de ${PAGINAS} páginas. Usa un filtro para reducirlo.`)
    hojas.push({ trazos: [], filas: [], contexto: hojas.length ? hoja().contexto : vacio })
    y = tope
  }
  // El encabezado de página se reserva aquí y se dibuja al final, cuando ya se sabe cuántas páginas hay.
  const encabezar = () => {
    if (!d.encabezado || hoja().encabezadoEn !== undefined) return
    hoja().encabezadoEn = y
    y += d.encabezado.alto
  }
  const abiertos: Tramo[] = []
  let util = false // ya hay algo en la página, aparte de encabezados
  const saltar = (repetir: boolean) => {
    nueva()
    encabezar()
    util = false
    if (!repetir) return
    for (const g of abiertos) if (g && r.grupos[g.seccion.nivel!]?.repetir) estampar(dibujar(g.seccion, g.piezas, g.contexto.alcance, ancho, medir), g)
  }
  const estampar = (q: { trazos: Trazo[]; alto: number }, t: Tramo) => {
    if (y + q.alto <= fondo + 0.5) {
      hoja().trazos.push(...mover(q.trazos, y))
      y += q.alto
    } else {
      // No cabe ni en una página entera: se reparte entre varias.
      for (let desde = 0; desde < q.alto; ) {
        const alto = Math.max(24, fondo - y)
        // El corte se adelanta para que una línea de texto no quede a medias.
        let hasta = desde + alto
        for (const k of q.trazos) if (k.que === 'texto' && k.y - k.tamano < hasta && k.y + k.tamano * 0.3 > hasta) hasta = Math.min(hasta, Math.max(desde + 1, k.y - k.tamano))
        hoja().trazos.push(...mover(trozo(q.trazos, desde, hasta), y))
        desde = hasta
        if (desde < q.alto) {
          nueva()
          encabezar()
        } else y += Math.min(alto, q.alto - (hasta - alto))
      }
    }
    hoja().contexto = t.contexto
    if (t.registro !== undefined && t.contexto.fila) hoja().filas.push(t.contexto.fila)
  }

  nueva()
  d.tramos.forEach((t, i) => {
    const s = t.seccion
    if (s.tipo !== 'titulo') encabezar()
    if (s.tipo === 'grupo') abiertos.length = s.nivel!
    const pintada = t.registro !== undefined && s.alterno && t.registro % 2 ? { ...s, fondo: s.alterno } : s
    const q = dibujar(pintada, t.piezas, t.contexto.alcance, ancho, medir)
    // Un encabezado de grupo no se queda solo al final de la página: baja con lo que le sigue.
    let junto = q.alto
    if (s.tipo === 'grupo')
      for (let k = i + 1; k < d.tramos.length && d.tramos[k].seccion.tipo !== 'pie_grupo'; k++) {
        junto += d.tramos[k].seccion.alto
        if (d.tramos[k].seccion.tipo === 'detalle') break
      }
    const cabe = y + Math.min(junto, fondo - tope) <= fondo + 0.5
    if (util && (s.saltoAntes || !cabe)) saltar(s.tipo !== 'grupo' || s.nivel! > 0)
    estampar(q, t)
    util = true
    if (s.tipo === 'grupo') abiertos[s.nivel!] = t
    if (s.tipo === 'pie_grupo') abiertos.length = s.nivel!
    if (s.saltoDespues && i < d.tramos.length - 1) saltar(s.tipo !== 'pie_grupo' || s.nivel! > 0)
  })
  encabezar()

  return hojas.map((h, i) => {
    const pagina = { n: i + 1, total: hojas.length }
    // En la página, los totales son los de sus propios registros.
    const contexto = { ...h.contexto, fila: h.filas[0] ?? h.contexto.fila, alcance: h.filas }
    const suelta = (s: Seccion, donde: number) => (cumpleInforme(s.ocultar, d.fuente, contexto) ? [] : mover(dibujar(s, resolver(d.fuente, s, contexto, pagina), h.filas, ancho, medir).trazos, donde))
    const trazos = [
      ...(d.encabezado && h.encabezadoEn !== undefined ? suelta(d.encabezado, h.encabezadoEn) : []),
      // Fuera del encabezado y del pie, {pagina} se conoce ahora.
      ...h.trazos.map((t) => (t.que === 'texto' && DE_PAGINA.test(t.texto) ? { ...t, texto: t.texto.replaceAll('{paginas}', String(pagina.total)).replaceAll('{pagina}', String(pagina.n)) } : t)),
      ...(d.pie ? suelta(d.pie, fondo) : []),
    ]
    return { ...papel, trazos }
  })
}
