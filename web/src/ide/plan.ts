// Cambios que propone la IA. Se comprueban enteros sobre una copia antes de tocar nada.
import { campoVisible, columnasRejilla, generarPantallas, relacionDe } from '../nucleo/generador'
import {
  CATALOGO, crearControl, crearFormulario,
  type Accion, type Columna, type Control, type FormaGrafico, type Formulario, type Proyecto, type Tabla, type Tipo, type TipoControl,
} from '../nucleo/modelo'

interface CampoPlan {
  nombre: string
  tipo: Tipo
  obligatorio: boolean
  relacion: string
}

export type Operacion =
  | { op: 'crear_tabla'; nombre: string; campos: CampoPlan[] }
  | { op: 'agregar_campo'; tabla: string; campo: CampoPlan }
  | { op: 'generar_pantallas'; tabla: string }
  | { op: 'crear_formulario'; nombre: string; titulo: string; tabla: string; en_menu: boolean; ancho: number; alto: number }
  | {
      op: 'agregar_control'
      formulario: string
      tipo: TipoControl
      nombre: string
      x: number
      y: number
      ancho: number
      alto: number
      texto: string
      campo: string
      tabla: string
      estilo: NonNullable<Control['estilo']>
      estirar: boolean
      abrir: string
      acciones: { tipo: Accion['tipo']; formulario: string; texto: string }[]
      grafico: { forma: FormaGrafico; grupo: string; periodo: '' | 'dia' | 'mes' | 'anio'; calculo: 'contar' | 'sumar' | 'promedio' | 'minimo' | 'maximo'; campo: string }
    }
  | { op: 'cambiar_control'; formulario: string; control: string; x: number; y: number; ancho: number; alto: number; texto: string; visible: boolean }
  | { op: 'quitar_control'; formulario: string; control: string }
  | { op: 'cambiar_tema'; acento: string; modo: 'claro' | 'oscuro' | 'sistema' }

/** Las que cambian la base de datos y, por tanto, no se pueden deshacer. */
export const tocaDatos = (o: Operacion) => o.op === 'crear_tabla' || o.op === 'agregar_campo'

export function describir(o: Operacion): string {
  switch (o.op) {
    case 'crear_tabla': return `Crear la tabla «${o.nombre}» con ${o.campos.map((c) => c.nombre + (c.relacion ? ` (de ${c.relacion})` : '')).join(', ')}`
    case 'agregar_campo': return `Añadir el campo «${o.campo.nombre}» a «${o.tabla}»`
    case 'generar_pantallas': return `Crear el listado y la ficha de «${o.tabla}»`
    case 'crear_formulario': return `Crear el formulario «${o.titulo}»`
    case 'agregar_control': return `Poner en «${o.formulario}»: ${CATALOGO[o.tipo]?.nombre ?? o.tipo}${o.texto ? ` «${o.texto}»` : o.campo ? ` para ${o.campo}` : ''}`
    case 'cambiar_control': return `Ajustar «${o.control}» en «${o.formulario}»`
    case 'quitar_control': return `Quitar «${o.control}» de «${o.formulario}»`
    case 'cambiar_tema': return `Cambiar los colores de la aplicación (${o.acento}, ${o.modo})`
    default: return 'Cambio desconocido'
  }
}

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function columnaDe(c: CampoPlan, tablas: Tabla[], propia: string): Columna {
  if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(c.nombre)) throw new Error(`«${c.nombre}» no es un nombre de campo válido.`)
  let tipo = c.tipo
  if (c.relacion) {
    // Una tabla nueva puede relacionarse consigo misma: su clave es entera.
    const clave = igual(c.relacion, propia) ? undefined : tabla(tablas, c.relacion).columnas.find((k) => k.clave)
    tipo = clave?.tipo ?? 'entero'
  }
  return { nombre: c.nombre, tipo, obligatoria: c.obligatorio, clave: false, automatica: false, referencia: c.relacion || null }
}

export function tablaDe(o: Extract<Operacion, { op: 'crear_tabla' }>, tablas: Tabla[]): Tabla {
  if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(o.nombre)) throw new Error(`«${o.nombre}» no es un nombre de tabla válido.`)
  if (tablas.some((t) => igual(t.nombre, o.nombre))) throw new Error(`Ya existe la tabla «${o.nombre}».`)
  const id: Columna = { nombre: 'id', tipo: 'entero', obligatoria: false, clave: true, automatica: true, referencia: null }
  const columnas = [id]
  for (const c of o.campos) {
    if (igual(c.nombre, 'id')) continue
    if (columnas.some((k) => igual(k.nombre, c.nombre))) throw new Error(`El campo «${c.nombre}» está repetido.`)
    columnas.push(columnaDe(c, tablas, o.nombre))
  }
  return { nombre: o.nombre, columnas }
}

