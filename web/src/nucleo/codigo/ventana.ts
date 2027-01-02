// El código en marcha dentro de una ventana: lo que usa de la aplicación y quién atiende cada evento.
import type { Lote } from '../api'
import { FORMATOS as FORMATOS_ARCHIVO } from '../exportar'
import { dialogo, notar, OTRO_BOTON } from '../avisos.svelte'
import { globales, ponerGlobal } from '../globales.svelte'
import type { Accion, Clase, Condicion, Condiciones, Entrada, Fila, Formulario, ModoInforme, Operador, Proyecto, Valor } from '../modelo'
import { Decimal, leerNumero } from '../decimal'
import { Fallo, valorDeFecha } from '../valores'
import { BaseCodigo, type Enchufe } from './base'
import { Detenido, Maquina, type Anfitrion, type Instancia, type Lugar, type VistaCodigo } from './maquina'
import { Objeto, type Ahora, type Miembros } from './objetos'
import { FormularioCodigo, OtroFormulario, type Puente } from './pantalla'
import { Fecha, leerFecha, Lista, numero, simple, texto, type Dato } from './valores'

/** Lo que es de toda la aplicación y no de un formulario. */
export interface Aplicacion {
  proyecto: Proyecto
  base: Enchufe
  usuario: () => { usuario: string; nombre: string; rol: string } | null
  abrir: (f: Formulario, registro: Fila | string | null, datos?: Record<string, string>) => Ahora<void>
  informe: (id: string, condiciones: Condiciones, modo: ModoInforme) => Promise<void>
  salir: () => Promise<void>
  /** `lugar.fondo` cuenta también los bloques y los eventos que lo rodean. */
  paso?: (lugar: Lugar, vista: VistaCodigo) => Ahora<void>
}

/** Los bloques guardan casi todo como texto: un número o una fecha recuperan aquí su tipo. «0414» sigue siendo un texto. */
export function deBloque(v: Valor): Dato {
  if (typeof v !== 'string') return v
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v)) return leerNumero(v)
  return (/^\d{4}-\d\d-\d\d/.test(v) && leerFecha(v)) || v
}

/** Los datos que viajan entre ventanas: las fechas y las listas no caben en un JSON corriente. */
function empaquetar(v: Dato): string | null {
  const ir = (x: Dato): unknown => {
    if (x instanceof Fecha) return { f: x.iso }
    if (x instanceof Decimal) return { d: String(x) }
    if (x instanceof Lista) return { l: x.datos.map(ir), t: x.tipo }
    return simple(x)
  }
  try {
    return JSON.stringify(ir(v))
  } catch {
    // Un objeto solo vive en su ventana.
    return null
  }
}
function desempaquetar(s: string): Dato {
  const ir = (x: unknown): Dato => {
    if (x !== null && typeof x === 'object') {
      const o = x as { f?: string; d?: string; l?: unknown[]; t?: string }
      if (o.d) return leerNumero(o.d)
      return o.l ? new Lista(o.l.map(ir), o.t) : new Fecha(o.f!)
    }
    return x as Dato
  }
  return ir(JSON.parse(s))
}
/** Delante del nombre, para no mezclarlas con las variables de los bloques. */
const MARCA = '\u0001'

class Aplic extends Objeto {
  readonly nombre = 'Application'
  constructor(readonly a: Aplicacion, readonly hacer: (a: Accion) => Promise<void>) {
    super()
  }
  protected miembros(): Miembros<this> { return APLICACION as Miembros<this> }
}
const APLICACION: Miembros<Aplic> = {
  Title: { lee: (o) => o.a.proyecto.nombre },
  Version: { lee: (o) => o.a.proyecto.version },
  User: { lee: (o) => o.a.usuario()?.usuario ?? '' },
  UserName: { lee: (o) => o.a.usuario()?.nombre || (o.a.usuario()?.usuario ?? '') },
  Role: { lee: (o) => o.a.usuario()?.rol ?? '' },
  Quit: { llama: (o) => o.a.salir() },
  /** Termina todo lo que se estaba haciendo, también en quien lo llamó. */
  Stop: {
    llama() {
      throw new Detenido()
    },
  },
  /** Vuelve a leer los datos de todas las ventanas. */
  Refresh: { llama: (o) => o.hacer({ tipo: 'refrescar' }) },
  /** Una notificación del sistema: título y texto. */
  Notify: { datos: [2, 2], llama: (o, [t, x]) => o.hacer({ tipo: 'notificar_sistema', titulo: texto(t), texto: texto(x) }) },
  Backup: { llama: (o) => o.hacer({ tipo: 'respaldar' }) },
  Restore: { llama: (o) => o.hacer({ tipo: 'restaurar' }) },
  ManageUsers: { llama: (o) => o.hacer({ tipo: 'usuarios' }) },
  ChangePassword: { llama: (o) => o.hacer({ tipo: 'cambiar_clave' }) },
  LogOff: { llama: (o) => o.hacer({ tipo: 'cerrar_sesion' }) },
}
export const MIEMBROS_APLICACION = Object.keys(APLICACION)

