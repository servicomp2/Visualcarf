// El formulario y sus controles, vistos desde el código.
import { cadena } from '../decimal'
import { Fallo } from '../valores'
import { type Accion, CATALOGO, type Aspecto, type Columna, type Control, type Fila, type Formulario, type Procedimiento, type Tabla, type TipoControl, type Valor } from '../modelo'
import { aCampo, deBase, Registro, type BaseCodigo } from './base'
import { Objeto, type Ahora, type Miembro, type Miembros } from './objetos'
import { Coleccion, esNumero, Fecha, Lista, logico, numero, texto, type Dato } from './valores'

/** Lo que el formulario abierto deja hacer. */
export interface Puente {
  formulario: Formulario
  tablas: () => Tabla[]
  /** Como está ahora, con lo que ha cambiado desde que se abrió. */
  control: (id: string) => Control
  cambiar: (id: string, que: Partial<Control>) => void
  valor: (id: string) => Valor
  /** Como si lo escribiera la persona. */
  poner: (id: string, v: Valor) => void
  enfocar: (id: string) => Promise<void>
  error: (id: string, motivo?: string | null) => string
  /** Cumple sus reglas. */
  valido: (id: string) => boolean
  /** Un campo del registro elegido en una tabla, también los calculados. */
  dato: (id: string, campo: string) => Dato
  /** Todos los valores de una columna de una tabla que se edita. */
  columna: (id: string, campo: string) => Dato[] | null
  /** Las variables de los bloques de este formulario. */
  variable: (n: string, v?: Valor) => Dato
  /** Lo que el formulario y la aplicación saben hacer con bloques. */
  accion: (a: Accion) => Promise<void>
  pagina: (id: string, n?: number) => number
  /** Registro elegido en una tabla, un árbol o una lista. */
  elegido: (id: string) => Fila | null
  /** Filas que se ven en una tabla que se edita. */
  filas: (id: string) => Fila[] | null
  releer: () => void
  campo: (n: string) => Columna | undefined
  registro: () => Fila
  ponerCampo: (n: string, v: Valor) => void
  estado: () => { nuevo: boolean; cambios: boolean }
  titulo: (t?: string) => Ahora<string>
  /** Un procedimiento hecho con bloques. */
  procedimiento: (p: Procedimiento, datos: Valor[]) => Promise<Valor>
  hacer: (que: 'guardar' | 'nuevo' | 'eliminar' | 'validar' | 'cerrar' | 'refrescar' | 'primero' | 'anterior' | 'siguiente' | 'ultimo', callado?: boolean) => Promise<void>
}

const TIPO: Partial<Record<TipoControl, Columna['tipo']>> = {
  numero: 'decimal', deslizador: 'decimal', progreso: 'decimal', casilla: 'booleano', interruptor: 'booleano', fecha: 'fecha', calendario: 'fecha', fecha_hora: 'fecha_hora',
}