function tabla(tablas: Tabla[], nombre: string): Tabla {
  const t = tablas.find((t) => t.nombre === nombre)
  if (!t) throw new Error(`La tabla «${nombre}» no existe.`)
  return t
}
function formulario(p: Proyecto, nombre: string): Formulario {
  const f = p.formularios.find((f) => igual(f.nombre, nombre))
  if (!f) throw new Error(`El formulario «${nombre}» no existe.`)
  return f
}
function control(f: Formulario, nombre: string): Control {
  const c = f.controles.find((c) => igual(c.nombre, nombre))
  if (!c) throw new Error(`«${nombre}» no existe en «${f.nombre}».`)
  return c
}
function medida(n: number, minimo: number, que: string): number {
  if (!Number.isFinite(n) || n < minimo || n > 5000) throw new Error(`La medida ${que} no es válida (${n}).`)
  return Math.round(n)
}
const caja = (o: { x: number; y: number; ancho: number; alto: number }) => ({
  x: medida(o.x, 0, 'x'), y: medida(o.y, 0, 'y'), ancho: medida(o.ancho, 16, 'ancho'), alto: medida(o.alto, 16, 'alto'),
})
function existeCampo(t: Tabla, campo: string): Columna {
  const c = t.columnas.find((c) => c.nombre === campo)
  if (!c) throw new Error(`El campo «${campo}» no existe en «${t.nombre}».`)
  return c
}

