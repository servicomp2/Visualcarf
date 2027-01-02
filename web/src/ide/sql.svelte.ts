// Lo escrito en el editor SQL y sus resultados: siguen ahí al cambiar de pestaña.
import { invoke } from '@tauri-apps/api/core'
import { mensajeError } from '../nucleo/api'
import { preguntar } from '../nucleo/avisos.svelte'
import { ide } from './estado.svelte'
import { pref } from './preferencias.svelte'

export interface Respuesta {
  sql: string
  columnas: string[]
  filas: (string | null)[][]
  mas: boolean
  afectados: number
  milisegundos: number
}
interface Orden {
  sql: string
  clase: 'lectura' | 'cambio' | 'peligro'
}
const CUANTAS = 50

class Sql {
  texto = $state('')
  respuestas = $state.raw<Respuesta[]>([])
  error = $state('')
  ocupado = $state(false)
  historial = $state.raw<string[]>([])
  #proyecto = ''

  /** Cada proyecto tiene el suyo, solo en este equipo. */
  entrar() {
    const id = ide.proyecto!.id
    if (id === this.#proyecto) return
    this.#proyecto = id
    this.texto = this.error = ''
    this.respuestas = []
    try {
      this.historial = JSON.parse(localStorage.getItem(`sql-${id}`) ?? '[]')
    } catch {
      this.historial = []
    }
  }
  #anotar(sql: string) {
    this.historial = [sql, ...this.historial.filter((h) => h !== sql)].slice(0, CUANTAS)
    localStorage.setItem(`sql-${this.#proyecto}`, JSON.stringify(this.historial))
  }
  olvidar() {
    this.historial = []
    localStorage.removeItem(`sql-${this.#proyecto}`)
  }

  async ejecutar(sql: string) {
    sql = sql.trim()
    if (!sql || this.ocupado) return
    this.ocupado = true
    this.error = ''
    const comun = pref.sqlComun
    try {
      const ordenes = await invoke<Orden[]>('sql_separar', { sql, comun })
      const peligro = ordenes.filter((o) => o.clase === 'peligro')
      const cambio = ordenes.some((o) => o.clase !== 'lectura')
      const corta = (s: string) => (s.length > 160 ? `${s.slice(0, 160)}…` : s)
      if (peligro.length && !(await preguntar('Esto puede borrar datos', `${peligro.slice(0, 3).map((o) => `• ${corta(o.sql)}`).join('\n')}${peligro.length > 3 ? `\ny ${peligro.length - 3} más.` : ''}\nAfecta a tablas enteras o a su estructura. No se puede deshacer. Haz antes una copia si tienes dudas.`, 'Ejecutar', true))) return
      if (!peligro.length && cambio && !(await preguntar('Esto cambia la base de datos', `${ordenes.length === 1 ? 'La orden cambia' : 'Las órdenes cambian'} registros. No se puede deshacer.`, 'Ejecutar'))) return
      this.#anotar(sql)
      this.respuestas = await invoke<Respuesta[]>('sql_hacer', { sql, comun, confirmado: true })
      if (cambio) await ide.leerTablas()
    } catch (e) {
      this.respuestas = []
      this.error = mensajeError(e)
    } finally {
      this.ocupado = false
    }
  }
  detener = () => invoke('sql_detener')
}
export const consola = new Sql()
