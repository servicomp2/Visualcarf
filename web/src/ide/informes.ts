// Opciones del diseñador de informes: lo que se puede insertar, citar y cambiar.
import { relacionDe } from '../nucleo/generador'
import type { Caja } from '../nucleo/geometria'
import { aTitulo, type Entrada, type Proyecto, type Tabla, type Tipo } from '../nucleo/modelo'
import { FORMATOS } from '../nucleo/exportar'
import { medidaPapel, PAPELES, type Calculo, type Elemento, type Informe, type Seccion } from '../nucleo/reporte'
import type { Fila } from './filas'

export { aTitulo }
export const seTocanCajas = (a: Caja, b: Caja) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto

export const CALCULOS: [Calculo, string][] = [['sumar', 'Suma'], ['promedio', 'Promedio'], ['contar', 'Cantidad'], ['minimo', 'Mínimo'], ['maximo', 'Máximo']]
export const PERIODOS: [string, string][] = [['', 'Cada valor'], ['dia', 'Por día'], ['mes', 'Por mes'], ['anio', 'Por año']]
export const MODOS: [string, string][] = [['ver', 'Ver en pantalla'], ['imprimir', 'Imprimir'], ...Object.entries(FORMATOS).map(([k, f]) => [k, `Guardar como ${f.nombre}`] as [string, string])]
/** Piezas de la caja de herramientas. */
export interface PiezaInforme {
  id: string
  nombre: string
  icono: string
  ancho: number
  alto: number
  extra: Partial<Elemento> & Pick<Elemento, 'tipo'>
}
export const PIEZAS_INFORME: { categoria: string; piezas: PiezaInforme[] }[] = [
  { categoria: 'Elementos', piezas: [
    { id: 'texto', nombre: 'Texto', icono: 'etiqueta', ancho: 160, alto: 20, extra: { tipo: 'texto', texto: 'Texto' } },
    { id: 'total', nombre: 'Total', icono: 'suma', ancho: 120, alto: 20, extra: { tipo: 'total', calculo: 'contar', negrita: true } },
    { id: 'formula', nombre: 'Fórmula', icono: 'formula', ancho: 120, alto: 20, extra: { tipo: 'formula', a: '', operacion: '*', b: '', formato: 'numero', decimales: 2 } },
    { id: 'linea', nombre: 'Línea', icono: 'separador', ancho: 240, alto: 1, extra: { tipo: 'linea', grosor: 1 } },
    { id: 'linea_vertical', nombre: 'Línea vertical', icono: 'linea_vertical', ancho: 1, alto: 40, extra: { tipo: 'linea', vertical: true, grosor: 1 } },
    { id: 'recuadro', nombre: 'Recuadro', icono: 'recuadro', ancho: 200, alto: 48, extra: { tipo: 'recuadro', grosor: 1 } },
    { id: 'imagen', nombre: 'Imagen', icono: 'imagen', ancho: 96, alto: 64, extra: { tipo: 'imagen' } },
    { id: 'grafico', nombre: 'Gráfico', icono: 'grafico', ancho: 400, alto: 220, extra: { tipo: 'grafico', grafico: { forma: 'barras', grupo: '', periodo: null, calculo: 'contar', campo: null, porValor: false, limite: 12, cadaSegundos: 0 } } },
  ] },
  { categoria: 'Campos especiales', piezas: [
    { id: 'pagina_n', nombre: 'Página N de M', icono: 'reporte', ancho: 140, alto: 20, extra: { tipo: 'texto', texto: 'Página {pagina} de {paginas}' } },
    { id: 'pagina', nombre: 'Número de página', icono: 'reporte', ancho: 48, alto: 20, extra: { tipo: 'texto', texto: '{pagina}' } },
    { id: 'fecha', nombre: 'Fecha de impresión', icono: 'fecha', ancho: 100, alto: 20, extra: { tipo: 'texto', texto: '{fecha}' } },
    { id: 'hora', nombre: 'Hora de impresión', icono: 'hora', ancho: 80, alto: 20, extra: { tipo: 'texto', texto: '{hora}' } },
    { id: 'registro', nombre: 'Número de registro', icono: 'solo_numeros', ancho: 48, alto: 20, extra: { tipo: 'texto', texto: '{registro}' } },
    { id: 'grupo', nombre: 'Nombre del grupo', icono: 'categorias', ancho: 240, alto: 22, extra: { tipo: 'texto', texto: '{grupo}', negrita: true, tamano: 14 } },
  ] },
]
export const piezaInforme = (id: string) => PIEZAS_INFORME.flatMap((g) => g.piezas).find((p) => p.id === id)

