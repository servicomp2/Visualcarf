// Del código a un árbol. Un fallo en una línea no impide revisar las demás.
import { leerNumero, type Num } from '../decimal'
import { Alto, separar, type ErrorCodigo, type Pieza, type Sitio } from './lexico'

export type Expresion = Sitio & (
  | { t: 'valor'; v: Num | string | boolean | null }
  | { t: 'nombre'; n: string }
  /** `.Text` dentro de With no lleva objeto. */
  | { t: 'miembro'; de: Expresion | null; n: string }
  | { t: 'llamada'; de: Expresion; args: Expresion[] }
  | { t: 'nuevo'; clase: string; args: Expresion[] }
  | { t: 'op'; op: string; a: Expresion; b: Expresion }
  | { t: 'no' | 'menos'; a: Expresion }
)
export interface Declarada extends Sitio {
  nombre: string
  tipo: string
  /** `As New`. */
  nuevo: boolean
  /** Último número de cada medida; vacío si es una lista sin tamaño. */
  medidas?: Expresion[]
  valor?: Expresion
}
export interface Caso {
  /** Sin pruebas es `Case Else`. */
  pruebas: ({ t: 'igual'; a: Expresion } | { t: 'entre'; a: Expresion; b: Expresion } | { t: 'es'; op: string; a: Expresion })[] | null
  cuerpo: Orden[]
}
export type Orden = Sitio & (
  | { t: 'dim'; lista: Declarada[]; /** `Static` */ fija?: boolean }
  | { t: 'const'; lista: Declarada[] }
  | { t: 'redim'; conservar: boolean; en: Expresion; medidas: Expresion[] }
  | { t: 'asignar'; a: Expresion; valor: Expresion }
  | { t: 'llamar'; que: Expresion }
  | { t: 'si'; partes: { si: Expresion; cuerpo: Orden[] }[]; sino: Orden[] | null }
  | { t: 'elegir'; que: Expresion; casos: Caso[] }
  | { t: 'para'; con: Expresion; desde: Expresion; hasta: Expresion; paso: Expresion | null; cuerpo: Orden[] }
  | { t: 'cada'; con: Expresion; en: Expresion; cuerpo: Orden[] }
  | { t: 'mientras'; antes: Condicion | null; despues: Condicion | null; cuerpo: Orden[] }
  | { t: 'con'; que: Expresion; cuerpo: Orden[] }
  | { t: 'intentar'; cuerpo: Orden[]; fallo: Orden[] | null; siempre: Orden[] | null }
  | { t: 'salir'; de: 'for' | 'do' | 'sub' | 'function' | 'property' }
  | { t: 'otra'; de: 'for' | 'do' }
  | { t: 'devolver'; valor: Expresion | null }
  | { t: 'etiqueta' | 'ir'; n: string }
  | { t: 'alfallar'; que: 'ir' | 'seguir' | 'nada'; n: string }
  | { t: 'seguir'; que: 'otra' | 'siguiente' | 'ir'; n: string }
)
export interface Condicion {
  hasta: boolean
  si: Expresion
}
export interface Rutina extends Sitio {
  nombre: string
  clase: 'sub' | 'function' | 'get' | 'let'
  publica: boolean
  /** `Static Sub`: todas sus variables conservan el valor. */
  fija?: boolean
  parametros: (Declarada & { opcional: boolean })[]
  tipo: string
  cuerpo: Orden[]
  /** Línea de `End Sub`. */
  fin: number
}
export interface Arbol {
  variables: (Declarada & { publica: boolean; constante: boolean })[]
  rutinas: Rutina[]
}

const RESERVADAS = new Set('and as byref byval call case const continue dim do each else elseif end exit false for function get goto if in is let like loop mod new next not nothing null on optional or private property public redim resume return select set static step sub then to true try catch finally until wend while with xor'.split(' '))
export const esReservada = (s: string) => RESERVADAS.has(s.toLowerCase())
/** Palabras que cierran un bloque y las que lo abren. */
const CIERRES: Record<string, string> = { if: 'If', select: 'Select Case', with: 'With', try: 'Try', sub: 'Sub', function: 'Function', property: 'Property' }
const COMPARA = new Set(['=', '<>', '<', '>', '<=', '>='])

