// Ejecuta las órdenes simples. Va dentro de cada aplicación; no necesita el código escrito.
import { comparar, Decimal, negar, signo } from '../decimal'
import { Fallo } from '../valores'
import type { Instruccion, Programa, RutinaHecha } from './traducir'
import { Coleccion, decimal, Fecha, fijaDe, FUNCIONES, inicial, Lista, logico, numero, operar, pasar, texto, type Dato } from './valores'

/** Lo que pone quien ejecuta: los controles, la base y los mensajes. */
export interface Anfitrion {
  objeto: (nombre: string, de: Instancia) => object
  leer: (objeto: object, nombre: string) => Dato | Promise<Dato>
  poner: (objeto: object, nombre: string, valor: Dato) => void | Promise<void>
  llamar: (objeto: object, nombre: string, datos: Dato[]) => Dato | Promise<Dato>
  recorrer: (objeto: object) => Iterable<Dato> | Promise<Iterable<Dato>>
  funcion: (nombre: string, datos: Dato[], de: Instancia) => Dato | Promise<Dato>
  crear?: (tipo: string, datos: Dato[]) => object | Promise<object>
  /** Al preparar un módulo, el valor de cada variable: otra ventana puede haberla cambiado. */
  compartida?: (nombre: string, valor: Dato) => Dato
  /** Antes de cada orden, al depurar. */
  paso?: (lugar: Lugar, vista: VistaCodigo) => void | Promise<void>
}
/** Lo que se puede mirar mientras está parado. */
export interface VistaCodigo {
  variables: () => Record<string, Dato>
  /** Calcula una expresión ya traducida, con las variables de ese momento. */
  evaluar: (codigo: Instruccion[]) => Promise<Dato>
}
export interface Lugar {
  unidad: string
  rutina: string
  linea: number
  /** Cuántas rutinas hay abiertas. */
  fondo: number
}
/** Un formulario abierto, un módulo o un objeto de una clase. */
export class Instancia {
  variables: Dato[] = []
  constructor(readonly u: number) {}
}
/** Un fallo del código, con el sitio en que ocurrió. */
export class FalloCodigo extends Fallo {
  constructor(mensaje: string, readonly lugar: Lugar, readonly numero = 0) {
    super(mensaje)
  }
}
/** Alguien ha detenido la ejecución: no es un error y no se puede atrapar. */
export class Detenido extends Error {}

/** `Err`: el último fallo atendido. */
class Err {
  Number = 0
  Description = ''
  Line = 0
  limpiar() {
    this.Number = 0
    this.Description = ''
    this.Line = 0
  }
}
interface Marco {
  r: RutinaHecha
  de: Instancia
  ip: number
  locales: Dato[]
  pila: Dato[]
  intentos: number[]
  alFallar: { que: 'nada' | 'seguir' | 'ir'; ip: number }
  /** Orden que falló, mientras se atiende el fallo. */
  fallada: number | null
  /** Lo que devuelve se descarta: prepara un objeto que ya está en la pila. */
  callado?: boolean
}
const FONDO = 500
/** Cada tantas órdenes se deja trabajar a la pantalla. */
const TURNO = 20_000
const esPromesa = (v: unknown): v is Promise<unknown> => typeof (v as Promise<unknown> | null)?.then === 'function'

export class Maquina {
  private modulos = new Map<number, Instancia>()
  private parar = 0
  private codigos = 513
  /** Se está calculando una consulta: lo que llame no se para. */
  private consultando = 0
  private comienzos = new WeakMap<RutinaHecha, Set<number>>()
  constructor(private p: Programa, private a: Anfitrion) {}

  /** Detiene todo lo que se esté ejecutando. */
  detener() { this.parar++ }

