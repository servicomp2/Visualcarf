import { escribir, leerNumero } from './decimal'
import { invoke } from '@tauri-apps/api/core'
import type { Columna, Fila, Grafico, Tabla, Valor } from './modelo'

export interface Filtro {
  buscar?: string
  orden?: string | null
  descendente?: boolean
  limite?: number
  desplazamiento?: number
  condiciones?: { campo: string; operador: string; valor: string }[]
  /** Basta con que se cumpla una de las condiciones. */
  alguna?: boolean
  /** En una transacción: nadie más cambia estos registros hasta que termine. */
  bloquear?: boolean
}

export type Calculo = Grafico['calculo']

/** Órdenes de datos, sueltas o dentro de una transacción. */
const crear = (lote?: number) => ({
  lote,
  esquema: () => invoke<Tabla[]>('datos_esquema'),
  listar: (tabla: string, filtro: Filtro) => invoke<{ filas: Fila[]; total: number }>('datos_listar', { lote, tabla, filtro }),
  /** Todos los registros que cumplen el filtro, sin límite. */
  async todas(tabla: string, filtro: Filtro) {
    const r: Fila[] = []
    for (;;) {
      const p = await this.listar(tabla, { ...filtro, limite: 1000, desplazamiento: r.length })
      r.push(...p.filas)
      if (!p.filas.length || r.length >= p.total) return r
    }
  },
  resumir: (tabla: string, g: Grafico) =>
    invoke<{ etiqueta: Valor; valor: string | null }[]>('datos_resumir', {
      lote, tabla,
      resumen: { grupo: g.grupo, periodo: g.periodo, calculo: g.calculo, campo: g.campo, por_valor: g.porValor, limite: g.limite },
    }),
  /** Una suma, un promedio… de los registros que cumplen el filtro. */
  calcular: (tabla: string, calculo: Calculo, campo: string | null, filtro: Filtro) => invoke<Valor>('datos_calcular', { lote, tabla, cuenta: { calculo, campo, filtro } }),
  /** Una orden en SQL estándar, con un valor para cada «?». */
  hacer: (orden: string, valores: (Valor | Valor[])[]) =>
    invoke<{ columnas: { nombre: string; tipo: Columna['tipo'] }[]; filas: Fila[]; afectados: number }>('datos_hacer', { lote, orden, valores }),
  obtener: (tabla: string, clave: Valor) => invoke<Fila | null>('datos_obtener', { lote, tabla, clave }),
  /** Registro siguiente o anterior a una clave; sin clave, el primero o el último. */
  vecino: (tabla: string, clave: Valor, siguiente: boolean) => invoke<Fila | null>('datos_vecino', { lote, tabla, clave, siguiente }),
  insertar: (tabla: string, valores: Fila) => invoke<Fila>('datos_insertar', { lote, tabla, valores }),
  actualizar: (tabla: string, clave: Valor, valores: Fila) => invoke<Fila>('datos_actualizar', { lote, tabla, clave, valores }),
  eliminar: (tabla: string, clave: Valor) => invoke<void>('datos_eliminar', { lote, tabla, clave }),
})
export type Datos = ReturnType<typeof crear>
export const datos = crear()

/** Una transacción: lo que se hace con ella se guarda todo junto o no se guarda. */
export class Lote {
  /** Lo que la pantalla debe recuperar si se deshace. */
  #volver: (() => void)[] = []
  /** Lo que se hace cuando ya está guardado. Cada tarea, una vez. */
  #luego = new Set<() => void>()
  private constructor(readonly datos: Datos) {}
  static async iniciar() {
    return new Lote(crear(await invoke<number>('datos_iniciar')))
  }
  alDeshacer(f: () => void) {
    this.#volver.push(f)
  }
  alConfirmar(f: () => void) {
    this.#luego.add(f)
  }
  async confirmar() {
    await invoke<void>('datos_terminar', { lote: this.datos.lote, confirmar: true })
    for (const f of this.#luego) f()
  }
  async deshacer() {
    for (const f of this.#volver.reverse()) f()
    await invoke<void>('datos_terminar', { lote: this.datos.lote, confirmar: false })
  }
  /** Hace algo entero o nada. Con `actual`, forma parte de la que ya esté en marcha. */
  static async hacer<T>(actual: Lote | undefined, f: (l: Lote) => Promise<T>): Promise<T> {
    if (actual) return f(actual)
    const l = await Lote.iniciar()
    let r: T
    try {
      r = await f(l)
      await l.confirmar()
    } catch (e) {
      // El motivo que interesa es el primero.
      await l.deshacer().catch(() => {})
      throw e
    }
    return r
  }
}

export const claveDe = (t: Tabla | undefined): Columna | undefined => {
  const claves = t?.columnas.filter((c) => c.clave) ?? []
  return claves.length === 1 ? claves[0] : undefined
}

export const mensajeError = (e: unknown): string => (e instanceof Error ? e.message : String(e))

const fecha = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const fechaHora = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function mostrar(v: Valor | undefined, tipo: Columna['tipo'] | undefined): string {
  if (v === null || v === undefined || v === '') return ''
  if (tipo === 'booleano') return v ? 'Sí' : 'No'
  if (tipo === 'decimal') {
    const n = leerNumero(String(v))
    // Los de un campo se ven todos; los que no terminan, como 1/3, con seis.
    return n === null ? String(v) : escribir(n, 0, /\.\d{11}/.test(String(v)) ? 6 : 10)
  }
  if (tipo === 'fecha' || tipo === 'fecha_hora') {
    const s = String(v)
    // Sin hora, el navegador la interpretaría en UTC y podría restar un día.
    const d = new Date(tipo === 'fecha' ? `${s}T00:00` : s.replace(' ', 'T'))
    return Number.isNaN(d.getTime()) ? s : (tipo === 'fecha' ? fecha : fechaHora).format(d)
  }
  return String(v)
}

/** Modo claro u oscuro y color de acento de la aplicación. */
export function aplicarTema(raiz: HTMLElement, tema: { acento: string; modo: string }) {
  const oscuro = tema.modo === 'oscuro' || (tema.modo === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches)
  raiz.dataset.modo = oscuro ? 'oscuro' : 'claro'
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(tema.acento)
  if (!m) return
  let rgb = m.slice(1).map((h) => parseInt(h, 16))
  const luz = (c: number[]) => {
    const [r, g, b] = c.map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contraste = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  const base = luz(oscuro ? [25, 45, 50] : [255, 255, 255])
  // El acento también se usa como texto: se acerca al blanco o al negro hasta ser legible.
  for (let i = 0; i < 40 && contraste(luz(rgb), base) < 4.6; i++)
    rgb = rgb.map((n) => Math.round(oscuro ? n + (255 - n) * 0.08 : n * 0.92))
  const l = luz(rgb)
  raiz.style.setProperty('--acento', `rgb(${rgb.join(' ')})`)
  raiz.style.setProperty('--sobre-acento', contraste(l, 1) >= contraste(l, 0.01) ? '#ffffff' : '#10171a')
}