class Lector {
  i = 0
  /** Dentro de un If de una línea, Else también termina la orden. */
  enLinea = false
  constructor(readonly l: Pieza[]) {}
  get p() { return this.l[this.i] }
  get sitio(): Sitio { return { linea: this.p.linea, columna: this.p.columna, largo: this.p.largo } }
  alto(mensaje: string, sitio: Sitio = this.p): never {
    throw new Alto(mensaje, { linea: sitio.linea, columna: sitio.columna, largo: sitio.largo })
  }
  es(v: string, mas = 0): boolean {
    const p = this.l[this.i + mas]
    return !!p && (p.t === 'nombre' || p.t === 'signo') && p.v.toLowerCase() === v
  }
  si(v: string): boolean {
    if (!this.es(v)) return false
    this.i++
    return true
  }
  pedir(v: string, como = v) {
    if (!this.si(v)) this.alto(this.p.t === 'fin' ? `Falta «${como}» al final de la línea.` : `Se esperaba «${como}» y hay «${this.p.v}».`)
  }
  nombre(que = 'un nombre'): string {
    if (this.p.t !== 'nombre') this.alto(`Falta ${que}.`)
    if (esReservada(this.p.v)) this.alto(`«${this.p.v}» es una palabra del lenguaje y no puede ser ${que}.`)
    return this.l[this.i++].v
  }
  get fin() { return this.p.t === 'fin' || this.es(':') || (this.enLinea && this.es('else')) }
  terminar() {
    if (!this.fin) this.alto(`«${this.p.v}» está fuera de sitio.`)
  }

  // ---- Expresiones, de lo que se calcula al final a lo que se calcula primero ----

