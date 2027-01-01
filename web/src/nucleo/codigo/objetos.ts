// Lo que tienen en común los objetos que el código usa y no son suyos: controles, tablas, registros…
import { Fallo } from '../valores'
import { Lista, texto, type Dato } from './valores'

export type Ahora<T> = T | Promise<T>

/** Un miembro: cómo se lee, cómo se cambia y cómo se llama. Su nombre en la tabla es el que se enseña. */
export interface Miembro<T> {
  lee?: (o: T) => Ahora<Dato>
  pone?: (o: T, v: Dato) => Ahora<void>
  llama?: (o: T, datos: Dato[]) => Ahora<Dato | void>
  /** Cuántos datos admite al llamarlo. */
  datos?: [number, number]
}
export type Miembros<T> = Record<string, Miembro<T>>

export abstract class Objeto {
  /** Cómo se nombra en los mensajes. */
  abstract readonly nombre: string
  // Con `any`, los objetos de distinta clase se pueden guardar juntos como `Objeto`.
  protected abstract miembros(): Miembros<any>
  private buscar(n: string): [string, Miembro<any>] | undefined {
    const k = n.toLowerCase()
    return Object.entries(this.miembros()).find(([m]) => m.toLowerCase() === k)
  }
  /** Para los que tienen nombres que no se conocen de antemano, como los campos de un registro. */
  protected otro(n: string): never {
    throw new Fallo(`«${this.nombre}» no tiene «${n}». Tiene ${Object.keys(this.miembros()).join(', ')}.`)
  }
  leer(n: string): Ahora<Dato> {
    const m = this.buscar(n)
    if (!m) return this.otro(n)
    if (m[1].lee) return m[1].lee(this)
    if (m[1].llama) return this.llamar(n, [])
    throw new Fallo(`«${this.nombre}.${m[0]}» no se puede leer.`)
  }
  poner(n: string, v: Dato): Ahora<void> {
    const m = this.buscar(n)
    if (!m) return this.otro(n)
    if (!m[1].pone) throw new Fallo(`«${this.nombre}.${m[0]}» no se puede cambiar.`)
    return m[1].pone(this, v)
  }
  async llamar(n: string, datos: Dato[]): Promise<Dato> {
    const m = this.buscar(n)
    if (!m) return this.otro(n)
    const [nombre, { lee, llama, datos: [min, max] = [0, 0] }] = m
    if (llama) {
      if (datos.length < min || datos.length > max) throw new Fallo(`A «${this.nombre}.${nombre}» le ${datos.length < min ? 'faltan' : 'sobran'} datos.`)
      return (await llama(this, datos)) ?? null
    }
    const v = lee ? await lee(this) : null
    if (!datos.length) return v
    // «lstDatos.List(2)»: la propiedad es una lista.
    if (v instanceof Lista && datos.length === 1) {
      const k = Number(datos[0])
      if (v.datos[k] === undefined) throw new Fallo(`«${this.nombre}.${nombre}» no tiene la posición ${texto(datos[0])}.`)
      return v.datos[k]
    }
    throw new Fallo(`«${this.nombre}.${nombre}» no lleva paréntesis.`)
  }
  recorrer(): Ahora<Iterable<Dato>> {
    throw new Fallo(`«${this.nombre}» no se puede recorrer con For Each.`)
  }
}
