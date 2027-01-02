// Comprueba el código y lo traduce a órdenes simples, que son las que lleva la aplicación. Solo hace falta en VisualCarf.
import { analizar, leerExpresion, type Arbol, type Declarada, type Expresion, type Orden, type Rutina } from './sintaxis'
import { Alto, type ErrorCodigo, type Sitio } from './lexico'
import { Decimal, negar, type Num } from '../decimal'
import { CONSTANTES, esNumero, fijaDe, FUNCIONES, leerFecha, tipoBasico } from './valores'

export type Instruccion = [string, ...(string | number | boolean | null)[]]
/** Un número de más de 15 cifras no cabe en un JSON corriente: va como texto. */
const enPrograma = (v: string | Num | boolean | null) => (v instanceof Decimal ? { valor: String(v), largo: true } : { valor: v })
export interface RutinaHecha {
  nombre: string
  clase: Rutina['clase']
  /** Tipo de cada dato que recibe y, si puede faltar, lo que vale entonces. */
  parametros: { tipo: string; opcional?: boolean; valor?: string | number | boolean | null; largo?: boolean }[]
  /** Tipo de cada variable, empezando por los parámetros. */
  locales: string[]
  /** Sus nombres, solo para depurar. Las que crea el traductor no tienen. */
  nombres?: string[]
  /** Variable con el resultado, si es una función. */
  resultado?: number
  codigo: Instruccion[]
  /** Dónde empieza cada orden y su línea. */
  inicios: [number, number][]
}
export interface UnidadHecha {
  nombre: string
  clase: ClaseUnidad
  variables: { nombre: string; tipo: string; publica?: boolean }[]
  /** Por nombre en minúsculas; `=nombre` es la que cambia una propiedad. */
  rutinas: Record<string, number>
  publicas: string[]
  /** Prepara las variables con valor inicial. */
  inicio?: number
}
export interface Programa {
  unidades: UnidadHecha[]
  rutinas: RutinaHecha[]
}
export type ClaseUnidad = 'formulario' | 'modulo' | 'clase'
export interface Unidad {
  nombre: string
  clase: ClaseUnidad
  codigo: string
}
/** Lo que hay alrededor del código: controles, base de datos, mensajes. */
export interface Contexto {
  /** Objetos a la vista desde una unidad y sus miembros. Sin miembros, no se comprueban. */
  objetos: (unidad: Unidad) => Record<string, { nombre: string; miembros?: string[] }>
  /** Funciones que dependen de la pantalla, como MsgBox: cuántos datos admiten. */
  funciones: Record<string, { nombre: string; min: number; max: number }>
  /** Tipos de objeto que existen además de las clases, como las tablas, y sus miembros. Por su nombre en minúsculas. */
  tipos?: Record<string, { nombre: string; miembros?: string[]; /** Se crea con New. */ nuevo?: boolean }>
}
/** Un SQL escrito tal cual en el código, para comprobarlo con las tablas. */
export interface SqlEscrito {
  unidad: string
  sitio: Sitio
  sql: string
  /** Cuántos datos se le dan. */
  datos: number
  /** Solo es una condición o un orden, dentro de una orden que completa el programa. */
  parte: boolean
  cambia: boolean
}
export interface ErrorUnidad extends ErrorCodigo {
  unidad: string
}

interface Variable {
  nombre: string
  tipo: string
  i: number
  lista: boolean
  /** `Static`: se guarda con las de la unidad y conserva su valor. */
  fija?: boolean
  constante?: string | Num | boolean | null
}
interface Ficha {
  u: Unidad
  k: number
  arbol: Arbol
  variables: Map<string, Variable & { publica: boolean; sitio: Sitio }>
  rutinas: Map<string, { r: Rutina; i: number }>
  objetos: Record<string, { nombre: string; miembros?: string[] }>
}
const bajo = (s: string) => s.toLowerCase()
const sitioDe = (s: Sitio): Sitio => ({ linea: s.linea, columna: s.columna, largo: s.largo })