  expresion(): Expresion { return this.o() }
  private binaria(siguiente: () => Expresion, cuales: (v: string) => boolean): Expresion {
    let a = siguiente()
    while ((this.p.t === 'signo' || this.p.t === 'nombre') && cuales(this.p.v.toLowerCase())) {
      const s = this.sitio
      const op = this.l[this.i++].v.toLowerCase()
      a = { ...s, t: 'op', op, a, b: siguiente() }
    }
    return a
  }
  private o = (): Expresion => this.binaria(this.y, (v) => v === 'or' || v === 'xor')
  private y = (): Expresion => this.binaria(this.no, (v) => v === 'and')
  private no = (): Expresion => {
    const s = this.sitio
    return this.si('not') ? { ...s, t: 'no', a: this.no() } : this.comparacion()
  }
  private comparacion = (): Expresion => this.binaria(this.union, (v) => COMPARA.has(v) || v === 'like' || v === 'is')
  private union = (): Expresion => this.binaria(this.suma, (v) => v === '&')
  private suma = (): Expresion => this.binaria(this.resto, (v) => v === '+' || v === '-')
  private resto = (): Expresion => this.binaria(this.entera, (v) => v === 'mod')
  private entera = (): Expresion => this.binaria(this.producto, (v) => v === '\\')
  private producto = (): Expresion => this.binaria(this.signo, (v) => v === '*' || v === '/')
  private signo = (): Expresion => {
    const s = this.sitio
    if (this.si('-')) return { ...s, t: 'menos', a: this.signo() }
    if (this.si('+')) return this.signo()
    return this.potencia()
  }
  private potencia = (): Expresion => {
    let a = this.sufijos(this.simple(), true)
    while (this.es('^')) {
      const s = this.sitio
      this.i++
      // 2 ^ -1 es válido.
      const b = this.es('-') ? this.signo() : this.sufijos(this.simple(), true)
      a = { ...s, t: 'op', op: '^', a, b }
    }
    return a
  }
  private simple(): Expresion {
    const s = this.sitio
    const p = this.p
    if (p.t === 'fin') this.alto('La línea está incompleta.')
    if (p.t === 'numero') return this.i++, { ...s, t: 'valor', v: leerNumero(p.v)! }
    if (p.t === 'texto') return this.i++, { ...s, t: 'valor', v: p.v }
    if (p.t === 'signo') {
      if (this.si('(')) {
        const a = this.expresion()
        this.pedir(')')
        return a
      }
      if ((p.v === '.' || p.v === '!') && this.l[this.i + 1]?.t === 'nombre') {
        this.i++
        const n = this.l[this.i++]
        return { linea: n.linea, columna: n.columna, largo: n.largo, t: 'miembro', de: null, n: n.v }
      }
      this.alto(`«${p.v}» está fuera de sitio.`)
    }
    const v = p.v.toLowerCase()
    if (v === 'true' || v === 'false') return this.i++, { ...s, t: 'valor', v: v === 'true' }
    if (v === 'nothing' || v === 'null') return this.i++, { ...s, t: 'valor', v: null }
    if (v === 'new') {
      this.i++
      const clase = this.nombre('el nombre de la clase')
      return { ...s, t: 'nuevo', clase, args: this.es('(') ? this.argumentos() : [] }
    }
    return { ...s, t: 'nombre', n: this.nombre('un dato') }
  }
  argumentos(): Expresion[] {
    this.pedir('(')
    const r: Expresion[] = []
    if (this.si(')')) return r
    do r.push(this.expresion())
    while (this.si(','))
    this.pedir(')')
    return r
  }
  /** Lo que sigue a un nombre: `.Campo`, `!Campo` y `(datos)`. */
  sufijos(a: Expresion, conEspacio: boolean): Expresion {
    for (;;) {
      if ((this.es('.') || this.es('!')) && !this.p.suelta) {
        this.i++
        const n = this.p
        if (n.t !== 'nombre') this.alto(n.t === 'fin' ? 'Falta lo que va después del punto.' : `«${n.v}» no puede ir después del punto.`)
        this.i++
        a = { linea: n.linea, columna: n.columna, largo: n.largo, t: 'miembro', de: a, n: n.v }
      } else if (this.es('(') && (conEspacio || !this.p.suelta) && (a.t === 'nombre' || a.t === 'miembro' || a.t === 'llamada')) {
        a = { linea: a.linea, columna: a.columna, largo: a.largo, t: 'llamada', de: a, args: this.argumentos() }
      } else return a
    }
  }

  // ---- Declaraciones ----

  tipo(): { tipo: string; nuevo: boolean } {
    if (!this.si('as')) return { tipo: '', nuevo: false }
    const nuevo = this.si('new')
    const tipo = this.nombre('un tipo')
    if (tipo.toLowerCase() !== 'decimal' || !this.es('(')) return { tipo, nuevo }
    // Decimal(cifras, decimales), como la cláusula PIC de COBOL.
    const s = this.sitio
    const [c, d] = this.argumentos().map((e) => (e.t === 'valor' && typeof e.v === 'number' ? e.v : NaN)).concat(0)
    if (!Number.isInteger(c) || !Number.isInteger(d) || c < 1 || c > 38 || d > c) this.alto('Escribe cuántas cifras y cuántas son decimales: Decimal(12, 2). Como mucho, 38.', s)
    return { tipo: `decimal(${c},${d})`, nuevo }
  }
  declarada(): Declarada {
    const s = this.sitio
    const nombre = this.nombre('el nombre de la variable')
    let medidas: Expresion[] | undefined
    if (this.es('(')) {
      const l = this.argumentos()
      medidas = l
    }
    const t = this.tipo()
    return { ...s, nombre, ...t, medidas, valor: this.si('=') ? this.expresion() : undefined }
  }
  declaradas(): Declarada[] {
    const r = [this.declarada()]
    while (this.si(',')) r.push(this.declarada())
    return r
  }
  constantes(): Declarada[] {
    const r = this.declaradas()
    for (const d of r) if (!d.valor) this.alto(`La constante «${d.nombre}» necesita un valor: Const ${d.nombre} = 10.`, d)
    return r
  }
}

