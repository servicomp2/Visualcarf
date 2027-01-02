// Lo que hay que cambiar en un proyecto cuando una tabla, una consulta o un campo cambia de nombre.
import { listasDe, recorrer } from '../nucleo/acciones'
import { contextoDe } from '../nucleo/generador'
import { unidadesDelFormulario } from '../nucleo/codigo/eventos'
import { renombrarEnCodigo, renombrarTras } from './escritura'
import { ADMINISTRADOR, type Accion, type Control, type Formulario, type Proyecto } from '../nucleo/modelo'
import { elementosDe, type Informe } from '../nucleo/reporte'

type Objeto = Record<string, unknown>

/** Todo lo escrito en código, para cambiarlo. `f`, si es de un formulario. */
function enCodigo(p: Proyecto, cambiar: (codigo: string, f?: Formulario) => string) {
  for (const f of p.formularios) if (f.codigo) f.codigo = cambiar(f.codigo, f)
  for (const m of p.modulos ?? []) m.codigo = cambiar(m.codigo)
}
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Un control: en su formulario, en los que heredan de él y, desde fuera, detrás del nombre del formulario. */
export function renombrarControlEnCodigo(p: Proyecto, f: Formulario, antes: string, ahora: string) {
  const suyos = p.formularios.filter((o) => unidadesDelFormulario(p, o).includes(f.nombre))
  const fuera = new RegExp(`(?<![\\p{L}\\p{N}_.])(?:${suyos.map((o) => escapar(o.nombre)).join('|')})\\s*\\.\\s*$`, 'iu')
  enCodigo(p, (c, o) => renombrarTras(o && suyos.includes(o) ? renombrarEnCodigo(c, antes, ahora) : c, fuera, antes, ahora))
}
/** Un formulario, un módulo, una clase o un procedimiento: se nombran igual desde cualquier sitio. */
export function renombrarUnidadEnCodigo(p: Proyecto, antes: string, ahora: string) {
  enCodigo(p, (c) => renombrarEnCodigo(c, antes, ahora, false))
}
/** Lo que se nombra detrás de otra cosa: «Reports.rptVentas», «Globals.iva». */
export function renombrarMiembroEnCodigo(p: Proyecto, de: 'Reports' | 'Globals', antes: string, ahora: string) {
  enCodigo(p, (c) => renombrarTras(c, new RegExp(`\\b${de}\\s*\\.\\s*$`, 'i'), antes, ahora))
}

function visitar(v: unknown, hacer: (o: Objeto) => void) {
  if (Array.isArray(v)) for (const x of v) visitar(x, hacer)
  else if (v && typeof v === 'object') {
    hacer(v as Objeto)
    for (const x of Object.values(v)) visitar(x, hacer)
  }
}

/** Cambia las citas «{origen.…}» y los datos «@origen.…» en todos los textos. */
function citas(raiz: unknown, cambiar: (origen: string, campo: string) => [string, string] | null) {
  const nueva = (s: string) => {
    const dato = /^@([^.{}]+)\.([^.{}]+)$/.exec(s)
    if (dato) {
      const r = cambiar(dato[1], dato[2])
      return r ? `@${r[0]}.${r[1]}` : s
    }
    return s.replace(/\{([^{}.]+)\.([^{}.]+)\}/g, (todo, origen: string, campo: string) => {
      const r = cambiar(origen, campo)
      return r ? `{${r[0]}.${r[1]}}` : todo
    })
  }
  visitar(raiz, (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string' && /[@{]/.test(v)) o[k] = nueva(v)
      else if (Array.isArray(v)) v.forEach((x, i) => typeof x === 'string' && /[@{]/.test(x) && (v[i] = nueva(x)))
    }
  })
}

/** Formularios y procedimientos, con los controles cuyos nombres se pueden citar en ellos. */
const conAcciones = (p: Proyecto): { raiz: unknown; controles: Control[] }[] => [
  ...p.formularios.map((f) => {
    const todos = [f]
    for (let b = f.base; b && todos.length < 50; b = todos.at(-1)!.base) {
      const padre = p.formularios.find((o) => o.id === b)
      if (!padre || todos.includes(padre)) break
      todos.push(padre)
    }
    return { raiz: f, controles: todos.flatMap((o) => o.controles) }
  }),
  ...(p.procedimientos ?? []).map((q) => ({ raiz: q, controles: [] })),
  ...(p.plantillas ?? []).map((q) => ({ raiz: q, controles: q.controles })),
]

