// Lado del IDE en la depuración: dónde está parada la aplicación, sus datos y lo que cuenta.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Sitio } from '../nucleo/acciones'
import { mensajeError } from '../nucleo/api'
import { traducirProyecto } from '../nucleo/codigo/proyecto'
import type { Accion, Proyecto, Tabla } from '../nucleo/modelo'
import { codigo } from './codigo.svelte'

export interface Parada {
  sitio?: number
  tipo?: Accion['tipo']
  /** Está en una línea del código. */
  codigo?: { unidad: string; rutina: string; linea: number }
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
  /** El proyecto tal como se está ejecutando, para entender lo que se consulta. */
  #proyecto: Proyecto | null = null
  #tablas: Tabla[] = []
  donde = $derived(this.parada?.sitio === undefined ? null : (this.#sitios[this.parada.sitio] ?? null))

  iniciar() {
    listen<Mensaje>('depurar', ({ payload: m }) => {
      if (m.pausa) {
        this.abierta = true
        const r = m.pausa.resultado
        if (r) this.consultas = [r, ...this.consultas.filter((c) => c.texto !== r.texto)].slice(0, 20)
        // Tras una consulta sigue en el mismo sitio: no se vuelve a saltar a él.
        if (!r || this.parada?.sitio !== m.pausa.sitio || JSON.stringify(this.parada?.codigo) !== JSON.stringify(m.pausa.codigo)) this.parada = m.pausa
      } else if (m.sigue) this.parada = null
      else if (m.nota) this.anotar(m.nota.texto, m.nota.tipo, m.nota.donde)
      else if (m.fin) this.terminar()
    })
  }
  empezar(sitios: Sitio[], p: Proyecto | null = null, tablas: Tabla[] = []) {
    this.#sitios = sitios
    this.#proyecto = p
    this.#tablas = tablas
    this.activa = !!p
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
  /** Calcula un dato, una fórmula o una expresión del código en el sitio en que está parada. */
  consultar(texto: string) {
    const c = this.parada?.codigo
    // «{total}», «total * 2» o una fórmula completa.
    if (!c) return this.pedir('evaluar', texto.startsWith('=') ? texto : /^[$\p{L}_][\p{L}\p{N}_.]*$/u.test(texto) ? `={${texto}}` : `=${texto}`)
    try {
      const expresion = traducirProyecto(this.#proyecto!, this.#tablas, true).expresion(c.unidad, c.rutina, texto)
      this.pedir('evaluar', JSON.stringify({ texto, codigo: expresion }))
    } catch (e) {
      this.consultas = [{ texto, valor: mensajeError(e) }, ...this.consultas.filter((o) => o.texto !== texto)].slice(0, 20)
    }
  }
  /** Poner o quitar una parada vale también con la aplicación en marcha. */
  alternarParada(unidad: string, linea: number) {
    codigo.alternarParada(unidad, linea)
    this.enviarParadas()
  }
  enviarParadas() {
    if (this.activa) this.pedir('paradas', JSON.stringify(codigo.paradas))
  }
  pedir(orden: 'seguir' | 'paso' | 'sobre' | 'pausar' | 'evaluar' | 'paradas', texto = '') {
    invoke('depurar_orden', { orden, texto }).catch((e) => this.anotar(mensajeError(e), 'error'))
  }
}
export const depuracion = new Depuracion()
