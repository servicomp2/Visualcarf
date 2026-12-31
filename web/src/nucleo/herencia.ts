// Un formulario puede partir de otro: lleva sus controles y sus acciones, y los cambios del primero llegan a todos.
import { EVENTOS_FORMULARIO } from './acciones'
import { redimensionar } from './geometria'
import type { Formulario, Proyecto, TipoControl } from './modelo'

/** De quién hereda, del más lejano al más cercano. Un círculo se corta. */
export function antepasados(p: Pick<Proyecto, 'formularios'>, f: Formulario): Formulario[] {
  const l: Formulario[] = []
  let k: Formulario | undefined = f
  while (k?.base) {
    const padre: Formulario | undefined = p.formularios.find((o) => o.id === k!.base)
    if (!padre || padre.id === f.id || l.includes(padre)) break
    l.unshift(padre)
    k = padre
  }
  return l
}
export const heredaDe = (p: Pick<Proyecto, 'formularios'>, f: Formulario, id: string) => antepasados(p, f).some((o) => o.id === id)
/** Solo cabe una de cada en una ventana: la propia sustituye a la heredada. */
const UNICAS: TipoControl[] = ['menu', 'barra_herramientas', 'barra_estado']

/** El formulario con todo lo que hereda. Sin herencia es el mismo objeto. */
export function completar(p: Pick<Proyecto, 'formularios'>, f: Formulario): Formulario {
  const l = antepasados(p, f)
  if (!l.length) return f
  return [...l.slice(1), f].reduce((antes, k) => {
    // Las anclas llevan lo heredado a la medida de este formulario.
    const base: Formulario = JSON.parse(JSON.stringify(antes))
    redimensionar(base, k.ancho, k.alto)
    const eventos = Object.fromEntries(EVENTOS_FORMULARIO.map((e) => [e, [...(base[e] ?? []), ...(k[e] ?? [])]]).filter(([, v]) => v.length))
    return {
      ...k,
      tabla: k.tabla ?? base.tabla,
      colorFondo: k.colorFondo ?? base.colorFondo,
      menu: k.menu ?? base.menu,
      ...eventos,
      controles: [...base.controles.filter((c) => !UNICAS.includes(c.tipo) || !k.controles.some((o) => o.tipo === c.tipo)), ...k.controles],
    }
  }, l[0])
}