/** Lo que cierra el bloque que se está leyendo. */
type Cierre = (l: Lector) => boolean

class Analizador {
  private k = 0
  private l!: Lector
  constructor(private renglones: Pieza[][], private errores: ErrorCodigo[]) {
    if (renglones.length) this.l = new Lector(renglones[0])
  }
  private get acabado() { return this.k >= this.renglones.length }
  private siguiente() {
    this.k++
    if (!this.acabado) this.l = new Lector(this.renglones[this.k])
  }
  /** Deja el lector al empezar la orden siguiente, en esta línea o en otra. */
  private avanzar() {
    while (!this.acabado) {
      while (this.l.si(':')) { /* separa órdenes */ }
      if (this.l.p.t !== 'fin') return
      this.siguiente()
    }
  }
  private anotar(e: unknown) {
    if (!(e instanceof Alto)) throw e
    this.errores.push({ ...e.sitio, mensaje: e.message })
  }

  programa(): Arbol {
    const r: Arbol = { variables: [], rutinas: [] }
    for (this.avanzar(); !this.acabado; this.avanzar()) {
      try {
        const l: Lector = this.l
        if (l.es('option')) {
          // Siempre se exige declarar las variables: se acepta para poder pegar código de VB6.
          this.siguiente()
          continue
        }
        const s = l.sitio
        const publica = l.si('public') || (l.si('private') ? false : null)
        const fija = l.si('static')
        if (l.es('sub') || l.es('function') || l.es('property')) r.rutinas.push({ ...this.rutina(publica !== false), ...(fija && { fija }) })
        else if (l.si('const')) {
          for (const d of l.constantes()) r.variables.push({ ...d, publica: publica === true, constante: true })
          l.terminar()
        } else if (publica !== null || l.si('dim')) {
          l.si('dim')
          if (l.es('declare')) l.alto('Las llamadas a Windows (Declare) no se pueden usar: la aplicación no funcionaría en otros sistemas.')
          for (const d of l.declaradas()) r.variables.push({ ...d, publica: publica === true, constante: false })
          l.terminar()
        } else l.alto('Esto tiene que ir dentro de un Sub o de una Function.', s)
      } catch (e) {
        this.anotar(e)
        this.siguiente()
      }
    }
    return r
  }

  private rutina(publica: boolean): Rutina {
    const l: Lector = this.l
    const s = l.sitio
    let clase: Rutina['clase'] = 'sub'
    const palabra = l.l[l.i++].v.toLowerCase()
    if (palabra === 'function') clase = 'function'
    if (palabra === 'property') {
      if (l.si('get')) clase = 'get'
      else if (l.si('let') || l.si('set')) clase = 'let'
      else l.alto('Después de Property va Get, para leerla, o Let, para cambiarla.')
    }
    const nombre = l.nombre('el nombre')
    const parametros: Rutina['parametros'] = []
    let tipo = ''
    try {
      if (l.si('(') && !l.si(')')) {
        do {
          const opcional = l.si('optional')
          if (l.es('byref')) l.alto('ByRef no existe aquí: un dato recibido no cambia el original. Devuelve el resultado con una Function.')
          l.si('byval')
          const d = l.declarada()
          if (parametros.at(-1)?.opcional && !opcional) l.alto(`Después de un dato opcional, «${d.nombre}» también tiene que serlo.`, d)
          parametros.push({ ...d, opcional })
        } while (l.si(','))
        l.pedir(')')
      }
      tipo = l.tipo().tipo
      if (tipo && (clase === 'sub' || clase === 'let')) l.alto('Un Sub no devuelve nada. Para devolver un valor, usa Function.')
      l.terminar()
    } catch (e) {
      // El cuerpo se revisa aunque el encabezado esté mal.
      this.anotar(e)
      this.siguiente()
    }
    const cuerpo = this.bloque((x) => x.es('end') && (x.es(palabra, 1) || x.es('sub', 1) || x.es('function', 1) || x.es('property', 1)))
    const fin = this.cerrar(palabra, s)
    return { ...s, nombre, clase, publica, parametros, tipo, cuerpo, fin }
  }