  private unidad(nombre: string): number {
    return this.p.unidades.findIndex((u) => u.nombre.toLowerCase() === nombre.toLowerCase())
  }
  /** Prepara las variables de un formulario. `null` si no tiene código. */
  async abrir(nombre: string, antes?: (i: Instancia) => void): Promise<Instancia | null> {
    const u = this.unidad(nombre)
    if (u < 0) return null
    const i = this.vacia(u)
    antes?.(i)
    const inicio = this.p.unidades[u].inicio
    if (inicio !== undefined) await this.correr(this.marco(inicio, i, []))
    return i
  }
  /** Cuántos datos puede recibir una rutina. */
  cuantos(de: Instancia, rutina: string): number {
    const r = this.p.unidades[de.u].rutinas[rutina.toLowerCase()]
    return r === undefined ? 0 : this.p.rutinas[r].parametros.length
  }
  /** Cambia una variable pública. Da `false` si no la hay. */
  ponerVariable(de: Instancia, nombre: string, v: Dato): boolean {
    const l = this.p.unidades[de.u].variables
    const k = l.findIndex((x) => x.publica && x.nombre.toLowerCase() === nombre.toLowerCase())
    if (k >= 0) de.variables[k] = pasar(l[k].tipo, v)
    return k >= 0
  }
  /** Las variables de los módulos ya en uso: nombre, valor y cómo cambiarla. */
  *deModulos(): Generator<[string, Dato, (v: Dato) => void]> {
    for (const [u, i] of this.modulos) {
      const { nombre, variables } = this.p.unidades[u]
      for (let k = 0; k < variables.length; k++) yield [`${nombre}.${variables[k].nombre}`, i.variables[k], (v) => void (i.variables[k] = v)]
    }
  }
  tiene(de: Instancia, rutina: string): boolean {
    return this.p.unidades[de.u].rutinas[rutina.toLowerCase()] !== undefined
  }
  async llamar(de: Instancia, rutina: string, datos: Dato[] = []): Promise<Dato> {
    const r = this.p.unidades[de.u].rutinas[rutina.toLowerCase()]
    if (r === undefined) throw new Fallo(`No existe «${rutina}».`)
    return this.correr(this.marco(r, de, datos))
  }
  /** Una rutina pública de un módulo, para los bloques: «Impuestos.ConIva». */
  async llamarEn(modulo: string, rutina: string, datos: Dato[] = []): Promise<Dato> {
    const u = this.unidad(modulo)
    if (u < 0) throw new Fallo(`No existe el módulo «${modulo}».`)
    return this.llamar(await this.modulo(u), rutina, datos)
  }

  private vacia(u: number): Instancia {
    const i = new Instancia(u)
    i.variables = this.p.unidades[u].variables.map((v) => inicial(v.tipo))
    return i
  }
  private modulo(u: number): Instancia | Promise<Instancia> {
    const ya = this.modulos.get(u)
    if (ya) return ya
    const i = this.vacia(u)
    // Se anota antes de prepararlo: dos módulos pueden usarse el uno al otro.
    this.modulos.set(u, i)
    const { inicio, nombre, variables } = this.p.unidades[u]
    const lista = () => {
      if (this.a.compartida) variables.forEach((v, k) => (i.variables[k] = this.a.compartida!(`${nombre}.${v.nombre}`, i.variables[k])))
      return i
    }
    return inicio === undefined ? lista() : this.correr(this.marco(inicio, i, [])).then(lista)
  }