export function renombrarTabla(p: Proyecto, antes: string, ahora: string) {
  for (const raiz of [p.formularios, p.informes, p.procedimientos, p.plantillas, p.consultas, p.esquema])
    visitar(raiz, (o) => {
      if (o.tabla === antes) o.tabla = ahora
      if (o.referencia === antes) o.referencia = ahora
    })
  // Los registros de un bucle se citan con el nombre de su tabla, salvo que haya un control que se llame igual.
  for (const { raiz, controles } of conAcciones(p))
    if (!controles.some((c) => c.nombre === antes)) citas(raiz, (o, campo) => (o === antes ? [ahora, campo] : null))
  for (const t of p.esquema ?? []) if (t.nombre === antes) t.nombre = ahora
  enCodigo(p, (c) => renombrarTras(c, /(?:\bdb\s*\.|\b(?:as|new)\s)\s*$/i, antes, ahora))
  if (p.diagrama?.[antes]) {
    p.diagrama[ahora] = p.diagrama[antes]
    delete p.diagrama[antes]
  }
}

/** `relaciones`: campos de otras tablas que se relacionan con esta, para las citas «{cliente.ciudad}» de los informes. */
export function renombrarCampo(p: Proyecto, tabla: string, antes: string, ahora: string, relaciones: { tabla: string; campo: string }[] = []) {
  const de = (v: unknown) => (v === antes ? ahora : v)
  const cambiar = (o: object | undefined, ...claves: string[]) => {
    const q = o as Objeto | undefined
    for (const k of claves) if (q && q[k] === antes) q[k] = ahora
  }
  // Lo que se enseña de un registro relacionado.
  for (const raiz of [p.formularios, p.informes, p.plantillas])
    visitar(raiz, (o) => {
      if (o.tabla === tabla && 'mostrar' in o) o.mostrar = de(o.mostrar)
    })

  const control = (c: Control, suya: string | null) => {
    if (suya === tabla) cambiar(c, 'campo')
    if (c.tabla !== tabla) return
    cambiar(c, 'enlace', 'detalle', 'campoImagen', 'padre')
    for (const q of c.filtro?.lista ?? []) cambiar(q, 'control')
    for (const q of c.columnas ?? []) {
      cambiar(q, 'campo')
      if (q.formula) q.formula = q.formula.replaceAll(`{${antes}}`, () => `{${ahora}}`)
      cambiar(q.copiar, 'columna')
    }
    cambiar(c.grafico, 'grupo', 'campo')
  }
  // Al elegir un registro se copian datos de la tabla con la que se relaciona.
  const copias = (c: Control) => {
    for (const q of c.columnas ?? []) if (q.copiar && c.columnas!.find((o) => o.campo === q.copiar!.columna)?.relacion?.tabla === tabla) cambiar(q.copiar, 'campo')
  }
  const accion = (a: Accion) => {
    if (a.tipo === 'informe') {
      if (p.informes?.find((i) => i.id === a.informe)?.tabla === tabla) for (const q of a.filtro.lista) cambiar(q, 'control')
      return
    }
    if (!('tabla' in a) || a.tabla !== tabla) return
    if ('filtro' in a) for (const q of a.filtro.lista) cambiar(q, 'control')
    if ('valores' in a) for (const v of a.valores) cambiar(v, 'nombre')
    if ('campo' in a) cambiar(a, 'campo')
  }
  const tablaDe = (f: Formulario): string | null => {
    for (let o: Formulario | undefined = f, n = 0; o && n < 50; o = p.formularios.find((q) => q.id === o!.base), n++) if (o.tabla) return o.tabla
    return null
  }
  for (const f of p.formularios) {
    for (const c of f.controles) (copias(c), control(c, tablaDe(f)))
    for (const l of listasDe(f)) for (const { accion: a } of recorrer(l.acciones)) accion(a)
  }
  for (const q of p.procedimientos ?? []) for (const l of listasDe(contextoDe(q))) for (const { accion: a } of recorrer(l.acciones)) accion(a)
  for (const q of p.plantillas ?? []) for (const c of q.controles) (copias(c), control(c, null))
  for (const { raiz, controles } of conAcciones(p))
    citas(raiz, (origen, campo) => {
      const c = controles.find((c) => c.nombre === origen)
      return campo === antes && (c ? c.tabla === tabla : origen === tabla) ? [origen, ahora] : null
    })

  // Solo donde se sabe que es de esta tabla. Lo demás, como el SQL, sale en la lista de errores.
  enCodigo(p, (c, f) => {
    const t = escapar(tabla)
    const suyas = [...c.matchAll(new RegExp(`\\b([\\p{L}_][\\p{L}\\p{N}_]*)(?:\\s+As\\s+(?:New\\s+)?${t}\\b|\\s+In\\s+DB\\.${t}\\b|\\s*=\\s*New\\s+${t}\\b|\\s*=\\s*DB\\.${t}\\b.*\\.(?:First|Find)\\b)`, 'giu'))].map((m) => escapar(m[1]))
    if (f && tablaDe(f) === tabla) suyas.push('Me')
    return suyas.length ? renombrarTras(c, new RegExp(`(?<![\\p{L}\\p{N}_.])(?:${[...new Set(suyas)].join('|')})\\s*\\.\\s*$`, 'iu'), antes, ahora) : c
  })
  for (const i of p.informes ?? []) enInforme(i, tabla, antes, ahora, relaciones)

  for (const c of p.consultas ?? []) {
    const suyas = new Set(c.fuentes.filter((f) => f.tabla === tabla).map((f) => f.id))
    for (const q of [...c.campos, ...c.filtros]) if (suyas.has(q.de)) cambiar(q, 'campo')
    for (const f of c.fuentes) {
      if (suyas.has(f.id)) cambiar(f.union, 'campo')
      if (f.union && suyas.has(f.union.con)) cambiar(f.union, 'con_campo')
    }
  }
  for (const t of p.esquema ?? [])
    if (t.nombre === tabla) {
      for (const c of t.columnas) cambiar(c, 'nombre')
      for (const i of t.indices ?? []) i.columnas = i.columnas.map((c) => de(c) as string)
    }
}