export class ControlCodigo extends Objeto {
  constructor(readonly p: Puente, readonly id: string, readonly b: BaseCodigo) {
    super()
  }
  get c(): Control { return this.p.control(this.id) }
  get nombre() { return this.c.nombre }
  get tipo(): Columna['tipo'] {
    return TIPO[this.c.tipo] ?? (this.c.campo ? (this.p.campo(this.c.campo)?.tipo ?? 'texto') : 'texto')
  }
  get valor(): Dato { return deBase(this.p.valor(this.id), this.tipo) }
  set valor(v: Dato) {
    const r = aCampo(v, { nombre: this.nombre, tipo: this.tipo } as Columna)
    // El campo de fecha y hora del navegador quiere una T en medio.
    this.p.poner(this.id, this.c.tipo === 'fecha_hora' && typeof r === 'string' ? r.replace(' ', 'T').padEnd(16, 'T00:00').slice(0, 16) : r)
  }
  aspecto(a: Partial<Aspecto>) { this.p.cambiar(this.id, { aspecto: { ...this.c.aspecto, ...a } }) }
  get opciones(): string[] {
    if (this.c.relacion) throw new Fallo(`Las opciones de «${this.nombre}» salen de la tabla «${this.c.relacion.tabla}»: cambia sus registros.`)
    return this.c.opciones ?? []
  }
  set opciones(opciones: string[]) { this.p.cambiar(this.id, { opciones }) }
  /** Una posición que existe en la lista. */
  lugar(d: Dato, mas = 0): number {
    const n = numero(d)
    if (!Number.isInteger(n) || n < 0 || n >= this.opciones.length + mas) throw new Fallo(`«${this.nombre}» no tiene la posición ${texto(d)}.`)
    return n
  }
  registro(): Registro | null {
    const f = this.p.elegido(this.id)
    const t = this.p.tablas().find((t) => t.nombre === this.c.tabla)
    return f && t ? new Registro(this.b, t, f) : null
  }
  recorrer(): Dato[] {
    const filas = this.p.filas(this.id)
    const t = this.p.tablas().find((t) => t.nombre === this.c.tabla)
    if (filas && t) return filas.map((f) => new Registro(this.b, t, f))
    if (this.c.opciones) return [...this.opciones]
    return super.recorrer() as never
  }
  protected miembros(): Miembros<this> { return miembrosDe(this.c.tipo) as Miembros<this> }
}