interface Traducido {
  programa: Programa
  errores: ErrorUnidad[]
  consultas: SqlEscrito[]
  /** Calcula `texto` como si estuviera escrito en esa rutina. */
  expresion: (unidad: string, rutina: string, texto: string) => Instruccion[]
}
/** `depurar` conserva los nombres de las variables. */
export function traducir(unidades: Unidad[], contexto: Contexto, depurar = false): Traducido {
  const consultas: SqlEscrito[] = []
  const errores: ErrorUnidad[] = []
  const programa: Programa = { unidades: [], rutinas: [] }
  const fichas: Ficha[] = unidades.map((u, k) => {
    const { arbol, errores: e } = analizar(u.codigo)
    errores.push(...e.map((x) => ({ ...x, unidad: u.nombre })))
    return { u, k, arbol, variables: new Map(), rutinas: new Map(), objetos: Object.fromEntries(Object.entries(contexto.objetos(u)).map(([n, o]) => [bajo(n), o])) }
  })
  const clases = new Map(fichas.filter((f) => f.u.clase === 'clase').map((f) => [bajo(f.u.nombre), f]))
  const modulos = new Map(fichas.filter((f) => f.u.clase === 'modulo').map((f) => [bajo(f.u.nombre), f]))
  const ajenos = contexto.tipos ?? {}
  const tipoDe = (t: string, s: Sitio): string => {
    const b = tipoBasico(t)
    if (b) return b
    const k = bajo(t)
    if (k === 'collection' || clases.has(k) || ajenos[k]) return k
    throw new Alto(`No existe el tipo «${t}». Los más usados son String, Integer, Double, Currency, Boolean y Date.`, sitioDe(s))
  }

  // Primero los nombres de todo; después el cuerpo, que puede usar lo que está más abajo.
  for (const f of fichas) {
    const con = (s: Sitio, hacer: () => void) => {
      try {
        hacer()
      } catch (e) {
        if (!(e instanceof Alto)) throw e
        errores.push({ ...e.sitio, ...(e.sitio.linea ? {} : sitioDe(s)), mensaje: e.message, unidad: f.u.nombre })
      }
    }
    let i = 0
    for (const d of f.arbol.variables) con(d, () => {
      if (f.variables.has(bajo(d.nombre))) throw new Alto(`«${d.nombre}» ya existe.`, sitioDe(d))
      if (f.objetos[bajo(d.nombre)]) throw new Alto(`Ya hay un control u objeto que se llama «${d.nombre}».`, sitioDe(d))
      let tipo = 'variant'
      try {
        tipo = tipoDe(d.tipo, d)
      } finally {
        // Aunque el tipo esté mal, la variable existe: así no se señalan también todos sus usos.
        f.variables.set(bajo(d.nombre), { nombre: d.nombre, tipo, i: d.constante ? -1 : i++, lista: !!d.medidas, publica: d.publica, sitio: d })
      }
    })
    for (const r of f.arbol.rutinas) con(r, () => {
      const clave = (r.clase === 'let' ? '=' : '') + bajo(r.nombre)
      if (f.rutinas.has(clave) || (f.variables.has(bajo(r.nombre)))) throw new Alto(`«${r.nombre}» ya existe.`, sitioDe(r))
      f.rutinas.set(clave, { r, i: programa.rutinas.length })
      programa.rutinas.push({ nombre: r.nombre, clase: r.clase, parametros: [], locales: [], codigo: [], inicios: [] })
    })
  }
  const taller: Taller = { fichas, clases, modulos, contexto, tipoDe, programa, depurar, anotar: () => {}, consulta: () => {} }
  for (const f of fichas) {
    const unidad: UnidadHecha = {
      nombre: f.u.nombre, clase: f.u.clase,
      variables: [...f.variables.values()].filter((v) => v.i >= 0).map((v) => ({ nombre: v.nombre, tipo: v.lista ? 'variant' : v.tipo, ...(v.publica && { publica: true }) })),
      rutinas: Object.fromEntries([...f.rutinas].map(([n, r]) => [n, r.i])),
      publicas: [...f.rutinas].filter(([, r]) => r.r.publica).map(([n]) => n),
    }
    programa.unidades.push(unidad)
    const t = new Traductor(f, { ...taller, anotar: (e) => errores.push({ ...e, unidad: f.u.nombre }), consulta: (c) => consultas.push({ ...c, unidad: f.u.nombre }) })
    const inicio = t.inicio()
    if (inicio) {
      unidad.inicio = programa.rutinas.length
      programa.rutinas.push(inicio)
    }
    for (const { r, i } of f.rutinas.values()) programa.rutinas[i] = t.rutina(r)
  }
  const orden = new Map(unidades.map((u, i) => [u.nombre, i]))
  const expresion: Traducido['expresion'] = (unidad, rutina, texto) => {
    const f = fichas.find((f) => bajo(f.u.nombre) === bajo(unidad))
    const r = f && [...f.rutinas.values()].find(({ r }) => bajo(r.nombre) === bajo(rutina))
    if (!r) throw new Error('El código ha cambiado: vuelve a ejecutar la aplicación.')
    return new Traductor(f, taller).suelta(r.r, texto)
  }
  return { programa, consultas, expresion, errores: errores.sort((a, b) => orden.get(a.unidad)! - orden.get(b.unidad)! || a.linea - b.linea || a.columna - b.columna) }
}

interface Taller {
  fichas: Ficha[]
  clases: Map<string, Ficha>
  modulos: Map<string, Ficha>
  contexto: Contexto
  programa: Programa
  depurar: boolean
  tipoDe: (t: string, s: Sitio) => string
  anotar: (e: ErrorCodigo) => void
  consulta: (c: Omit<SqlEscrito, 'unidad'>) => void
}
interface Publica {
  f: Ficha
  v?: Variable
  r?: { r: Rutina; i: number }
}
/** Bloque que rodea a la orden que se traduce: hay que cerrarlo bien al salir de él antes de tiempo. */
type Alrededor = { t: 'for' | 'do'; salidas: number[]; vueltas: number[] } | { t: 'intento' } | { t: 'siempre'; cuerpo: Orden[] }

class Traductor {
  private hecha!: RutinaHecha
  private locales = new Map<string, Variable>()
  private actual: Rutina | null = null
  private alrededor: Alrededor[] = []
  private etiquetas = new Map<string, { ip: number; fondo: number }>()
  private pendientes: { ip: number; lugar: number; n: string; s: Sitio; fondo: number; libre: boolean }[] = []
  private con: number[] = []
  constructor(private f: Ficha, private x: Taller) {}

  // ---- Piezas ----

