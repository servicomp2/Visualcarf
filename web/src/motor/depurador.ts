// Lado de la aplicación en la depuración: se para antes de una acción o de una línea y cuenta lo que ve.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { mensajeError } from '../nucleo/api'
import { Instancia, type Lugar, type VistaCodigo } from '../nucleo/codigo/maquina'
import { Objeto } from '../nucleo/codigo/objetos'
import type { Instruccion } from '../nucleo/codigo/traducir'
import { Coleccion, Lista, texto, type Dato as DatoCodigo } from '../nucleo/codigo/valores'
import { evaluar } from '../nucleo/formula'
import type { Lectura } from '../nucleo/acciones'
import type { Accion } from '../nucleo/modelo'

export interface Dato {
  nombre: string
  valor: string
}
export interface Depurar {
  accion: (a: Accion, donde: string, nivel: number, ver: () => Dato[], leer: (n: string) => Lectura | undefined) => Promise<void>
  /** Sin nada que esperar no da una promesa: así el código no va más lento. */
  linea: (lugar: Lugar, vista: VistaCodigo) => void | Promise<void>
}
interface Estado {
  /** Se para en lo que esté a este nivel o por encima; sin él, solo en las paradas. */
  hasta: number | null
  /** Líneas con parada, por unidad. */
  paradas: Record<string, number[]>
}

/** Un dato del código, escrito para leerlo. */
function escrito(v: DatoCodigo, fondo = 0): string {
  if (v === null) return '(nada)'
  if (typeof v === 'string') return `"${v.length > 300 ? `${v.slice(0, 300)}…` : v}"`
  if (v instanceof Lista || v instanceof Coleccion) {
    const l: DatoCodigo[] = v instanceof Lista ? v.datos : v.datos.map((d) => d.valor)
    return fondo ? `(${l.length})` : `(${l.length}) ${l.slice(0, 12).map((x) => escrito(x, 1)).join(', ')}${l.length > 12 ? '…' : ''}`
  }
  if (v instanceof Objeto) return `[${v.nombre}]`
  if (v instanceof Instancia) return '[objeto]'
  try {
    return texto(v)
  } catch {
    return '[objeto]'
  }
}

export async function crearDepurador(): Promise<Depurar | undefined> {
  let estado: Estado = { hasta: null, paradas: {} }
  const atento = await listen<Estado>('depurar-estado', ({ payload }) => (estado = payload))
  const inicial = await invoke<Estado | null>('depurar_estado')
  if (!inicial) {
    atento()
    return undefined
  }
  estado = inicial

  /** Espera la orden de seguir. Mientras tanto responde a lo que se consulte. */
  async function parar(nivel: number, datos: () => Record<string, unknown>, calcular: (pedido: string) => { texto: string; valor: Promise<string> | string }) {
    let resultado: { texto: string; valor: string } | undefined
    for (;;) {
      const pedido: string | null = await invoke('depurar_esperar', { nivel, estado: { ...datos(), resultado } })
      if (pedido === null) return
      const c = calcular(pedido)
      try {
        resultado = { texto: c.texto, valor: await c.valor }
      } catch (e) {
        resultado = { texto: c.texto, valor: mensajeError(e) }
      }
    }
  }
  const toca = (nivel: number) => estado.hasta !== null && nivel <= estado.hasta
  return {
    async accion(a, donde, nivel, ver, leer) {
      if (!a.pausa && !toca(nivel)) return
      await parar(nivel, () => ({ sitio: a.sitio, tipo: a.tipo, donde, datos: ver() }), (pedido) => ({
        texto: pedido,
        valor: (async () => String(evaluar(pedido, leer) ?? '(vacío)'))(),
      }))
    },
    linea(lugar, vista) {
      const parada = estado.paradas[lugar.unidad]?.includes(lugar.linea)
      if (!parada && !toca(lugar.fondo)) return
      const { unidad, rutina, linea } = lugar
      return parar(lugar.fondo, () => ({ codigo: { unidad, rutina, linea }, donde: `${unidad}.${rutina}`, datos: Object.entries(vista.variables()).map(([nombre, v]) => ({ nombre, valor: escrito(v) })) }), (pedido) => {
        // La expresión llega ya traducida por el IDE: la aplicación no lleva el traductor.
        const p = JSON.parse(pedido) as { texto: string; codigo: Instruccion[] }
        return { texto: p.texto, valor: vista.evaluar(p.codigo).then((v) => escrito(v)) }
      })
    },
  }
}
export const anotar = (texto: string, tipo: 'error' | 'informacion', donde: string) => void invoke('depurar_anotar', { nota: { texto, tipo, donde } }).catch(() => {})