  private marco(k: number, de: Instancia, datos: Dato[]): Marco {
    const r = this.p.rutinas[k]
    const locales = r.locales.map(inicial)
    r.parametros.forEach((p, i) => {
      if (i < datos.length) locales[i] = pasar(p.tipo, datos[i])
      else if (p.valor !== undefined) locales[i] = pasar(p.tipo, p.largo ? decimal(p.valor) : p.valor)
      else if (!p.opcional) throw new Fallo(`A «${r.nombre}» le faltan datos.`)
    })
    if (datos.length > r.parametros.length) throw new Fallo(`A «${r.nombre}» le sobran datos.`)
    return { r, de, ip: 0, locales, pila: [], intentos: [], alFallar: { que: 'nada', ip: 0 }, fallada: null }
  }
  private lugar(m: Marco, ip: number, fondo: number): Lugar {
    let linea = 0
    for (const [i, l] of m.r.inicios) {
      if (i > ip) break
      linea = l
    }
    return { unidad: this.p.unidades[m.de.u].nombre, rutina: m.r.nombre, linea, fondo }
  }
  private variables(m: Marco): Record<string, Dato> {
    const u = this.p.unidades[m.de.u]
    const suyas = (m.r.nombres ?? []).flatMap((n, i) => (n ? [[n, m.locales[i]] as const] : []))
    const resultado = m.r.resultado === undefined ? [] : [[m.r.nombre, m.locales[m.r.resultado]] as const]
    // Las «Static» de esta rutina se ven con su nombre; las de las demás, no.
    const rutina = fijaDe(m.r, '')
    const deUnidad = u.variables.flatMap((v, i) => {
      const n = v.nombre.startsWith(rutina) ? v.nombre.slice(rutina.length) : v.nombre
      return /[.?]/.test(n) ? [] : [[n, m.de.variables[i]] as const]
    })
    return Object.fromEntries([...suyas, ...resultado, ...deUnidad.filter(([n]) => !m.r.nombres?.includes(n))])
  }
  private async evaluar(m: Marco, codigo: Instruccion[], err: Err): Promise<Dato> {
    const n = m.locales.length
    this.consultando++
    try {
      // Con una copia de las variables: consultar no cambia nada de la rutina.
      return await this.correr({ ...m, r: { ...m.r, nombre: '', codigo: [...codigo, ['gl', n], ['ret']], resultado: n }, ip: 0, locales: [...m.locales, null], pila: [], intentos: [], alFallar: { que: 'nada', ip: 0 }, fallada: null, callado: false }, err)
    } finally {
      this.consultando--
    }
  }
  private comienza(r: RutinaHecha, ip: number): boolean {
    let s = this.comienzos.get(r)
    if (!s) this.comienzos.set(r, (s = new Set(r.inicios.map(([i]) => i))))
    return s.has(ip)
  }

  private async correr(primero: Marco, err = new Err()): Promise<Dato> {
    const marcos = [primero]
    const turno = this.parar
    let hechas = 0
    for (;;) {
      const m = marcos.at(-1)!
      const ip = m.ip++
      const i = m.r.codigo[ip]
      try {
        if (++hechas % TURNO === 0) {
          await new Promise((r) => setTimeout(r))
        }
        if (this.parar !== turno) throw new Detenido()
        if (this.a.paso && !this.consultando && m.r.nombre && this.comienza(m.r, ip)) {
          const e = this.a.paso(this.lugar(m, ip, marcos.length), { variables: () => this.variables(m), evaluar: (c) => this.evaluar(m, c, err) })
          if (esPromesa(e)) await e
          if (this.parar !== turno) throw new Detenido()
        }
        if (i[0] === 'ret') {
          const v = m.r.resultado === undefined ? null : m.locales[m.r.resultado]
          marcos.pop()
          if (!marcos.length) return v
          if (!m.callado) marcos.at(-1)!.pila.push(v)
          continue
        }
        const r = this.hacer(i, m, marcos, err)
        if (esPromesa(r)) await r
      } catch (e) {
        if (e instanceof Detenido) throw e
        this.atender(e, marcos, err)
      }
    }
  }

  /** Busca quién se ocupa del fallo: esta rutina o las que la llamaron. */
  private atender(e: unknown, marcos: Marco[], err: Err) {
    const origen = marcos.at(-1)!
    const fallo = e instanceof FalloCodigo ? e : new FalloCodigo(mensajeDe(e), this.lugar(origen, origen.ip - 1, marcos.length), (e as { numero?: number }).numero ?? 1)
    while (marcos.length) {
      const m = marcos.at(-1)!
      const intento = m.intentos.pop()
      const puede = intento !== undefined || (m.alFallar.que !== 'nada' && m.fallada === null)
      if (puede) {
        err.Number = fallo.numero
        err.Description = fallo.message
        err.Line = fallo.lugar.linea
        m.pila.length = 0
        ;(err as { fallo?: FalloCodigo }).fallo = fallo
        if (intento !== undefined) m.ip = intento
        else if (m.alFallar.que === 'seguir') m.ip = this.orden(m, m.ip - 1, 1)
        else {
          m.fallada = m.ip - 1
          m.ip = m.alFallar.ip
        }
        return
      }
      marcos.pop()
    }
    throw fallo
  }
  /** Dónde empieza la orden de ese punto, o la siguiente. */
  private orden(m: Marco, ip: number, mas: 0 | 1): number {
    const k = m.r.inicios.findLastIndex(([i]) => i <= ip)
    if (!mas) return m.r.inicios[k][0]
    return m.r.inicios.slice(k + 1).find(([i]) => i > ip)?.[0] ?? m.r.codigo.length - 1
  }

