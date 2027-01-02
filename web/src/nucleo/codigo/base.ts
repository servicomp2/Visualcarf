// La base de datos vista desde el código: DB, sus tablas, sus registros y los Recordset.
import { claveDe, type Datos, type Lote } from '../api'
import type { Columna, Fila, Tabla, Valor } from '../modelo'
import { cadena, Decimal, esEntero, leerNumero } from '../decimal'
import { Fallo } from '../valores'
import { Objeto, type Miembros } from './objetos'
import { Coleccion, decimal, Fecha, fecha, leerFecha, Lista, logico, numero, simple, texto, type Dato } from './valores'

/** Lo que la base necesita de quien ejecuta. */
export interface Enchufe {
  datos: Datos
  tablas: () => Tabla[]
  iniciar: () => Promise<Lote>
  /** Algo ha cambiado en la base: las pantallas tienen que volver a leer. */
  alCambiar: () => void
}

const nombrar = (n: string) => `"${n.replaceAll('"', '""')}"`
const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** Un valor de la base, con el tipo que tiene en el código. */
export function deBase(v: Valor | undefined, tipo: Columna['tipo']): Dato {
  if (v === null || v === undefined) return null
  if (tipo === 'decimal' || tipo === 'entero') {
    return leerNumero(String(v)) ?? v
  }
  if (tipo === 'booleano') return typeof v === 'boolean' ? v : logico(v)
  if (tipo === 'fecha' || tipo === 'fecha_hora') return leerFecha(String(v)) ?? v
  return v
}
/** Un dato del código, como lo admite un campo. */
export function aCampo(v: Dato, c: Columna): Valor {
  if (v === null) return null
  const es_texto = c.tipo === 'texto' || c.tipo === 'texto_largo' || c.tipo === 'otro'
  if (v === '' && !es_texto) return null
  try {
    switch (c.tipo) {
      case 'entero': {
        const n = decimal(v)
        if (!esEntero(n)) throw new Fallo(`${texto(v)} tiene decimales.`)
        return cadena(n)
      }
      case 'decimal': return cadena(decimal(v))
      case 'booleano': return logico(v)
      case 'fecha': return fecha(v).iso.slice(0, 10)
      case 'fecha_hora': return fecha(v).iso
      default: return v instanceof Fecha ? v.iso : texto(v)
    }
  } catch (e) {
    throw e instanceof Fallo ? new Fallo(`No se puede guardar en «${c.nombre}»: ${e.message}`) : e
  }
}
/** Un dato para un «?». */
function aDato(v: Dato): Valor | Valor[] {
  if (v instanceof Lista) return v.datos.map((x) => aDato(x) as Valor)
  if (v instanceof Coleccion) return v.datos.map((x) => aDato(x.valor) as Valor)
  if (v instanceof Fecha || v instanceof Decimal) return simple(v)
  if (v !== null && typeof v === 'object') throw new Fallo('A una consulta se le pasan datos, no objetos.')
  return v
}

interface Resultante {
  columnas: { nombre: string; tipo: Columna['tipo'] }[]
  filas: Fila[]
  afectados: number
}

const ROTA = 'Una parte de la transacción se deshizo, así que no se ha guardado nada.'

/** `DB`: cada tabla es uno de sus miembros. */
export class BaseCodigo extends Objeto {
  readonly nombre = 'DB'
  /** La transacción abierta por el código o aquella desde la que se le ha llamado. */
  lote: Lote | undefined
  private propia = false
  /** BeginTrans dentro de otra transacción: todo se guarda o se deshace con la de fuera. */
  private dentro = 0
  private rota = false
  constructor(readonly e: Enchufe) {
    super()
  }
  get datos(): Datos { return this.lote?.datos ?? this.e.datos }