  /** Lee `End X`. Si no está, lo dice donde se abrió. */
  private cerrar(palabra: string, abierto: Sitio): number {
    if (this.acabado || !this.l.es('end')) {
      this.errores.push({ ...abierto, mensaje: `Falta «End ${CIERRES[palabra]}».` })
      return this.renglones.at(-1)![0].linea
    }
    const linea = this.l.p.linea
    if (!this.l.es(palabra, 1)) {
      const hay = this.l.l[this.l.i + 1]
      this.errores.push({ ...abierto, mensaje: `Falta «End ${CIERRES[palabra]}»: aquí se cierra con «End ${hay.v}», en la línea ${linea}.` })
      // `End Sub` cierra la rutina aunque quede un bloque abierto: lo lee quien la abrió.
      if (['sub', 'function', 'property'].includes(hay.v.toLowerCase()) && !['sub', 'function', 'property'].includes(palabra)) return linea
    }
    this.l.i += 2
    try {
      this.l.terminar()
    } catch (e) {
      this.anotar(e)
      this.siguiente()
    }
    return linea
  }

  private bloque(cierra: Cierre): Orden[] {
    const r: Orden[] = []
    for (this.avanzar(); !this.acabado; this.avanzar()) {
      const l: Lector = this.l
      if (cierra(l)) return r
      // Lo que cierra un bloque de más afuera también termina este.
      if (l.es('end') && l.l[l.i + 1]?.t === 'nombre' && CIERRES[l.l[l.i + 1].v.toLowerCase()]) return r
      if (l.i === 0 && (l.es('sub') || l.es('function') || ((l.es('private') || l.es('public')) && (l.es('sub', 1) || l.es('function', 1) || l.es('property', 1))))) return r
      const k = this.k
      const i = l.i
      try {
        const o = this.orden()
        if (o) r.push(o)
      } catch (e) {
        this.anotar(e)
        if (this.k === k && this.l.i >= i) this.siguiente()
      }
    }
    return r
  }