export interface DatoInforme {
  nombre: string
  tipo: Tipo
}
/** Campos de la tabla y, detrás, los de las tablas a las que apunta: «cliente.ciudad». */
export function datosDe(i: Informe, tablas: Tabla[]): { propios: DatoInforme[]; ajenos: { campo: string; tabla: string; campos: DatoInforme[] }[] } {
  const t = tablas.find((t) => t.nombre === i.tabla)
  const propios = (t?.columnas ?? []).map((c) => ({ nombre: c.nombre, tipo: c.tipo }))
  const ajenos = (t?.columnas ?? []).flatMap((c) => {
    const o = c.referencia && tablas.find((q) => q.nombre === c.referencia)
    return o ? [{ campo: c.nombre, tabla: o.nombre, campos: o.columnas.filter((k) => !k.clave).map((k) => ({ nombre: k.nombre, tipo: k.tipo })) }] : []
  })
  return { propios, ajenos }
}
const DE_ENTRADA: Partial<Record<Entrada, Tipo>> = { numero: 'decimal', fecha: 'fecha' }
/** Todo lo que se puede comparar en una condición del informe. */
export function comparables(i: Informe, tablas: Tabla[]): DatoInforme[] {
  const { propios, ajenos } = datosDe(i, tablas)
  return [...propios, ...ajenos.flatMap((a) => a.campos.map((c) => ({ nombre: `${a.campo}.${c.nombre}`, tipo: c.tipo }))), ...i.parametros.map((p) => ({ nombre: p.nombre, tipo: DE_ENTRADA[p.entrada] ?? 'texto' }))]
}
export type Citas = [string, [string, string][]][]
/** Lo que se puede insertar en un texto o una fórmula. */
export function citas(i: Informe, tablas: Tabla[], soloParametros = false): Citas {
  const { propios, ajenos } = datosDe(i, tablas)
  const parametros: Citas = i.parametros.length ? [['Datos que se piden', i.parametros.map((p) => [p.nombre, p.nombre])]] : []
  if (soloParametros) return [...parametros, ['Del programa', [['fecha', 'La fecha de hoy']]]]
  return [
    ['Campos', propios.map((c) => [c.nombre, c.nombre])],
    ...ajenos.map((a) => [`De ${a.tabla}`, a.campos.map((c) => [`${a.campo}.${c.nombre}`, `${a.campo}.${c.nombre}`])] as Citas[number]),
    ...parametros,
    ['Del informe', [['grupo', 'Nombre del grupo'], ['registro', 'Número de registro'], ['pagina', 'Página'], ['paginas', 'Total de páginas'], ['fecha', 'Fecha'], ['hora', 'Hora']]],
  ]
}

const NOMBRE_TIPO: Record<Elemento['tipo'], string> = { texto: 'Texto', campo: 'Campo', total: 'Total', formula: 'Fórmula', linea: 'Línea', recuadro: 'Recuadro', imagen: 'Imagen', grafico: 'Gráfico' }
export function nombreElemento(e: Elemento): string {
  const de = e.tipo === 'texto' ? e.texto : e.tipo === 'grafico' ? e.grafico?.grupo : e.campo
  return `${NOMBRE_TIPO[e.tipo]}${de ? `: ${de.length > 28 ? `${de.slice(0, 27)}…` : de}` : ''}`
}

const FORMATOS_VALOR: [string, string][] = [
  ['automatico', 'Automático'], ['entero', 'Número entero'], ['numero', 'Número con decimales'], ['moneda', 'Moneda'], ['porcentaje', 'Porcentaje'],
  ['fecha', 'Fecha corta'], ['fecha_larga', 'Fecha larga'], ['hora', 'Hora'], ['mayusculas', 'En mayúsculas'],
]
const OPERADORES: [string, string][] = [['+', 'más'], ['-', 'menos'], ['*', 'por'], ['/', 'entre'], ['%', '% de']]
type Poner = (id: string, nombre: string, tipo: Fila<any>['tipo'], ayuda: string, extra?: Partial<Fila<any>>) => void
const filas = (hacer: (en: (cat: string) => Poner) => void): Fila<any>[] => {
  const r: Fila<any>[] = []
  hacer((cat) => (id, nombre, tipo, ayuda, extra = {}) =>
    r.push({
      cat, id, nombre, tipo, ayuda, leer: (o) => o[id],
      poner: (o, v) => {
        if (v === '' || v === undefined || v === false) delete o[id]
        else o[id] = v
      },
      ...extra,
    }))
  return r
}
/** Siempre tiene valor: borrarlo deja el de antes. */
const fijo = (id: string): Partial<Fila<any>> => ({ poner: (o, v) => { if (v !== undefined && v !== '') o[id] = v } })

