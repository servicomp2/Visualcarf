// Filas de una tabla que se edita: lo que se añade, cambia o borra hasta que se guarda.
import type { Lectura } from './acciones'
import { claveDe, datos, mensajeError, type Datos, type Filtro, type Lote } from './api'
import { evaluar } from './formula'
import type { ColumnaRejilla, Control, Fila, Tabla, Valor } from './modelo'
import { esSi, Fallo, valorDeFecha } from './valores'

export interface FilaDetalle {
  n: number
  /** Lo que hay en la base; sin él, es nueva. */
  original: Fila | null
  valores: Fila
  tocada: boolean
  error: string
}
export const POR_PAGINA = 100

export class Detalle {
  filas = $state<FilaDetalle[]>([])
  elegida = $state<number | null>(null)
  total = $state(0)
  pagina = $state(0)
  buscar = $state('')
  /** Sin él, por la clave. */
  orden = $state<{ campo: string; descendente: boolean } | null>(null)
  error = $state('')
  /** Filtro con el que se leyeron las filas. */
  pedido = ''
  /** Claves de las filas quitadas que aún están en la base. */
  #borradas: Valor[] = []
  #serie = 0
  #turno = 0
  /** Cuenta lo que hace la persona, para no perderlo si llega una lectura pedida antes. */
  #cambios = 0
  #leido = ''
  constructor(
    private readonly control: () => Control,
    private readonly tablas: () => Tabla[],
    /** Datos del formulario que usan las fórmulas. */
    private readonly fuera: (nombre: string) => Lectura | undefined = () => undefined,
  ) {}

  get tabla(): Tabla | undefined {
    return this.tablas().find((t) => t.nombre === this.control().tabla)
  }
  get columnas(): ColumnaRejilla[] {
    return this.control().columnas ?? []
  }
  /** Se guarda junto con el registro del formulario. */
  get enlazado() {
    return !!this.control().enlace
  }
  get pendiente() {
    return this.#borradas.length > 0 || this.filas.some((f) => f.tocada)
  }
  tipo = (campo: string) => this.tabla?.columnas.find((c) => c.nombre === campo)?.tipo