  cambiado() {
    if (this.lote) this.lote.alConfirmar(this.e.alCambiar)
    else this.e.alCambiar()
  }
  async hacer(orden: string, datos: Dato[]): Promise<Resultante> {
    const r = await this.datos.hacer(orden, datos.map(aDato))
    if (!r.columnas.length) this.cambiado()
    return r
  }
  tabla(n: string): Tabla | undefined {
    const t = this.e.tablas()
    return t.find((t) => t.nombre === n) ?? t.find((t) => igual(t.nombre, n))
  }
  /** `New Clientes`. */
  crear(n: string): Registro {
    const t = this.tabla(n)
    if (!t) throw new Fallo(`No existe la tabla «${n}».`)
    if (t.vista) throw new Fallo(`«${t.nombre}» es una consulta: no se le pueden añadir registros.`)
    return new Registro(this, t, null)
  }
  /** Lo que quede a medias al terminar se deshace. Devuelve si lo había. */
  async cerrar(): Promise<boolean> {
    this.dentro = 0
    this.fallida = false
    if (!this.propia) return false
    await this.deshacer()
    return true
  }
  /** El código formaba parte de la transacción de otro y deshizo lo suyo: la de fuera tampoco se puede guardar. */
  comprobar() {
    this.dentro = 0
    if (!this.rota) return
    this.rota = false
    throw new Fallo(ROTA)
  }
  private async deshacer() {
    const l = this.lote!
    this.lote = undefined
    this.propia = false
    await l.deshacer()
  }
  protected miembros(): Miembros<this> { return BASE as Miembros<this> }
  protected otro(n: string): never {
    throw new Fallo(`No existe la tabla «${n}» en la base de datos.`)
  }
  leer(n: string) {
    const t = this.tabla(n)
    return t ? new TablaCodigo(this, t) : super.leer(n)
  }
  async llamar(n: string, datos: Dato[]): Promise<Dato> {
    const t = this.tabla(n)
    if (!t) return super.llamar(n, datos)
    // DB.Clientes(5): el registro con esa clave.
    return datos.length ? new TablaCodigo(this, t).llamar('Find', datos) : new TablaCodigo(this, t)
  }
  async iniciar() {
    if (this.lote) return void this.dentro++
    this.lote = await this.e.iniciar()
    this.propia = true
    this.rota = false
  }
  async confirmar() {
    if (this.dentro) return void this.dentro--
    if (!this.propia) throw new Fallo('No hay ninguna transacción abierta: falta DB.BeginTrans.')
    if (this.rota) {
      await this.deshacer()
      this.fallida = true
      throw new Fallo(ROTA)
    }
    const l = this.lote!
    this.lote = undefined
    this.propia = false
    try {
      await l.confirmar()
    } catch (e) {
      // No se pudo guardar: el Rollback que suele venir después ya no tiene nada que deshacer.
      this.fallida = true
      await l.deshacer().catch(() => {})
      throw e
    }
  }
  private fallida = false
  async retroceder() {
    if (this.dentro) {
      this.dentro--
      this.rota = true
      return
    }
    if (this.fallida) return void (this.fallida = false)
    if (!this.propia) throw new Fallo('No hay ninguna transacción abierta: falta DB.BeginTrans.')
    await this.deshacer()
  }
}
const abrir = { datos: [1, 99] as [number, number], llama: async (b: BaseCodigo, [s, ...v]: Dato[]) => new Registros(b, await leer(b, s, v)) }
async function leer(b: BaseCodigo, orden: Dato, v: Dato[]): Promise<Resultante> {
  const r = await b.hacer(texto(orden), v)
  if (!r.columnas.length) throw new Fallo('Esa orden no da registros. Para cambiar datos, usa DB.Execute.')
  return r
}
const BASE: Miembros<BaseCodigo> = {
  OpenRecordset: abrir,
  Query: abrir,
  Value: {
    datos: [1, 99],
    async llama(b, [s, ...v]) {
      const { columnas: [c], filas: [f] } = await leer(b, s, v)
      return f ? deBase(f[c.nombre], c.tipo) : null
    },
  },
  Execute: {
    datos: [1, 99],
    async llama(b, [s, ...v]) {
      const r = await b.hacer(texto(s), v)
      if (r.columnas.length) throw new Fallo('DB.Execute es para cambiar datos. Para leerlos, usa DB.OpenRecordset.')
      return r.afectados
    },
  },
  BeginTrans: { llama: (b) => b.iniciar() },
  CommitTrans: { llama: (b) => b.confirmar() },
  Rollback: { llama: (b) => b.retroceder() },
}

