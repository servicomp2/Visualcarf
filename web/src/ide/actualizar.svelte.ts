// Actualizaciones del IDE: se buscan y descargan solas; instalarlas lo decide la persona.
import { invoke } from '@tauri-apps/api/core'
import { mensajeError } from '../nucleo/api'
import { notar, preguntar } from '../nucleo/avisos.svelte'
import { ide } from './estado.svelte'

const CADA = 6 * 60 * 60 * 1000

class Actualizar {
  version = $state('')
  autor = $state('')
  repositorio = $state('')
  configurada = $state(false)
  automatica = $state(false)
  buscando = $state(false)
  instalando = $state(false)
  nueva = $state<{ version: string; notas: string | null } | null>(null)
  pospuesta = $state('')

  async iniciar() {
    Object.assign(this, await invoke<{ version: string; autor: string; repositorio: string; configurada: boolean; automatica: boolean }>('actualizacion_estado'))
    const sola = () => {
      if (this.configurada && this.automatica) this.buscar(true)
    }
    sola()
    setInterval(sola, CADA)
  }

  /** `callada`: sin conexión no se molesta a quien no pidió buscar nada. */
  async buscar(callada = false) {
    if (this.buscando || this.instalando) return
    this.buscando = true
    try {
      this.nueva = await invoke<typeof this.nueva>('actualizacion_buscar')
      if (callada) return
      this.pospuesta = ''
      if (!this.nueva) notar('Ya tienes la última versión')
    } catch (e) {
      if (!callada) notar(mensajeError(e), 'error')
    } finally {
      this.buscando = false
    }
  }

  async cambiarAutomatica(activa: boolean) {
    try {
      await invoke('actualizacion_automatica', { activa })
      this.automatica = activa
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
  }

  async instalar() {
    if (ide.sucio) {
      if (!(await preguntar('Hay cambios sin guardar', 'VisualCarf se cerrará para actualizarse.', 'Guardar y actualizar'))) return
      if (!(await ide.guardar())) return
    }
    this.instalando = true
    try {
      await invoke('actualizacion_instalar')
    } catch (e) {
      notar(mensajeError(e), 'error')
    } finally {
      this.instalando = false
    }
  }
}

export const actualizar = new Actualizar()
