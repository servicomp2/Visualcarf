// Variables de toda la aplicación. El valor vive en el motor y llega a todas las ventanas.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Valor } from './modelo'

export const globales = $state<Record<string, Valor>>({})

export async function abrirGlobales() {
  await listen<[string, Valor]>('variable-cambiada', (e) => void (globales[e.payload[0]] = e.payload[1]))
  Object.assign(globales, await invoke<Record<string, Valor>>('app_variables'))
}
export async function ponerGlobal(nombre: string, valor: Valor) {
  globales[nombre] = valor
  await invoke('app_variable_poner', { nombre, valor })
}