export function filasElemento(i: Informe, e: Elemento, tablas: Tabla[]): Fila<any>[] {
  const t = tablas.find((t) => t.nombre === i.tabla)
  const lista = (l: string[]): [string, string][] => [['', '(elige)'], ...l.map((n) => [n, n] as [string, string])]
  const texto = ['texto', 'campo', 'total', 'formula'].includes(e.tipo)
  const valor = ['campo', 'total', 'formula'].includes(e.tipo)
  return filas((en) => {
    const dato = en('Contenido')
    if (e.tipo === 'texto') dato('texto', 'Texto', 'citado', 'Puede llevar datos: usa el botón + para insertar un campo, la página o la fecha.', { poner: (o, v) => (o.texto = v ?? ''), parrafo: true })
    if (e.tipo === 'total') {
      dato('calculo', 'Cálculo', 'lista', 'En un grupo cuenta sus registros; en el pie del informe, todos; en el pie de página, los de esa página.', { opciones: CALCULOS, leer: (o) => o.calculo ?? 'sumar' })
      dato('acumulado', 'Acumulado', 'si', 'Va creciendo registro a registro, dentro de su grupo. Ponlo en «Detalles».')
    }
    if (e.tipo === 'campo' || (e.tipo === 'total' && e.calculo !== 'contar')) {
      dato('campo', 'Campo', 'lista', 'Dato de la tabla que se muestra.', {
        opciones: lista((t?.columnas ?? []).map((c) => c.nombre)),
        poner: (o: Elemento, v) => {
          if (v) o.campo = v
          else delete o.campo
          const c = t?.columnas.find((c) => c.nombre === v)
          const relacion = c && o.tipo === 'campo' ? relacionDe(c, tablas) : undefined
          if (relacion) o.relacion = relacion
          else delete o.relacion
        },
      })
      const c = t?.columnas.find((c) => c.nombre === e.campo)
      const otra = c?.referencia && tablas.find((q) => q.nombre === c.referencia)
      if (otra)
        dato('relacion', 'Dato relacionado', 'lista', `Qué se lee de «${otra.nombre}» en lugar de su clave.`, {
          opciones: [['', `La clave (${e.campo})`], ...otra.columnas.filter((k) => !k.clave).map((k) => [k.nombre, k.nombre] as [string, string])],
          leer: (o) => o.relacion?.mostrar ?? '', poner: (o, v) => { if (v) o.relacion = { tabla: otra.nombre, mostrar: v }; else delete o.relacion },
        })
    }
    if (e.tipo === 'formula') {
      dato('a', 'Primer dato', 'citado', 'Un número o un campo, con el botón +.', { poner: (o, v) => (o.a = v ?? '') })
      dato('operacion', 'Operación', 'lista', 'Qué se hace con los dos datos.', { opciones: OPERADORES, leer: (o) => o.operacion ?? '*' })
      dato('b', 'Segundo dato', 'citado', 'Un número o un campo, con el botón +.', { poner: (o, v) => (o.b = v ?? '') })
    }
    if (e.tipo === 'imagen') dato('imagen', 'Imagen', 'imagen', 'Se guarda dentro de la aplicación.')
    if (e.tipo === 'grafico') {
      const g = (id: string, extra: Partial<Fila<any>> = {}): Partial<Fila<any>> => ({ leer: (o) => o.grafico[id], poner: (o, v) => (o.grafico[id] = v ?? null), ...extra })
      const grupo = t?.columnas.find((c) => c.nombre === e.grafico?.grupo)
      dato('forma', 'Forma', 'lista', 'Tipo de gráfico.', g('forma', { opciones: [['barras', 'Columnas'], ['horizontales', 'Barras'], ['lineas', 'Líneas'], ['area', 'Área'], ['circular', 'Circular'], ['anillo', 'Anillo']] }))
      dato('grupo', 'Agrupar por', 'lista', 'Campo que forma cada barra, punto o porción.', g('grupo', {
        opciones: lista((t?.columnas ?? []).map((c) => c.nombre)),
        poner: (o, v) => {
          const c = t?.columnas.find((c) => c.nombre === v)
          Object.assign(o.grafico, { grupo: v ?? '', periodo: c?.tipo === 'fecha' || c?.tipo === 'fecha_hora' ? 'mes' : null, relacion: c && relacionDe(c, tablas) })
        },
      }))
      if (grupo?.tipo === 'fecha' || grupo?.tipo === 'fecha_hora') dato('periodo', 'Período', 'lista', 'Cómo se agrupan las fechas.', g('periodo', { opciones: PERIODOS, poner: (o, v) => (o.grafico.periodo = v || null), leer: (o) => o.grafico.periodo ?? '' }))
      dato('g-calculo', 'Cálculo', 'lista', 'Qué mide cada barra.', g('calculo', { opciones: CALCULOS }))
      if (e.grafico?.calculo !== 'contar') dato('g-campo', 'Campo', 'lista', 'Campo con el número.', g('campo', { opciones: lista((t?.columnas ?? []).filter((c) => c.tipo === 'entero' || c.tipo === 'decimal').map((c) => c.nombre)) }))
      dato('porValor', 'De mayor a menor', 'si', 'Ordena por el resultado y no por el nombre.', g('porValor', { poner: (o, v) => (o.grafico.porValor = !!v) }))
      dato('limite', 'Máximo', 'numero', 'Cuántos grupos se dibujan como mucho.', g('limite', { min: 1, max: 50, poner: (o, v) => (o.grafico.limite = v ?? 12) }))
    }

    if (valor) {
      const f = en('Formato')
      f('formato', 'Formato', 'lista', 'Cómo se escribe el dato.', { opciones: FORMATOS_VALOR, leer: (o) => o.formato ?? 'automatico', poner: (o, v) => { if (v === 'automatico') delete o.formato; else o.formato = v } })
      if (e.formato !== 'entero' && !['fecha', 'fecha_larga', 'hora', 'mayusculas'].includes(e.formato ?? '')) f('decimales', 'Decimales', 'numero', 'Cifras detrás de la coma.', { min: 0, max: 6, vacio: e.formato ? '2' : 'Los que tenga' })
      if (e.formato === 'moneda') f('simbolo', 'Símbolo', 'texto', 'Moneda: Bs, $, €…', { leer: (o) => o.simbolo ?? '$' })
    }
    const a = en('Apariencia')
    if (texto) {
      a('alineacion', 'Alineación', 'lista', 'Los números van a la derecha si no se indica otra cosa.', { opciones: [['', 'Automática'], ['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha']], leer: (o) => o.alineacion ?? '' })
      a('tamano', 'Tamaño de letra', 'numero', 'En píxeles.', { min: 5, max: 200, vacio: '12' })
      a('negrita', 'Negrita', 'si', 'Letra gruesa.')
      a('cursiva', 'Cursiva', 'si', 'Letra inclinada.')
      a('subrayado', 'Subrayado', 'si', 'Línea debajo.')
      a('crece', 'Crecer', 'si', 'Usa las líneas que el texto necesite y empuja lo de debajo.')
    }
    if (texto || e.tipo === 'linea') a('color', e.tipo === 'linea' ? 'Color' : 'Color del texto', 'color', 'Negro si no se indica.', { vacio: 'Negro' })
    if (texto || e.tipo === 'recuadro') a('fondo', 'Color de fondo', 'color', 'Sin relleno si no se indica.', { vacio: 'Sin relleno' })
    if (e.tipo === 'recuadro') a('colorBorde', 'Color del borde', 'color', 'Negro si no se indica.', { vacio: 'Negro' })
    if (e.tipo === 'recuadro' || e.tipo === 'linea') a('grosor', 'Grosor', 'numero', e.tipo === 'recuadro' ? 'Con 0 no hay borde.' : 'Ancho del trazo.', { min: e.tipo === 'recuadro' ? 0 : 0.5, max: 20, vacio: '1' })

    const c = en('Condiciones')
    if (texto) c('resaltes', 'Formato condicional', 'resaltes', 'Cambia los colores cuando se cumple una condición.', { leer: (o) => o.resaltes ?? [], poner: (o, v) => { if (v?.length) o.resaltes = v; else delete o.resaltes } })
    c('ocultar', 'Ocultar si…', 'condiciones', 'No aparece cuando se cumple.', { poner: (o, v) => { if (v?.lista.length) o.ocultar = v; else delete o.ocultar } })

    const d = en('Diseño')
    for (const [id, n, min] of [['x', 'Izquierda', 0], ['y', 'Arriba', 0], ['ancho', 'Ancho', 1], ['alto', 'Alto', 1]] as const) d(id, n, 'numero', 'En píxeles; 38 son un centímetro.', { min, max: 3000, ...fijo(id) })
  })
}