  private alto(mensaje: string, s: Sitio): never {
    throw new Alto(mensaje, sitioDe(s))
  }
  private pon(...i: Instruccion): number {
    this.hecha.codigo.push(i)
    return this.hecha.codigo.length - 1
  }
  private constante(v: string | Num | boolean | null) { v instanceof Decimal ? this.pon('kd', String(v)) : this.pon('k', v) }
  private get ip() { return this.hecha.codigo.length }
  private hasta(ip: number, lugar = 1) { this.hecha.codigo[ip][lugar] = this.ip }
  private nueva(nombre: string, clase: Rutina['clase']) {
    this.hecha = { nombre, clase, parametros: [], locales: [], ...(this.x.depurar && { nombres: [] }), codigo: [], inicios: [] }
    this.locales = new Map()
    this.alrededor = []
    this.etiquetas = new Map()
    this.pendientes = []
    this.con = []
  }
  private local(nombre: string, tipo: string, lista = false): Variable {
    const v = { nombre, tipo, i: this.hecha.locales.length, lista }
    this.hecha.locales.push(lista ? 'variant' : tipo)
    this.hecha.nombres?.push(nombre)
    if (nombre) this.locales.set(bajo(nombre), v)
    return v
  }
  private fija(nombre: string, tipo: string, lista = false): Variable {
    const l = this.x.programa.unidades[this.f.k].variables
    const suyo = fijaDe(this.hecha, nombre)
    // Al depurar se vuelve a traducir la rutina: la variable ya está.
    let i = l.findIndex((v) => bajo(v.nombre) === bajo(suyo))
    if (i < 0) i = l.push({ nombre: suyo, tipo: lista ? 'variant' : tipo }) - 1
    const v = { nombre, tipo, i, lista, fija: true }
    this.locales.set(bajo(nombre), v)
    return v
  }
  private intentar(hacer: () => void) {
    try {
      hacer()
    } catch (e) {
      if (!(e instanceof Alto)) throw e
      this.x.anotar({ ...e.sitio, mensaje: e.message })
    }
  }
  /** Valor de una constante: se calcula al traducir. */
  private fijo(e: Expresion): string | Num | boolean | null {
    if (e.t === 'valor') return e.v
    if (e.t === 'menos') {
      const v = this.fijo(e.a)
      if (esNumero(v)) return negar(v)
    }
    if (e.t === 'nombre') {
      const v = this.locales.get(bajo(e.n)) ?? this.f.variables.get(bajo(e.n))
      if (v?.constante !== undefined) return v.constante
      if (bajo(e.n) in CONSTANTES) return CONSTANTES[bajo(e.n)]
    }
    if (e.t === 'op' && e.op === '&') return String(this.fijo(e.a) ?? '') + String(this.fijo(e.b) ?? '')
    this.alto('Una constante tiene que ser un número, un texto, True o False.', e)
  }

  /** Una fecha mal escrita se ve antes de ejecutar. */
  private mirarFecha(tipo: string | undefined, e: Expresion) {
    if (tipo === 'date' && e.t === 'valor' && typeof e.v === 'string' && e.v && !leerFecha(e.v)) this.alto(`«${e.v}» no es una fecha. Se escribe "31/12/2026" o "2026-12-31".`, e)
  }

  // ---- Unidad ----

  inicio(): RutinaHecha | null {
    this.nueva('', 'sub')
    this.actual = null
    for (const d of this.f.arbol.variables) this.intentar(() => {
      const v = this.f.variables.get(bajo(d.nombre))
      if (!v || v.sitio !== d) return
      if (d.constante) v.constante = this.fijo(d.valor!)
      else this.preparar(d, v, () => this.pon('gv', v.i))
    })
    if (!this.hecha.codigo.length) return null
    this.pon('ret')
    return this.hecha
  }
  /** Lista con tamaño, `As New` o valor inicial. */
  private preparar(d: Declarada, v: Variable, guardar: () => void) {
    if (!d.medidas && !d.nuevo && !d.valor) return
    this.hecha.inicios.push([this.ip, d.linea])
    if (d.medidas) {
      if (d.valor) this.alto('A una lista no se le puede dar valor al declararla. Usa Array o Split después.', d.valor)
      if (d.medidas.length > 1) this.alto('Las listas tienen una sola medida. Para una tabla, usa una lista de objetos o una tabla de la base.', d)
      if (d.medidas.length) this.expresion(d.medidas[0])
      else this.pon('k', -1)
      this.pon('lista', v.tipo)
    } else if (d.nuevo) this.crear(d.tipo, [], d)
    else {
      this.mirarFecha(v.tipo, d.valor!)
      this.expresion(d.valor!)
      this.pon('tipo', v.tipo)
    }
    guardar()
  }

  rutina(r: Rutina): RutinaHecha {
    this.nueva(r.nombre, r.clase)
    this.actual = r
    for (const p of r.parametros) this.intentar(() => {
      if (this.locales.has(bajo(p.nombre))) this.alto(`«${p.nombre}» está dos veces.`, p)
      let tipo = 'variant'
      try {
        tipo = this.x.tipoDe(p.tipo, p)
      } finally {
        this.local(p.nombre, tipo, !!p.medidas)
        this.hecha.parametros.push({ tipo: p.medidas ? 'variant' : tipo, ...(p.opcional && { opcional: true, ...(p.valor && { ...enPrograma(this.fijo(p.valor)) }) }) })
      }
    })
    if (r.clase === 'function' || r.clase === 'get') this.intentar(() => {
      let tipo = 'variant'
      try {
        tipo = this.x.tipoDe(r.tipo, r)
      } finally {
        this.hecha.resultado = this.local('', tipo).i
      }
    })
    this.cuerpo(r.cuerpo)
    this.hecha.inicios.push([this.ip, r.fin])
    this.pon('ret')
    for (const p of this.pendientes) this.intentar(() => {
      const e = this.etiquetas.get(bajo(p.n))
      if (!e) this.alto(`No existe la etiqueta «${p.n}». Se escribe así: ${p.n}:`, p.s)
      if (!p.libre && e.fondo !== p.fondo) this.alto('GoTo no puede entrar ni salir de un Try.', p.s)
      this.hecha.codigo[p.ip][p.lugar] = e.ip
    })
    return this.hecha
  }

  /** Una expresión escrita al depurar, con lo que se ve desde esa rutina. */
  suelta(r: Rutina, texto: string): Instruccion[] {
    this.rutina(r)
    this.hecha.codigo = []
    this.expresion(leerExpresion(texto), true)
    return this.hecha.codigo
  }

  // ---- Órdenes ----