/** Aplica al proyecto una operación que no toca la base de datos. */
export function aplicarAlProyecto(p: Proyecto, tablas: Tabla[], o: Operacion): void {
  switch (o.op) {
    case 'generar_pantallas':
      p.formularios.push(...generarPantallas(p, tabla(tablas, o.tabla), tablas))
      return
    case 'crear_formulario': {
      if (!o.nombre.trim()) throw new Error('Falta el nombre de un formulario.')
      if (p.formularios.some((f) => igual(f.nombre, o.nombre))) throw new Error(`Ya existe el formulario «${o.nombre}».`)
      if (o.tabla) tabla(tablas, o.tabla)
      p.formularios.push({
        ...crearFormulario(o.nombre, o.titulo || o.nombre), tabla: o.tabla || null, enMenu: o.en_menu,
        ancho: medida(o.ancho, 160, 'ancho'), alto: medida(o.alto, 120, 'alto'),
      })
      return
    }
    case 'agregar_control': {
      const f = formulario(p, o.formulario)
      const ficha = CATALOGO[o.tipo]
      if (!ficha) throw new Error(`No existe el control «${o.tipo}».`)
      if (o.nombre && f.controles.some((c) => igual(c.nombre, o.nombre))) throw new Error(`Ya existe «${o.nombre}» en «${f.nombre}».`)
      const { x, y, ancho, alto } = caja(o)
      const extra: Partial<Control> = { ancho, alto, ...(o.nombre && { nombre: o.nombre }) }
      if (o.estirar) extra.anclas = { izquierda: true, derecha: true, arriba: true, abajo: o.tipo === 'rejilla' || o.tipo === 'grafico' }
      if (ficha.inicial.texto !== undefined) extra.texto = o.texto || (o.tipo === 'panel' || o.tipo === 'grafico' ? '' : ficha.inicial.texto)
      if (o.tipo === 'etiqueta' || o.tipo === 'boton') {
        const validos = o.tipo === 'boton' ? ['normal', 'principal', 'peligro'] : ['normal', 'titulo', 'secundario']
        extra.estilo = validos.includes(o.estilo) ? o.estilo : 'normal'
      }
      if (ficha.dato && o.campo) {
        if (!f.tabla) throw new Error(`«${f.nombre}» no tiene tabla para guardar «${o.campo}».`)
        const c = existeCampo(tabla(tablas, f.tabla), o.campo)
        extra.campo = c.nombre
        extra.obligatorio = c.obligatoria && !c.automatica && o.tipo !== 'casilla'
        const relacion = o.tipo === 'lista' ? relacionDe(c, tablas) : undefined
        if (relacion) extra.relacion = relacion
      }
      if (o.tipo === 'lista' && !extra.relacion && o.tabla) extra.relacion = { tabla: o.tabla, mostrar: campoVisible(tabla(tablas, o.tabla)) }
      if (o.tipo === 'rejilla') {
        const t = tabla(tablas, o.tabla)
        Object.assign(extra, { tabla: t.nombre, columnas: columnasRejilla(t, tablas), ...(o.abrir && { alAbrir: formulario(p, o.abrir).id }) })
      }
      if (o.tipo === 'grafico') {
        const t = tabla(tablas, o.tabla)
        const g = o.grafico
        const grupo = existeCampo(t, g.grupo)
        const fecha = grupo.tipo === 'fecha' || grupo.tipo === 'fecha_hora'
        if (g.calculo !== 'contar' && !['entero', 'decimal'].includes(existeCampo(t, g.campo).tipo)) throw new Error(`«${g.campo}» no es un campo numérico.`)
        const relacion = relacionDe(grupo, tablas)
        extra.tabla = t.nombre
        extra.grafico = {
          ...ficha.inicial.grafico!, forma: g.forma, grupo: g.grupo, periodo: fecha ? g.periodo || 'mes' : null, calculo: g.calculo,
          campo: g.calculo === 'contar' ? null : g.campo, ...(relacion && { relacion }),
        }
      }
      if (o.tipo === 'boton')
        extra.clic = o.acciones.map((a): Accion =>
          a.tipo === 'abrir' ? { tipo: 'abrir', formulario: formulario(p, a.formulario).id } : a.tipo === 'mensaje' ? { tipo: 'mensaje', texto: a.texto } : { tipo: a.tipo })
      const nuevo = crearControl(f, o.tipo, x, y, extra)
      if (o.tipo === 'panel') f.controles.unshift(nuevo)
      else f.controles.push(nuevo)
      // Mejor agrandar el formulario que dejar un control fuera.
      f.ancho = Math.max(f.ancho, x + ancho + 24)
      f.alto = Math.max(f.alto, y + alto + 24)
      return
    }
    case 'cambiar_control': {
      const c = control(formulario(p, o.formulario), o.control)
      Object.assign(c, caja(o), { visible: o.visible })
      if (c.texto !== undefined) c.texto = o.texto
      return
    }
    case 'quitar_control': {
      const f = formulario(p, o.formulario)
      const c = control(f, o.control)
      f.controles = f.controles.filter((k) => k !== c)
      return
    }
    case 'cambiar_tema':
      if (!/^#[0-9a-f]{6}$/i.test(o.acento)) throw new Error(`«${o.acento}» no es un color válido.`)
      p.tema = { acento: o.acento, modo: o.modo }
      return
    case 'crear_tabla':
    case 'agregar_campo':
      return
    default:
      throw new Error(`Operación desconocida: ${(o as { op: string }).op}.`)
  }
}

/** Ensaya el plan entero sobre copias. Lanza un error si algo no se puede hacer. */
export function comprobar(p: Proyecto, tablas: Tabla[], plan: Operacion[]): Proyecto {
  const copia: Proyecto = JSON.parse(JSON.stringify(p))
  const base: Tabla[] = JSON.parse(JSON.stringify(tablas))
  plan.forEach((o, i) => {
    try {
      if (o.op === 'crear_tabla') base.push(tablaDe(o, base))
      else if (o.op === 'agregar_campo') {
        const t = tabla(base, o.tabla)
        if (t.columnas.some((c) => igual(c.nombre, o.campo.nombre))) throw new Error(`Ya existe el campo «${o.campo.nombre}» en «${t.nombre}».`)
        // Los registros que ya existan quedarían sin valor.
        t.columnas.push({ ...columnaDe(o.campo, base, ''), obligatoria: false })
      } else aplicarAlProyecto(copia, base, o)
    } catch (e) {
      throw new Error(`Paso ${i + 1}: ${e instanceof Error ? e.message : e}`)
    }
  })
  return copia
}

/** Lo que se envía a la IA: estructura, nunca registros ni datos de conexión. */
export function contexto(p: Proyecto, tablas: Tabla[], abierto: string | null) {
  const nombre = (id: string | undefined) => p.formularios.find((f) => f.id === id)?.nombre ?? ''
  return {
    aplicacion: p.nombre,
    tema: p.tema,
    base_de_datos: p.conexion?.motor ?? null,
    formulario_abierto: abierto,
    tablas: tablas.map((t) => ({
      nombre: t.nombre,
      campos: t.columnas.map((c) => ({ nombre: c.nombre, tipo: c.tipo, ...(c.clave && { clave: true }), ...(c.obligatoria && { obligatorio: true }), ...(c.referencia && { relacion: c.referencia }) })),
    })),
    formularios: p.formularios.map((f) => ({
      nombre: f.nombre, titulo: f.titulo, tabla: f.tabla, en_menu: f.enMenu, ancho: f.ancho, alto: f.alto,
      controles: f.controles.map((c) => ({
        nombre: c.nombre, tipo: c.tipo, x: c.x, y: c.y, ancho: c.ancho, alto: c.alto, visible: c.visible, texto: c.texto, campo: c.campo, tabla: c.tabla,
        abre: c.alAbrir && nombre(c.alAbrir),
        acciones: c.clic?.map((a) => (a.tipo === 'abrir' ? { tipo: a.tipo, formulario: nombre(a.formulario) } : a)),
        grafico: c.grafico && { forma: c.grafico.forma, grupo: c.grafico.grupo, periodo: c.grafico.periodo, calculo: c.grafico.calculo, campo: c.grafico.campo },
      })),
    })),
  }
}