/** `DB.Clientes`, entera o con condiciones. Cada paso da otra; no se lee nada hasta que hace falta. */
export class TablaCodigo extends Objeto {
  readonly nombre: string
  constructor(readonly b: BaseCodigo, readonly t: Tabla, private donde: { que: string; datos: Dato[] }[] = [], private orden = '', private limite = 0) {
    super()
    this.nombre = `DB.${t.nombre}`
  }
  con(c: { donde?: { que: string; datos: Dato[] }; orden?: string; limite?: number }) {
    return new TablaCodigo(this.b, this.t, c.donde ? [...this.donde, c.donde] : this.donde, c.orden ?? this.orden, c.limite ?? this.limite)
  }
  get datos(): Dato[] { return this.donde.flatMap((d) => d.datos) }
  get filtro() { return this.donde.length ? ` WHERE ${this.donde.map((d) => `(${d.que})`).join(' AND ')}` : '' }
  async registros(limite = this.limite): Promise<Registro[]> {
    const clave = claveDe(this.t)?.nombre
    // Sin un orden propio, el de la clave: así el resultado es siempre el mismo.
    const orden = [this.orden, clave && !this.orden && nombrar(clave)].filter(Boolean).join(', ')
    const r = await this.b.hacer(`SELECT * FROM ${nombrar(this.t.nombre)}${this.filtro}${orden ? ` ORDER BY ${orden}` : ''}${limite ? ` LIMIT ${limite}` : ''}`, this.datos)
    return r.filas.map((f) => new Registro(this.b, this.t, f))
  }
  async total(que: string): Promise<Dato> {
    this.entera('hacer un total')
    const r = await this.b.hacer(`SELECT ${que} AS v FROM ${nombrar(this.t.nombre)}${this.filtro}`, this.datos)
    return deBase(r.filas[0]?.v, r.columnas[0].tipo)
  }
  campo(n: Dato): Columna {
    const c = this.t.columnas.find((c) => igual(c.nombre, texto(n)))
    if (!c) throw new Fallo(`La tabla «${this.t.nombre}» no tiene el campo «${texto(n)}».`)
    return c
  }
  entera(que: string) {
    if (this.limite) throw new Fallo(`No se puede ${que} después de Limit.`)
  }
  async recorrer() { return this.registros() }
  protected miembros(): Miembros<this> { return TABLA as Miembros<this> }
}
const total = (f: string): Miembros<TablaCodigo>[string] => ({ datos: [1, 1], llama: async (t, [c]) => (await t.total(`${f}(${nombrar(t.campo(c).nombre)})`)) ?? (f === 'SUM' ? 0 : null) })
const TABLA: Miembros<TablaCodigo> = {
  Where: { datos: [1, 99], llama: (t, [que, ...datos]) => t.con({ donde: { que: texto(que), datos } }) },
  OrderBy: { datos: [1, 1], llama: (t, [o]) => t.con({ orden: texto(o) }) },
  Limit: {
    datos: [1, 1],
    llama(t, [n]) {
      const k = numero(n)
      if (!Number.isInteger(k) || k < 1) throw new Fallo('Limit necesita un número entero mayor que cero.')
      return t.con({ limite: k })
    },
  },
  First: { lee: async (t) => (await t.registros(1))[0] ?? null },
  Find: {
    datos: [1, 1],
    async llama(t, [v]) {
      const c = claveDe(t.t)
      if (!c) throw new Fallo(`La tabla «${t.t.nombre}» no tiene un campo clave.`)
      return (await t.con({ donde: { que: `${nombrar(c.nombre)} = ?`, datos: [v] } }).registros(1))[0] ?? null
    },
  },
  Count: { lee: (t) => t.total('COUNT(*)') },
  Exists: { lee: async (t) => (await t.registros(1)).length > 0 },
  Sum: total('SUM'),
  Avg: total('AVG'),
  Min: total('MIN'),
  Max: total('MAX'),
  Update: {
    datos: [2, 2],
    async llama(t, [c, v]) {
      t.entera('cambiar')
      const k = t.campo(c)
      return (await t.b.hacer(`UPDATE ${nombrar(t.t.nombre)} SET ${nombrar(k.nombre)} = ?${t.filtro}`, [aCampo(v, k), ...t.datos])).afectados
    },
  },
  Delete: {
    async llama(t) {
      t.entera('borrar')
      // «DB.Clientes.Delete» vaciaría la tabla: es casi siempre un descuido.
      if (!t.filtro) throw new Fallo(`Falta Where: se borrarían todos los registros de «${t.t.nombre}». Si es lo que quieres, usa DB.Execute("DELETE FROM ${t.t.nombre}").`)
      return (await t.b.hacer(`DELETE FROM ${nombrar(t.t.nombre)}${t.filtro}`, t.datos)).afectados
    },
  },
}

