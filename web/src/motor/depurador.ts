// Lado de la aplicación en la depuración: se para antes de una acción y cuenta lo que ve.
import { invoke } from '@tauri-apps/api/core'
import { mensajeError } from '../nucleo/api'
import { evaluar } from '../nucleo/formula'
import type { Lectura } from '../nucleo/acciones'
import type { Accion } from '../nucleo/modelo'

export interface Dato {
  nombre: string
  valor: string
}
export type Depurar = (a: Accion, donde: string, nivel: number, ver: () => Dato[], leer: (n: string) => Lectura | undefined) => Promise<void>

export async function crearDepurador(): Promise<Depurar | undefined> {
  if (!(await invoke<boolean>('depurar_activo'))) return undefined
  return async (a, donde, nivel, ver, leer) => {
    if (!(await invoke<boolean>('depurar_detiene', { pausa: !!a.pausa, nivel }))) return
    let resultado: { texto: string; valor: string } | undefined
    for (;;) {
      const pedido: string | null = await invoke('depurar_esperar', { nivel, estado: { sitio: a.sitio, tipo: a.tipo, donde, datos: ver(), resultado } })
      if (pedido === null) return
      try {
        resultado = { texto: pedido, valor: String(evaluar(pedido, leer) ?? '(vacío)') }
      } catch (e) {
        resultado = { texto: pedido, valor: mensajeError(e) }
      }
    }
  }
}
export const anotar = (texto: string, tipo: 'error' | 'informacion', donde: string) => void invoke('depurar_anotar', { nota: { texto, tipo, donde } }).catch(() => {})