  private cuerpo(l: Orden[]) {
    for (const o of l) this.intentar(() => this.orden(o))
  }
  private get fondo() { return this.alrededor.filter((a) => a.t === 'intento' || a.t === 'siempre').length }

  /** Cierra lo que haya abierto hasta el bloque al que se sale. */
  private cerrarHasta(k: number) {
    const todo = this.alrededor
    for (let i = todo.length - 1; i > k; i--) {
      const a = todo[i]
      if (a.t === 'intento') this.pon('finintento')
      else if (a.t === 'siempre') {
        this.pon('finintento')
        // Lo de Finally se hace también al salir; dentro ya no protege a nadie.
        this.alrededor = todo.slice(0, i)
        this.cuerpo(a.cuerpo)
      }
    }
    this.alrededor = todo
  }

  private orden(o: Orden) {
    if (o.t !== 'etiqueta' && o.t !== 'const') this.hecha.inicios.push([this.ip, o.linea])
    switch (o.t) {
      case 'dim':
        for (const d of o.lista) this.intentar(() => {
          if (this.locales.has(bajo(d.nombre))) this.alto(`«${d.nombre}» ya existe.`, d)
          if (this.actual && bajo(d.nombre) === bajo(this.actual.nombre)) this.alto(`«${d.nombre}» es el nombre de la rutina.`, d)
          let tipo = 'variant'
          let v!: Variable
          try {
            tipo = this.x.tipoDe(d.tipo, d)
          } finally {
            v = o.fija || this.actual?.fija ? this.fija(d.nombre, tipo, !!d.medidas) : this.local(d.nombre, tipo, !!d.medidas)
          }
          if (!v.fija) return this.preparar(d, v, () => this.pon('gl', v.i))
          if (!d.medidas && !d.nuevo && !d.valor) return
          // Su valor inicial se pone solo la primera vez.
          const lista = this.fija(`${d.nombre}?`, 'boolean').i
          this.pon('lv', lista)
          const ya = this.pon('sisi', 0)
          this.preparar(d, v, () => this.pon('gv', v.i))
          this.pon('k', true)
          this.pon('gv', lista)
          this.hasta(ya)
        })
        return
      case 'const':
        for (const d of o.lista) this.intentar(() => {
          if (this.locales.has(bajo(d.nombre))) this.alto(`«${d.nombre}» ya existe.`, d)
          this.locales.set(bajo(d.nombre), { nombre: d.nombre, tipo: 'variant', i: -1, lista: false, constante: this.fijo(d.valor!) })
        })
        return
      case 'redim':
        if (o.medidas.length > 1) this.alto('Las listas tienen una sola medida.', o)
        this.expresion(o.en)
        this.expresion(o.medidas[0])
        this.pon('redim', o.conservar)
        return
      case 'asignar': {
        const n = o.a.t === 'nombre' ? bajo(o.a.n) : ''
        this.mirarFecha((this.locales.get(n) ?? this.f.variables.get(n))?.tipo, o.valor)
        return this.asignar(o.a, () => this.expresion(o.valor))
      }
      case 'llamar': {
        const q = o.que
        if (q.t === 'nombre' || q.t === 'miembro') this.llamada(q, [], q)
        else if (q.t === 'llamada') this.llamada(q.de, q.args, q)
        else this.alto('Esto no hace nada.', o)
        this.pon('saca')
        return
      }
      case 'si': {
        const fin: number[] = []
        for (const p of o.partes) {
          this.expresion(p.si)
          const no = this.pon('sino', 0)
          this.cuerpo(p.cuerpo)
          fin.push(this.pon('salta', 0))
          this.hasta(no)
        }
        if (o.sino) this.cuerpo(o.sino)
        for (const i of fin) this.hasta(i)
        return
      }
      case 'elegir': {
        const v = this.local('', 'variant')
        this.expresion(o.que)
        this.pon('gl', v.i)
        const fin: number[] = []
        for (const c of o.casos) {
          const si: number[] = []
          for (const p of c.pruebas ?? []) {
            this.pon('ll', v.i)
            this.expresion(p.a)
            if (p.t === 'entre') {
              this.pon('op', '>=')
              const no = this.pon('sino', 0)
              this.pon('ll', v.i)
              this.expresion(p.b)
              this.pon('op', '<=')
              si.push(this.pon('sisi', 0))
              this.hasta(no)
            } else {
              this.pon('op', p.t === 'es' ? p.op : '=')
              si.push(this.pon('sisi', 0))
            }
          }
          const no = c.pruebas ? this.pon('salta', 0) : -1
          for (const i of si) this.hasta(i)
          this.cuerpo(c.cuerpo)
          fin.push(this.pon('salta', 0))
          if (no >= 0) this.hasta(no)
        }
        for (const i of fin) this.hasta(i)
        return
      }
      case 'para': {
        const [hasta, paso] = [this.local('', 'double'), this.local('', 'double')]
        this.expresion(o.hasta)
        this.pon('tipo', 'double')
        this.pon('gl', hasta.i)
        if (o.paso) this.expresion(o.paso)
        else this.pon('k', 1)
        this.pon('tipo', 'double')
        this.pon('gl', paso.i)
        this.asignar(o.con, () => {
          this.expresion(o.desde)
          this.pon('tipo', 'double')
        })
        const vuelta = this.ip
        this.expresion(o.con)
        const fuera = this.pon('cabe', 0, hasta.i, paso.i)
        this.bucle('for', o.cuerpo, () => {
          this.asignar(o.con, () => {
            this.expresion(o.con)
            this.pon('ll', paso.i)
            this.pon('op', '+')
          })
          this.pon('salta', vuelta)
          this.hasta(fuera)
        })
        return
      }
      case 'cada': {
        const todos = this.local('', 'variant')
        this.expresion(o.en)
        this.pon('recorre')
        this.pon('gl', todos.i)
        const vuelta = this.pon('proximo', todos.i, 0)
        // `proximo` deja el elemento en la pila.
        this.asignar(o.con, () => {})
        this.bucle('for', o.cuerpo, () => {
          this.pon('salta', vuelta)
          this.hasta(vuelta, 2)
        })
        return
      }
      case 'mientras': {
        const vuelta = this.ip
        const c = o.antes ?? o.despues
        let fuera = -1
        if (o.antes) {
          this.expresion(c!.si)
          fuera = this.pon(c!.hasta ? 'sisi' : 'sino', 0)
        }
        this.bucle('do', o.cuerpo, () => {
          if (o.despues) {
            this.expresion(c!.si)
            this.pon(c!.hasta ? 'sino' : 'sisi', vuelta)
          } else this.pon('salta', vuelta)
          if (fuera >= 0) this.hasta(fuera)
        })
        return
      }
      case 'con': {
        const v = this.local('', 'variant')
        this.expresion(o.que, true)
        this.pon('gl', v.i)
        this.con.push(v.i)
        this.cuerpo(o.cuerpo)
        this.con.pop()
        return
      }
      case 'intentar': return this.intento(o)
      case 'salir': {
        if (o.de === 'for' || o.de === 'do') {
          const k = this.alrededor.findLastIndex((a) => a.t === o.de)
          if (k < 0) this.alto(`«Exit ${o.de === 'for' ? 'For' : 'Do'}» tiene que ir dentro de ${o.de === 'for' ? 'un For' : 'un Do'}.`, o)
          this.cerrarHasta(k)
          ;(this.alrededor[k] as { salidas: number[] }).salidas.push(this.pon('salta', 0))
          return
        }
        const c = this.actual!.clase
        const es = c === 'get' || c === 'let' ? 'property' : c
        if (o.de !== es) this.alto(`Aquí va «Exit ${es === 'sub' ? 'Sub' : es === 'function' ? 'Function' : 'Property'}».`, o)
        this.cerrarHasta(-1)
        this.pon('ret')
        return
      }
      case 'otra': {
        const k = this.alrededor.findLastIndex((a) => a.t === o.de)
        if (k < 0) this.alto(`«Continue ${o.de === 'for' ? 'For' : 'Do'}» tiene que ir dentro de ${o.de === 'for' ? 'un For' : 'un Do'}.`, o)
        this.cerrarHasta(k)
        ;(this.alrededor[k] as { vueltas: number[] }).vueltas.push(this.pon('salta', 0))
        return
      }
      case 'devolver': {
        const r = this.hecha.resultado
        if (o.valor) {
          if (r === undefined) this.alto('Un Sub no devuelve nada. Para devolver un valor, usa Function.', o)
          this.expresion(o.valor, true)
          this.pon('tipo', this.hecha.locales[r])
          this.pon('gl', r)
        } else if (r !== undefined) this.alto('Falta lo que devuelve la función.', o)
        this.cerrarHasta(-1)
        this.pon('ret')
        return
      }
      case 'etiqueta':
        if (this.etiquetas.has(bajo(o.n))) this.alto(`La etiqueta «${o.n}» está dos veces.`, o)
        this.etiquetas.set(bajo(o.n), { ip: this.ip, fondo: this.fondo })
        return
      case 'ir':
        this.pendientes.push({ ip: this.pon('salta', 0), lugar: 1, n: o.n, s: o, fondo: this.fondo, libre: false })
        return
      case 'alfallar': {
        if (this.fondo) this.alto('On Error no se puede usar dentro de Try.', o)
        const ip = this.pon('alfallar', o.que, 0)
        if (o.que === 'ir') this.pendientes.push({ ip, lugar: 2, n: o.n, s: o, fondo: 0, libre: false })
        return
      }
      case 'seguir': {
        const ip = this.pon('reanuda', o.que, 0)
        if (o.que === 'ir') this.pendientes.push({ ip, lugar: 2, n: o.n, s: o, fondo: this.fondo, libre: false })
      }
    }
  }