  private orden(): Orden | null {
    const l: Lector = this.l
    const s = l.sitio
    const v = l.p.t === 'nombre' ? l.p.v.toLowerCase() : ''
    const lista = (t: Orden): Orden => (l.terminar(), t)
    // Una etiqueta: «Fallo:».
    if (l.i === 0 && l.p.t === 'nombre' && !esReservada(v) && l.es(':', 1) && !l.l[1].suelta) {
      l.i++
      return { ...s, t: 'etiqueta', n: l.l[0].v }
    }
    switch (v) {
      case 'dim': case 'static': case 'private': case 'public':
        l.i++
        return lista({ ...s, t: 'dim', lista: l.declaradas(), ...(v === 'static' && { fija: true }) })
      case 'const':
        l.i++
        return lista({ ...s, t: 'const', lista: l.constantes() })
      case 'redim': {
        l.i++
        const conservar = l.si('preserve')
        const en = l.sufijos({ ...l.sitio, t: 'nombre', n: l.nombre('el nombre de la lista') }, true)
        if (en.t !== 'llamada' || !en.args.length) l.alto('ReDim necesita el tamaño: ReDim lista(10).', en)
        l.tipo()
        return lista({ ...s, t: 'redim', conservar, en: en.de, medidas: en.args })
      }
      case 'if': return this.si(s)
      case 'select': return this.elegir(s)
      case 'for': return this.para(s)
      case 'do': return this.hacer(s)
      case 'while': {
        l.i++
        const si = l.expresion()
        l.terminar()
        const cuerpo = this.bloque((x) => x.es('wend'))
        this.palabra('wend', 'Wend', s)
        return { ...s, t: 'mientras', antes: { hasta: false, si }, despues: null, cuerpo }
      }
      case 'with': {
        l.i++
        const que = l.expresion()
        l.terminar()
        const cuerpo = this.bloque(() => false)
        this.cerrar('with', s)
        return { ...s, t: 'con', que, cuerpo }
      }
      case 'try': return this.intentar(s)
      case 'exit': {
        l.i++
        const de = l.p.v.toLowerCase()
        if (!['for', 'do', 'sub', 'function', 'property'].includes(de)) l.alto('Después de Exit va For, Do, Sub o Function.')
        l.i++
        return lista({ ...s, t: 'salir', de: de as 'for' })
      }
      case 'continue': {
        l.i++
        const de = l.p.v.toLowerCase()
        if (de !== 'for' && de !== 'do') l.alto('Después de Continue va For o Do.')
        l.i++
        return lista({ ...s, t: 'otra', de })
      }
      case 'return':
        l.i++
        return lista({ ...s, t: 'devolver', valor: l.fin ? null : l.expresion() })
      case 'goto':
        l.i++
        return lista({ ...s, t: 'ir', n: l.nombre('la etiqueta') })
      case 'on': {
        l.i++
        if (!l.si('error')) l.alto('Después de On va Error: On Error GoTo Fallo.')
        if (l.si('resume')) {
          l.pedir('next', 'Next')
          return lista({ ...s, t: 'alfallar', que: 'seguir', n: '' })
        }
        l.pedir('goto', 'GoTo')
        if (l.p.t === 'numero' && l.p.v === '0') {
          l.i++
          return lista({ ...s, t: 'alfallar', que: 'nada', n: '' })
        }
        return lista({ ...s, t: 'alfallar', que: 'ir', n: l.nombre('la etiqueta') })
      }
      case 'resume':
        l.i++
        if (l.si('next')) return lista({ ...s, t: 'seguir', que: 'siguiente', n: '' })
        if (l.fin) return { ...s, t: 'seguir', que: 'otra', n: '' }
        return lista({ ...s, t: 'seguir', que: 'ir', n: l.nombre('la etiqueta') })
      case 'call': {
        l.i++
        const que = l.sufijos({ ...l.sitio, t: 'nombre', n: l.nombre('lo que se llama') }, true)
        return lista({ ...s, t: 'llamar', que })
      }
      case 'set': case 'let': l.i++; break
      case 'else': case 'elseif': l.alto(`«${l.p.v}» no tiene un If abierto.`); break
      case 'case': l.alto('«Case» tiene que ir dentro de Select Case.'); break
      case 'next': l.alto('«Next» no tiene un For abierto.'); break
      case 'loop': l.alto('«Loop» no tiene un Do abierto.'); break
      case 'wend': l.alto('«Wend» no tiene un While abierto.'); break
      case 'catch': case 'finally': l.alto(`«${l.p.v}» tiene que ir dentro de Try.`); break
      case 'end': l.alto(l.l[l.i + 1]?.t === 'fin' ? '«End» solo no se puede usar. Para cerrar la aplicación, usa Application.Quit.' : `«End ${l.l[l.i + 1].v}» no cierra nada.`)
    }
    return this.simple(s)
  }