  private hacer(i: Instruccion, m: Marco, marcos: Marco[], err: Err): void | Promise<void> {
    const { pila } = m
    const saca = () => pila.pop() as Dato
    const sacar = (n: number) => pila.splice(pila.length - n, n)
    /** Deja un resultado, ahora o cuando llegue. */
    const deja = (v: Dato | Promise<Dato>): void | Promise<void> => {
      if (esPromesa(v)) return (v as Promise<Dato>).then((x) => void pila.push(x ?? null))
      pila.push(v ?? null)
    }
    const entrar = (k: number, de: Instancia, datos: Dato[], callado = false) => {
      if (marcos.length >= FONDO) throw new Fallo(`«${this.p.rutinas[k].nombre}» se llama a sí misma sin terminar nunca.`)
      marcos.push({ ...this.marco(k, de, datos), callado })
    }
    const objeto = (v: Dato, que: string): object => {
      if (v === null) throw new Fallo(`No hay ningún objeto del que usar «${que}»: falta crearlo con New o el dato está vacío.`)
      if (typeof v !== 'object' || v instanceof Fecha || v instanceof Decimal) throw new Fallo(`«${texto(v)}» es un dato, no un objeto: no tiene «${que}».`)
      return v
    }
    switch (i[0]) {
      case 'k': pila.push(i[1]); return
      case 'kd': pila.push(decimal(i[1] as string)); return
      case 'll': pila.push(m.locales[i[1] as number]); return
      case 'gl': m.locales[i[1] as number] = saca(); return
      case 'lv': pila.push(m.de.variables[i[1] as number]); return
      case 'gv': m.de.variables[i[1] as number] = saca(); return
      case 'lm': case 'gm': {
        const usar = (x: Instancia) => {
          if (i[0] === 'lm') pila.push(x.variables[i[2] as number])
          else x.variables[i[2] as number] = saca()
        }
        const x = this.modulo(i[1] as number)
        return esPromesa(x) ? x.then(usar) : usar(x)
      }
      case 'yo': pila.push(m.de); return
      case 'err': pila.push(err); return
      case 'saca': pila.pop(); return
      case 'tipo': pila.push(pasar(i[1] as string, saca())); return
      case 'op': {
        const b = saca()
        pila.push(operar(i[1] as string, saca(), b))
        return
      }
      case 'no': pila.push(!logico(saca())); return
      case 'menos': pila.push(negar(decimal(saca()))); return
      case 'salta': m.ip = i[1] as number; return
      case 'sino': if (!logico(saca())) m.ip = i[1] as number; return
      case 'sisi': if (logico(saca())) m.ip = i[1] as number; return
      case 'sinoqueda': case 'sisiqueda':
        if (pila.at(-1) === (i[0] === 'sisiqueda')) m.ip = i[1] as number
        else pila.pop()
        return
      case 'cabe': {
        const v = decimal(saca())
        const [hasta, paso] = [decimal(m.locales[i[2] as number]), decimal(m.locales[i[3] as number])]
        if (!signo(paso)) throw new Fallo('Step no puede ser 0: el bucle no terminaría nunca.')
        if (comparar(v, hasta) * signo(paso) > 0) m.ip = i[1] as number
        return
      }
      case 'lista': pila.push(new Lista(this.huecos(numero(saca()) + 1, i[1] as string), i[1] as string)); return
      case 'redim': {
        const n = numero(saca()) + 1
        const l = saca()
        if (!(l instanceof Lista)) throw new Fallo('ReDim solo sirve con una lista: declárala con paréntesis, como Dim datos().')
        const nuevos = this.huecos(n, l.tipo)
        if (i[1]) l.datos.slice(0, n).forEach((v, k) => (nuevos[k] = v))
        l.datos = nuevos
        return
      }
      case 'coleccion': pila.push(new Coleccion()); return
      case 'en': {
        const k = saca()
        const o = saca()
        if (o instanceof Lista) pila.push(o.datos[this.posicion(o, k)])
        else if (o instanceof Coleccion) pila.push(o.leer(k))
        else if (o !== null && typeof o === 'object' && !(o instanceof Fecha) && !(o instanceof Decimal) && !(o instanceof Instancia)) return deja(this.a.llamar(o, 'Item', [k]))
        else throw new Fallo('Esto no es una lista: no tiene posiciones.')
        return
      }
      case 'poneen': {
        const v = saca()
        const k = saca()
        const o = saca()
        if (!(o instanceof Lista)) throw new Fallo('Esto no es una lista: no se puede cambiar una posición.')
        o.datos[this.posicion(o, k)] = pasar(o.tipo, v)
        return
      }
      case 'recorre': {
        const o = saca()
        const listo = (x: Iterable<Dato>) => void pila.push(x[Symbol.iterator]() as unknown as object)
        // Se recorre una copia: dentro del bucle se puede añadir o quitar.
        if (o instanceof Lista) return listo([...o.datos])
        if (o instanceof Coleccion) return listo(o.datos.map((d) => d.valor))
        if (o === null || typeof o !== 'object' || o instanceof Fecha || o instanceof Decimal || o instanceof Instancia) throw new Fallo('For Each necesita una lista o un grupo de registros.')
        const x = this.a.recorrer(o)
        return esPromesa(x) ? (x as Promise<Iterable<Dato>>).then(listo) : listo(x as Iterable<Dato>)
      }
      case 'proximo': {
        const x = (m.locales[i[1] as number] as unknown as Iterator<Dato>).next()
        if (x.done) m.ip = i[2] as number
        else pila.push(x.value)
        return
      }
      case 'funcion': pila.push(FUNCIONES[i[1] as string].hacer(sacar(i[2] as number))); return
      case 'ajena': return deja(this.a.funcion(i[1] as string, sacar(i[2] as number), m.de))
      case 'objeto': pila.push(this.a.objeto(i[1] as string, m.de)); return
      case 'rutina': return entrar(i[1] as number, m.de, sacar(i[2] as number))
      case 'rutinade': {
        const datos = sacar(i[3] as number)
        const x = this.modulo(i[1] as number)
        return esPromesa(x) ? x.then((y) => entrar(i[2] as number, y, datos)) : entrar(i[2] as number, x, datos)
      }
      case 'nueva': {
        const u = i[1] as number
        const datos = sacar(i[2] as number)
        const x = this.vacia(u)
        pila.push(x)
        const { inicio, rutinas } = this.p.unidades[u]
        // Lo último que se pone es lo primero que se ejecuta.
        if (rutinas.class_initialize !== undefined) entrar(rutinas.class_initialize, x, datos, true)
        if (inicio !== undefined) entrar(inicio, x, [], true)
        return
      }
      case 'ajeno': {
        if (!this.a.crear) throw new Fallo(`No se puede crear «${i[1]}».`)
        return deja(this.a.crear(i[1] as string, sacar(i[2] as number)))
      }
      case 'miembro': case 'metodo': {
        const n = i[1] as string
        const datos = i[0] === 'metodo' ? sacar(i[2] as number) : []
        const o = objeto(saca(), n)
        if (o instanceof Instancia) return this.miembro(o, n, datos, m, entrar)
        if (o === err) return this.delError(err, n, datos, pila)
        if (o instanceof Coleccion || o instanceof Lista) return void pila.push(this.deGrupo(o, n, datos))
        return deja(i[0] === 'metodo' ? this.a.llamar(o, n, datos) : this.a.leer(o, n))
      }
      case 'pone': {
        const v = saca()
        const n = i[1] as string
        const o = objeto(saca(), n)
        if (!(o instanceof Instancia)) {
          if (o === err || o instanceof Coleccion || o instanceof Lista) throw new Fallo(`«${n}» no se puede cambiar.`)
          return this.a.poner(o, n, v)
        }
        const u = this.p.unidades[o.u]
        const k = u.variables.findIndex((x) => x.nombre.toLowerCase() === n.toLowerCase())
        if (k >= 0 && (u.variables[k].publica || o.u === m.de.u)) {
          o.variables[k] = pasar(u.variables[k].tipo, v)
          return
        }
        const c = `=${n.toLowerCase()}`
        if (u.rutinas[c] === undefined || !(u.publicas.includes(c) || o.u === m.de.u)) throw new Fallo(`«${u.nombre}» no tiene «${n}», o no se puede cambiar.`)
        entrar(u.rutinas[c], o, [v], true)
        return
      }
      case 'intento': m.intentos.push(i[1] as number); return
      case 'finintento': m.intentos.pop(); return
      case 'fallo': pila.push((err as { fallo?: FalloCodigo }).fallo ?? null); return
      case 'relanza': throw saca()
      case 'alfallar':
        m.alFallar = { que: i[1] as 'ir', ip: i[2] as number }
        if (i[1] === 'seguir') err.limpiar()
        return
      case 'reanuda': {
        if (m.fallada === null) throw new Fallo('Resume solo se puede usar mientras se atiende un fallo.')
        m.ip = i[1] === 'ir' ? (i[2] as number) : this.orden(m, m.fallada, i[1] === 'otra' ? 0 : 1)
        m.fallada = null
        err.limpiar()
        return
      }
    }
    throw new Error(`Orden desconocida: ${i[0]}`)
  }