  private bucle(t: 'for' | 'do', cuerpo: Orden[], cerrar: () => void) {
    const a = { t, salidas: [] as number[], vueltas: [] as number[] }
    this.alrededor.push(a)
    this.cuerpo(cuerpo)
    this.alrededor.pop()
    for (const i of a.vueltas) this.hasta(i)
    cerrar()
    for (const i of a.salidas) this.hasta(i)
  }

  private intento(o: Orden & { t: 'intentar' }) {
    const proteger = (a: Alrededor, hacer: () => void, siFalla: () => void) => {
      const ip = this.pon('intento', 0)
      this.alrededor.push(a)
      hacer()
      this.alrededor.pop()
      this.pon('finintento')
      const bien = this.pon('salta', 0)
      this.hasta(ip)
      siFalla()
      this.hasta(bien)
    }
    const conCatch = () => (o.fallo ? proteger({ t: 'intento' }, () => this.cuerpo(o.cuerpo), () => this.cuerpo(o.fallo!)) : this.cuerpo(o.cuerpo))
    if (!o.siempre) return conCatch()
    proteger({ t: 'siempre', cuerpo: o.siempre }, conCatch, () => {
      // Se guarda el fallo: lo de Finally podría tener los suyos.
      const v = this.local('', 'variant')
      this.pon('fallo')
      this.pon('gl', v.i)
      this.cuerpo(o.siempre!)
      this.pon('ll', v.i)
      this.pon('relanza')
    })
    this.cuerpo(o.siempre)
  }

