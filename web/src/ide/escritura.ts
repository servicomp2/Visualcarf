// Ayudas para escribir código: colores, sangrado, sugerencias y cambios de nombre. No tocan la pantalla.
import { MIEMBROS_TABLA } from '../nucleo/codigo/base'
import { eventosDe, EVENTOS, rutinaDe } from '../nucleo/codigo/eventos'
import { MIEMBROS_OTRO, MIEMBROS_REGISTROS } from '../nucleo/codigo/proyecto'
import { analizar, esReservada, type Rutina } from '../nucleo/codigo/sintaxis'
import type { Contexto, Unidad } from '../nucleo/codigo/traducir'
import { CONSTANTES, FUNCIONES, tipoBasico } from '../nucleo/codigo/valores'
import { DE_PANTALLA, MIEMBROS_INFORME } from '../nucleo/codigo/ventana'
import { listasDe, recorrer, todosLosElementos, type Evento } from '../nucleo/acciones'
import type { Accion, Control, ElementoMenu, Formulario, Proyecto } from '../nucleo/modelo'

const TROZO = /('.*$)|("(?:[^"]|"")*"?)|(#[^#\s][^#]*#)|([\p{L}_][\p{L}\p{N}_]*)|(\d+(?:\.\d+)?)|([^'"#\p{L}_\d]+|.)/gmu
export type Color = 'comentario' | 'texto' | 'numero' | 'palabra' | 'funcion' | ''
/** Cada línea, en trozos con su color. */
export function colorear(codigo: string): { c: Color; t: string }[][] {
  return codigo.split('\n').map((linea) => {
    const r: { c: Color; t: string }[] = []
    let antes = ''
    for (const m of linea.matchAll(TROZO)) {
      const [t, comentario, texto, fecha, nombre, numero] = m
      if (nombre && /^rem$/i.test(nombre) && !antes.trim()) {
        r.push({ c: 'comentario', t: linea.slice(m.index) })
        break
      }
      const miembro = /[.!]$/.test(antes)
      const c: Color = comentario ? 'comentario' : texto ? 'texto' : fecha || numero ? 'numero' : !nombre || miembro ? '' : esReservada(nombre) || tipoBasico(nombre) ? 'palabra' : esFuncion(nombre) ? 'funcion' : ''
      const ultimo = r.at(-1)
      if (ultimo && ultimo.c === c) ultimo.t += t
      else r.push({ c, t })
      antes += t
    }
    return r
  })
}
const PANTALLA = new Set(Object.keys(DE_PANTALLA).map((n) => n.toLowerCase()))
const esFuncion = (n: string) => n.toLowerCase() in FUNCIONES || n.toLowerCase() in CONSTANTES || PANTALLA.has(n.toLowerCase())

// ---- Al pulsar Intro ----

const sinComentario = (s: string) => s.replace(/"(?:[^"]|"")*"|'.*$/g, (t) => (t.startsWith("'") ? '' : '""')).trimEnd()
const ABRE = /^\s*(?:(?:public|private)\s+)?(?:static\s+)?(?:sub|function|property\s+(?:get|let|set))\b|^\s*(?:for|do|while|with|select\s+case|case|else|try|catch|finally)\b|^\s*(?:else)?if\b.*\bthen$/i
/** El sangrado de la línea nueva y, si se acaba de escribir el principio de una rutina, su final. */
export function alSaltar(codigo: string, posicion: number): { sangrado: string; cierre: string } {
  const linea = sinComentario(codigo.slice(codigo.lastIndexOf('\n', posicion - 1) + 1, posicion))
  const suyo = /^\s*/.exec(linea)![0]
  const sangrado = ABRE.test(linea) ? `${suyo}    ` : suyo
  const m = /^\s*(?:(?:public|private)\s+)?(sub|function|property)\b/i.exec(linea)
  if (!m || codigo.slice(posicion).split('\n')[0].trim()) return { sangrado, cierre: '' }
  // Ya tiene su final si lo encuentra antes de que empiece otra rutina.
  const sigue = /^\s*(?:(end)\s+(?:sub|function|property)|(?:(?:public|private)\s+)?(?:sub|function|property))\b/im.exec(codigo.slice(posicion))
  const palabra = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
  return { sangrado, cierre: sigue?.[1] ? '' : `${suyo}End ${palabra}` }
}