  /** Una asignación o una llamada. */
  private simple(s: Sitio): Orden {
    const l: Lector = this.l
    const punto = l.es('.') || l.es('!')
    const inicio: Expresion = punto
      ? (l.i++, l.p.t === 'nombre' || l.alto('Falta el nombre después del punto.'), { ...l.sitio, t: 'miembro', de: null, n: l.l[l.i++].v })
      : { ...l.sitio, t: 'nombre', n: l.nombre('una orden') }
    // «lista (1) = 5» asigna; «Aviso (1)» llama. Lo decide lo que hay después del paréntesis.
    let destino = l.sufijos(inicio, false)
    if (l.es('(')) {
      let fondo = 0
      let j = l.i
      for (; j < l.l.length; j++) {
        if (l.l[j].t !== 'signo') continue
        if (l.l[j].v === '(') fondo++
        else if (l.l[j].v === ')' && --fondo === 0) break
      }
      const tras = l.l[j + 1]
      if (tras?.t === 'signo' && (tras.v === '=' || tras.v === '.')) destino = l.sufijos(destino, true)
    }
    if (l.si('=')) {
      const valor = l.expresion()
      l.terminar()
      return { ...s, t: 'asignar', a: destino, valor }
    }
    if (l.fin) return { ...s, t: 'llamar', que: destino }
    if (destino.t === 'llamada') l.alto(`«${l.p.v}» está fuera de sitio.`)
    if (l.p.t === 'signo' && !['(', '-', '.', '!', '+'].includes(l.p.v)) l.alto(`«${l.p.v}» está fuera de sitio.`)
    const args: Expresion[] = [l.expresion()]
    while (l.si(',')) args.push(l.expresion())
    l.terminar()
    return { ...s, t: 'llamar', que: { ...destino, t: 'llamada', de: destino, args } }
  }

  private palabra(v: string, como: string, abierto: Sitio): boolean {
    if (!this.acabado && this.l.si(v)) return true
    this.errores.push({ ...abierto, mensaje: `Falta «${como}».` })
    return false
  }

  private si(s: Sitio): Orden {
    let l = this.l
    l.i++
    const primera = l.expresion()
    l.pedir('then', 'Then')
    if (l.p.t !== 'fin') {
      // Todo en una línea: If a Then b Else c.
      const trozo = (): Orden[] => {
        const r: Orden[] = []
        while (this.l === l && l.p.t !== 'fin' && !l.es('else')) {
          if (l.si(':')) continue
          const o = this.orden()
          if (o) r.push(o)
        }
        return r
      }
      l.enLinea = true
      const cuerpo = trozo()
      const sino = this.l === l && l.si('else') ? trozo() : null
      return { ...s, t: 'si', partes: [{ si: primera, cuerpo }], sino }
    }
    const cierra: Cierre = (x) => x.es('else') || x.es('elseif')
    const partes = [{ si: primera, cuerpo: this.bloque(cierra) }]
    let sino: Orden[] | null = null
    while (!this.acabado && cierra(this.l)) {
      l = this.l
      const otra = l.si('elseif') || (l.si('else') && l.si('if'))
      if (sino) l.alto('Después de Else no puede haber otro Else ni ElseIf.')
      if (otra) {
        const c = l.expresion()
        l.pedir('then', 'Then')
        partes.push({ si: c, cuerpo: this.bloque(cierra) })
      } else sino = this.bloque(cierra)
    }
    this.cerrar('if', s)
    return { ...s, t: 'si', partes, sino }
  }

  private elegir(s: Sitio): Orden {
    const l: Lector = this.l
    l.i++
    l.pedir('case', 'Case')
    const que = l.expresion()
    l.terminar()
    const casos: Caso[] = []
    this.avanzar()
    if (!this.acabado && !this.l.es('case') && !this.l.es('end')) this.l.alto('Después de Select Case va un Case.')
    while (!this.acabado && this.l.si('case')) {
      const x = this.l
      let pruebas: Caso['pruebas'] = null
      if (!x.si('else')) {
        pruebas = []
        do {
          if (x.si('is')) {
            if (!COMPARA.has(x.p.v)) x.alto('Después de Is va una comparación: Case Is > 10.')
            const op = x.l[x.i++].v
            pruebas.push({ t: 'es', op, a: x.expresion() })
          } else {
            const a = x.expresion()
            pruebas.push(x.si('to') ? { t: 'entre', a, b: x.expresion() } : { t: 'igual', a })
          }
        } while (x.si(','))
      }
      x.terminar()
      if (casos.some((c) => !c.pruebas)) this.errores.push({ ...s, mensaje: 'Case Else tiene que ser el último.' })
      casos.push({ pruebas, cuerpo: this.bloque((y) => y.es('case')) })
    }
    this.cerrar('select', s)
    return { ...s, t: 'elegir', que, casos }
  }

