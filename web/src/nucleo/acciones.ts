// Lo que hacen los eventos: cómo se recorren, se cambian y se ejecutan las acciones. No depende
// de la interfaz: el formulario le da un `Entorno` con el que leer, escribir y preguntar.
import { mostrar } from './api'
import { esFormula, evaluar } from './formula'
import { cadena, dividir, multiplicar, restar, sumar } from './decimal'
import { aDecimal, aNumero, Fallo, fechaDeHoy, guardado, probar } from './valores'
export { aDecimal, aNumero, Fallo, fechaDeHoy, probar }
import type { Datos, Lote } from './api'
import type { Accion, Asignacion, Procedimiento, Clase, Condicion, Condiciones, Control, Dato, ElementoMenu, Entrada, Fila, Formulario, Proyecto, Valor } from './modelo'

// ---- Estructura ----

export const EVENTOS_CONTROL = ['clic', 'dobleClic', 'cambio', 'entrar', 'salir', 'siVacio', 'siInvalido', 'siValido', 'tecla', 'ratonEntrar', 'ratonSalir', 'ratonMover', 'elegirFila', 'alSoltar'] as const
export const EVENTOS_FORMULARIO = ['alAbrirse', 'antesGuardar', 'alGuardar', 'alCerrarse', 'alError'] as const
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
  transaccion: [['acciones', 'Todo o nada'], ['error', 'Si falla']],
  buscar: [['entonces', 'Si lo encuentra'], ['sino', 'Si no']],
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
  for (const l of listasDe(f)) for (const { accion: a } of recorrer(l.acciones)) if ('control' in a && /^@[^$]/.test(a.control)) r.add(a.control.slice(1))
  return [...r].sort((a, b) => a.localeCompare(b))
}

/** Al cambiar el nombre de un control, lo cambia también en los textos que lo citan: {txtNombre}. */
export function renombrarEnTextos(f: Formulario, antes: string, ahora: string) {
  const cita = new RegExp(`\\{${antes}(\\.[\\p{L}\\p{N}_]+)?\\}`, 'giu')
  const ir = (o: unknown): unknown => {
    if (typeof o === 'string') return o.replace(cita, (_, campo = '') => `{${ahora}${campo}}`)
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (typeof v === 'string' || typeof v === 'object') (o as Record<string, unknown>)[k] = ir(v)
    return o
  }
  for (const l of listasDe(f)) ir(l.acciones)
  for (const c of f.controles) {
    ir(c.reglas)
    ir(c.filtro)
    ir(c.columnas)
    if (c.calculo) c.calculo = ir(c.calculo) as string
    if (c.direccion) c.direccion = ir(c.direccion) as string
  }
}

/** Cambia el nombre de una variable o de un dato de un procedimiento en sus acciones. */
export function renombrarVariable(lista: Accion[], antes: string, ahora: string): Accion[] {
  const texto = JSON.stringify(lista)
  return JSON.parse(texto.replaceAll(`"@${antes}"`, `"@${ahora}"`).replaceAll(`{${antes}}`, `{${ahora}}`))
}