const CIERRA = /^\s*(?:end\s+(?:sub|function|property|if|select|with|try)|next|loop|wend)\b/i
const MEDIO = /^\s*(?:else|elseif|catch|finally|case)\b/i
/** El sangrado que le toca a una línea que cierra o parte un bloque, o `null` si no es de esas. */
export function sangradoDeCierre(codigo: string, posicion: number): string | null {
  const lineas = codigo.slice(0, posicion).split('\n')
  const esta = sinComentario(lineas.pop()!)
  if (!CIERRA.test(esta) && !MEDIO.test(esta)) return null
  let dentro = 0
  for (const s of lineas.reverse().map(sinComentario)) {
    if (CIERRA.test(s)) dentro++
    else if (ABRE.test(s) && !MEDIO.test(s) && dentro-- === 0) return /^\s*/.exec(s)![0] + (/^\s*case\b/i.test(esta) ? '    ' : '')
  }
  return null
}

// ---- Cambios de nombre ----

/** Cambia un nombre solo detrás de otros: «DB.Clientes», «As Clientes». `tras` mira lo que hay justo antes. */
export const renombrarTras = (codigo: string, tras: RegExp, antes: string, ahora: string): string =>
  codigo.split('\n').map((linea) => {
    let hecho = ''
    for (const m of linea.matchAll(TROZO)) hecho += m[4]?.toLowerCase() === antes.toLowerCase() && tras.test(hecho) ? ahora : m[0]
    return hecho
  }).join('\n')

/** Cambia un nombre donde se usa como tal: ni en los textos ni en los comentarios. También en sus eventos: «btnUno_Click». */
export function renombrarEnCodigo(codigo: string, antes: string, ahora: string, eventos = true): string {
  const k = antes.toLowerCase()
  return codigo.split('\n').map((linea) => {
    let hecho = ''
    for (const m of linea.matchAll(TROZO)) {
      const n = m[4]
      if (n && /^rem$/i.test(n) && !hecho.trim()) return linea
      const deOtro = /[.!]\s*$/.test(hecho) && !/\bme\s*\.\s*$/i.test(hecho)
      if (n && !deOtro && n.toLowerCase() === k) hecho += ahora
      else if (n && eventos && n.toLowerCase().startsWith(`${k}_`) && /\b(?:sub|function)\s+$/i.test(hecho)) hecho += ahora + n.slice(antes.length)
      else hecho += m[0]
    }
    return hecho
  }).join('\n')
}

// ---- Eventos ----

export interface EventoCodigo {
  evento: Evento
  rutina: string
  texto: string
  datos: string
  elemento?: ElementoMenu
}
/** Los eventos que se pueden escribir de un control o, sin él, del formulario. */
export function eventosCodigo(c: Control | null): EventoCodigo[] {
  const uno = (evento: Evento, elemento?: ElementoMenu): EventoCodigo => {
    const rutina = rutinaDe(evento, c ?? undefined, elemento)
    return { evento, rutina, texto: rutina.slice((c ? c.nombre : 'Form').length + 1), datos: EVENTOS[evento]?.datos ?? '', elemento }
  }
  return [...eventosDe(c).map((e) => uno(e)), ...todosLosElementos(c?.elementos).filter((e) => e.texto !== '-' && !e.hijos.length).map((e) => uno('clic', e))]
}
/** El principio y el final de la rutina de un evento, con el cuerpo que se le dé. */
export function escribirEvento(e: EventoCodigo, cuerpo = ''): string {
  // Los que pueden impedir lo que iba a pasar son funciones.
  const que = e.evento === 'antesGuardar' || e.evento === 'alCerrarse' ? 'Function' : 'Sub'
  const fin = que === 'Function' ? `    ${e.rutina} = True\n` : ''
  return `Private ${que} ${e.rutina}(${e.datos})${que === 'Function' ? ' As Boolean' : ''}\n${cuerpo || '    \n'}${fin}End ${que}\n`
}
export const rutinasDe = (codigo: string): Rutina[] => analizar(codigo).arbol.rutinas
export const rutinaLlamada = (codigo: string, nombre: string): Rutina | undefined => rutinasDe(codigo).find((r) => r.nombre.toLowerCase() === nombre.toLowerCase())

