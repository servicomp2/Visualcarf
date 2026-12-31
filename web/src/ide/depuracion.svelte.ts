// Lado del IDE en la depuración: dónde está parada la aplicación, sus datos y lo que cuenta.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Sitio } from '../nucleo/acciones'
import { mensajeError } from '../nucleo/api'
import type { Accion } from '../nucleo/modelo'

export interface Parada {
  sitio?: number
  tipo: Accion['tipo']
  donde: string
  datos: { nombre: string; valor: string }[]
  resultado?: { texto: string; valor: string }
}
export interface Nota {
  n: number
  hora: string
  texto: string
  tipo: 'error' | 'informacion'
  donde: string
}
type Mensaje = { pausa?: Parada; sigue?: true; nota?: Omit<Nota, 'n' | 'hora'>; fin?: true }

class Depuracion {
  /** Hay una aplicación en marcha que se puede depurar. */
  activa = $state(false)
  abierta = $state(false)
  parada = $state.raw<Parada | null>(null)
  notas = $state.raw<Nota[]>([])
  /** Lo que se ha consultado mientras está parada. */
  consultas = $state.raw<{ texto: string; valor: string }[]>([])
  #sitios = $state.raw<Sitio[]>([])
  #serie = 0
  donde = $derived(this.parada?.sitio === undefined ? null : (this.#sitios[this.parada.sitio] ?? null))

  iniciar() {
    listen<Mensaje>('depurar', ({ payload: m }) => {
      if (m.pausa) {
        this.abierta = true
        const r = m.pausa.resultado
        if (r) this.consultas = [r, ...this.consultas.filter((c) => c.texto !== r.texto)].slice(0, 20)
        // Tras una consulta sigue en el mismo sitio: no se vuelve a saltar a él.
        if (!r || this.parada?.sitio !== m.pausa.sitio) this.parada = m.pausa
      } else if (m.sigue) this.parada = null
      else if (m.nota) this.anotar(m.nota.texto, m.nota.tipo, m.nota.donde)
      else if (m.fin) this.terminar()
    })
  }
  empezar(sitios: Sitio[]) {
    this.#sitios = sitios
    this.activa = sitios.length > 0
    this.parada = null
    this.notas = []
    this.consultas = []
  }
  terminar() {
    this.activa = false
    this.parada = null
  }
  anotar(texto: string, tipo: Nota['tipo'], donde = '') {
    this.notas = [...this.notas.slice(-199), { n: ++this.#serie, hora: new Date().toLocaleTimeString(), texto, tipo, donde }]
    if (tipo === 'error') this.abierta = true
  }
  pedir(orden: 'seguir' | 'paso' | 'sobre' | 'pausar' | 'evaluar', texto = '') {
    invoke('depurar_orden', { orden, texto }).catch((e) => this.anotar(mensajeError(e), 'error'))
  }
}
export const depuracion = new Depuracion()
