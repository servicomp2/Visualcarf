// Lo que hacen los eventos: cómo se recorren, se cambian y se ejecutan las acciones. No depende
// de la interfaz: el formulario le da un `Entorno` con el que leer, escribir y preguntar.
import type { Accion, Clase, Condicion, Condiciones, Control, Dato, ElementoMenu, Entrada, Fila, Formulario, Operador, Valor } from './modelo'

// ---- Estructura ----

export const EVENTOS_CONTROL = ['clic', 'dobleClic', 'cambio', 'entrar', 'salir', 'siVacio', 'siInvalido', 'siValido'] as const
export const EVENTOS_FORMULARIO = ['alAbrirse', 'antesGuardar', 'alGuardar', 'alError'] as const
export type Evento = (typeof EVENTOS_CONTROL)[number] | (typeof EVENTOS_FORMULARIO)[number]

/** Listas de acciones que lleva dentro cada una, en el orden en que se leen. */
const RAMAS: Partial<Record<Accion['tipo'], [string, string][]>> = {
  si: [['entonces', 'Si se cumple'], ['sino', 'Si no']],
  preguntar: [['entonces', 'Si acepta'], ['sino', 'Si no acepta']],
  pedir: [['cancelar', 'Si cancela']],
  repetir: [['acciones', 'En cada vuelta']],
  mientras: [['acciones', 'En cada vuelta']],
  por_cada: [['acciones', 'Con cada registro']],
  intentar: [['acciones', 'Intentar'], ['error', 'Si falla']],
}
export const esBucle = (t: Accion['tipo']) => t === 'repetir' || t === 'mientras' || t === 'por_cada'

export function ramas(a: Accion): { clave: string; titulo: string; lista: Accion[] }[] {
  return (RAMAS[a.tipo] ?? []).map(([clave, titulo]) => ({ clave, titulo, lista: (a as unknown as Record<string, Accion[]>)[clave] }))
}

/** Todas las acciones, también las de dentro de otras, y cuántos bucles las rodean. */
export function* recorrer(lista: Accion[] | undefined, bucles = 0): Generator<{ accion: Accion; bucles: number }> {
  for (const accion of lista ?? []) {
    yield { accion, bucles }
    for (const r of ramas(accion)) yield* recorrer(r.lista, bucles + (esBucle(accion.tipo) ? 1 : 0))
  }
}

export const todosLosElementos = (lista: ElementoMenu[] = []): ElementoMenu[] => lista.flatMap((e) => [e, ...todosLosElementos(e.hijos)])

export interface ListaDe {
  evento: Evento
  acciones: Accion[]
  control?: Control
  elemento?: ElementoMenu
}
export function listasDeControl(c: Control): ListaDe[] {
  return [
    ...EVENTOS_CONTROL.filter((e) => c[e]?.length).map((evento) => ({ evento, acciones: c[evento]!, control: c })),
    ...todosLosElementos(c.elementos).filter((e) => e.acciones.length).map((elemento) => ({ evento: 'clic' as const, acciones: elemento.acciones, control: c, elemento })),
  ]
}
export function listasDe(f: Formulario): ListaDe[] {
  return [...EVENTOS_FORMULARIO.filter((e) => f[e]?.length).map((evento) => ({ evento, acciones: f[evento]! })), ...f.controles.flatMap(listasDeControl)]
}

/** Sustituye los controles a los que se refieren las acciones. Modifica la lista. */
export function cambiarControles(lista: Accion[], nuevo: (id: string) => string) {
  for (const { accion: a } of recorrer(lista)) {
    if ('control' in a) a.control = nuevo(a.control)
    if ('condiciones' in a) for (const c of a.condiciones.lista) c.control = nuevo(c.control)
  }
}

/** Variables que usa un formulario, sin la arroba. */
export function variablesDe(f: Formulario): string[] {
  const r = new Set<string>()
  for (const l of listasDe(f)) for (const { accion: a } of recorrer(l.acciones)) if ('control' in a && a.control.startsWith('@') && a.control.length > 1) r.add(a.control.slice(1))
  return [...r].sort((a, b) => a.localeCompare(b))
}

