// Separa el código en piezas. Cada una recuerda su sitio, para marcar los errores donde están.

export interface Sitio {
  /** La primera es la 1. */
  linea: number
  columna: number
  largo: number
}
export interface ErrorCodigo extends Sitio {
  mensaje: string
}
/** Detiene el análisis de una línea; quien la analiza lo anota y sigue con la siguiente. */
export class Alto extends Error {
  constructor(mensaje: string, readonly sitio: Sitio) {
    super(mensaje)
  }
}

export interface Pieza extends Sitio {
  t: 'nombre' | 'numero' | 'texto' | 'signo' | 'fin'
  v: string
  /** Lleva un espacio delante: «Aviso (1)» no es lo mismo que «Aviso(1)». */
  suelta: boolean
}

const PIEZA = /([ \t\u00a0]+)|('.*)|("(?:[^"\n]|"")*"?)|#([^#\n]*)#|(\d+(?:\.\d+)?|\.\d+)|(\[[^\]\n]+\]|[\p{L}_][\p{L}\p{N}_]*)|(<=|>=|<>|[-+*/\\^&=<>(),.:!?])/uy

/** Las piezas de cada renglón. Una línea que termina en « _» sigue en la de abajo. */
export function separar(codigo: string, errores: ErrorCodigo[]): Pieza[][] {
  const renglones: Pieza[][] = []
  let actual: Pieza[] = []
  const lineas = codigo.split(/\r\n|\r|\n/)
  lineas.forEach((s, i) => {
    const linea = i + 1
    let suelta = true
    let sigue = false
    PIEZA.lastIndex = 0
    while (PIEZA.lastIndex < s.length) {
      const desde = PIEZA.lastIndex
      if (/^_\s*$/.test(s.slice(desde)) && suelta) {
        sigue = true
        break
      }
      const m = PIEZA.exec(s)
      if (!m) {
        errores.push({ linea, columna: desde + 1, largo: 1, mensaje: `«${[...s.slice(desde)][0]}» no se entiende aquí.` })
        PIEZA.lastIndex = desde + [...s.slice(desde)][0].length
        continue
      }
      if (m[1]) {
        suelta = true
        continue
      }
      if (m[2]) break
      const sitio = { linea, columna: desde + 1, largo: m[0].length, suelta }
      suelta = false
      if (m[3] !== undefined) {
        if (m[3].length < 2 || !/^"(?:[^"]|"")*"$/.test(m[3])) errores.push({ ...sitio, mensaje: 'Falta la comilla que cierra el texto.' })
        actual.push({ t: 'texto', v: m[3].replace(/^"|"$/g, '').replaceAll('""', '"'), ...sitio })
      } else if (m[4] !== undefined) {
        errores.push({ ...sitio, mensaje: `Las fechas van entre comillas dobles: "${m[4].trim() || '31/12/2026'}".` })
        actual.push({ t: 'texto', v: m[4].trim(), ...sitio })
      }
      else if (m[5]) actual.push({ t: 'numero', v: m[5], ...sitio })
      else if (m[6]) {
        // «Rem» es la otra forma de escribir un comentario.
        if (/^rem$/i.test(m[6]) && (!actual.length || actual.at(-1)!.v === ':')) break
        actual.push({ t: 'nombre', v: m[6].replace(/^\[|\]$/g, ''), ...sitio })
      } else actual.push({ t: 'signo', v: m[7], ...sitio })
    }
    if (sigue && i < lineas.length - 1) return
    if (actual.length) {
      const u = actual.at(-1)!
      actual.push({ t: 'fin', v: '', linea: u.linea, columna: u.columna + u.largo, largo: 1, suelta: true })
      renglones.push(actual)
    }
    actual = []
  })
  return renglones
}