/** Lo que falla en las acciones que usan una función escrita en código. */
export function avisosFunciones(p: Proyecto): string[] {
  const avisos: string[] = []
  const mirar = (donde: string, l: Accion[]) => {
    for (const { accion: a } of recorrer(l)) {
      if (a.tipo !== 'codigo') continue
      const m = p.modulos?.find((m) => m.clase === 'modulo' && m.nombre === a.modulo)
      const r = m && funcionesDe(m.codigo).find((r) => r.nombre.toLowerCase() === a.rutina.toLowerCase())
      if (!m) avisos.push(`${donde}: ${a.modulo ? `el módulo «${a.modulo}» ya no existe.` : 'elige la función que se usa.'}`)
      else if (!r) avisos.push(`${donde}: ${a.rutina ? `«${a.modulo}» no tiene la función pública «${a.rutina}».` : 'elige la función que se usa.'}`)
      else if (a.datos.length > r.parametros.length || r.parametros.slice(a.datos.length).some((q) => !q.opcional)) avisos.push(`${donde}: «${a.modulo}.${r.nombre}» recibe otros datos. Vuelve a elegirla.`)
    }
  }
  for (const f of p.formularios) for (const l of listasDe(f)) mirar(f.nombre, l.acciones)
  for (const q of p.procedimientos ?? []) mirar(q.nombre, q.acciones)
  return avisos
}
/** Las que un módulo enseña a los demás. */
export const funcionesDe = (codigo: string) => rutinasDe(codigo).filter((r) => r.publica && (r.clase === 'sub' || r.clase === 'function'))

// ---- Sugerencias ----

export interface Sugerencia {
  texto: string
  clase: 'control' | 'miembro' | 'funcion' | 'variable' | 'palabra' | 'tipo'
  ayuda?: string
}
const PALABRAS = 'And As Case Const Continue Dim Do Each Else ElseIf End Exit Explicit False For Function GoTo If In Is Like Loop Mod New Next Not Nothing On Or Private Property Public ReDim Resume Return Select Set Step Sub Then To True Try Catch Finally Until Wend While With'.split(' ')
const TIPOS = ['String', 'Integer', 'Long', 'Double', 'Currency', 'Boolean', 'Date', 'Variant', 'Collection', 'Recordset']
const CONSTANTE: Record<string, string> = Object.fromEntries(['vbCrLf', 'vbNewLine', 'vbTab', 'vbOKOnly', 'vbOKCancel', 'vbYesNoCancel', 'vbYesNo', 'vbCritical', 'vbQuestion', 'vbExclamation', 'vbInformation', 'vbSuccess', 'vbOK', 'vbCancel', 'vbYes', 'vbNo'].map((n) => [n.toLowerCase(), n]))

