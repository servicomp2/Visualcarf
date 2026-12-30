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
}

export const datos = {
  esquema: () => invoke<Tabla[]>('datos_esquema'),
  listar: (tabla: string, filtro: Filtro) => invoke<{ filas: Fila[]; total: number }>('datos_listar', { tabla, filtro }),
  resumir: (tabla: string, g: Grafico) =>
    invoke<{ etiqueta: Valor; valor: string | null }[]>('datos_resumir', {
      tabla,
      resumen: { grupo: g.grupo, periodo: g.periodo, calculo: g.calculo, campo: g.campo, por_valor: g.porValor, limite: g.limite },
    }),
  obtener: (tabla: string, clave: Valor) => invoke<Fila | null>('datos_obtener', { tabla, clave }),
  /** Registro siguiente o anterior a una clave; sin clave, el primero o el último. */
  vecino: (tabla: string, clave: Valor, siguiente: boolean) => invoke<Fila | null>('datos_vecino', { tabla, clave, siguiente }),
  insertar: (tabla: string, valores: Fila) => invoke<Fila>('datos_insertar', { tabla, valores }),
  actualizar: (tabla: string, clave: Valor, valores: Fila) => invoke<Fila>('datos_actualizar', { tabla, clave, valores }),
  eliminar: (tabla: string, clave: Valor) => invoke<void>('datos_eliminar', { tabla, clave }),
}

export const claveDe = (t: Tabla | undefined): Columna | undefined => {
  const claves = t?.columnas.filter((c) => c.clave) ?? []
  return claves.length === 1 ? claves[0] : undefined
}

export const mensajeError = (e: unknown): string => (e instanceof Error ? e.message : String(e))

const numero = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 })
const fecha = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const fechaHora = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function mostrar(v: Valor | undefined, tipo: Columna['tipo'] | undefined): string {
  if (v === null || v === undefined || v === '') return ''
  if (tipo === 'booleano') return v ? 'Sí' : 'No'
  if (tipo === 'decimal') return Number.isFinite(Number(v)) ? numero.format(Number(v)) : String(v)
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