/** Un registro: sus campos son sus propiedades. */
export class Registro extends Objeto {
  readonly nombre: string
  private valores: Record<string, Dato> = {}
  private tocados = new Set<string>()
  constructor(private b: BaseCodigo, private t: Tabla, private fila: Fila | null) {
    super()
    this.nombre = t.nombre
    this.tomar(fila)
  }
  private tomar(f: Fila | null) {
    this.fila = f
    this.tocados.clear()
    this.valores = Object.fromEntries(this.t.columnas.map((c) => [c.nombre, deBase(f?.[c.nombre], c.tipo)]))
  }
  private columna(n: string) {
    return this.t.columnas.find((c) => c.nombre === n) ?? this.t.columnas.find((c) => igual(c.nombre, n))
  }
  private clave(): Columna {
    const c = claveDe(this.t)
    if (!c || this.t.vista) throw new Fallo(this.t.vista ? `«${this.t.nombre}» es una consulta: sus registros no se pueden cambiar.` : `La tabla «${this.t.nombre}» no tiene un campo clave.`)
    return c
  }
  get nuevo() { return !this.fila }
  /** Como lo devuelve la base, para abrir un formulario con él. */
  get original() { return this.fila }
  async guardar() {
    const k = this.clave()
    const valores = Object.fromEntries([...this.tocados].map((n) => [n, aCampo(this.valores[n], this.columna(n)!)]))
    if (this.fila && !this.tocados.size) return
    this.tomarGuardado(this.fila ? await this.b.datos.actualizar(this.t.nombre, this.fila[k.nombre], valores) : await this.b.datos.insertar(this.t.nombre, valores))
    this.b.cambiado()
  }
  private tomarGuardado(f: Fila) {
    const [fila, valores, tocados] = [this.fila, this.valores, new Set(this.tocados)]
    this.tomar(f)
    // Si la transacción se deshace, este registro vuelve a estar como antes de guardarlo.
    this.b.lote?.alDeshacer(() => {
      this.fila = fila
      this.valores = valores
      this.tocados = tocados
    })
  }
  async borrar() {
    const k = this.clave()
    if (!this.fila) throw new Fallo('Este registro todavía no se ha guardado.')
    await this.b.datos.eliminar(this.t.nombre, this.fila[k.nombre])
    const antes = this.fila
    this.fila = null
    this.b.lote?.alDeshacer(() => (this.fila = antes))
    this.b.cambiado()
  }
  async releer() {
    const k = this.clave()
    const f = this.fila && (await this.b.datos.obtener(this.t.nombre, this.fila[k.nombre]))
    if (!f) throw new Fallo('El registro ya no existe.')
    this.tomar(f)
  }
  protected miembros(): Miembros<this> { return REGISTRO as Miembros<this> }
  protected otro(n: string): never {
    throw new Fallo(`La tabla «${this.t.nombre}» no tiene el campo «${n}».`)
  }
  leer(n: string) {
    const c = this.columna(n)
    return c ? this.valores[c.nombre] : super.leer(n)
  }
  poner(n: string, v: Dato) {
    const c = this.columna(n)
    if (!c) return super.poner(n, v)
    this.valores[c.nombre] = deBase(aCampo(v, c), c.tipo)
    this.tocados.add(c.nombre)
  }
  async llamar(n: string, datos: Dato[]): Promise<Dato> {
    if (igual(n, 'Item')) return this.leer(texto(datos[0]))
    return this.columna(n) && !datos.length ? this.leer(n) : super.llamar(n, datos)
  }
}
const REGISTRO: Miembros<Registro> = {
  Save: { llama: (r) => r.guardar() },
  Delete: { llama: (r) => r.borrar() },
  Reload: { llama: (r) => r.releer() },
  IsNew: { lee: (r) => r.nuevo },
}