  private para(s: Sitio): Orden {
    const l: Lector = this.l
    l.i++
    const cada = l.si('each')
    const con: Expresion = { ...l.sitio, t: 'nombre', n: l.nombre('el nombre de la variable') }
    l.tipo()
    if (cada) {
      l.pedir('in', 'In')
      const en = l.expresion()
      l.terminar()
      const cuerpo = this.bloque((x) => x.es('next'))
      this.proximo(con.n, s)
      return { ...s, t: 'cada', con, en, cuerpo }
    }
    l.pedir('=')
    const desde = l.expresion()
    l.pedir('to', 'To')
    const hasta = l.expresion()
    const paso = l.si('step') ? l.expresion() : null
    l.terminar()
    const cuerpo = this.bloque((x) => x.es('next'))
    this.proximo(con.n, s)
    return { ...s, t: 'para', con, desde, hasta, paso, cuerpo }
  }
  private proximo(nombre: string, s: Sitio) {
    if (!this.palabra('next', 'Next', s)) return
    const l: Lector = this.l
    if (l.p.t !== 'nombre') return
    if (l.p.v.toLowerCase() !== nombre.toLowerCase()) l.alto(`Este Next es de «${nombre}», no de «${l.p.v}».`)
    l.i++
  }

  private hacer(s: Sitio): Orden {
    const condicion = (): Condicion | null => {
      const x = this.l
      const hasta = x.si('until')
      if (!hasta && !x.si('while')) return null
      return { hasta, si: x.expresion() }
    }
    this.l.i++
    const antes = condicion()
    this.l.terminar()
    const cuerpo = this.bloque((x) => x.es('loop'))
    const despues = this.palabra('loop', 'Loop', s) ? condicion() : null
    if (antes && despues) this.errores.push({ ...s, mensaje: 'La condición va en Do o en Loop, no en los dos.' })
    return { ...s, t: 'mientras', antes, despues, cuerpo }
  }

  private intentar(s: Sitio): Orden {
    this.l.i++
    this.l.terminar()
    const cierra: Cierre = (x) => x.es('catch') || x.es('finally')
    const cuerpo = this.bloque(cierra)
    let fallo: Orden[] | null = null
    let siempre: Orden[] | null = null
    if (!this.acabado && this.l.si('catch')) {
      this.l.terminar()
      fallo = this.bloque(cierra)
    }
    if (!this.acabado && this.l.si('finally')) {
      this.l.terminar()
      siempre = this.bloque(cierra)
    }
    if (!fallo && !siempre) this.errores.push({ ...s, mensaje: 'Try necesita Catch: lo que se hace si algo falla.' })
    this.cerrar('try', s)
    return { ...s, t: 'intentar', cuerpo, fallo, siempre }
  }
}

/** Una expresión suelta, para consultarla al depurar. */
export function leerExpresion(s: string): Expresion {
  const errores: ErrorCodigo[] = []
  const [l, otra] = separar(s, errores)
  const mal = errores[0]
  if (mal || !l || otra) throw new Alto(mal?.mensaje ?? 'Escribe un solo dato o cálculo.', mal ?? { linea: 1, columna: 1, largo: 1 })
  const x = new Lector(l)
  const e = x.expresion()
  x.terminar()
  return e
}

export function analizar(codigo: string): { arbol: Arbol; errores: ErrorCodigo[] } {
  const errores: ErrorCodigo[] = []
  const renglones = separar(codigo, errores)
  const arbol = new Analizador(renglones, errores).programa()
  return { arbol, errores: errores.sort((a, b) => a.linea - b.linea || a.columna - b.columna) }
}