/** Las variables generales de los bloques. */
class Globales extends Objeto {
  readonly nombre = 'Globals'
  constructor(private p: Proyecto) {
    super()
  }
  protected miembros(): Miembros<this> {
    return Object.fromEntries((this.p.variables ?? []).map((v) => [v.nombre, {
      lee: () => deBloque(globales[v.nombre] ?? null),
      pone: (_: this, x: Dato) => ponerGlobal(v.nombre, simple(x)),
    }]))
  }
}

/** Las variables de los bloques del formulario abierto. */
class Variables extends Objeto {
  readonly nombre = 'Vars'
  constructor(private p: () => Puente) {
    super()
  }
  protected miembros(): Miembros<this> { return {} }
  leer(n: string) { return this.p().variable(n) }
  poner(n: string, v: Dato) { this.p().variable(n, simple(v)) }
}

const SIGNOS: Record<string, Operador> = { '=': 'igual', '<>': 'distinto', '>': 'mayor', '>=': 'mayor_igual', '<': 'menor', '<=': 'menor_igual', like: 'contiene', 'not like': 'no_contiene', starts: 'empieza', ends: 'termina' }
const FORMATOS: ModoInforme[] = Object.keys(FORMATOS_ARCHIVO) as ModoInforme[]
/** `Reports.Ventas.Where("total", ">", 100).Show`. */
class InformeCodigo extends Objeto {
  constructor(readonly a: Aplicacion, readonly id: string, readonly nombre: string, readonly condiciones: Condicion[] = [], readonly alguna = false) {
    super()
  }
  protected miembros(): Miembros<this> { return INFORME as Miembros<this> }
}
const INFORME: Miembros<InformeCodigo> = {
  Where: {
    datos: [3, 3],
    llama(o, [campo, signo, v]) {
      const operador = SIGNOS[texto(signo).trim().toLowerCase()]
      if (!operador) throw new Fallo(`«${texto(signo)}» no es una comparación. Usa ${Object.keys(SIGNOS).join(', ')}.`)
      return new InformeCodigo(o.a, o.id, o.nombre, [...o.condiciones, { control: texto(campo), operador: v === null && operador === 'igual' ? 'vacio' : v === null && operador === 'distinto' ? 'no_vacio' : v === true && operador === 'igual' ? 'marcado' : v === false && operador === 'igual' ? 'no_marcado' : operador, valor: v instanceof Fecha ? v.iso : String(simple(v) ?? '') }], o.alguna)
    },
  },
  /** Basta con que se cumpla una de las condiciones. */
  Any: { lee: (o) => new InformeCodigo(o.a, o.id, o.nombre, o.condiciones, true) },
  Show: { llama: (o) => o.a.informe(o.id, { unir: o.alguna ? 'alguna' : 'todas', lista: o.condiciones }, 'ver') },
  Print: { llama: (o) => o.a.informe(o.id, { unir: o.alguna ? 'alguna' : 'todas', lista: o.condiciones }, 'imprimir') },
  Export: {
    datos: [1, 1],
    llama(o, [f]) {
      const modo = texto(f).toLowerCase() as ModoInforme
      if (!FORMATOS.includes(modo)) throw new Fallo(`Un informe se guarda como ${FORMATOS.join(', ')}.`)
      return o.a.informe(o.id, { unir: o.alguna ? 'alguna' : 'todas', lista: o.condiciones }, modo)
    },
  },
}
export const MIEMBROS_INFORME = Object.keys(INFORME)
class Informes extends Objeto {
  readonly nombre = 'Reports'
  constructor(private a: Aplicacion) {
    super()
  }
  protected miembros(): Miembros<this> {
    return Object.fromEntries((this.a.proyecto.informes ?? []).map((i) => [i.nombre, { lee: () => new InformeCodigo(this.a, i.id, `Reports.${i.nombre}`) }]))
  }
}

