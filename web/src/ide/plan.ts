// Cambios que propone la IA. Se comprueban enteros sobre una copia antes de tocar nada.
import { EVENTOS_CONTROL, EVENTOS_FORMULARIO, listasDe, ramas, recorrer } from '../nucleo/acciones'
import { errorDeFormula } from '../nucleo/formula'
import { DE_APLICACION } from '../nucleo/iconos'
import { contenedorEn, encajar, redimensionar } from '../nucleo/geometria'
import { CURSORES, eventosControl } from './filas'
import { informeDesdeTabla, sumables } from '../nucleo/asistenteInforme'
import { PAPELES, type Papel } from '../nucleo/reporte'
import { MODOS } from './informes'
import { operadoresDeRegla } from './logica'
import { campoVisible, columnasRejilla, contextoDe, detallesDe, generarPantallas, relacionDe } from '../nucleo/generador'
import {
  CATALOGO, crearControl, crearFormulario,
  colocar, conContenido, nuevoId, ventanaDe,
  type Accion, type Aspecto, type Clase, type Columna, type Condiciones, type Control, type ElementoMenu, type Entrada, type FormaGrafico, type Formato, type ModoInforme, type Formulario, type Operacion as Operacion_, type Operador, type Procedimiento, type Proyecto, type Tabla, type Tipo, type TipoControl, type Ventana,
} from '../nucleo/modelo'

interface CampoPlan {
  nombre: string
  tipo: Tipo
  obligatorio: boolean
  relacion: string
}

interface CondicionPlan {
  /** Control, @variable o, en por_cada, campo de la tabla. */
  dato: string
  operador: Operador
  valor: string
}
/** Las acciones van en una lista plana: los bloques empiezan con su acción y terminan en «fin». */
export interface AccionPlan {
  tipo: Accion['tipo'] | 'sino' | 'fin'
  formulario: string
  control: string
  texto: string
  valor?: string
  titulo?: string
  clase?: Clase
  operacion?: Operacion_
  entrada?: Entrada
  tabla?: string
  unir?: Condiciones['unir']
  condiciones?: CondicionPlan[]
  opciones?: string[]
  /** Campos que se escriben, o datos que se pasan a un formulario o a un procedimiento. */
  valores?: { nombre: string; valor: string }[]
  calculo?: 'contar' | 'sumar' | 'promedio' | 'minimo' | 'maximo'
  campo?: string
}
type EventoPlan = (typeof EVENTOS_CONTROL)[number] | (typeof EVENTOS_FORMULARIO)[number]

export type Operacion =
  | { op: 'crear_tabla'; nombre: string; campos: CampoPlan[] }
  | { op: 'agregar_campo'; tabla: string; campo: CampoPlan }
  | { op: 'generar_pantallas'; tabla: string; detalle: string }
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
      /** Tabla en la que se escribe. */
      editable: boolean
      /** Campo que une sus registros con el del formulario. */
      enlace: string
      calculo: string
      elementos: { grupo: string; texto: string; icono: string; atajo: string; acciones: AccionPlan[] }[]
      grafico: { forma: FormaGrafico; grupo: string; periodo: '' | 'dia' | 'mes' | 'anio'; calculo: 'contar' | 'sumar' | 'promedio' | 'minimo' | 'maximo'; campo: string }
    }
  | { op: 'cambiar_control'; formulario: string; control: string; x: number; y: number; ancho: number; alto: number; texto: string; visible: boolean }
  | { op: 'cambiar_aspecto'; formulario: string; control: string; color_texto: string; color_fondo: string; tamano: number; negrita: boolean; borde: '' | NonNullable<Aspecto['borde']>; cursor: string }
  | { op: 'cambiar_ventana'; formulario: string; titulo: string; ancho: number; alto: number; borde: Ventana['borde']; minimizar: boolean; maximizar: boolean }
  | { op: 'quitar_control'; formulario: string; control: string }
  | { op: 'poner_acciones'; formulario: string; control: string; evento: EventoPlan; acciones: AccionPlan[] }
  | { op: 'cambiar_validacion'; formulario: string; control: string; obligatorio: boolean; aviso_vacio: string; aviso_invalido: string; reglas: { operador: Operador; valor: string; texto: string }[] }
  | { op: 'crear_informe'; nombre: string; titulo: string; tabla: string; campos: string[]; grupos: { campo: string; periodo: '' | 'dia' | 'mes' | 'anio' }[]; totales: string[]; papel: Papel; horizontal: boolean }
  | { op: 'crear_procedimiento'; nombre: string; datos: string[]; acciones: AccionPlan[] }
  | { op: 'crear_variable'; nombre: string; inicial: string }
  | { op: 'cambiar_tema'; acento: string; modo: 'claro' | 'oscuro' | 'sistema' }