export function filasSeccion(s: Seccion): Fila<any>[] {
  const minimo = Math.max(0, ...s.elementos.map((e) => e.y + e.alto))
  return filas((en) => {
    const d = en('Diseño')
    d('visible', 'Se imprime', 'si', 'Una sección apagada no ocupa sitio en el informe.', { poner: (o, v) => (o.visible = !!v) })
    d('alto', 'Alto', 'numero', 'También puedes arrastrar su borde inferior.', { min: minimo, max: 1300, ...fijo('alto') })
    const a = en('Apariencia')
    a('fondo', 'Color de fondo', 'color', 'Blanco si no se indica.', { vacio: 'Blanco' })
    if (s.tipo === 'detalle') a('alterno', 'Color alterno', 'color', 'Se aplica a un registro sí y otro no.', { vacio: 'Ninguno' })
    if (['grupo', 'detalle', 'pie_grupo', 'resumen', 'titulo'].includes(s.tipo)) {
      const p = en('Páginas')
      if (s.tipo !== 'titulo') p('saltoAntes', 'Página nueva antes', 'si', 'Empieza en otra página.')
      if (s.tipo !== 'resumen') p('saltoDespues', 'Página nueva después', 'si', 'Lo siguiente va en otra página.')
    }
    en('Condiciones')('ocultar', 'Ocultar si…', 'condiciones', 'La sección no aparece cuando se cumple.', { poner: (o, v) => { if (v?.lista.length) o.ocultar = v; else delete o.ocultar } })
  })
}