/** Al cambiar el nombre de un control, lo cambia también en los textos que lo citan: {txtNombre}. */
export function renombrarEnTextos(f: Formulario, antes: string, ahora: string) {
  const cita = new RegExp(`\\{${antes}\\}`, 'giu')
  const ir = (o: unknown): unknown => {
    if (typeof o === 'string') return o.replace(cita, `{${ahora}}`)
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string' || typeof v === 'object') (o as Record<string, unknown>)[k] = ir(v)
    return o
  }
  for (const l of listasDe(f)) ir(l.acciones)
  for (const c of f.controles) ir(c.reglas)
}

// ---- Edición ----

/** Camino hasta una acción: posición, rama, posición… */
export type Ruta = (number | string)[]

/** La lista a la que apunta un camino que termina en una rama. El camino vacío es la lista entera. */
export function listaEn(raiz: Accion[], ruta: Ruta): Accion[] {
  let l = raiz
  for (let i = 0; i < ruta.length; i += 2) l = (l[ruta[i] as number] as unknown as Record<string, Accion[]>)[ruta[i + 1]]
  return l
}

function huecos(lista: Accion[], ruta: Ruta = []): { lista: Accion[]; i: number; ruta: Ruta }[] {
  const r = [{ lista, i: 0, ruta: [...ruta, 0] }]
  lista.forEach((a, i) => {
    for (const k of ramas(a)) r.push(...huecos(k.lista, [...ruta, i, k.clave]))
    r.push({ lista, i: i + 1, ruta: [...ruta, i + 1] })
  })
  return r
}
/** Sube o baja una acción un puesto, entrando y saliendo de los bloques. Devuelve su sitio nuevo, o `null` si no cabe. */
export function mover(raiz: Accion[], ruta: Ruta, d: 1 | -1): Ruta | null {
  const lista = listaEn(raiz, ruta.slice(0, -1))
  const i = ruta.at(-1) as number
  const [a] = lista.splice(i, 1)
  const todos = huecos(raiz)
  const actual = todos.findIndex((h) => h.lista === lista && h.i === i)
  const destino = todos[actual + d]
  ;(destino ?? todos[actual]).lista.splice((destino ?? todos[actual]).i, 0, a)
  return destino?.ruta ?? null
}

// ---- Valores ----

const NUMERO = /^-?(\d+([.,]\d+)?|[.,]\d+)$/
/** «1.234,5» y «1234.5» son el mismo número. Vacío es 0. */
export function aNumero(v: Valor): number {
  let s = v === null ? '' : String(v).trim()
  if (!s) return 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replaceAll('.', '')
  s = s.replace(',', '.')
  const n = Number(s)
  if (!Number.isFinite(n)) throw new Fallo(`«${v}» no es un número.`)
  return n
}
const esSi = (v: Valor) => v === true || ['true', 'sí', 'si', '1'].includes(String(v ?? '').trim().toLowerCase())
/** Evita que 0,1 + 0,2 deje decimales sobrantes. */
const redondo = (n: number) => String(Number(n.toFixed(6)))

function aFecha(s: string, hoy: string): string {
  if (['hoy', 'ahora'].includes(s.toLowerCase())) return hoy
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.replace('T', ' ')
}

/** Compara un dato con un valor. «valido» y «no_valido» no llegan aquí: dependen del control. */
export function probar(op: Operador, dato: Valor, con: Valor, hoy = fechaDeHoy()): boolean {
  let a = dato === null ? '' : String(dato).trim()
  let b = con === null ? '' : String(con).trim()
  switch (op) {
    case 'vacio': return !a
    case 'no_vacio': return !!a
    case 'marcado': return esSi(dato)
    case 'no_marcado': return !esSi(dato)
    case 'distinto': return !probar('igual', dato, con, hoy)
    case 'no_contiene': return !probar('contiene', dato, con, hoy)
    case 'contiene': return a.toLocaleLowerCase().includes(b.toLocaleLowerCase())
    case 'empieza': return a.toLocaleLowerCase().startsWith(b.toLocaleLowerCase())
    case 'termina': return a.toLocaleLowerCase().endsWith(b.toLocaleLowerCase())
  }
  if (typeof dato === 'boolean') return op === 'igual' && dato === esSi(con)
  if (/^\d{4}-\d\d-\d\d/.test(a)) {
    b = aFecha(b, hoy)
    // Frente a una fecha sin hora, la hora no cuenta.
    a = a.replace('T', ' ').slice(0, b.length || undefined)
  }
  let orden: number
  // «0414» y «414» son códigos distintos, aunque como números sean iguales.
  const codigo = (s: string) => /^-?0\d/.test(s)
  if (NUMERO.test(a) && NUMERO.test(b) && !(op === 'igual' && (codigo(a) || codigo(b)))) orden = aNumero(a) - aNumero(b)
  else orden = a.localeCompare(b, undefined, { sensitivity: 'accent' })
  if (op === 'igual') return orden === 0
  // Un dato vacío no es mayor ni menor que otro.
  if (!a || !b) return false
  return op === 'mayor' ? orden > 0 : op === 'mayor_igual' ? orden >= 0 : op === 'menor' ? orden < 0 : orden <= 0
}

