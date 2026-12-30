// Cambios que propone la IA. Se comprueban enteros sobre una copia antes de tocar nada.
import { DE_APLICACION } from '../nucleo/iconos'
import { contenedorEn, encajar, redimensionar } from '../nucleo/geometria'
import { CURSORES } from './filas'
import { campoVisible, columnasRejilla, generarPantallas, relacionDe } from '../nucleo/generador'
import {
  CATALOGO, crearControl, crearFormulario,
  colocar, conContenido, nuevoId, ventanaDe,
  type Accion, type Aspecto, type Columna, type Control, type ElementoMenu, type FormaGrafico, type Formato, type Formulario, type Proyecto, type Tabla, type Tipo, type TipoControl, type Ventana,
} from '../nucleo/modelo'

interface CampoPlan {
  nombre: string
  tipo: Tipo
  obligatorio: boolean
  relacion: string
}

interface AccionPlan {
  tipo: Accion['tipo']
  formulario: string
  control: string
  texto: string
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
      acciones: AccionPlan[]
      /** Solo cajas de texto; en las demás, «libre». */
      formato: Formato
      mascara: string
      opciones: string[]
      intervalo: number
      elementos: { grupo: string; texto: string; icono: string; atajo: string; acciones: AccionPlan[] }[]
      grafico: { forma: FormaGrafico; grupo: string; periodo: '' | 'dia' | 'mes' | 'anio'; calculo: 'contar' | 'sumar' | 'promedio' | 'minimo' | 'maximo'; campo: string }
    }
  | { op: 'cambiar_control'; formulario: string; control: string; x: number; y: number; ancho: number; alto: number; texto: string; visible: boolean }
  | { op: 'cambiar_aspecto'; formulario: string; control: string; color_texto: string; color_fondo: string; tamano: number; negrita: boolean; borde: '' | NonNullable<Aspecto['borde']>; cursor: string }
  | { op: 'cambiar_ventana'; formulario: string; titulo: string; ancho: number; alto: number; borde: Ventana['borde']; minimizar: boolean; maximizar: boolean }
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
    case 'cambiar_aspecto': return `Cambiar el aspecto de «${o.control}» en «${o.formulario}»`
    case 'cambiar_ventana': return `Cambiar la ventana de «${o.formulario}»`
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
/** Una acción con nombres pasa a una con identificadores. */
function accion(p: Proyecto, f: Formulario, a: AccionPlan): Accion {
  switch (a.tipo) {
    case 'abrir': return { tipo: a.tipo, formulario: formulario(p, a.formulario).id }
    case 'mensaje': return { tipo: a.tipo, texto: a.texto }
    case 'poner': case 'sumar': return { tipo: a.tipo, control: control(f, a.control).id, valor: a.texto }
    case 'mostrar': case 'ocultar': case 'activar': case 'desactivar': return { tipo: a.tipo, control: control(f, a.control).id }
    default: return { tipo: a.tipo }
  }
}
const color = (c: string) => {
  if (c && !/^#[0-9a-f]{6}$/i.test(c)) throw new Error(`«${c}» no es un color válido.`)
  return c || undefined
}

const caja = (o: { x: number; y: number; ancho: number; alto: number }) => ({
  x: medida(o.x, 0, 'x'), y: medida(o.y, 0, 'y'), ancho: medida(o.ancho, 8, 'ancho'), alto: medida(o.alto, 8, 'alto'),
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
      const { x, y, ancho, alto } = ficha.bandeja ? { x: 0, y: 0, ancho: 0, alto: 0 } : caja(o)
      if (['menu', 'barra_herramientas', 'barra_estado'].includes(o.tipo) && f.controles.some((c) => c.tipo === o.tipo)) throw new Error(`«${f.nombre}» ya tiene ${ficha.nombre.toLowerCase()}.`)
      const extra: Partial<Control> = { ancho, alto, ...(o.nombre && { nombre: o.nombre }) }
      if (o.estirar) extra.anclas = { izquierda: true, derecha: true, arriba: true, abajo: o.tipo === 'rejilla' || o.tipo === 'grafico' }
      if (ficha.inicial.texto !== undefined) extra.texto = o.texto || (['panel', 'grupo', 'grafico'].includes(o.tipo) ? '' : ficha.inicial.texto)
      if (o.tipo === 'etiqueta' || o.tipo === 'boton') {
        const validos = o.tipo === 'boton' ? ['normal', 'principal', 'peligro'] : ['normal', 'titulo', 'secundario']
        extra.estilo = validos.includes(o.estilo) ? o.estilo : 'normal'
      }
      const conOpciones = ['lista', 'lista_visible', 'opciones'].includes(o.tipo)
      if (o.tipo === 'texto') Object.assign(extra, { formato: o.formato, ...(o.formato === 'mascara' && { mascara: o.mascara || '000' }) })
      if (o.tipo === 'pestanas' && o.opciones.length) extra.paginas = o.opciones
      if (o.tipo === 'temporizador') extra.intervalo = Math.max(10, Math.round(o.intervalo) || 1000)
      if (ficha.dato && o.campo) {
        if (!f.tabla) throw new Error(`«${f.nombre}» no tiene tabla para guardar «${o.campo}».`)
        const c = existeCampo(tabla(tablas, f.tabla), o.campo)
        extra.campo = c.nombre
        extra.obligatorio = c.obligatoria && !c.automatica && !['casilla', 'interruptor'].includes(o.tipo)
        const relacion = conOpciones ? relacionDe(c, tablas) : undefined
        if (relacion) extra.relacion = relacion
      }
      if (conOpciones && !extra.relacion && o.opciones.length) extra.opciones = [...new Set(o.opciones)]
      else if (conOpciones && !extra.relacion && o.tabla) extra.relacion = { tabla: o.tabla, mostrar: campoVisible(tabla(tablas, o.tabla)) }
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
      if (['boton', 'enlace', 'imagen', 'temporizador'].includes(o.tipo)) extra.clic = o.acciones.map((a) => accion(p, f, a))
      if (ficha.inicial.elementos) {
        const lista: ElementoMenu[] = []
        for (const e of o.elementos) {
          if (e.icono && !DE_APLICACION.includes(e.icono)) throw new Error(`No existe el icono «${e.icono}».`)
          const nuevo: ElementoMenu = { id: nuevoId(), texto: e.texto, ...(e.icono && { icono: e.icono }), ...(e.atajo && { atajo: e.atajo }), activo: true, acciones: e.acciones.map((a) => accion(p, f, a)), hijos: [] }
          let destino = lista
          if (e.grupo && o.tipo !== 'barra_herramientas') {
            let g = lista.find((k) => igual(k.texto, e.grupo))
            if (!g) lista.push((g = { id: nuevoId(), texto: e.grupo, activo: true, acciones: [], hijos: [] }))
            destino = g.hijos
          }
          destino.push(nuevo)
        }
        extra.elementos = lista
      }
      const dentro = ficha.bandeja ? undefined : contenedorEn(f, x + ancho / 2, y + alto / 2, new Set(), () => 0)
      colocar(f, crearControl(f, o.tipo, x, y, { ...extra, ...(dentro && { dentro }) }))
      if (ficha.bandeja) return
      // Mejor agrandar el formulario que dejar un control fuera.
      f.ancho = Math.max(f.ancho, x + ancho + 24)
      f.alto = Math.max(f.alto, y + alto + 24)
      return
    }
    case 'cambiar_control': {
      const c = control(formulario(p, o.formulario), o.control)
      if (!CATALOGO[c.tipo].bandeja) encajar(formulario(p, o.formulario), c, caja(o))
      c.visible = o.visible
      if (c.texto !== undefined) c.texto = o.texto
      return
    }
    case 'cambiar_aspecto': {
      const c = control(formulario(p, o.formulario), o.control)
      const a: Aspecto = { ...c.aspecto, colorTexto: color(o.color_texto), colorFondo: color(o.color_fondo), tamano: o.tamano > 0 ? Math.min(200, Math.max(6, o.tamano)) : undefined, negrita: o.negrita || undefined, borde: o.borde || undefined }
      for (const k of Object.keys(a) as (keyof Aspecto)[]) if (a[k] === undefined) delete a[k]
      c.aspecto = a
      if (o.cursor && !CURSORES.some(([k]) => k === o.cursor)) throw new Error(`No existe el cursor «${o.cursor}».`)
      if (o.cursor) c.cursor = o.cursor
      else delete c.cursor
      return
    }
    case 'cambiar_ventana': {
      const f = formulario(p, o.formulario)
      f.titulo = o.titulo
      redimensionar(f, medida(o.ancho, 80, 'ancho'), medida(o.alto, 40, 'alto'))
      f.ventana = { ...ventanaDe(f), borde: o.borde, minimizar: o.minimizar, maximizar: o.maximizar }
      return
    }
    case 'quitar_control': {
      const f = formulario(p, o.formulario)
      const c = control(f, o.control)
      const ids = conContenido(f, [c.id])
      f.controles = f.controles.filter((k) => !ids.has(k.id))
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
  const deControl = (f: Formulario, id: string) => f.controles.find((c) => c.id === id)?.nombre ?? ''
  const conNombre = (f: Formulario, a: Accion) => ('formulario' in a ? { ...a, formulario: nombre(a.formulario) } : 'control' in a ? { ...a, control: deControl(f, a.control) } : a)
  const menu = (f: Formulario, l: ElementoMenu[]): object[] => l.map((e) => ({ texto: e.texto, acciones: e.acciones.map((a) => conNombre(f, a)), ...(e.hijos.length && { elementos: menu(f, e.hijos) }) }))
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
      ventana: { borde: ventanaDe(f).borde, minimizar: ventanaDe(f).minimizar, maximizar: ventanaDe(f).maximizar },
      controles: f.controles.map((c) => ({
        nombre: c.nombre, tipo: c.tipo, x: c.x, y: c.y, ancho: c.ancho, alto: c.alto, visible: c.visible, texto: c.texto, campo: c.campo, tabla: c.tabla,
        abre: c.alAbrir && nombre(c.alAbrir),
        dentro_de: c.dentro && deControl(f, c.dentro.id),
        aspecto: c.aspecto, cursor: c.cursor, formato: c.formato === 'libre' ? undefined : c.formato, opciones: c.opciones?.length ? c.opciones : undefined, intervalo: c.intervalo,
        elementos: c.elementos && menu(f, c.elementos),
        acciones: c.clic?.map((a) => conNombre(f, a)),
        grafico: c.grafico && { forma: c.grafico.forma, grupo: c.grafico.grupo, periodo: c.grafico.periodo, calculo: c.grafico.calculo, campo: c.grafico.campo },
      })),
    })),
  }
}
