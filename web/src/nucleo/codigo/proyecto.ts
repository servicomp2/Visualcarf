// El código de un proyecto entero: qué se ve desde cada sitio y cómo se traduce para la aplicación. Solo lo usa el IDE.
import { completar } from '../herencia'
import type { Proyecto, Tabla } from '../modelo'
import { MIEMBROS_BASE, MIEMBROS_REGISTRO, MIEMBROS_REGISTROS } from './base'
import { MIEMBROS_FORMULARIO, MIEMBROS_OTRO, miembrosDe } from './pantalla'
import { esReservada } from './sintaxis'
import { traducir, type Contexto, type Unidad } from './traducir'
import { CONSTANTES, FUNCIONES, tipoBasico } from './valores'
import { DE_PANTALLA, MIEMBROS_APLICACION } from './ventana'

const NOMBRE = /^[\p{L}_][\p{L}\p{N}_]*$/u
/** Por qué un nombre no se puede usar en el código. */
export function malNombre(n: string): string | null {
  if (!NOMBRE.test(n)) return 'usa solo letras, números y guion bajo, y empieza por una letra'
  const k = n.toLowerCase()
  if (esReservada(n) || tipoBasico(n) || k in FUNCIONES || k in CONSTANTES || Object.keys(DE_PANTALLA).some((f) => f.toLowerCase() === k) || ['me', 'err', 'db', 'application', 'vars', 'globals', 'reports', 'iif', 'collection'].includes(k)) return 'es una palabra del lenguaje'
  return null
}

export function contextoDe(p: Proyecto, tablas: Tabla[]): Contexto {
  const utiles = tablas.filter((t) => NOMBRE.test(t.nombre))
  const comunes: ReturnType<Contexto['objetos']> = {
    DB: { nombre: 'DB', miembros: [...MIEMBROS_BASE, ...utiles.map((t) => t.nombre)] },
    Application: { nombre: 'Application', miembros: MIEMBROS_APLICACION },
    // Las variables de los bloques no se declaran: no se comprueba cuáles hay.
    Vars: { nombre: 'Vars' },
    Globals: { nombre: 'Globals', miembros: (p.variables ?? []).map((v) => v.nombre) },
    Reports: { nombre: 'Reports', miembros: (p.informes ?? []).map((i) => i.nombre) },
  }
  const enteros = new Map(p.formularios.map((f) => [f.nombre.toLowerCase(), completar(p, f)]))
  // A otro formulario se le puede dar cualquier variable pública suya: aquí no se comprueba cuál.
  const otros = Object.fromEntries(p.formularios.map((f) => [f.nombre, { nombre: f.nombre }]))
  return {
    objetos(u) {
      const f = u.clase === 'formulario' ? enteros.get(u.nombre.toLowerCase()) : undefined
      if (!f) return { ...comunes, ...otros }
      const campos = tablas.find((t) => t.nombre === f.tabla)?.columnas.map((c) => c.nombre) ?? []
      const controles = Object.fromEntries(f.controles.map((c) => [c.nombre, { nombre: c.nombre, miembros: Object.keys(miembrosDe(c.tipo)) }]))
      return { ...comunes, ...otros, ...controles, Me: { nombre: 'Me', miembros: [...MIEMBROS_FORMULARIO, ...Object.keys(controles), ...campos] } }
    },
    funciones: {
      ...Object.fromEntries(Object.entries(DE_PANTALLA).map(([n, f]) => [n.toLowerCase(), { nombre: n, min: f.min, max: f.max }])),
      ...Object.fromEntries((p.procedimientos ?? []).filter((q) => !malNombre(q.nombre)).map((q) => [q.nombre.toLowerCase(), { nombre: q.nombre, min: 0, max: q.parametros.length }])),
    },
    tipos: {
      recordset: { nombre: 'Recordset' },
      ...Object.fromEntries(utiles.map((t) => [t.nombre.toLowerCase(), { nombre: t.nombre, miembros: [...t.columnas.map((c) => c.nombre), ...MIEMBROS_REGISTRO], nuevo: !t.vista }])),
    },
  }
}
export { MIEMBROS_OTRO, MIEMBROS_REGISTROS }

/** Todo lo escrito en el proyecto. Los formularios sin código no cuentan. */
export function unidadesDe(p: Proyecto): Unidad[] {
  return [
    ...(p.modulos ?? []).map((m) => ({ nombre: m.nombre, clase: m.clase, codigo: m.codigo })),
    ...p.formularios.filter((f) => f.codigo?.trim()).map((f) => ({ nombre: f.nombre, clase: 'formulario' as const, codigo: f.codigo! })),
  ]
}
export const hayCodigo = (p: Proyecto) => unidadesDe(p).length > 0
export const traducirProyecto = (p: Proyecto, tablas: Tabla[], depurar = false) => traducir(unidadesDe(p), contextoDe(p, tablas), depurar)
/** El proyecto tal como va dentro de la aplicación: con el código traducido y sin lo escrito. */
export function conPrograma(p: Proyecto, tablas: Tabla[]): Proyecto {
  if (!hayCodigo(p)) return p
  const { programa } = traducirProyecto(p, tablas)
  return { ...p, programa, modulos: undefined, formularios: p.formularios.map((f) => ({ ...f, codigo: undefined })) }
}