  private huecos(n: number, tipo: string): Dato[] {
    if (!Number.isInteger(n) || n < 0) throw new Fallo('El tamaño de la lista no es válido.')
    if (n > 5_000_000) throw new Fallo('La lista es demasiado grande.')
    return Array.from({ length: n }, () => inicial(tipo))
  }
  private posicion(l: Lista, k: Dato): number {
    const n = Math.round(numero(k))
    if (n < 0 || n >= l.datos.length) throw new Fallo(l.datos.length ? `La lista va de 0 a ${l.datos.length - 1}, y se ha pedido la posición ${n}.` : 'La lista está vacía.')
    return n
  }
  private miembro(o: Instancia, n: string, datos: Dato[], m: Marco, entrar: (k: number, de: Instancia, datos: Dato[]) => void) {
    const u = this.p.unidades[o.u]
    const clave = n.toLowerCase()
    const dentro = o.u === m.de.u
    const k = u.variables.findIndex((x) => x.nombre.toLowerCase() === clave)
    if (k >= 0 && (u.variables[k].publica || dentro)) {
      const v = o.variables[k]
      if (!datos.length) m.pila.push(v)
      else if (v instanceof Lista) m.pila.push(v.datos[this.posicion(v, datos[0])])
      else if (v instanceof Coleccion) m.pila.push(v.leer(datos[0]))
      else throw new Fallo(`«${n}» no es una lista.`)
      return
    }
    if (u.rutinas[clave] === undefined || !(u.publicas.includes(clave) || dentro)) throw new Fallo(`«${u.nombre}» no tiene «${n}».`)
    entrar(u.rutinas[clave], o, datos)
  }
  private deGrupo(o: Coleccion | Lista, n: string, datos: Dato[]): Dato {
    const k = n.toLowerCase()
    if (k === 'count') return o.datos.length
    if (o instanceof Coleccion) {
      if (k === 'add' && datos.length) return o.agregar(datos[0], datos[1] ?? null), null
      if (k === 'item' && datos.length === 1) return o.leer(datos[0])
      if (k === 'remove' && datos.length === 1) return o.quitar(datos[0]), null
      if (k === 'clear') return (o.datos = []), null
      throw new Fallo(`Una Collection no tiene «${n}». Tiene Add, Item, Remove, Clear y Count.`)
    }
    throw new Fallo(`Una lista no tiene «${n}». Usa UBound para saber su última posición.`)
  }
  private delError(err: Err, n: string, datos: Dato[], pila: Dato[]) {
    switch (n.toLowerCase()) {
      case 'number': pila.push(err.Number); return
      case 'description': pila.push(err.Description); return
      case 'line': pila.push(err.Line); return
      case 'clear':
        err.limpiar()
        pila.push(null)
        return
      case 'raise': {
        // Err.Raise "mensaje", o como en VB6: número, origen y mensaje.
        const solo = datos.length === 1 && typeof datos[0] === 'string'
        const e = new Fallo(texto(solo ? datos[0] : (datos[2] ?? datos[1] ?? null)) || 'Algo ha fallado.') as Fallo & { numero: number }
        e.numero = solo || !datos.length ? this.codigos : numero(datos[0])
        throw e
      }
    }
    throw new Fallo(`Err no tiene «${n}». Tiene Number, Description, Line, Raise y Clear.`)
  }
}

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : String(e))