function enInforme(i: Informe, tabla: string, antes: string, ahora: string, relaciones: { tabla: string; campo: string }[]) {
  const propio = i.tabla === tabla
  const ajenos = new Set(relaciones.filter((r) => r.tabla === i.tabla).map((r) => r.campo))
  // Un dato que se pide y se llama igual manda sobre el campo.
  const pedido = i.parametros.some((q) => q.nombre === antes)
  const dato = (s: string) => {
    const [campo, otro] = s.split('.')
    if (otro === undefined) return propio && !pedido && campo === antes ? ahora : s
    return `${propio && campo === antes ? ahora : campo}.${ajenos.has(campo) && otro === antes ? ahora : otro}`
  }
  const texto = (s: string) => s.replace(/\{([^{}]+)\}/g, (_, c: string) => `{${dato(c)}}`)
  const si = (k: { lista: { control: string; valor: string }[] } | undefined) => k?.lista.forEach((q) => {
    q.control = dato(q.control)
    q.valor = texto(q.valor)
  })
  const campo = (o: { campo?: string | null } | undefined) => { if (propio && o?.campo === antes) o.campo = ahora }
  for (const q of i.filtro.lista) {
    if (propio && q.control === antes) q.control = ahora
    q.valor = texto(q.valor)
  }
  for (const o of [...i.orden, ...i.grupos]) campo(o)
  for (const s of i.secciones) si(s.ocultar)
  for (const e of elementosDe(i)) {
    campo(e)
    campo(e.grafico)
    if (propio && e.grafico?.grupo === antes) e.grafico.grupo = ahora
    for (const k of ['texto', 'a', 'b'] as const) if (e[k]) e[k] = texto(e[k])
    si(e.ocultar)
    e.resaltes?.forEach((q) => si(q.condiciones))
  }
}

/** Formularios, informes, procedimientos y consultas que leen o cambian una tabla. */
export function usosDeTabla(p: Proyecto, tabla: string): string[] {
  return [...p.formularios, ...(p.informes ?? []), ...(p.procedimientos ?? []), ...(p.consultas ?? [])]
    .filter((o) => {
      let usa = false
      visitar(o, (q) => (usa ||= q.tabla === tabla))
      return usa
    })
    .map((o) => o.nombre)
}

/** Hasta la 0.0.6, `{rol}` daba la clave con la que se guarda el rol. Ahora da su nombre: lo que se comparaba con la clave sigue valiendo. */
export function rolesPorNombre(p: Proyecto) {
  const nombres = new Map([[ADMINISTRADOR, 'Administración'], ...(p.roles ?? []).map((r): [string, string] => [r.id, r.nombre])])
  // Un rol que se llame igual que una clave ya se compara por su nombre.
  for (const r of p.roles ?? []) nombres.delete(r.nombre)
  const entre = (s: string) => s.replace(/"([^"]*)"/g, (todo, n: string) => (nombres.has(n) ? `"${nombres.get(n)}"` : todo))
  visitar(p, (o) => {
    if (typeof o.valor === 'string' && nombres.has(o.valor) && (o.control === '@rol' || /^=?\s*\{rol\}\s*$/.test(String(o.control)))) o.valor = nombres.get(o.valor)
    for (const [k, v] of Object.entries(o)) {
      if (typeof v !== 'string') continue
      if (v.startsWith('=') && v.includes('{rol}')) o[k] = v.replace(/\{rol\}\s*(?:=|<>)\s*"[^"]*"|"[^"]*"\s*(?:=|<>)\s*\{rol\}/g, entre)
    }
  })
  enCodigo(p, (c) => c.replace(/\bApplication\s*\.\s*Role\s*(?:=|<>)\s*"[^"]*"|"[^"]*"\s*(?:=|<>)\s*Application\s*\.\s*Role\b/gi, entre))
}