/** Lugar de una acción en el proyecto. `n` es el número que se lee en su editor: «2a.1». */
export interface Sitio {
  formulario?: string
  procedimiento?: string
  control?: string
  elemento?: string
  evento?: Evento
  n: string
}
/** Numera todas las acciones. El IDE y la aplicación lo hacen igual, y así se entienden al depurar. */
export function numerar(p: Proyecto): Sitio[] {
  const sitios: Sitio[] = []
  const ir = (lista: Accion[], donde: Omit<Sitio, 'n'>, prefijo = '') =>
    lista.forEach((a, i) => {
      const n = `${prefijo}${i + 1}`
      a.sitio = sitios.length
      sitios.push({ ...donde, n })
      const r = ramas(a)
      r.forEach((rama, k) => ir(rama.lista, donde, `${n}${r.length > 1 ? 'ab'[k] : ''}.`))
    })
  for (const f of p.formularios) for (const l of listasDe(f)) ir(l.acciones, { formulario: f.id, control: l.control?.id, elemento: l.elemento?.id, evento: l.evento })
  for (const q of p.procedimientos ?? []) ir(q.acciones, { procedimiento: q.id })
  return sitios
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

export interface Lectura {
  valor: Valor
  /** Como se le enseña a la persona. */
  visible: string
  /** Todos los valores, si es la columna de una tabla del formulario. */
  lista?: Valor[]
}
/** `$` va delante de las variables de toda la aplicación. */
const CITA = /\{(\$?[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)?)\}/gu
const visibleDe = (v: Valor) => (v === null ? '' : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : typeof v === 'string' && /^-?\d+\.\d+$/.test(v) ? mostrar(v, 'decimal') : String(v))
/** Cambia {nombre} por su valor, escrito para leerlo. Lo que no se conoce queda igual. */
export function componer(texto: string, leer: (nombre: string) => Lectura | undefined): string {
  if (esFormula(texto)) return visibleDe(evaluar(texto, leer))
  return texto.replace(CITA, (todo, n: string) => leer(n)?.visible ?? todo)
}
/** Para comparar y calcular: si el texto es una sola cita, su valor tal cual; si no, el texto compuesto. */
export function valorDeTexto(texto: string, leer: (nombre: string) => Lectura | undefined): Valor {
  if (esFormula(texto)) return evaluar(texto, leer)
  const m = /^\s*\{([^{}]+)\}\s*$/.exec(texto)
  const l = m && leer(m[1])
  return l ? l.valor : componer(texto, leer)
}

// ---- Ejecución ----

/** Interrumpe las acciones sin que sea un error. */
export class Corte {
  constructor(readonly que: 'romper' | 'continuar' | 'detener' | 'devolver', readonly valor: Lectura = { valor: null, visible: '' }) {}
}

/** Lo que solo existe mientras se ejecuta una parte: el error atendido, la vuelta del bucle y su registro. */
export interface Ambito {
  error?: string
  vuelta?: number
  filas?: Record<string, Fila>
  /** Registros que cambió o borró la última acción. */
  afectados?: number
  /** Tecla pulsada o dato que se ha soltado. */
  tecla?: string
  soltado?: Lectura
  /** Datos que recibió el procedimiento. */
  parametros?: Record<string, Lectura>
  /** Procedimientos que se han llamado unos a otros. */
  llamadas?: string[]
  lote?: Lote
}
export interface Entorno {
  /** Lee un dato por su nombre: control, variable, {fecha}, {error}, {clientes.nombre}… */
  leer(nombre: string, ambito: Ambito): Lectura | undefined
  valor(dato: Dato, ambito: Ambito): Valor
  motivo(control: string): string | null
  poner(dato: Dato, valor: Lectura): void
  /** Una función de un módulo escrito en código. */
  codigo(modulo: string, rutina: string, datos: Valor[], ambito: Ambito): Promise<Lectura>
  filas(tabla: string, condiciones: Condicion[], alguna: boolean, ambito: Ambito, limite?: number): Promise<Fila[]>
  preguntar(p: { titulo?: string; texto: string; clase?: Clase; si: string; no: string }): Promise<boolean>
  pedir(p: { titulo?: string; texto: string; entrada: Entrada; opciones: string[]; inicial: string; obligatorio: boolean }): Promise<string | null>
  /** Las acciones que no contienen otras. Los textos ya van compuestos. */
  hacer(a: Accion, ambito: Ambito): Promise<void>
  /** El formulario sigue abierto. */
  vive(): boolean
  datos(ambito: Ambito): Pick<Datos, 'insertar' | 'actualizar' | 'eliminar' | 'calcular'>
  /** Hace algo dentro de una transacción; si ya hay una, forma parte de ella. */
  enLote<T>(ambito: Ambito, f: (ambito: Ambito) => Promise<T>): Promise<T>
  /** Campo que identifica los registros de una tabla. */
  clave(tabla: string): string
  /** Lo que se escribe en un campo, en la forma en que lo guarda la base. */
  paraCampo(tabla: string, campo: string, l: Lectura): Valor
  procedimiento(id: string): Procedimiento | undefined
  /** Al depurar, espera aquí si hay que detenerse. */
  antes?(a: Accion, ambito: Ambito): Promise<void>
}

export const VUELTAS = 100_000
const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))

