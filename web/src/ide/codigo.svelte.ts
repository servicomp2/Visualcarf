// El código del proyecto abierto: se revisa al hacer una pausa y antes de ejecutar.
import { invoke } from '@tauri-apps/api/core'
import { hayCodigo, traducirProyecto } from '../nucleo/codigo/proyecto'
import type { ErrorUnidad, SqlEscrito } from '../nucleo/codigo/traducir'
import type { Proyecto, Tabla } from '../nucleo/modelo'

type Ficha = { Ok: { columnas: unknown[]; datos: number } } | { Err: string }

/** Todos los errores: los del lenguaje y los de las consultas que llevan el SQL escrito. */
export async function revisarCodigo(p: Proyecto, tablas: Tabla[], conectado: boolean): Promise<ErrorUnidad[]> {
  if (!hayCodigo(p)) return []
  const { errores, consultas } = traducirProyecto(p, tablas)
  // Sin conexión no se sabe qué tablas hay.
  if (!conectado || !consultas.length) return errores
  const fichas = await invoke<Ficha[]>('sql_comprobar', { ordenes: consultas.map((c) => c.sql), esquema: tablas })
  const mal = (c: SqlEscrito, f: Ficha): string | null => {
    if ('Err' in f) return f.Err
    if (f.Ok.datos !== c.datos) return `La consulta lleva ${f.Ok.datos} «?» y se le ${c.datos === 1 ? 'da un dato' : `dan ${c.datos} datos`}.`
    if (!c.parte && c.cambia && f.Ok.columnas.length) return 'Esta orden da registros: usa DB.OpenRecordset o DB.Query.'
    if (!c.parte && !c.cambia && !f.Ok.columnas.length) return 'Esta orden no da registros: usa DB.Execute.'
    return null
  }
  const suyos = consultas.flatMap((c, i) => {
    const mensaje = mal(c, fichas[i])
    return mensaje ? [{ ...c.sitio, unidad: c.unidad, mensaje }] : []
  })
  return [...errores, ...suyos].sort((a, b) => a.unidad.localeCompare(b.unidad) || a.linea - b.linea)
}

class Codigo {
  errores = $state.raw<ErrorUnidad[]>([])
  #reloj: ReturnType<typeof setTimeout> | undefined
  #turno = 0
  /** Línea a la que tiene que ir el editor en cuanto se abra. */
  ir = $state.raw<{ id: string; linea: number; columna?: number } | null>(null)
  /** Líneas en las que se para al depurar, por unidad. Duran lo que el proyecto abierto. */
  paradas = $state<Record<string, number[]>>({})

  textos = () => this.errores.map((e) => `${e.unidad}, línea ${e.linea}: ${e.mensaje}`)
  async revisar(p: Proyecto, tablas: Tabla[], conectado: boolean) {
    const mio = ++this.#turno
    const e = await revisarCodigo(p, tablas, conectado)
    if (mio === this.#turno) this.errores = e
    return e
  }
  pronto(p: () => Proyecto, tablas: Tabla[], conectado: boolean) {
    clearTimeout(this.#reloj)
    this.#reloj = setTimeout(() => this.revisar(p(), tablas, conectado).catch(() => {}), 300)
  }
  vaciar() {
    clearTimeout(this.#reloj)
    this.#turno++
    this.errores = []
    this.paradas = {}
    this.ir = null
  }
  /** Al añadir o quitar líneas, las paradas siguen junto a la suya. */
  mover(unidad: string, desde: number, n: number) {
    const l = this.paradas[unidad]
    if (l?.length) this.paradas[unidad] = [...new Set(l.flatMap((x) => (x <= desde ? [x] : n < 0 && x <= desde - n ? [] : [x + n])))]
  }
  renombrar(antes: string, ahora: string) {
    if (!this.paradas[antes]) return
    this.paradas[ahora] = this.paradas[antes]
    delete this.paradas[antes]
  }
  alternarParada(unidad: string, linea: number) {
    const l = this.paradas[unidad] ?? []
    this.paradas[unidad] = l.includes(linea) ? l.filter((n) => n !== linea) : [...l, linea].sort((a, b) => a - b)
  }
}
export const codigo = new Codigo()