/** Lo que se puede escribir en una posición, y desde dónde se sustituye. */
export function sugerir(u: Unidad, posicion: number, todas: Unidad[], contexto: Contexto): { desde: number; lista: Sugerencia[]; exacta: boolean } {
  const codigo = u.codigo
  const linea = codigo.slice(codigo.lastIndexOf('\n', posicion - 1) + 1, posicion)
  const nada = { desde: posicion, lista: [], exacta: false }
  // Dentro de un texto o de un comentario no se sugiere nada.
  const limpia = linea.replace(/"(?:[^"]|"")*"/g, (t) => '_'.repeat(t.length))
  if (/["']/.test(limpia)) return nada
  const m = /([\p{L}_][\p{L}\p{N}_.!]*[.!]|(?<![\p{L}\p{N}_)])\.)?([\p{L}_][\p{L}\p{N}_]*)?$/u.exec(limpia)!
  const escrito = (m[2] ?? '').toLowerCase()
  const desde = posicion - escrito.length
  const objetos = new Map(Object.values(contexto.objetos(u)).map((o) => [o.nombre.toLowerCase(), o]))
  const elegir = (l: Sugerencia[]) => {
    const vistos = new Set<string>()
    const vale = l.filter((s) => s.texto.toLowerCase().includes(escrito) && s.texto.toLowerCase() !== escrito && !vistos.has(s.texto.toLowerCase()) && vistos.add(s.texto.toLowerCase()))
    const empieza = (s: Sugerencia) => Number(!s.texto.toLowerCase().startsWith(escrito))
    // Una palabra ya completa no se cambia por otra que la contiene: «If» no es «ElseIf».
    return { desde, exacta: l.some((s) => s.texto.toLowerCase() === escrito), lista: vale.sort((a, b) => empieza(a) - empieza(b) || a.texto.localeCompare(b.texto)).slice(0, 60) }
  }
  const miembros = (l: readonly string[] | undefined) => elegir((l ?? []).map((texto) => ({ texto, clase: 'miembro' })))
  const publicas = (o: Unidad): string[] => {
    const { arbol } = analizar(o.codigo)
    return [...arbol.variables.filter((v) => v.publica).map((v) => v.nombre), ...arbol.rutinas.filter((r) => r.publica && !/^class_/i.test(r.nombre)).map((r) => r.nombre)]
  }
  const deTipo = (t: string): readonly string[] | undefined => {
    const k = t.toLowerCase()
    const clase = todas.find((o) => o.clase === 'clase' && o.nombre.toLowerCase() === k)
    return clase ? publicas(clase) : k === 'recordset' ? MIEMBROS_REGISTROS : k === 'collection' ? ['Add', 'Item', 'Remove', 'Clear', 'Count'] : contexto.tipos?.[k]?.miembros
  }
  if (m[1]) {
    let camino = m[1].slice(0, -1).split(/[.!]/).filter(Boolean)
    if (!camino.length) {
      // «.Text» dentro de With: se toma el With abierto más cercano.
      const abiertos: string[] = []
      for (const l of codigo.slice(0, posicion).split('\n')) {
        const w = /^\s*With\s+([\p{L}\p{N}_.]+)/iu.exec(l)
        if (w) abiertos.push(w[1])
        else if (/^\s*End\s+With\b/i.test(l)) abiertos.pop()
      }
      camino = abiertos.at(-1)?.split('.') ?? []
      if (!camino.length) return nada
    }
    if (camino[0].toLowerCase() === 'me' && camino.length > 1) camino = camino.slice(1)
    const [a, b] = camino.map((s) => s.toLowerCase())
    if (camino.length === 1) {
      const tipo = new RegExp(`\\b${a}\\s+As\\s+(?:New\\s+)?([\\p{L}_][\\p{L}\\p{N}_]*)`, 'giu')
      const suyo = [...codigo.matchAll(tipo)].at(-1)?.[1]
      if (suyo) return miembros(deTipo(suyo))
      // «For Each c In DB.Clientes»: la variable es un registro de esa tabla.
      const cada = [...codigo.matchAll(new RegExp(`\\bFor\\s+Each\\s+${a}\\s+In\\s+DB\\.([\\p{L}_][\\p{L}\\p{N}_]*)`, 'giu'))].at(-1)?.[1]
      if (cada) return miembros(deTipo(cada))
      const modulo = todas.find((o) => o.clase === 'modulo' && o.nombre.toLowerCase() === a)
      if (modulo) return miembros(publicas(modulo))
      if (a === 'err') return miembros(['Number', 'Description', 'Line', 'Raise', 'Clear'])
      const o = objetos.get(a)
      return miembros(o?.miembros ?? (o ? MIEMBROS_OTRO : undefined))
    }
    if (a === 'db' && camino.length === 2 && contexto.tipos?.[b]) return miembros(MIEMBROS_TABLA)
    if (a === 'reports' && camino.length === 2) return miembros(MIEMBROS_INFORME)
    return nada
  }
  if (!escrito) return nada
  if (/\bAs\s+(?:New\s+)?[\p{L}\p{N}_]*$/iu.test(limpia) || /\bNew\s+[\p{L}\p{N}_]*$/iu.test(limpia))
    return elegir([...TIPOS, ...todas.filter((o) => o.clase === 'clase').map((o) => o.nombre), ...Object.values(contexto.tipos ?? {}).map((t) => t.nombre)].map((texto) => ({ texto, clase: 'tipo' })))
  // El nombre que se está inventando no se completa.
  if (/^\s*(?:(?:public|private)\s+)?(?:dim|const|sub|function|property\s+\w+|public|private)\s+[\p{L}\p{N}_]*$/iu.test(limpia)) return /^\s*(?:public|private)\s/i.test(limpia) ? elegir(['Sub', 'Function', 'Property', 'Const'].map((texto) => ({ texto, clase: 'palabra' }))) : nada
  const variables = [...codigo.matchAll(/\b(?:Dim|Public|Private|Const|ByVal|ByRef|Optional)\s+(?!Sub\b|Function\b|Property\b|Const\b)([\p{L}_][\p{L}\p{N}_]*)/giu)].map((x) => x[1])
  const conAyuda = (f: { uso: string; ayuda: string }): Sugerencia => ({ texto: /^[\p{L}_]+/u.exec(f.uso)![0], clase: 'funcion', ayuda: `${f.uso}. ${f.ayuda}` })
  return elegir([
    ...[...objetos.values()].map((o): Sugerencia => ({ texto: o.nombre, clase: 'control' })),
    ...variables.map((texto): Sugerencia => ({ texto, clase: 'variable' })),
    ...rutinasDe(codigo).filter((r) => !r.nombre.includes('_')).map((r): Sugerencia => ({ texto: r.nombre, clase: 'funcion' })),
    ...todas.filter((o) => o.clase === 'modulo').map((o): Sugerencia => ({ texto: o.nombre, clase: 'control' })),
    ...Object.values(FUNCIONES).map(conAyuda), ...Object.values(DE_PANTALLA).map(conAyuda),
    ...Object.values(contexto.funciones).filter((f) => !PANTALLA.has(f.nombre.toLowerCase())).map((f): Sugerencia => ({ texto: f.nombre, clase: 'funcion', ayuda: 'Procedimiento hecho con bloques.' })),
    ...Object.values(CONSTANTE).map((texto): Sugerencia => ({ texto, clase: 'variable' })),
    ...PALABRAS.map((texto): Sugerencia => ({ texto, clase: 'palabra' })),
  ])
}

/** El evento que se abre primero, como en VB6: Click en un botón, Change en una caja, Load en el formulario. */
export const eventoPrincipal = (c: Control | null): EventoCodigo | undefined => eventosCodigo(c)[c && !['boton', 'enlace', 'etiqueta', 'imagen', 'figura', 'temporizador'].includes(c.tipo) ? Math.max(0, eventosCodigo(c).findIndex((e) => e.evento === 'cambio')) : 0]
export const controlDe = (f: Formulario, rutina: string) => f.controles.find((c) => eventosCodigo(c).some((e) => e.rutina.toLowerCase() === rutina.toLowerCase())) ?? null