/** Las que cambian la base de datos y, por tanto, no se pueden deshacer. */
export const tocaDatos = (o: Operacion) => o.op === 'crear_tabla' || o.op === 'agregar_campo'

export function describir(o: Operacion): string {
  switch (o.op) {
    case 'crear_tabla': return `Crear la tabla «${o.nombre}» con ${o.campos.map((c) => c.nombre + (c.relacion ? ` (de ${c.relacion})` : '')).join(', ')}`
    case 'agregar_campo': return `Añadir el campo «${o.campo.nombre}» a «${o.tabla}»`
    case 'generar_pantallas': return `Crear el listado y la ficha de «${o.tabla}»${o.detalle ? `, con las líneas de «${o.detalle}»` : ''}`
    case 'crear_formulario': return `Crear el formulario «${o.titulo}»`
    case 'agregar_control': return `Poner en «${o.formulario}»: ${CATALOGO[o.tipo]?.nombre ?? o.tipo}${o.texto ? ` «${o.texto}»` : o.campo ? ` para ${o.campo}` : ''}`
    case 'cambiar_control': return `Ajustar «${o.control}» en «${o.formulario}»`
    case 'cambiar_aspecto': return `Cambiar el aspecto de «${o.control}» en «${o.formulario}»`
    case 'cambiar_ventana': return `Cambiar la ventana de «${o.formulario}»`
    case 'quitar_control': return `Quitar «${o.control}» de «${o.formulario}»`
    case 'poner_acciones': return `${o.acciones.length ? 'Definir' : 'Quitar'} lo que pasa en «${o.control || o.formulario}»: ${NOMBRE_EVENTO[o.evento] ?? o.evento}`
    case 'cambiar_validacion': return `Cambiar cómo se comprueba «${o.control}» en «${o.formulario}»`
    case 'crear_informe': return `Crear el informe «${o.titulo}» de «${o.tabla}» con ${o.campos.join(', ')}${o.grupos.length ? `, agrupado por ${o.grupos.map((g) => g.campo).join(' y ')}` : ''}`
    case 'crear_procedimiento': return `Crear el procedimiento «${o.nombre}»${o.datos.length ? `, que recibe ${o.datos.join(', ')}` : ''}`
    case 'crear_variable': return `Crear la variable «${o.nombre}» de la aplicación`
    case 'cambiar_tema': return `Cambiar los colores de la aplicación (${o.acento}, ${o.modo})`
    default: return 'Cambio desconocido'
  }
}

const NOMBRE = /^[\p{L}_][\p{L}\p{N}_]*$/u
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
const NOMBRE_EVENTO: Record<EventoPlan, string> = {
  clic: 'al pulsar', dobleClic: 'al hacer doble clic', cambio: 'al cambiar', entrar: 'al entrar', salir: 'al salir', siVacio: 'si queda vacío', siInvalido: 'si no es válido', siValido: 'si es válido',
  tecla: 'al pulsar una tecla', ratonEntrar: 'al entrar el ratón', ratonSalir: 'al salir el ratón', ratonMover: 'al mover el ratón', elegirFila: 'al elegir un registro', alSoltar: 'al soltar algo encima',
  alAbrirse: 'al abrirse', alCerrarse: 'al cerrarse', antesGuardar: 'antes de guardar', alGuardar: 'después de guardar', alError: 'si ocurre un error',
}
const en = <T extends string>(lista: readonly T[], v: string): v is T => (lista as readonly string[]).includes(v)