const CLASES: Record<number, Clase> = { 16: 'error', 48: 'aviso', 64: 'informacion', 80: 'exito' }
const ENTRADAS: Record<string, Entrada> = { text: 'texto', memo: 'parrafo', number: 'numero', date: 'fecha', password: 'contrasena' }
const BOTONES: Record<number, [aceptar: string, n: number, cancelar?: string, n2?: number, otro?: string, n3?: number]> = {
  0: ['Aceptar', 1], 1: ['Aceptar', 1, 'Cancelar', 2], 3: ['Sí', 6, 'Cancelar', 2, 'No', 7], 4: ['Sí', 6, 'No', 7],
}
/** Las funciones que enseñan algo. Cuántos datos admiten lo mira también el editor. */
export const DE_PANTALLA: Record<string, { uso: string; ayuda: string; min: number; max: number }> = {
  MsgBox: { uso: 'MsgBox(texto, botones, título)', ayuda: 'Enseña un mensaje. Con vbYesNo pregunta, y devuelve vbYes o vbNo.', min: 1, max: 3 },
  Ask: { uso: 'Ask(texto, sí, no, título)', ayuda: 'Pregunta con dos botones. Devuelve True si se acepta: If Ask("¿Seguimos?") Then.', min: 1, max: 4 },
  InputBox: { uso: 'InputBox(texto, título, valor, tipo)', ayuda: 'Pide un dato. Si se cancela, no devuelve nada. El tipo puede ser "text", "memo", "number", "date", "password" o una lista de opciones.', min: 1, max: 4 },
  Notify: { uso: 'Notify texto, clase', ayuda: 'Un aviso que desaparece solo. La clase puede ser vbSuccess, vbExclamation o vbCritical.', min: 1, max: 2 },
  Sleep: { uso: 'Sleep milisegundos', ayuda: 'Espera sin bloquear la ventana.', min: 1, max: 1 },
  DoEvents: { uso: 'DoEvents', ayuda: 'Deja que la ventana se actualice.', min: 0, max: 0 },
}

/** Un formulario abierto, con su código en marcha. */
export interface Abierta {
  instancias: Instancia[]
  puente: Puente
  yo: FormularioCodigo
}

export class CodigoVentana {
  readonly base: BaseCodigo
  private maquina: Maquina
  private abiertas = new WeakMap<Instancia, Abierta>()
  /** El formulario que atendió el último evento: es al que se refiere un módulo. */
  private activa: Abierta | undefined
  private comunes: Record<string, Objeto>
  private enviado: Record<string, string> = {}
  /** Cuántos eventos están en marcha. */
  private dentro = 0
  /** Cuántos eventos y procedimientos de bloques hay abiertos, unos dentro de otros. */
  private hondo = 0
  /** Para dar pasos al depurar: lo que se llama queda más hondo que quien lo llama. */
  get fondo() { return this.hondo * 1000 }

  constructor(readonly a: Aplicacion) {
    this.base = new BaseCodigo(a.base)
    this.comunes = { db: this.base, application: new Aplic(a, (x) => this.suya().puente.accion(x)), vars: new Variables(() => this.suya().puente), globals: new Globales(a.proyecto), reports: new Informes(a) }
    const anfitrion: Anfitrion = {
      objeto: (n, de) => this.objeto(n, de),
      leer: (o, n) => (o as Objeto).leer(n),
      poner: (o, n, v) => (o as Objeto).poner(n, v),
      llamar: (o, n, d) => (o as Objeto).llamar(n, d),
      recorrer: (o) => (o as Objeto).recorrer(),
      funcion: (n, d, de) => this.funcion(n, d, de),
      crear: (t) => this.base.crear(t),
      // Otra ventana puede haber cambiado ya las variables de un módulo que aquí se usa por primera vez.
      compartida: (c, v) => {
        const s = globales[MARCA + c]
        this.enviado[c] = typeof s === 'string' ? s : (empaquetar(v) ?? '')
        return typeof s === 'string' ? desempaquetar(s) : v
      },
      paso: a.paso && ((l, v) => a.paso!({ ...l, fondo: this.fondo + l.fondo }, v)),
    }
    this.maquina = new Maquina(a.proyecto.programa!, anfitrion)
  }