  /** `valor` deja en la pila lo que se guarda. */
  private asignar(a: Expresion, valor: () => void): void {
    if (a.t === 'nombre') {
      const n = bajo(a.n)
      const r = this.actual
      if (r && this.hecha.resultado !== undefined && n === bajo(r.nombre)) {
        valor()
        this.pon('tipo', this.hecha.locales[this.hecha.resultado])
        this.pon('gl', this.hecha.resultado)
        return
      }
      const l = this.locales.get(n)
      const v = l ?? this.f.variables.get(n)
      if (v) {
        if (v.i < 0) this.alto(`«${v.nombre}» es una constante: no se puede cambiar.`, a)
        valor()
        if (!v.lista) this.pon('tipo', v.tipo)
        this.pon(l && !l.fija ? 'gl' : 'gv', v.i)
        return
      }
      const p = this.f.rutinas.get(`=${n}`)
      if (p) {
        valor()
        this.pon('rutina', p.i, 1)
        this.pon('saca')
        return
      }
      const m = this.publica(n, a)
      if (m?.v) {
        if (m.v.i < 0) this.alto(`«${m.v.nombre}» es una constante: no se puede cambiar.`, a)
        valor()
        this.pon('tipo', m.v.tipo)
        this.pon('gm', m.f.k, m.v.i)
        return
      }
      if (this.f.objetos[n]) this.alto(this.esObjeto(a.n), a)
      if (this.f.rutinas.has(n) || m?.r || FUNCIONES[n] || this.x.contexto.funciones[n]) this.alto(`«${a.n}» es una función: no se le puede dar un valor.`, a)
      this.alto(this.noExiste(a.n), a)
    }
    if (a.t === 'miembro') {
      const propio = this.deMe(a)
      if (propio) return this.asignar(propio, valor)
      const m = this.modulo(a)
      if (m) {
        const v = m.variables.get(bajo(a.n))
        const r = m.rutinas.get(`=${bajo(a.n)}`)
        if (!v?.publica && !r?.r.publica) this.alto(v || r ? `«${a.n}» es privado del módulo ${m.u.nombre}.` : `El módulo ${m.u.nombre} no tiene una variable «${a.n}».`, a)
        if (v && v.i < 0) this.alto(`«${v.nombre}» es una constante: no se puede cambiar.`, a)
        valor()
        if (r) {
          this.pon('rutinade', m.k, r.i, 1)
          this.pon('saca')
        } else {
          if (!v!.lista) this.pon('tipo', v!.tipo)
          this.pon('gm', m.k, v!.i)
        }
        return
      }
      this.objeto(a)
      valor()
      this.pon('pone', a.n)
      return
    }
    if (a.t === 'llamada') {
      if (a.args.length !== 1) this.alto('Entre los paréntesis va una sola posición.', a)
      this.expresion(a.de, true)
      this.expresion(a.args[0])
      valor()
      this.pon('poneen')
      return
    }
    this.alto('A esto no se le puede dar un valor.', a)
  }

  // ---- Expresiones ----

  private esObjeto(n: string) {
    const o = this.f.objetos[bajo(n)]
    const ejemplo = ['Text', 'Value', 'Caption'].find((m) => o.miembros?.some((x) => bajo(x) === bajo(m)))
    return `«${o.nombre}» es un objeto. Indica qué parte quieres${ejemplo ? `: ${o.nombre}.${ejemplo}` : ''}.`
  }
  private noExiste(n: string): string {
    const todos = [...this.locales.values(), ...this.f.variables.values(), ...Object.values(this.f.objetos)].map((v) => v.nombre).concat([...this.f.rutinas.values()].map((r) => r.r.nombre), Object.values(FUNCIONES).map((x) => x.uso.split('(')[0]), Object.values(this.x.contexto.funciones).map((x) => x.nombre))
    const p = parecido(n, todos)
    return `«${n}» no existe.${p ? ` ¿Querías decir «${p}»?` : ` Si es una variable, decláralo antes: Dim ${n}.`}`
  }
  /** Algo público de un módulo, sin decir de cuál. */
  private publica(n: string, s: Sitio): Publica | undefined {
    const r = [...this.x.modulos.values()].filter((m) => m !== this.f).flatMap((f): Publica[] => {
      const v = f.variables.get(n)
      const q = f.rutinas.get(n)
      return v?.publica ? [{ f, v }] : q?.r.publica ? [{ f, r: q }] : []
    })
    if (r.length > 1) this.alto(`«${n}» está en varios módulos: escribe delante el nombre, como en ${r[0].f.u.nombre}.${n}.`, s)
    return r[0]
  }
  /** `Me.algo`, cuando `algo` es de esta misma unidad. */
  private deMe(a: Expresion & { t: 'miembro' }): Expresion | null {
    if (a.de?.t !== 'nombre' || bajo(a.de.n) !== 'me') return null
    const n = bajo(a.n)
    return this.f.variables.has(n) || this.f.rutinas.has(n) || this.f.rutinas.has(`=${n}`) || (n !== 'me' && this.f.objetos[n]) ? { ...sitioDe(a), t: 'nombre', n: a.n } : null
  }
  /** Deja en la pila el objeto al que pertenece un miembro, y comprueba que lo tenga. */
  private objeto(a: Expresion & { t: 'miembro' }) {
    if (!a.de) {
      if (!this.con.length) this.alto('Un punto al principio solo vale dentro de With.', a)
      this.pon('ll', this.con.at(-1)!)
      return
    }
    if (a.de.t === 'nombre') {
      const n = bajo(a.de.n)
      const v = this.locales.get(n) ?? this.f.variables.get(n)
      const clase = v && !v.lista ? this.x.clases.get(v.tipo) : undefined
      const m = bajo(a.n)
      if (clase && !clase.variables.get(m)?.publica && !clase.rutinas.get(m)?.r.publica && !clase.rutinas.get(`=${m}`)?.r.publica) {
        this.alto(clase.variables.has(m) || clase.rutinas.has(m) ? `«${a.n}» es privado de la clase ${clase.u.nombre}.` : `La clase ${clase.u.nombre} no tiene «${a.n}».`, a)
      }
      const o = v ? (v.lista ? undefined : this.x.contexto.tipos?.[v.tipo]) : this.f.objetos[n]
      if (o?.miembros && !o.miembros.some((x) => bajo(x) === m)) {
        const p = parecido(a.n, o.miembros)
        this.alto(`«${o.nombre}» no tiene «${a.n}».${p ? ` ¿Querías decir «${p}»?` : ''}`, a)
      }
    }
    this.expresion(a.de, true)
  }
  private crear(tipo: string, args: Expresion[], s: Sitio) {
    const k = bajo(tipo)
    if (k === 'collection') return void this.pon('coleccion')
    const c = this.x.clases.get(k)
    if (c) {
      const r = c.rutinas.get('class_initialize')
      if (r) this.contar(r.r, args, s)
      else if (args.length) this.alto(`La clase ${c.u.nombre} no recibe datos al crearse. Añádele un Sub Class_Initialize que los reciba.`, s)
      for (const a of args) this.expresion(a, true)
      return void this.pon('nueva', c.k, args.length)
    }
    if (this.x.contexto.tipos?.[k]?.nuevo) {
      if (args.length) this.alto(`«New ${tipo}» no lleva datos.`, s)
      return void this.pon('ajeno', this.x.contexto.tipos[k].nombre, 0)
    }
    this.alto(`No existe la clase «${tipo}».`, s)
  }
  private contar(r: Rutina, args: Expresion[], s: Sitio) {
    const min = r.parametros.filter((p) => !p.opcional).length
    const max = r.parametros.length
    if (args.length >= min && args.length <= max) return
    const como = `${r.nombre}(${r.parametros.map((p) => p.nombre).join(', ')})`
    this.alto(`${args.length < min ? 'Faltan' : 'Sobran'} datos: es ${como}.`, s)
  }