/** De la lista plana, con nombres, a las acciones con identificadores y bloques. */
function acciones(p: Proyecto, f: Formulario, tablas: Tabla[], plan: AccionPlan[]): Accion[] {
  let i = 0
  const dato = (n: string) => {
    if (!n.startsWith('@')) return control(f, n).id
    if (!/^@\$?[\p{L}_][\p{L}\p{N}_]*(\.[\p{L}\p{N}_]+)?$/u.test(n)) throw new Error(`«${n}» no es un nombre de variable válido.`)
    if (n.startsWith('@$') && !p.variables?.some((v) => v.nombre === n.slice(2))) throw new Error(`La variable de la aplicación «${n.slice(2)}» no existe.`)
    return n
  }
  const condiciones = (a: AccionPlan, de: (n: string) => string): Condiciones => ({
    unir: a.unir ?? 'todas', lista: (a.condiciones ?? []).map((c) => ({ control: de(c.dato), operador: c.operador, valor: c.valor })),
  })
  /** Lee hasta el final del bloque. */
  const leer = (dentro: boolean): { lista: Accion[]; fin: 'sino' | 'fin' | '' } => {
    const lista: Accion[] = []
    while (i < plan.length) {
      const a = plan[i++]
      if (a.tipo === 'sino' || a.tipo === 'fin') {
        if (!dentro) throw new Error(`Hay un «${a.tipo}» sin su bloque.`)
        return { lista, fin: a.tipo }
      }
      lista.push(una(a))
    }
    if (dentro) throw new Error('Falta cerrar un bloque de acciones con «fin».')
    return { lista, fin: '' }
  }
  const bloque = (conSino: boolean): [Accion[], Accion[]] => {
    const a = leer(true)
    if (a.fin === 'fin') return [a.lista, []]
    if (!conSino) throw new Error('Ese bloque no admite «sino».')
    const b = leer(true)
    if (b.fin === 'sino') throw new Error('Hay un «sino» repetido.')
    return [a.lista, b.lista]
  }
  const valores = (a: AccionPlan) => (a.valores ?? []).map((v) => ({ nombre: v.nombre, valor: v.valor }))
  /** Las acciones que trabajan con los registros de una tabla. */
  const enTabla = (a: AccionPlan) => {
    const t = tabla(tablas, a.tabla ?? '')
    for (const v of a.valores ?? []) existeCampo(t, v.nombre)
    return { t, filtro: condiciones(a, (n) => existeCampo(t, n).nombre) }
  }
  function una(a: AccionPlan): Accion {
    const titulo = a.titulo || undefined
    switch (a.tipo) {
      case 'abrir': return { tipo: a.tipo, formulario: formulario(p, a.formulario).id, ...(a.valor && { clave: a.valor }), ...(a.valores?.length && { datos: valores(a) }) }
      case 'crear_registro': {
        const { t } = enTabla(a)
        if (!a.valores?.length) throw new Error(`Falta qué se escribe en el registro de «${t.nombre}».`)
        return { tipo: a.tipo, tabla: t.nombre, valores: valores(a), control: a.control ? dato(a.control) : '' }
      }
      case 'cambiar_registros': {
        const { t, filtro } = enTabla(a)
        if (!a.valores?.length) throw new Error(`Falta qué se cambia en «${t.nombre}».`)
        return { tipo: a.tipo, tabla: t.nombre, filtro, valores: valores(a) }
      }
      case 'borrar_registros': {
        const { t, filtro } = enTabla(a)
        return { tipo: a.tipo, tabla: t.nombre, filtro }
      }
      case 'buscar': {
        const { t, filtro } = enTabla(a)
        const [entonces, sino] = bloque(true)
        return { tipo: a.tipo, tabla: t.nombre, filtro, entonces, sino }
      }
      case 'cuenta': {
        const { t, filtro } = enTabla(a)
        const calculo = a.calculo ?? 'contar'
        if (calculo !== 'contar') existeCampo(t, a.campo ?? '')
        return { tipo: a.tipo, tabla: t.nombre, filtro, calculo, campo: calculo === 'contar' ? '' : a.campo!, control: dato(a.control) }
      }
      case 'transaccion': {
        const [hacer, error] = bloque(true)
        return { tipo: a.tipo, acciones: hacer, error }
      }
      case 'llamar': {
        const q = p.procedimientos?.find((q) => igual(q.nombre, a.formulario))
        if (!q) throw new Error(`No existe el procedimiento «${a.formulario}».`)
        for (const v of a.valores ?? []) if (!q.parametros.includes(v.nombre)) throw new Error(`«${q.nombre}» no recibe «${v.nombre}».`)
        return { tipo: a.tipo, procedimiento: q.id, datos: valores(a), control: a.control ? dato(a.control) : '' }
      }
      case 'devolver': return { tipo: a.tipo, valor: a.texto }
      case 'informe': {
        const r = p.informes?.find((r) => igual(r.nombre, a.formulario))
        if (!r) throw new Error(`No existe el informe «${a.formulario}».`)
        const modo = a.valor || 'ver'
        if (!MODOS.some(([k]) => k === modo)) throw new Error(`«${modo}» no es una forma de abrir un informe.`)
        const t = tabla(tablas, r.tabla ?? '')
        return { tipo: a.tipo, informe: r.id, modo: modo as ModoInforme, filtro: condiciones(a, (n) => existeCampo(t, n).nombre) }
      }
      case 'mensaje': return { tipo: a.tipo, texto: a.texto, titulo, clase: a.clase ?? 'informacion' }
      case 'notificar': return { tipo: a.tipo, texto: a.texto, clase: a.clase ?? 'informacion' }
      case 'notificar_sistema': return { tipo: a.tipo, texto: a.texto, titulo: a.titulo ?? '' }
      case 'poner': case 'sumar': return { tipo: a.tipo, control: dato(a.control), valor: a.texto }
      case 'calcular': return { tipo: a.tipo, control: dato(a.control), a: a.texto, operacion: a.operacion ?? '+', b: a.valor ?? '' }
      case 'marcar_error': return { tipo: a.tipo, control: control(f, a.control).id, texto: a.texto }
      case 'mostrar': case 'ocultar': case 'activar': case 'desactivar': case 'enfocar': return { tipo: a.tipo, control: control(f, a.control).id }
      case 'pedir': return { tipo: a.tipo, texto: a.texto, titulo, entrada: a.entrada ?? 'texto', opciones: a.opciones ?? [], inicial: a.valor ?? '', obligatorio: true, control: dato(a.control), cancelar: [] }
      case 'esperar': return { tipo: a.tipo, ms: Math.min(3_600_000, Math.max(1, Math.round(Number(a.valor)) || 1000)) }
      case 'preguntar': {
        const [entonces, sino] = bloque(true)
        return { tipo: a.tipo, texto: a.texto, titulo, si: 'Sí', no: 'No', entonces, sino }
      }
      case 'si': {
        const c = condiciones(a, dato)
        const [entonces, sino] = bloque(true)
        return { tipo: a.tipo, condiciones: c, entonces, sino }
      }
      case 'intentar': {
        const [hacer, error] = bloque(true)
        return { tipo: a.tipo, acciones: hacer, error }
      }
      case 'repetir': return { tipo: a.tipo, veces: a.valor ?? '', acciones: bloque(false)[0] }
      case 'mientras': return { tipo: a.tipo, condiciones: condiciones(a, dato), acciones: bloque(false)[0] }
      case 'por_cada': {
        const t = tabla(tablas, a.tabla ?? '')
        return { tipo: a.tipo, tabla: t.nombre, filtro: condiciones(a, (n) => existeCampo(t, n).nombre), acciones: bloque(false)[0] }
      }
      case 'sino': case 'fin': throw new Error(`Hay un «${a.tipo}» sin su bloque.`)
      case 'codigo': throw new Error('El asistente no usa código: hazlo con acciones.')
      default: return { tipo: a.tipo }
    }
  }
  const { lista } = leer(false)
  for (const { accion: a, bucles } of recorrer(lista)) if ((a.tipo === 'romper' || a.tipo === 'continuar') && !bucles) throw new Error(`«${a.tipo}» solo sirve dentro de un bucle.`)
  return lista
}