const dos = (n: number) => String(n).padStart(2, '0')
export function fechaDeHoy(d = new Date()): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

export interface Lectura {
  valor: Valor
  /** Como se le enseña a la persona. */
  visible: string
}
const CITA = /\{([\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)?)\}/gu
/** Cambia {nombre} por su valor, escrito para leerlo. Lo que no se conoce queda igual. */
export function componer(texto: string, leer: (nombre: string) => Lectura | undefined): string {
  return texto.replace(CITA, (todo, n: string) => leer(n)?.visible ?? todo)
}
/** Para comparar y calcular: si el texto es una sola cita, su valor tal cual; si no, el texto compuesto. */
export function valorDeTexto(texto: string, leer: (nombre: string) => Lectura | undefined): Valor {
  const m = /^\s*\{([^{}]+)\}\s*$/.exec(texto)
  const l = m && leer(m[1])
  return l ? l.valor : componer(texto, leer)
}

// ---- Ejecución ----

/** Algo no se pudo hacer. El mensaje es para la persona que usa la aplicación. */
export class Fallo extends Error {}
/** Interrumpe las acciones sin que sea un error. */
export class Corte {
  constructor(readonly que: 'romper' | 'continuar' | 'detener') {}
}

/** Lo que solo existe mientras se ejecuta una parte: el error atendido, la vuelta del bucle y su registro. */
export interface Ambito {
  error?: string
  vuelta?: number
  filas?: Record<string, Fila>
}
export interface Entorno {
  /** Lee un dato por su nombre: control, variable, {fecha}, {error}, {clientes.nombre}… */
  leer(nombre: string, ambito: Ambito): Lectura | undefined
  valor(dato: Dato, ambito: Ambito): Valor
  motivo(control: string): string | null
  poner(dato: Dato, valor: Lectura): void
  filas(tabla: string, condiciones: Condicion[], alguna: boolean): Promise<Fila[]>
  preguntar(p: { titulo?: string; texto: string; clase?: Clase; si: string; no: string }): Promise<boolean>
  pedir(p: { titulo?: string; texto: string; entrada: Entrada; opciones: string[]; inicial: string; obligatorio: boolean }): Promise<string | null>
  /** Las acciones que no contienen otras. Los textos ya van compuestos. */
  hacer(a: Accion): Promise<void>
  /** El formulario sigue abierto. */
  vive(): boolean
}

export const VUELTAS = 100_000
const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

export function cumple(c: Condiciones, e: Entorno, ambito: Ambito): boolean {
  const una = (k: Condicion) => {
    if (k.operador === 'valido' || k.operador === 'no_valido') return (e.motivo(k.control) === null) === (k.operador === 'valido')
    return probar(k.operador, e.valor(k.control, ambito), valorDeTexto(k.valor, (n) => e.leer(n, ambito)))
  }
  // Sin condiciones no se cumple: un «Mientras» a medio escribir no acabaría nunca.
  return c.lista.length > 0 && (c.unir === 'todas' ? c.lista.every(una) : c.lista.some(una))
}

export const mensajeDe = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** En orden. Si algo falla o se cancela, lo siguiente no se hace. */
export async function ejecutar(lista: Accion[], e: Entorno, ambito: Ambito = {}): Promise<void> {
  for (const a of lista) await una(a, e, ambito)
}