  /** El módulo del que se usa algo: «Impuestos.ConIva». Una variable con el mismo nombre tiene preferencia. */
  private modulo(a: Extract<Expresion, { t: 'miembro' }>): Ficha | undefined {
    if (a.de?.t !== 'nombre') return undefined
    const n = bajo(a.de.n)
    return this.locales.has(n) || this.f.variables.has(n) ? undefined : this.x.modulos.get(n)
  }

  /** Llama a algo por su nombre y deja el resultado en la pila. */
  private llamada(de: Expresion, args: Expresion[], s: Sitio): void {
    const datos = () => {
      for (const a of args) this.expresion(a, true)
    }
    if (de.t === 'miembro') {
      const propio = this.deMe(de)
      if (propio) return this.llamada(propio, args, s)
      const m = this.modulo(de)
      if (m) {
        const r = m.rutinas.get(bajo(de.n))
        const v = m.variables.get(bajo(de.n))
        if (!r?.r.publica && !v?.publica) this.alto(r || v ? `«${de.n}» es privado del módulo ${m.u.nombre}.` : `El módulo ${m.u.nombre} no tiene «${de.n}».`, de)
        if (r) {
          this.contar(r.r, args, s)
          datos()
          this.pon('rutinade', m.k, r.i, args.length)
        } else {
          this.leer(v!, 'lm', m.k)
          if (args.length) this.posicion(args, s)
        }
        return
      }
      this.mirarSql(de, args)
      this.objeto(de)
      datos()
      this.pon('metodo', de.n, args.length)
      return
    }
    if (de.t !== 'nombre') {
      this.expresion(de, true)
      return this.posicion(args, s)
    }
    const n = bajo(de.n)
    const v = this.locales.get(n) ?? this.f.variables.get(n)
    if (v) {
      if (!args.length) return this.alto(`«${v.nombre}» es una variable: así no hace nada.`, s)
      this.expresion(de, true)
      return this.posicion(args, s)
    }
    const r = this.f.rutinas.get(n)
    if (r) {
      this.contar(r.r, args, s)
      datos()
      this.pon('rutina', r.i, args.length)
      return
    }
    if (this.f.objetos[n]) {
      if (!args.length) this.alto(this.esObjeto(de.n), s)
      this.pon('objeto', this.f.objetos[n].nombre)
      return this.posicion(args, s)
    }
    const m = this.publica(n, de)
    if (m?.r) {
      this.contar(m.r.r, args, s)
      datos()
      this.pon('rutinade', m.f.k, m.r.i, args.length)
      return
    }
    if (m?.v) {
      this.leer(m.v, 'lm', m.f.k)
      if (args.length) this.posicion(args, s)
      return
    }
    if (n === 'iif') {
      // Solo se calcula la parte que hace falta.
      if (args.length !== 3) this.alto('Es IIf(condición, si se cumple, si no).', s)
      this.expresion(args[0])
      const no = this.pon('sino', 0)
      this.expresion(args[1], true)
      const fin = this.pon('salta', 0)
      this.hasta(no)
      this.expresion(args[2], true)
      this.hasta(fin)
      return
    }
    const f = FUNCIONES[n]
    const g = this.x.contexto.funciones[n]
    if (!f && !g) this.alto(this.noExiste(de.n), de)
    const { min, max } = f ?? g
    if (args.length < min || args.length > max) this.alto(`${args.length < min ? 'Faltan' : 'Sobran'} datos: es ${f?.uso ?? g.nombre}.`, s)
    datos()
    this.pon(f ? 'funcion' : 'ajena', f ? n : g.nombre, args.length)
  }
  /** Si el SQL está escrito tal cual, se puede comprobar antes de ejecutar. */
  private mirarSql(de: Expresion & { t: 'miembro' }, args: Expresion[]) {
    const [a] = args
    if (a?.t !== 'valor' || typeof a.v !== 'string' || !this.f.objetos.db) return
    const esBase = (e: Expresion | null) => e?.t === 'nombre' && bajo(e.n) === 'db' && !this.locales.has('db') && !this.f.variables.has('db')
    const m = bajo(de.n)
    const dato = { sitio: sitioDe(a), datos: args.length - 1 }
    if (esBase(de.de)) {
      if (['openrecordset', 'query', 'value', 'execute'].includes(m)) this.x.consulta({ ...dato, sql: a.v, parte: false, cambia: m === 'execute' })
      return
    }
    if (m !== 'where' && m !== 'orderby') return
    // DB.Clientes.Where(...).OrderBy(...): se baja hasta la tabla.
    let e: Expresion | null = de.de
    while (e && !(e.t === 'miembro' && esBase(e.de))) e = e.t === 'llamada' || e.t === 'miembro' ? e.de : null
    if (e?.t !== 'miembro') return
    const tabla = `SELECT * FROM "${e.n.replaceAll('"', '""')}"`
    this.x.consulta({ ...dato, sql: `${tabla} ${m === 'where' ? `WHERE (${a.v})` : `ORDER BY ${a.v}`}`, parte: true, cambia: false })
  }
  private posicion(args: Expresion[], s: Sitio) {
    if (args.length !== 1) this.alto('Entre los paréntesis va una sola posición.', s)
    this.expresion(args[0])
    this.pon('en')
  }
  private leer(v: Variable, op: string, k?: number) {
    if (v.i < 0) this.constante(v.constante ?? null)
    else if (k === undefined) this.pon(op, v.i)
    else this.pon(op, k, v.i)
  }