/** El resultado de una consulta: se avanza con MoveNext, como en VB6, o con For Each. */
export class Registros extends Objeto {
  readonly nombre = 'Recordset'
  private i = 0
  private abierto = true
  constructor(private b: BaseCodigo, private r: Resultante) {
    super()
  }
  get filas(): Fila[] {
    if (!this.abierto) throw new Fallo('Este Recordset ya está cerrado.')
    return this.r.filas
  }
  get fin() { return this.i >= this.filas.length }
  get principio() { return this.i < 0 || !this.filas.length }
  ir(i: number) {
    if (!this.filas.length) throw new Fallo('La consulta no ha dado ningún registro.')
    if (i > this.filas.length) throw new Fallo('No hay más registros: comprueba EOF antes de MoveNext.')
    if (i < -1) throw new Fallo('No hay registros anteriores: comprueba BOF antes de MovePrevious.')
    this.i = i
  }
  get posicion() { return this.i }
  cerrar() { this.abierto = false }
  campos() { return new Lista(this.r.columnas.map((c) => c.nombre), 'string') }
  private columna(n: string) {
    return this.r.columnas.find((c) => igual(c.nombre, n))
  }
  private valor(c: Resultante['columnas'][number]) {
    const f = this.filas[this.i]
    if (!f) throw new Fallo(this.filas.length ? 'No hay un registro en esta posición: comprueba EOF.' : 'La consulta no ha dado ningún registro.')
    return deBase(f[c.nombre], c.tipo)
  }
  protected miembros(): Miembros<this> { return REGISTROS as Miembros<this> }
  protected otro(n: string): never {
    throw new Fallo(`La consulta no da ninguna columna «${n}». Da ${this.r.columnas.map((c) => c.nombre).join(', ')}.`)
  }
  leer(n: string) {
    const c = this.columna(n)
    return c ? this.valor(c) : super.leer(n)
  }
  poner(n: string, v: Dato): never | ReturnType<Objeto['poner']> {
    if (this.columna(n)) throw new Fallo('Un Recordset solo se lee. Para cambiar un registro, usa su tabla: Set c = DB.Clientes.Find(clave).')
    return super.poner(n, v)
  }
  async llamar(n: string, datos: Dato[]): Promise<Dato> {
    if ((igual(n, 'Item') || igual(n, 'Fields')) && datos.length === 1) return typeof datos[0] === 'number' ? this.leer(this.r.columnas[datos[0]]?.nombre ?? `${datos[0]}`) : this.leer(texto(datos[0]))
    return super.llamar(n, datos)
  }
  recorrer(): Dato[] {
    return this.filas.map((f) => new Registros(this.b, { ...this.r, filas: [f] }))
  }
}
const REGISTROS: Miembros<Registros> = {
  EOF: { lee: (r) => r.fin },
  BOF: { lee: (r) => r.principio },
  MoveNext: { llama: (r) => r.ir(r.posicion + 1) },
  MovePrevious: { llama: (r) => r.ir(r.posicion - 1) },
  MoveFirst: { llama: (r) => r.ir(0) },
  MoveLast: { llama: (r) => r.ir(r.filas.length - 1) },
  RecordCount: { lee: (r) => r.filas.length },
  Fields: { lee: (r) => r.campos() },
  Close: { llama: (r) => r.cerrar() },
}

/** Lo que el editor conoce de la base: nombres de tablas y campos, y lo que se puede hacer con ellos. */
export const MIEMBROS_BASE = Object.keys(BASE)
export const MIEMBROS_TABLA = Object.keys(TABLA)
export const MIEMBROS_REGISTRO = Object.keys(REGISTRO)
export const MIEMBROS_REGISTROS = Object.keys(REGISTROS)