/** Cuenta las vueltas de un bucle, y deja respirar a la ventana para que no se quede bloqueada. */
function contador(e: Entorno) {
  let vuelta = 0
  let ultimo = Date.now()
  return async () => {
    if (++vuelta > VUELTAS) throw new Fallo(`El bucle dio ${VUELTAS.toLocaleString()} vueltas sin terminar.`)
    if (Date.now() - ultimo > 25) {
      await esperar(0)
      ultimo = Date.now()
    }
    if (!e.vive()) throw new Corte('detener')
    return vuelta
  }
}
/** Devuelve `false` si hay que salir del bucle. */
async function vuelta(lista: Accion[], e: Entorno, ambito: Ambito): Promise<boolean> {
  try {
    await ejecutar(lista, e, ambito)
  } catch (x) {
    if (!(x instanceof Corte) || x.que === 'detener') throw x
    return x.que === 'continuar'
  }
  return true
}

async function una(a: Accion, e: Entorno, ambito: Ambito): Promise<void> {
  const leer = (n: string) => e.leer(n, ambito)
  const texto = (s: string) => componer(s, leer)
  const numero = (s: string) => aNumero(valorDeTexto(s, leer))
  const resueltas = (l: Condicion[]) => l.map((k) => ({ ...k, valor: String(valorDeTexto(k.valor, leer) ?? '') }))
  switch (a.tipo) {
    case 'si': return ejecutar(cumple(a.condiciones, e, ambito) ? a.entonces : a.sino, e, ambito)
    case 'repetir': {
      const veces = Math.floor(numero(a.veces))
      const contar = contador(e)
      for (let i = 0; i < veces; i++) if (!(await vuelta(a.acciones, e, { ...ambito, vuelta: await contar() }))) return
      return
    }
    case 'mientras': {
      const contar = contador(e)
      while (cumple(a.condiciones, e, ambito)) if (!(await vuelta(a.acciones, e, { ...ambito, vuelta: await contar() }))) return
      return
    }
    case 'informe': return e.hacer({ ...a, filtro: { ...a.filtro, lista: resueltas(a.filtro.lista) } })
    case 'por_cada': {
      const condiciones = resueltas(a.filtro.lista)
      const contar = contador(e)
      for (const fila of await e.filas(a.tabla, condiciones, a.filtro.unir === 'alguna'))
        if (!(await vuelta(a.acciones, e, { ...ambito, vuelta: await contar(), filas: { ...ambito.filas, [a.tabla]: fila } }))) return
      return
    }
    case 'intentar':
      try {
        return await ejecutar(a.acciones, e, ambito)
      } catch (x) {
        if (x instanceof Corte) throw x
        return ejecutar(a.error, e, { ...ambito, error: mensajeDe(x) })
      }
    case 'preguntar':
      return ejecutar((await e.preguntar({ ...a, texto: texto(a.texto), titulo: texto(a.titulo ?? '') })) ? a.entonces : a.sino, e, ambito)
    case 'pedir': {
      const inicial = valorDeTexto(a.inicial, leer)
      const v = await e.pedir({ ...a, texto: texto(a.texto), titulo: texto(a.titulo ?? ''), inicial: inicial === null ? '' : String(inicial) })
      if (v !== null) return e.poner(a.control, { valor: v || null, visible: v })
      await ejecutar(a.cancelar, e, ambito)
      throw new Corte('detener')
    }
    case 'poner': {
      const valor = valorDeTexto(a.valor, leer)
      return e.poner(a.control, { valor: valor === '' ? null : valor, visible: texto(a.valor) })
    }
    case 'sumar': {
      const v = redondo(aNumero(e.valor(a.control, ambito)) + numero(a.valor))
      return e.poner(a.control, { valor: v, visible: v })
    }
    case 'calcular': {
      const [x, y] = [numero(a.a), numero(a.b)]
      if (a.operacion === '/' && y === 0) throw new Fallo('No se puede dividir entre cero.')
      const v = redondo(a.operacion === '+' ? x + y : a.operacion === '-' ? x - y : a.operacion === '*' ? x * y : a.operacion === '/' ? x / y : (x * y) / 100)
      return e.poner(a.control, { valor: v, visible: v })
    }
    case 'esperar':
      await esperar(a.ms)
      if (!e.vive()) throw new Corte('detener')
      return
    case 'romper': case 'continuar': case 'detener': throw new Corte(a.tipo)
    case 'mensaje': return e.hacer({ ...a, texto: texto(a.texto), titulo: texto(a.titulo ?? '') })
    case 'notificar_sistema': return e.hacer({ ...a, texto: texto(a.texto), titulo: texto(a.titulo) })
    case 'notificar': case 'marcar_error': return e.hacer({ ...a, texto: texto(a.texto) })
    default: return e.hacer(a)
  }
}