  /** `entero`: se admite un objeto, no solo un dato. */
  private expresion(e: Expresion, entero = false): void {
    switch (e.t) {
      case 'valor': return void this.constante(e.v)
      case 'nuevo': return this.crear(e.clase, e.args, e)
      case 'no':
        this.expresion(e.a)
        return void this.pon('no')
      case 'menos':
        if (e.a.t === 'valor' && esNumero(e.a.v)) return void this.constante(negar(e.a.v))
        this.expresion(e.a)
        return void this.pon('menos')
      case 'op': {
        const objetos = e.op === 'is' || e.op === '=' || e.op === '<>'
        if (e.op === 'and' || e.op === 'or') {
          // La segunda parte solo se mira si hace falta: «If x <> 0 And 10 / x > 1» es seguro.
          this.expresion(e.a)
          this.pon('tipo', 'boolean')
          const fin = this.pon(e.op === 'and' ? 'sinoqueda' : 'sisiqueda', 0)
          this.expresion(e.b)
          this.pon('tipo', 'boolean')
          this.hasta(fin)
          return
        }
        this.expresion(e.a, objetos && e.b.t === 'valor' && e.b.v === null || e.op === 'is')
        this.expresion(e.b, e.op === 'is')
        return void this.pon('op', e.op)
      }
      case 'miembro': {
        const propio = this.deMe(e)
        if (propio) return this.expresion(propio, entero)
        if (e.de?.t === 'nombre' && !this.locales.has(bajo(e.de.n)) && !this.f.variables.has(bajo(e.de.n)) && this.x.modulos.has(bajo(e.de.n))) return this.llamada(e, [], e)
        this.objeto(e)
        return void this.pon('miembro', e.n)
      }
      case 'llamada': {
        // Dentro de una función, su nombre con paréntesis vuelve a llamarla.
        return this.llamada(e.de, e.args, e)
      }
      case 'nombre': {
        const n = bajo(e.n)
        const l = this.locales.get(n)
        if (l) return this.leer(l, l.fija ? 'lv' : 'll')
        if (this.hecha.resultado !== undefined && this.actual && n === bajo(this.actual.nombre)) return void this.pon('ll', this.hecha.resultado)
        const v = this.f.variables.get(n)
        if (v) return this.leer(v, 'lv')
        if (n === 'me') {
          if (this.f.u.clase === 'modulo') this.alto('Me no existe en un módulo.', e)
          return void (this.f.objetos.me ? this.pon('objeto', 'Me') : this.pon('yo'))
        }
        if (n === 'err') return void this.pon('err')
        if (this.f.objetos[n]) {
          if (!entero) this.alto(this.esObjeto(e.n), e)
          return void this.pon('objeto', this.f.objetos[n].nombre)
        }
        if (!this.f.rutinas.has(n) && !this.publica(n, e) && n in CONSTANTES) return void this.pon('k', CONSTANTES[n])
        return this.llamada(e, [], e)
      }
    }
  }
}

/** El nombre más parecido, para sugerirlo. */
function parecido(n: string, todos: string[]): string | null {
  let mejor: string | null = null
  let menos = Math.min(3, Math.ceil(n.length / 3) + 1)
  const a = bajo(n)
  // Un nombre a medio escribir: el más corto de los que empiezan así.
  const empiezan = a.length > 2 ? todos.filter((t) => t && bajo(t).startsWith(a)) : []
  if (empiezan.length) return empiezan.reduce((x, y) => (y.length < x.length ? y : x))
  for (const t of new Set(todos)) {
    if (!t) continue
    const b = bajo(t)
    if (Math.abs(a.length - b.length) >= menos) continue
    let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
      const otra = [i]
      for (let j = 1; j <= b.length; j++) otra[j] = Math.min(fila[j] + 1, otra[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      fila = otra
    }
    if (fila[b.length] < menos) {
      menos = fila[b.length]
      mejor = t
    }
  }
  return mejor
}