  /** El formulario en el que se está trabajando. */
  private suya(): Abierta {
    if (!this.activa) throw new Fallo('Esto necesita un formulario abierto.')
    return this.activa
  }
  private objeto(n: string, de: Instancia): Objeto {
    const k = n.toLowerCase()
    const f = this.abiertas.get(de)
    if (f && k === 'me') return f.yo
    const c = f?.yo.control(k) ?? this.comunes[k]
    if (c) return c
    const otro = this.a.proyecto.formularios.find((o) => o.nombre.toLowerCase() === k)
    if (otro) return this.otro(otro)
    throw new Fallo(`No existe «${n}».`)
  }
  /** Hasta que se abre, `frmCliente` conserva lo que se le ha dado. */
  private otros = new Map<string, OtroFormulario>()
  private otro(f: Formulario): OtroFormulario {
    let o = this.otros.get(f.id)
    if (!o) {
      o = new OtroFormulario(f, (f, registro, datos) => {
        // Antes de abrirla: la ventana nueva lee los módulos al empezar.
        return this.compartir().then(() => this.a.abrir(f, registro, datos))
      })
      this.otros.set(f.id, o)
    }
    return o
  }

  private async funcion(n: string, d: Dato[], de: Instancia): Promise<Dato> {
    const f = this.abiertas.get(de) ?? this.activa
    const titulo = () => f?.puente.titulo() ?? this.a.proyecto.nombre
    switch (n) {
      case 'MsgBox': {
        const b = d[1] === undefined || d[1] === null ? 0 : numero(d[1])
        const [aceptar, si, cancelar, no, otro, tercero] = BOTONES[b & 7] ?? BOTONES[0]
        const r = await dialogo({ titulo: d[2] ? texto(d[2]) : await titulo(), texto: texto(d[0]), clase: CLASES[b & 112] ?? (cancelar ? 'pregunta' : undefined), aceptar, cancelar, otro })
        return r === null ? (no ?? si) : r === OTRO_BOTON ? tercero! : si
      }
      case 'InputBox': {
        const opciones = d[3] instanceof Lista ? d[3].datos.map(texto) : []
        const tipo = opciones.length ? 'lista' : ENTRADAS[d[3] === undefined || d[3] === null ? 'text' : texto(d[3]).toLowerCase()]
        if (!tipo) throw new Fallo(`«${texto(d[3])}» no es un tipo de dato. Usa ${Object.keys(ENTRADAS).join(', ')} o una lista de opciones.`)
        const entrada = { tipo, opciones, inicial: d[2] === undefined || d[2] === null ? '' : d[2] instanceof Fecha ? d[2].iso : tipo === 'fecha' ? String(valorDeFecha(texto(d[2]))) : texto(d[2]), obligatorio: false }
        return (await dialogo({ titulo: d[1] ? texto(d[1]) : await titulo(), texto: texto(d[0]), aceptar: 'Aceptar', cancelar: 'Cancelar', entrada }))
      }
      case 'Ask': return (await dialogo({ titulo: d[3] ? texto(d[3]) : await titulo(), texto: texto(d[0]), clase: 'pregunta', aceptar: d[1] ? texto(d[1]) : 'Sí', cancelar: d[2] ? texto(d[2]) : 'No' })) !== null
      case 'Notify': return notar(texto(d[0]), CLASES[d[1] === undefined ? 64 : numero(d[1])] ?? 'informacion'), null
      case 'Sleep': case 'DoEvents': return new Promise((ok) => setTimeout(() => ok(null), n === 'Sleep' ? Math.max(0, numero(d[0])) : 0))
    }
    const p = this.a.proyecto.procedimientos?.find((p) => p.nombre === n)
    if (!p) throw new Fallo(`No existe «${n}».`)
    if (!f) throw new Fallo(`«${n}» necesita un formulario abierto.`)
    this.hondo++
    try {
      return deBloque(await f.puente.procedimiento(p, d.map(simple)))
    } finally {
      this.hondo--
    }
  }