  /** Con `null` no hay nada que enseñar: el registro del formulario es nuevo. */
  async cargar(filtro: Filtro | null) {
    const mio = ++this.#turno
    const t = this.tabla
    const suyo = JSON.stringify(filtro)
    const cambios = this.#cambios
    const vale = () => mio === this.#turno && !(suyo === this.#leido && cambios !== this.#cambios)
    if (!t || !filtro) {
      this.#leido = suyo
      return this.#poner([], 0)
    }
    const clave = claveDe(t)?.nombre
    try {
      if (this.enlazado) {
        const l = await datos.todas(t.nombre, { ...filtro, orden: clave })
        if (vale()) this.#poner(l, l.length)
        else return
      } else {
        const r = await datos.listar(t.nombre, { ...filtro, buscar: this.buscar, orden: this.orden?.campo ?? clave, descendente: this.orden?.descendente, limite: POR_PAGINA, desplazamiento: this.pagina * POR_PAGINA })
        if (!vale()) return
        this.#poner(r.filas, r.total)
        if (this.pagina && !r.filas.length) this.pagina = Math.max(0, Math.ceil(r.total / POR_PAGINA) - 1)
      }
      this.#leido = suyo
    } catch (e) {
      if (mio === this.#turno) this.error = mensajeError(e)
    }
  }
  #poner(l: Fila[], total: number) {
    // Las que siguen conservan su número: así no se pierde la celda en la que se está.
    const clave = claveDe(this.tabla)?.nombre
    const antes = new Map(this.filas.filter((f) => clave && f.original).map((f) => [String(f.original![clave!]), f.n]))
    this.filas = l.map((f) => ({ n: (clave && antes.get(String(f[clave]))) || ++this.#serie, original: f, valores: { ...f }, tocada: false, error: '' }))
    this.total = total
    this.#borradas = []
    if (!this.filas.some((f) => f.n === this.elegida)) this.elegida = null
    this.error = ''
  }

  #leer(f: FilaDetalle) {
    return (nombre: string): Lectura | undefined => {
      const col = this.columnas.find((c) => c.campo === nombre)
      if (col || nombre in f.valores || this.tipo(nombre)) {
        const valor = col ? this.valor(f, col) : (f.valores[nombre] ?? null)
        return { valor, visible: String(valor ?? '') }
      }
      return this.fuera(nombre)
    }
  }
  #calculando = new Set<string>()
  /** Valor de una celda. Las fórmulas se calculan siempre con lo que se ve. */
  valor(f: FilaDetalle, c: ColumnaRejilla): Valor {
    if (!c.formula) return f.valores[c.campo] ?? null
    const k = `${f.n}|${c.campo}`
    // Una fórmula que depende de sí misma no tiene valor.
    if (this.#calculando.has(k)) return null
    this.#calculando.add(k)
    try {
      return evaluar(c.formula, this.#leer(f))
    } catch (e) {
      if (e instanceof Fallo) return null
      throw e
    } finally {
      this.#calculando.delete(k)
    }
  }
  /** Una fila como registro, con sus fórmulas. */
  completa = (f: FilaDetalle): Fila => ({ ...f.valores, ...Object.fromEntries(this.columnas.filter((c) => c.formula).map((c) => [c.campo, this.valor(f, c)])) })
  /** Los valores de una columna en todas las filas. */
  columna(campo: string): Valor[] | undefined {
    const c = this.columnas.find((c) => c.campo === campo)
    if (!c && !this.tipo(campo)) return undefined
    return this.filas.map((f) => (c ? this.valor(f, c) : (f.valores[campo] ?? null)))
  }
  get actual() {
    return this.filas.find((f) => f.n === this.elegida)
  }

  agregar(): FilaDetalle {
    const f: FilaDetalle = { n: ++this.#serie, original: null, valores: {}, tocada: false, error: '' }
    for (const c of this.columnas) {
      const tipo = this.tipo(c.campo)
      // Si la base tiene un valor por defecto, se ve desde el principio.
      const base = this.tabla?.columnas.find((k) => k.nombre === c.campo)?.predeterminado
      if (!c.inicial && base?.que === 'valor') f.valores[c.campo] = tipo === 'booleano' ? esSi(base.valor) : base.valor
      else if (tipo === 'booleano') f.valores[c.campo] = esSi(c.inicial ?? '')
      else if (c.inicial) f.valores[c.campo] = c.inicial.startsWith('=') ? evaluar(c.inicial, this.fuera) : tipo === 'fecha' || tipo === 'fecha_hora' ? valorDeFecha(c.inicial) : c.inicial
    }
    this.#cambios++
    this.filas.push(f)
    this.elegida = f.n
    return this.filas.at(-1)!
  }
  quitar(f: FilaDetalle) {
    const clave = claveDe(this.tabla)?.nombre
    if (f.original && clave) this.#borradas.push(f.original[clave])
    this.#cambios++
    this.filas = this.filas.filter((o) => o.n !== f.n)
    if (this.elegida === f.n) this.elegida = null
  }
  async cambiar(f: FilaDetalle, campo: string, v: Valor) {
    this.#cambios++
    f.valores[campo] = v
    f.tocada = true
    f.error = ''
    // Al elegir un producto se traen, por ejemplo, su precio y su descripción.
    const copias = this.columnas.filter((c) => c.copiar?.columna === campo)
    const relacion = this.columnas.find((c) => c.campo === campo)?.relacion
    if (!copias.length || !relacion || v === null) return
    const otro = await datos.obtener(relacion.tabla, v)
    if (!otro || f.valores[campo] !== v) return
    for (const c of copias) f.valores[c.campo] = otro[c.copiar!.campo] ?? null
  }

  /** Lo que falta en una fila, o cadena vacía. */
  #falta(f: FilaDetalle): string {
    const enlace = this.control().enlace
    for (const c of this.tabla?.columnas ?? []) {
      const col = this.columnas.find((k) => k.campo === c.nombre)
      const v = col ? this.valor(f, col) : (f.valores[c.nombre] ?? null)
      const nombre = col?.titulo ?? c.nombre
      if (c.obligatoria && !c.automatica && !(c.predeterminado && !f.original) && c.nombre !== enlace && (v === null || v === '')) return `Falta «${nombre}».`
      if (v !== null && v !== '' && (c.tipo === 'entero' || c.tipo === 'decimal') && !c.referencia && !(c.tipo === 'entero' ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/).test(String(v))) return `«${nombre}» tiene que ser un número${c.tipo === 'entero' ? ' sin decimales' : ''}.`
    }
    return ''
  }
  /** Marca las filas con problemas. Lanza el primero. */
  validar() {
    let primero = ''
    this.filas.forEach((f, i) => {
      f.error = f.tocada ? this.#falta(f) : ''
      primero ||= f.error && `Fila ${i + 1}: ${f.error}`
    })
    if (primero) throw new Fallo(primero)
  }

  async guardar(d: Datos, maestro: Valor, lote?: Lote) {
    const t = this.tabla
    const clave = claveDe(t)?.nombre
    if (!t || !clave) throw new Fallo('La tabla que se edita necesita un campo clave.')
    this.validar()
    const borradas = this.#borradas
    const antes = $state.snapshot(this.filas) as FilaDetalle[]
    lote?.alDeshacer(() => {
      this.filas = antes
      this.#borradas = borradas
    })
    for (const k of borradas) await d.eliminar(t.nombre, k)
    this.#borradas = []
    // Una fórmula puede depender del formulario: se revisan también las filas sin tocar.
    for (const f of this.filas) if (f.tocada || (f.original && this.columnas.some((c) => c.formula))) await this.#escribir(d, f, maestro)
  }
  /** Guarda una sola fila, en las tablas que no dependen de un formulario. */
  async guardarFila(d: Datos, f: FilaDetalle) {
    const falta = this.#falta(f)
    if (falta) throw new Fallo(falta)
    const nueva = !f.original
    await this.#escribir(d, f, null)
    f.error = ''
    if (nueva) this.total++
  }
  async borrarFila(d: Datos, f: FilaDetalle) {
    const clave = claveDe(this.tabla)?.nombre
    if (!clave || !f.original) return
    await d.eliminar(this.tabla!.nombre, f.original[clave])
    this.filas = this.filas.filter((o) => o.n !== f.n)
    this.total--
  }
  async #escribir(d: Datos, f: FilaDetalle, maestro: Valor) {
    const t = this.tabla
    const clave = claveDe(t)?.nombre
    const enlace = this.control().enlace
    if (!t || !clave) throw new Fallo('La tabla que se edita necesita un campo clave.')
    const nuevos: Fila = {}
    const enviado = { ...f.valores }
    for (const [k, v] of Object.entries(this.completa(f))) {
      const col = t.columnas.find((c) => c.nombre === k)
      if (!col || k === enlace || (f.original && String(f.original[k] ?? '') === String(v ?? ''))) continue
      if (f.original || (v !== null && v !== '')) nuevos[k] = v === '' ? null : v
    }
    if (!f.original) f.original = await d.insertar(t.nombre, enlace ? { ...nuevos, [enlace]: maestro } : nuevos)
    else if (Object.keys(nuevos).length) f.original = await d.actualizar(t.nombre, f.original[clave], nuevos)
    // Lo que se haya escrito mientras se guardaba sigue ahí, pendiente de la próxima vez.
    const despues = Object.entries(f.valores).filter(([k, v]) => v !== (enviado[k] ?? null) && !(v === null && enviado[k] === undefined))
    f.valores = { ...f.original, ...Object.fromEntries(despues) }
    f.tocada = despues.length > 0
  }
}