type M = Miembro<ControlCodigo>
const propiedad = (k: keyof Control, tipo: 'texto' | 'numero' | 'logico'): M => ({
  lee: (o) => (o.c[k] as Dato | undefined) ?? (tipo === 'texto' ? '' : tipo === 'numero' ? 0 : false),
  pone: (o, v) => o.p.cambiar(o.id, { [k]: tipo === 'texto' ? texto(v) : tipo === 'numero' ? numero(v) : logico(v) }),
})
const medida = (k: 'x' | 'y' | 'ancho' | 'alto'): M => ({ lee: (o) => o.c[k], pone: (o, v) => o.p.cambiar(o.id, { [k]: Math.round(numero(v)) }) })
/** «#AB1200», o un color con su nombre en inglés, como en una página web. */
const color = (k: 'colorTexto' | 'colorFondo' | 'colorBorde'): M => ({
  lee: (o) => o.c.aspecto?.[k] ?? '',
  pone(o, v) {
    const s = texto(v).trim()
    if (s && !/^#([0-9a-f]{3}|[0-9a-f]{6})$|^[a-z]+$/i.test(s)) throw new Fallo(`«${s}» no es un color. Se escribe "#FF0000" o su nombre en inglés, como "red".`)
    o.aspecto({ [k]: s || undefined })
  },
})
const letra = (k: 'negrita' | 'cursiva' | 'subrayado'): M => ({ lee: (o) => !!o.c.aspecto?.[k], pone: (o, v) => o.aspecto({ [k]: logico(v) }) })

const SIEMPRE: Miembros<ControlCodigo> = { Name: { lee: (o) => o.nombre }, Enabled: propiedad('activo', 'logico') }
const VISIBLES: Miembros<ControlCodigo> = {
  Visible: propiedad('visible', 'logico'),
  Left: medida('x'), Top: medida('y'), Width: medida('ancho'), Height: medida('alto'),
  ToolTipText: propiedad('sugerencia', 'texto'),
  BackColor: color('colorFondo'), ForeColor: color('colorTexto'), BorderColor: color('colorBorde'),
  FontName: { lee: (o) => o.c.aspecto?.fuente ?? '', pone: (o, v) => o.aspecto({ fuente: texto(v) || undefined }) },
  FontSize: { lee: (o) => o.c.aspecto?.tamano ?? 0, pone: (o, v) => o.aspecto({ tamano: numero(v) || undefined }) },
  FontBold: letra('negrita'), FontItalic: letra('cursiva'), FontUnderline: letra('subrayado'),
  SetFocus: { llama: (o) => o.p.enfocar(o.id) },
}
const DATO: Miembros<ControlCodigo> = {
  Text: { lee: (o) => texto(o.valor), pone: (o, v) => void (o.valor = v) },
  Value: { lee: (o) => o.valor, pone: (o, v) => void (o.valor = v) },
  Locked: propiedad('soloLectura', 'logico'),
  /** El aviso rojo junto al control. Vacío, lo quita. */
  /** Si lo escrito cumple sus reglas. */
  Valid: { lee: (o) => o.p.valido(o.id) },
  ErrorText: { lee: (o) => o.p.error(o.id), pone: (o, v) => void o.p.error(o.id, texto(v) || null) },
}
const LIMPIA: Miembros<ControlCodigo> = { Clear: { llama: (o) => void (o.valor = o.tipo === 'booleano' ? false : null) } }
const LIMITES: Miembros<ControlCodigo> = { Min: propiedad('minimo', 'numero'), Max: propiedad('maximo', 'numero') }
const ROTULO: Miembros<ControlCodigo> = { Caption: propiedad('texto', 'texto') }
const LISTA: Miembros<ControlCodigo> = {
  AddItem: {
    datos: [1, 2],
    llama(o, [v, en]) {
      const l = [...o.opciones]
      l.splice(en === undefined ? l.length : o.lugar(en, 1), 0, texto(v))
      o.opciones = l
    },
  },
  RemoveItem: {
    datos: [1, 1],
    llama(o, [en]) {
      const k = o.lugar(en)
      const quitada = o.opciones[k]
      o.opciones = o.opciones.filter((_, i) => i !== k)
      if (texto(o.valor) === quitada && !o.opciones.includes(quitada)) o.valor = null
    },
  },
  Clear: {
    llama(o) {
      o.opciones = []
      o.valor = null
    },
  },
  List: { lee: (o) => new Lista([...o.opciones], 'string') },
  ListCount: { lee: (o) => o.opciones.length },
  ListIndex: {
    lee: (o) => o.opciones.indexOf(texto(o.valor)),
    pone: (o, v) => void (o.valor = numero(v) < 0 ? null : o.opciones[o.lugar(v)]),
  },
}
const marcadas = (o: ControlCodigo) => String(o.p.valor(o.id) ?? '').split(';').map((s) => s.trim()).filter(Boolean)
const MARCADAS: Miembros<ControlCodigo> = {
  /** Las casillas marcadas, para recorrerlas. */
  SelectedItems: {
    lee(o) {
      const c = new Coleccion()
      for (const v of marcadas(o)) c.agregar(v)
      return c
    },
  },
  Selected: { datos: [1, 1], llama: (o, [v]) => marcadas(o).includes(texto(v)) },
}
const TABLA: Miembros<ControlCodigo> = {
  /** El registro elegido, o Nothing. */
  Row: { lee: (o) => o.registro() },
  /** Un campo del registro elegido, o nada si no hay ninguno. */
  Field: { datos: [1, 1], llama: (o, [n]) => o.p.dato(o.id, texto(n)) },
  Refresh: { llama: (o) => o.p.releer() },
}
const EDITABLE: Miembros<ControlCodigo> = {
  RowCount: { lee: (o) => o.p.filas(o.id)?.length ?? 0 },
  /** Los valores de una columna, para sumarlos: Sum(tblLineas.Column("total")). */
  Column: {
    datos: [1, 1],
    llama(o, [n]) {
      const l = o.p.columna(o.id, texto(n))
      if (!l) throw new Fallo(`«${o.nombre}» no es una tabla que se edite, o no tiene la columna «${texto(n)}».`)
      return new Lista(l)
    },
  },
}

const POR_TIPO: Partial<Record<TipoControl, Miembros<ControlCodigo>[]>> = {
  etiqueta: [ROTULO], boton: [ROTULO], enlace: [ROTULO], casilla: [ROTULO, LIMPIA], interruptor: [ROTULO, LIMPIA], panel: [ROTULO], grupo: [ROTULO], grafico: [ROTULO, { Refresh: TABLA.Refresh }],
  texto: [LIMPIA, { MaxLength: propiedad('largo', 'numero'), PlaceHolder: propiedad('ayuda', 'texto') }],
  texto_largo: [LIMPIA, { MaxLength: propiedad('largo', 'numero'), PlaceHolder: propiedad('ayuda', 'texto') }],
  texto_rico: [LIMPIA], fecha: [LIMPIA], hora: [LIMPIA], fecha_hora: [LIMPIA], calendario: [LIMPIA], color: [LIMPIA], archivo: [LIMPIA],
  numero: [LIMPIA, LIMITES], deslizador: [LIMPIA, LIMITES], progreso: [LIMPIA, LIMITES],
  lista: [LISTA], lista_visible: [LISTA], opciones: [LISTA], combo: [LISTA], casillas: [LISTA, MARCADAS], arbol: [LIMPIA, TABLA],
  rejilla: [TABLA, EDITABLE], vista_lista: [TABLA],
  pestanas: [{ Tab: { lee: (o) => o.p.pagina(o.id), pone: (o, v) => void o.p.pagina(o.id, numero(v)) } }],
  imagen: [{ Picture: propiedad('imagen', 'texto') }],
  web: [{ Address: propiedad('direccion', 'texto') }],
  temporizador: [{ Interval: { lee: (o) => o.c.intervalo ?? 1000, pone: (o, v) => o.p.cambiar(o.id, { intervalo: Math.max(10, Math.round(numero(v))) }) } }],
  barra_estado: [ROTULO, { Visible: VISIBLES.Visible }], barra_herramientas: [{ Visible: VISIBLES.Visible }], menu: [{ Visible: VISIBLES.Visible }],
}
const hechos: Partial<Record<TipoControl, Miembros<ControlCodigo>>> = {}
/** Lo que tiene cada tipo de control. El editor lo usa también para sugerir y comprobar. */
export function miembrosDe(t: TipoControl): Miembros<ControlCodigo> {
  return (hechos[t] ??= Object.assign({}, SIEMPRE, CATALOGO[t].bandeja ? {} : VISIBLES, CATALOGO[t].dato ? DATO : {}, ...(POR_TIPO[t] ?? [])))
}

/** `Me`: el formulario abierto. Sus controles y los campos de su registro son también sus miembros. */
export class FormularioCodigo extends Objeto {
  private controles = new Map<string, ControlCodigo>()
  constructor(readonly p: Puente, readonly b: BaseCodigo) {
    super()
    for (const c of p.formulario.controles) this.controles.set(c.nombre.toLowerCase(), new ControlCodigo(p, c.id, b))
  }
  get nombre() { return this.p.formulario.nombre }
  control(n: string) { return this.controles.get(n.toLowerCase()) }
  protected miembros(): Miembros<this> { return FORMULARIO as Miembros<this> }
  protected otro(n: string): never {
    throw new Fallo(`«${this.nombre}» no tiene «${n}»: no es un control, un campo de su tabla ni una parte del formulario.`)
  }
  private suyo(n: string) { return Object.keys(FORMULARIO).some((k) => k.toLowerCase() === n.toLowerCase()) }
  leer(n: string): Ahora<Dato> {
    const c = this.control(n)
    if (c) return c
    const k = this.suyo(n) ? undefined : this.p.campo(n)
    return k ? deBase(this.p.registro()[k.nombre], k.tipo) : super.leer(n)
  }
  poner(n: string, v: Dato): Ahora<void> {
    const k = this.suyo(n) || this.control(n) ? undefined : this.p.campo(n)
    return k ? this.p.ponerCampo(k.nombre, aCampo(v, k)) : super.poner(n, v)
  }
}
const callado = (d: Dato[]) => d.length > 0 && logico(d[0])
const FORMULARIO: Miembros<FormularioCodigo> = {
  Name: { lee: (o) => o.nombre },
  Caption: { lee: (o) => o.p.titulo(), pone: async (o, v) => void (await o.p.titulo(texto(v))) },
  Width: { lee: (o) => o.p.formulario.ancho },
  Height: { lee: (o) => o.p.formulario.alto },
  /** Guarda el registro. Con True, sin decir «Guardado». */
  Save: { datos: [0, 1], llama: (o, d) => o.p.hacer('guardar', callado(d)) },
  AddNew: { llama: (o) => o.p.hacer('nuevo') },
  /** Borra el registro. Con True, sin preguntar. */
  Delete: { datos: [0, 1], llama: (o, d) => o.p.hacer('eliminar', callado(d)) },
  MoveFirst: { llama: (o) => o.p.hacer('primero') },
  MovePrevious: { llama: (o) => o.p.hacer('anterior') },
  MoveNext: { llama: (o) => o.p.hacer('siguiente') },
  MoveLast: { llama: (o) => o.p.hacer('ultimo') },
  Validate: { llama: (o) => o.p.hacer('validar') },
  Refresh: { llama: (o) => o.p.hacer('refrescar') },
  Close: { llama: (o) => o.p.hacer('cerrar') },
  IsNew: { lee: (o) => o.p.estado().nuevo },
  Changed: { lee: (o) => o.p.estado().cambios },
}
export const MIEMBROS_FORMULARIO = Object.keys(FORMULARIO)

/** Otro formulario, por su nombre: se le dan datos y se abre con Show. */
export class OtroFormulario extends Objeto {
  private datos: Record<string, string> = {}
  constructor(private f: Formulario, private abrir: (f: Formulario, registro: Fila | string | null, datos?: Record<string, string>) => Ahora<void>) {
    super()
  }
  get nombre() { return this.f.nombre }
  dar(n: string, v: Dato) {
    this.datos[n] = v === null ? '' : v instanceof Fecha ? v.iso : typeof v === 'boolean' ? String(v) : esNumero(v) ? cadena(v) : texto(v)
  }
  protected miembros(): Miembros<this> { return OTRO as Miembros<this> }
  protected otro(n: string): never {
    throw new Fallo(`El formulario «${this.nombre}» no tiene «${n}».`)
  }
  leer(n: string): Ahora<Dato> {
    const c = this.f.controles.find((c) => c.nombre.toLowerCase() === n.toLowerCase())
    return c ? new ControlDeOtro(this, c) : super.leer(n)
  }
  /** Lo que no es un control llega a las variables públicas del formulario. */
  poner(n: string, v: Dato) { this.dar(n, v) }
  async mostrar(registro: Dato = null) {
    const datos = this.datos
    this.datos = {}
    if (registro instanceof Registro && registro.nuevo) throw new Fallo('Guarda el registro antes de abrir el formulario con él.')
    await this.abrir(this.f, registro instanceof Registro ? registro.original : registro === null ? null : texto(registro), Object.keys(datos).length ? datos : undefined)
  }
}
const OTRO: Miembros<OtroFormulario> = {
  Name: { lee: (o) => o.nombre },
  /** Con un registro o su clave, lo abre para cambiarlo. */
  Show: { datos: [0, 1], llama: (o, [r]) => o.mostrar(r ?? null) },
}
export const MIEMBROS_OTRO = Object.keys(OTRO)
class ControlDeOtro extends Objeto {
  constructor(private f: OtroFormulario, private c: Control) {
    super()
  }
  get nombre() { return `${this.f.nombre}.${this.c.nombre}` }
  protected miembros(): Miembros<this> {
    const m = { pone: (_: unknown, v: Dato) => this.f.dar(this.c.nombre, v) }
    return CATALOGO[this.c.tipo].dato ? { Text: m, Value: m } : { Caption: m }
  }
  leer(n: string): never {
    throw new Fallo(`«${this.nombre}.${n}» está en otra ventana: desde aquí solo se le puede dar un valor antes de abrirla con Show.`)
  }
}