  /** Al abrirse un formulario. Lleva el código del que hereda y el suyo, en ese orden. */
  async abrir(nombres: string[], puente: Puente): Promise<Abierta> {
    const a: Abierta = { instancias: [], puente, yo: new FormularioCodigo(puente, this.base) }
    for (const n of nombres) {
      const i = await this.maquina.abrir(n, (i) => this.abiertas.set(i, a))
      if (i) a.instancias.push(i)
    }
    return a
  }
  /** Da un valor a una variable pública del formulario. */
  dar(a: Abierta, n: string, v: string): boolean {
    return a.instancias.some((i) => this.maquina.ponerVariable(i, n, deBloque(v)))
  }
  atiende(a: Abierta | undefined, rutina: string): boolean {
    return !!a?.instancias.some((i) => this.maquina.tiene(i, rutina))
  }

  /** Atiende un evento. Da `false` si es una Function que devuelve False. */
  async evento(a: Abierta, rutina: string, datos: Dato[] = [], lote?: Lote): Promise<boolean> {
    let sigue = true
    for (const i of a.instancias) {
      if (!this.maquina.tiene(i, rutina)) continue
      const r = await this.correr(() => this.maquina.llamar(i, rutina, datos.slice(0, this.maquina.cuantos(i, rutina))), a, lote)
      if (r === false) sigue = false
    }
    return sigue
  }
  /** Una función de un módulo, llamada desde un bloque. */
  llamar(a: Abierta, modulo: string, rutina: string, datos: Dato[], lote?: Lote): Promise<Dato> {
    return this.correr(() => this.maquina.llamarEn(modulo, rutina, datos), a, lote)
  }

  /** Con `lote`, el código forma parte de la transacción de quien lo llama. */
  private async correr(f: () => Promise<Dato>, a: Abierta, lote?: Lote): Promise<Dato> {
    if (this.dentro >= 50) throw new Fallo('El código y los bloques se llaman entre sí sin terminar.')
    const antes = this.base.lote
    if (!antes && lote) this.base.lote = lote
    const primero = !antes && !lote
    const anterior = this.activa
    this.activa = a
    this.recibir()
    this.dentro++
    this.hondo++
    const terminar = () => {
      this.dentro--
      this.hondo--
      if (!antes && lote && this.base.lote === lote) this.base.lote = undefined
      if (anterior) this.activa = anterior
      return this.compartir()
    }
    let r: Dato
    try {
      r = await f()
    } catch (e) {
      await terminar()
      // Quien la abrió, o el último en terminar: nada se queda a medias en la base.
      if (primero || !this.dentro) await this.base.cerrar().catch(() => {})
      throw e
    }
    await terminar()
    if (lote && !antes) this.base.comprobar()
    if (!this.dentro && (await this.base.cerrar())) throw new Fallo('Quedó una transacción sin terminar y se ha deshecho: falta DB.CommitTrans.')
    return r
  }
  /** Lo que otras ventanas cambiaron en los módulos. */
  private recibir() {
    for (const [c, , poner] of this.maquina.deModulos()) {
      const s = globales[MARCA + c]
      if (typeof s !== 'string' || s === this.enviado[c]) continue
      this.enviado[c] = s
      poner(desempaquetar(s))
    }
  }
  /** Lo que cambió en los módulos llega a las demás ventanas. Antes de cerrar la suya hay que esperarlo: se perdería por el camino. */
  async compartir() {
    const enviados: Promise<unknown>[] = []
    for (const [c, v] of this.maquina.deModulos()) {
      const s = empaquetar(v)
      if (s === null || this.enviado[c] === s) continue
      this.enviado[c] = s
      enviados.push(ponerGlobal(MARCA + c, s).catch(() => {}))
    }
    await Promise.all(enviados)
  }
  detener() { this.maquina.detener() }
}