export function filasInforme(i: Informe, tablas: Tabla[]): Fila<any>[] {
  return filas((en) => {
    en('Diseño')('nombre', 'Nombre', 'nombre', 'Identifica el informe dentro del proyecto.')
    en('Contenido')('titulo', 'Título', 'texto', 'Nombre de la ventana y de los archivos que se guarden.', { poner: (o, v) => (o.titulo = v ?? '') })
    const d = en('Datos')
    d('tabla', 'Tabla', 'lista', 'De dónde salen los registros. Al cambiarla, revisa los campos.', { opciones: [['', '(elige)'], ...tablas.map((t) => [t.nombre, t.nombre] as [string, string])], leer: (o) => o.tabla ?? '', poner: (o, v) => (o.tabla = v || null) })
    d('grupos', 'Grupos', 'grupos', 'Cada grupo añade un encabezado y un pie, con sus propios totales.')
    d('orden', 'Orden', 'orden', 'Orden de los registros dentro de su grupo.')
    d('filtro', 'Filtro', 'filtro', 'Solo salen los registros que cumplan esto. Puede usar los datos que se piden.')
    d('parametros', 'Datos que se piden', 'parametros', 'Preguntas que se hacen antes de abrir el informe, como «Desde qué fecha».')
    const p = en('Página')
    p('papel', 'Papel', 'lista', 'Medida de la hoja.', { opciones: Object.entries(PAPELES).map(([k, q]) => [k, q.nombre]), ...fijo('papel') })
    p('horizontal', 'Horizontal', 'si', 'La hoja va tumbada.', { poner: (o, v) => (o.horizontal = !!v) })
    const { ancho, alto } = medidaPapel(i)
    for (const [k, n] of [['arriba', 'Margen superior'], ['abajo', 'Margen inferior'], ['izquierda', 'Margen izquierdo'], ['derecha', 'Margen derecho']] as const)
      p(`margen.${k}`, n, 'numero', 'En píxeles; 38 son un centímetro.', { min: 0, max: Math.floor((k === 'arriba' || k === 'abajo' ? alto : ancho) / 3), leer: (o) => o.margenes[k], poner: (o, v) => (o.margenes[k] = v ?? 48) })
  })
}

export function nombreInforme(p: Pick<Proyecto, 'informes'>, base: string): string {
  const usados = new Set((p.informes ?? []).map((i) => i.nombre.toLowerCase()))
  let nombre = base
  for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `${base}${n}`
  return nombre
}
export const baseInforme = (tabla: string) => `inf${aTitulo(tabla).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join('')}`