/** Al revés que `acciones`: así ve la IA lo que ya hay, con la misma forma en la que lo escribe. */
function aplanar(lista: Accion[], dato: (id: string) => string, form: (id: string) => string): object[] {
  return lista.flatMap((a) => {
    const c: Record<string, unknown> = { ...a }
    delete c.pausa
    if ('control' in a) c.control = a.control && dato(a.control)
    if ('formulario' in a) c.formulario = form(a.formulario)
    if (a.tipo === 'informe') Object.assign(c, { informe: undefined, modo: undefined, formulario: form(a.informe), valor: a.modo })
    if (a.tipo === 'abrir') Object.assign(c, { clave: undefined, datos: undefined, valor: a.clave, valores: a.datos })
    if (a.tipo === 'llamar') Object.assign(c, { procedimiento: undefined, datos: undefined, formulario: form(a.procedimiento), valores: a.datos })
    if (a.tipo === 'devolver') Object.assign(c, { valor: undefined, texto: a.valor })
    const deCampos = 'filtro' in a
    const k = deCampos ? a.filtro : 'condiciones' in a ? a.condiciones : null
    if (k) Object.assign(c, { filtro: undefined, unir: k.unir, condiciones: k.lista.map((q) => ({ dato: deCampos ? q.control : dato(q.control), operador: q.operador, valor: q.valor })) })
    if (a.tipo === 'poner' || a.tipo === 'sumar') Object.assign(c, { valor: undefined, texto: a.valor })
    if (a.tipo === 'calcular') Object.assign(c, { a: undefined, b: undefined, texto: a.a, valor: a.b })
    if (a.tipo === 'repetir') Object.assign(c, { veces: undefined, valor: a.veces })
    if (a.tipo === 'esperar') Object.assign(c, { ms: undefined, valor: String(a.ms) })
    if (a.tipo === 'pedir') Object.assign(c, { inicial: undefined, valor: a.inicial })
    const r = ramas(a)
    for (const x of r) delete c[x.clave]
    // Lo que se hace al cancelar una petición no tiene sitio en la forma plana.
    if (!r.length || a.tipo === 'pedir') return [c]
    return [c, ...aplanar(r[0].lista, dato, form), ...(r[1]?.lista.length ? [{ tipo: 'sino' }, ...aplanar(r[1].lista, dato, form)] : []), { tipo: 'fin' }]
  })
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
    case 'generar_pantallas': {
      const detalle = o.detalle ? tabla(tablas, o.detalle) : undefined
      if (detalle && !detallesDe(tabla(tablas, o.tabla), tablas).includes(detalle)) throw new Error(`«${o.detalle}» no tiene un campo relacionado con «${o.tabla}».`)
      p.formularios.push(...generarPantallas(p, tabla(tablas, o.tabla), tablas, detalle))
      return
    }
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
      const conOpciones = ['lista', 'lista_visible', 'opciones', 'combo', 'casillas'].includes(o.tipo)
      if (o.tipo === 'texto') Object.assign(extra, { formato: o.formato, ...(o.formato === 'mascara' && { mascara: o.mascara || '000' }) })
      if (o.tipo === 'web') extra.direccion = o.texto
      if (o.tipo === 'arbol' || o.tipo === 'vista_lista') {
        if (o.tabla) {
          const t = tabla(tablas, o.tabla)
          Object.assign(extra, { tabla: t.nombre, mostrar: campoVisible(t), padre: t.columnas.find((c) => c.referencia === t.nombre)?.nombre, ...(o.abrir && { alAbrir: formulario(p, o.abrir).id }) })
          if (o.tipo === 'arbol') delete extra.opciones
        } else if (o.tipo === 'vista_lista') throw new Error('La vista de lista necesita una tabla.')
        else if (o.opciones.length) extra.opciones = o.opciones
      }
      if (o.calculo) {
        if (!ficha.dato) throw new Error(`«${ficha.nombre}» no puede llevar un cálculo.`)
        const mal = errorDeFormula(o.calculo)
        if (mal) throw new Error(mal)
        extra.calculo = o.calculo
      }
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
        Object.assign(extra, { tabla: t.nombre, columnas: columnasRejilla(o.enlace ? { ...t, columnas: t.columnas.filter((c) => c.nombre !== o.enlace) } : t, tablas), ...(o.abrir && { alAbrir: formulario(p, o.abrir).id }), ...(o.editable && { editable: true }) })
        if (o.enlace) {
          if (!f.tabla) throw new Error(`«${f.nombre}» no tiene tabla: no hay registro al que unir las líneas.`)
          extra.enlace = existeCampo(t, o.enlace).nombre
        }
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
      if (['boton', 'enlace', 'imagen', 'temporizador'].includes(o.tipo)) extra.clic = acciones(p, f, tablas, o.acciones)
      if (ficha.inicial.elementos) {
        const lista: ElementoMenu[] = []
        for (const e of o.elementos) {
          if (e.icono && !DE_APLICACION.includes(e.icono)) throw new Error(`No existe el icono «${e.icono}».`)
          const nuevo: ElementoMenu = { id: nuevoId(), texto: e.texto, ...(e.icono && { icono: e.icono }), ...(e.atajo && { atajo: e.atajo }), activo: true, acciones: acciones(p, f, tablas, e.acciones), hijos: [] }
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
    case 'poner_acciones': {
      const f = formulario(p, o.formulario)
      const lista = acciones(p, f, tablas, o.acciones)
      if (!o.control) {
        if (!en(EVENTOS_FORMULARIO, o.evento)) throw new Error(`«${o.evento}» no es un evento del formulario.`)
        f[o.evento] = lista
        return
      }
      const c = control(f, o.control)
      const e = o.evento
      if (!en(EVENTOS_CONTROL, e) || !eventosControl(c).some((x) => x.id === e)) throw new Error(`«${c.nombre}» no tiene el evento «${o.evento}».`)
      c[e] = lista
      return
    }
    case 'cambiar_validacion': {
      const c = control(formulario(p, o.formulario), o.control)
      if (!eventosControl(c).some((x) => x.id === 'siVacio')) throw new Error(`«${c.nombre}» no tiene un dato que comprobar.`)
      for (const r of o.reglas) if (!operadoresDeRegla(c).some(([k]) => k === r.operador)) throw new Error(`La comparación «${r.operador}» no sirve para «${c.nombre}».`)
      c.obligatorio = o.obligatorio
      c.avisoVacio = o.aviso_vacio || undefined
      c.avisoInvalido = o.aviso_invalido || undefined
      c.reglas = o.reglas.length ? o.reglas.map((r) => ({ operador: r.operador, valor: r.valor, texto: r.texto })) : undefined
      return
    }
    case 'crear_informe': {
      if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(o.nombre)) throw new Error(`«${o.nombre}» no es un nombre de informe válido.`)
      if (p.informes?.some((i) => igual(i.nombre, o.nombre))) throw new Error(`Ya existe el informe «${o.nombre}».`)
      if (!PAPELES[o.papel]) throw new Error(`No existe el papel «${o.papel}».`)
      const t = tabla(tablas, o.tabla)
      const campos = [...new Set(o.campos)].map((n) => existeCampo(t, n).nombre)
      if (!campos.length) throw new Error('El informe necesita al menos un campo.')
      for (const n of o.totales) if (!sumables(t).includes(existeCampo(t, n).nombre)) throw new Error(`«${n}» no se puede sumar.`)
      const grupos = o.grupos.map((g) => {
        const c = existeCampo(t, g.campo)
        return { campo: c.nombre, periodo: c.tipo === 'fecha' || c.tipo === 'fecha_hora' ? g.periodo || null : null }
      })
      p.informes = [...(p.informes ?? []), informeDesdeTabla({ nombre: o.nombre, titulo: o.titulo || o.nombre, tabla: t, campos, grupos, totales: o.totales.filter((n) => campos.includes(n)), papel: o.papel, horizontal: o.horizontal, acento: p.tema.acento }, tablas)]
      return
    }
    case 'crear_variable':
      if (!NOMBRE.test(o.nombre)) throw new Error(`«${o.nombre}» no es un nombre de variable válido.`)
      if (p.variables?.some((v) => igual(v.nombre, o.nombre))) throw new Error(`Ya existe la variable «${o.nombre}».`)
      p.variables = [...(p.variables ?? []), { nombre: o.nombre, inicial: o.inicial }]
      return
    case 'crear_procedimiento': {
      if (!NOMBRE.test(o.nombre)) throw new Error(`«${o.nombre}» no es un nombre de procedimiento válido.`)
      if (p.procedimientos?.some((q) => igual(q.nombre, o.nombre))) throw new Error(`Ya existe el procedimiento «${o.nombre}».`)
      for (const d of o.datos) if (!NOMBRE.test(d)) throw new Error(`«${d}» no es un nombre de dato válido.`)
      const q: Procedimiento = { id: nuevoId(), nombre: o.nombre, parametros: [...new Set(o.datos)], acciones: [] }
      // Se añade antes de leer sus acciones: puede llamarse a sí mismo.
      p.procedimientos = [...(p.procedimientos ?? []), q]
      p.procedimientos.at(-1)!.acciones = acciones(p, contextoDe(q), tablas, o.acciones)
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
  const nombre = (id: string | undefined) => [...p.formularios, ...(p.informes ?? []), ...(p.procedimientos ?? [])].find((f) => f.id === id)?.nombre ?? ''
  const deControl = (f: Formulario, id: string) => f.controles.find((c) => c.id === id)?.nombre ?? ''
  const lista = (f: Formulario, l: Accion[]) => aplanar(l, (id) => (id.startsWith('@') ? id : deControl(f, id)), nombre)
  /** Lo que pasa en cada evento de un control o del formulario. */
  const eventos = (f: Formulario, c?: Control) => {
    const l = listasDe(f).filter((x) => x.control === c && !x.elemento).map((x) => [x.evento, lista(f, x.acciones)])
    return l.length ? Object.fromEntries(l) : undefined
  }
  const menu = (f: Formulario, l: ElementoMenu[]): object[] => l.map((e) => ({ texto: e.texto, acciones: lista(f, e.acciones), ...(e.hijos.length && { elementos: menu(f, e.hijos) }) }))
  return {
    aplicacion: p.nombre,
    tema: p.tema,
    base_de_datos: p.conexion?.motor ?? null,
    formulario_abierto: abierto,
    tablas: tablas.map((t) => ({
      nombre: t.nombre,
      ...(t.vista && { solo_lectura: true }),
      campos: t.columnas.map((c) => ({ nombre: c.nombre, tipo: c.tipo, ...(c.clave && { clave: true }), ...(c.obligatoria && { obligatorio: true }), ...(c.referencia && { relacion: c.referencia }) })),
    })),
    informes: p.informes?.map((i) => ({ nombre: i.nombre, titulo: i.titulo, tabla: i.tabla, grupos: i.grupos.map((g) => g.campo), se_piden: i.parametros.map((q) => q.nombre) })),
    variables: p.variables?.map((v) => v.nombre),
    procedimientos: p.procedimientos?.map((q) => ({ nombre: q.nombre, datos: q.parametros, acciones: lista(contextoDe(q), q.acciones) })),
    con_usuarios: !!p.roles?.length,
    formularios: p.formularios.map((f) => ({
      nombre: f.nombre, titulo: f.titulo, tabla: f.tabla, en_menu: f.enMenu, ancho: f.ancho, alto: f.alto,
      ventana: { borde: ventanaDe(f).borde, minimizar: ventanaDe(f).minimizar, maximizar: ventanaDe(f).maximizar },
      eventos: eventos(f),
      controles: f.controles.map((c) => ({
        nombre: c.nombre, tipo: c.tipo, x: c.x, y: c.y, ancho: c.ancho, alto: c.alto, visible: c.visible, texto: c.texto, campo: c.campo, tabla: c.tabla,
        editable: c.editable, enlace: c.enlace, calculo: c.calculo, columnas: c.editable ? c.columnas?.map((k) => ({ campo: k.campo, formula: k.formula })) : undefined,
        abre: c.alAbrir && nombre(c.alAbrir),
        dentro_de: c.dentro && deControl(f, c.dentro.id),
        aspecto: c.aspecto, cursor: c.cursor, formato: c.formato === 'libre' ? undefined : c.formato, opciones: c.opciones?.length ? c.opciones : undefined, intervalo: c.intervalo,
        elementos: c.elementos && menu(f, c.elementos),
        eventos: eventos(f, c),
        obligatorio: c.obligatorio || undefined, aviso_vacio: c.avisoVacio, aviso_invalido: c.avisoInvalido, reglas: c.reglas,
        grafico: c.grafico && { forma: c.grafico.forma, grupo: c.grafico.grupo, periodo: c.grafico.periodo, calculo: c.grafico.calculo, campo: c.grafico.campo },
      })),
    })),
  }
}