export function cumple(c: Condiciones, e: Entorno, ambito: Ambito): boolean {
  const una = (k: Condicion) => {
    if (k.operador === 'valido' || k.operador === 'no_valido') return (e.motivo(k.control) === null) === (k.operador === 'valido')
    const dato = esFormula(k.control) ? evaluar(k.control, (n) => e.leer(n, ambito)) : e.valor(k.control, ambito)
    return probar(k.operador, dato, valorDeTexto(k.valor, (n) => e.leer(n, ambito)))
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
    if (!(x instanceof Corte) || (x.que !== 'romper' && x.que !== 'continuar')) throw x
    return x.que === 'continuar'
  }
  return true
}

async function una(a: Accion, e: Entorno, ambito: Ambito): Promise<void> {
  const leer = (n: string) => e.leer(n, ambito)
  const texto = (s: string) => componer(s, leer)
  const numero = (s: string) => aDecimal(valorDeTexto(s, leer))
  const lectura = (s: string): Lectura => ({ valor: valorDeTexto(s, leer) || null, visible: texto(s) })
  const resueltas = (l: Condicion[]) => l.map((k) => ({ ...k, valor: String(valorDeTexto(k.valor, leer) ?? '') }))
  await e.antes?.(a, ambito)
  switch (a.tipo) {
    case 'si': return ejecutar(cumple(a.condiciones, e, ambito) ? a.entonces : a.sino, e, ambito)
    case 'repetir': {
      const veces = Math.floor(Number(numero(a.veces)))
      const contar = contador(e)
      for (let i = 0; i < veces; i++) if (!(await vuelta(a.acciones, e, { ...ambito, vuelta: await contar() }))) return
      return
    }
    case 'mientras': {
      const contar = contador(e)
      while (cumple(a.condiciones, e, ambito)) if (!(await vuelta(a.acciones, e, { ...ambito, vuelta: await contar() }))) return
      return
    }
    case 'informe': return e.hacer({ ...a, filtro: { ...a.filtro, lista: resueltas(a.filtro.lista) } }, ambito)
    case 'por_cada': {
      const condiciones = resueltas(a.filtro.lista)
      const contar = contador(e)
      for (const fila of await e.filas(a.tabla, condiciones, a.filtro.unir === 'alguna', ambito))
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
      const v = cadena(sumar(aDecimal(e.valor(a.control, ambito)), numero(a.valor)))
      return e.poner(a.control, { valor: v, visible: v })
    }
    case 'calcular': {
      const [x, y] = [numero(a.a), numero(a.b)]
      const v = cadena(a.operacion === '+' ? sumar(x, y) : a.operacion === '-' ? restar(x, y) : a.operacion === '*' ? multiplicar(x, y) : a.operacion === '/' ? dividir(x, y) : dividir(multiplicar(x, y), 100))
      return e.poner(a.control, { valor: v, visible: v })
    }
    case 'esperar':
      await esperar(a.ms)
      if (!e.vive()) throw new Corte('detener')
      return
    case 'romper': case 'continuar': case 'detener': throw new Corte(a.tipo)
    case 'mensaje': return e.hacer({ ...a, texto: texto(a.texto), titulo: texto(a.titulo ?? '') }, ambito)
    case 'notificar_sistema': return e.hacer({ ...a, texto: texto(a.texto), titulo: texto(a.titulo) }, ambito)
    case 'notificar': case 'marcar_error': return e.hacer({ ...a, texto: texto(a.texto) }, ambito)
    case 'transaccion': {
      let corte: Corte | undefined
      try {
        await e.enLote(ambito, async (dentro) => {
          try {
            await ejecutar(a.acciones, e, dentro)
          } catch (x) {
            // Salir de un bucle o devolver un valor no es arrepentirse. «Terminar aquí» y cancelar, sí.
            if (!(x instanceof Corte) || x.que === 'detener') throw x
            corte = x
          }
        })
      } catch (x) {
        if (x instanceof Corte || !a.error.length) throw x
        return ejecutar(a.error, e, { ...ambito, error: mensajeDe(x) })
      }
      if (corte) throw corte
      return
    }
    case 'crear_registro': {
      const nueva = await e.datos(ambito).insertar(a.tabla, registro(a.tabla, a.valores, e, ambito))
      const clave = nueva[e.clave(a.tabla)]
      if (a.control) e.poner(a.control, { valor: clave, visible: String(clave ?? '') })
      ambito.afectados = 1
      return
    }
    case 'cambiar_registros':
    case 'borrar_registros': {
      const clave = e.clave(a.tabla)
      const condiciones = resueltas(a.filtro.lista)
      const contar = contador(e)
      ambito.afectados = await e.enLote(ambito, async (dentro) => {
        const filas = await e.filas(a.tabla, condiciones, a.filtro.unir === 'alguna', dentro)
        for (const fila of filas) {
          await contar()
          // Cada registro se calcula con sus propios datos: {productos.existencia} - {numCantidad}.
          if (a.tipo === 'borrar_registros') await e.datos(dentro).eliminar(a.tabla, fila[clave])
          else await e.datos(dentro).actualizar(a.tabla, fila[clave], registro(a.tabla, a.valores, e, { ...dentro, filas: { ...dentro.filas, [a.tabla]: fila } }))
        }
        return filas.length
      })
      return
    }
    case 'buscar': {
      const [fila] = await e.filas(a.tabla, resueltas(a.filtro.lista), a.filtro.unir === 'alguna', ambito, 1)
      return fila ? ejecutar(a.entonces, e, { ...ambito, filas: { ...ambito.filas, [a.tabla]: fila } }) : ejecutar(a.sino, e, ambito)
    }
    case 'cuenta': {
      const condiciones = resueltas(a.filtro.lista).map((k) => ({ campo: k.control, operador: k.operador, valor: k.valor }))
      const v = await e.datos(ambito).calcular(a.tabla, a.calculo, a.campo || null, { condiciones, alguna: a.filtro.unir === 'alguna' })
      const valor = v ?? (a.calculo === 'sumar' || a.calculo === 'contar' ? 0 : null)
      const limpio = typeof valor === 'string' && NUMERICO.test(valor) ? guardado(aDecimal(valor)) : valor
      return e.poner(a.control, { valor: limpio, visible: String(limpio ?? '') })
    }
    case 'llamar': {
      const p = e.procedimiento(a.procedimiento)
      if (!p) throw new Fallo('Una acción usa un procedimiento que ya no existe.')
      const llamadas = [...(ambito.llamadas ?? []), p.nombre]
      if (llamadas.length > 50) throw new Fallo(`«${p.nombre}» se llama a sí mismo sin terminar.`)
      const parametros = Object.fromEntries(p.parametros.map((n) => [n, lectura(a.datos.find((d) => d.nombre === n)?.valor ?? '')]))
      let resultado: Lectura = { valor: null, visible: '' }
      try {
        await ejecutar(p.acciones, e, { lote: ambito.lote, llamadas, parametros })
      } catch (x) {
        if (!(x instanceof Corte) || x.que !== 'devolver') throw x
        resultado = x.valor
      }
      if (a.control) e.poner(a.control, resultado)
      return
    }
    case 'devolver': throw new Corte('devolver', lectura(a.valor))
    case 'codigo': {
      const r = await e.codigo(a.modulo, a.rutina, a.datos.map((d) => lectura(d.valor).valor), ambito)
      if (a.control) e.poner(a.control, r)
      return
    }
    case 'abrir':
      return e.hacer({ ...a, clave: a.clave ? String(valorDeTexto(a.clave, leer) ?? '') : undefined, datos: a.datos?.map((d) => ({ nombre: d.nombre, valor: String(valorDeTexto(d.valor, leer) ?? '') })) }, ambito)
    default: return e.hacer(a, ambito)
  }
}

const NUMERICO = /^-?\d+(\.\d+)?$/
function registro(tabla: string, valores: Asignacion[], e: Entorno, ambito: Ambito): Fila {
  const leer = (n: string) => e.leer(n, ambito)
  return Object.fromEntries(valores.map((v) => [v.nombre, e.paraCampo(tabla, v.nombre, { valor: valorDeTexto(v.valor, leer), visible: componer(v.valor, leer) })]))
}
