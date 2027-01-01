// Mensajes, preguntas y notificaciones, compartidos por el IDE y las aplicaciones.
import type { Clase, Entrada } from './modelo'

export interface Pregunta {
  n: number
  titulo: string
  texto: string
  clase?: Clase | 'pregunta'
  aceptar: string
  /** Sin él, solo se puede aceptar. */
  cancelar?: string
  peligro?: boolean
  /** Un tercer botón, entre los otros dos. Al pulsarlo se responde `OTRO_BOTON`. */
  otro?: string
  /** Pide un dato en lugar de solo una respuesta. */
  entrada?: { tipo: Entrada; opciones: string[]; inicial: string; obligatorio: boolean }
  /** Lo escrito, o `null` si se cancela. */
  responder: (v: string | null) => void
}
export type TipoNota = 'exito' | 'error' | 'informacion' | 'aviso'
interface Nota {
  n: number
  texto: string
  tipo: TipoNota
}

export const OTRO_BOTON = '\u0001otro'

/** Las preguntas esperan su turno: se ve la primera. */
export const avisos = $state<{ preguntas: Pregunta[]; notas: Nota[] }>({ preguntas: [], notas: [] })
let serie = 0

export function dialogo(p: Omit<Pregunta, 'n' | 'responder'>): Promise<string | null> {
  return new Promise((ok) => {
    const n = ++serie
    avisos.preguntas.push({
      ...p, n,
      responder: (v) => {
        avisos.preguntas = avisos.preguntas.filter((o) => o.n !== n)
        ok(v)
      },
    })
  })
}

export const preguntar = async (titulo: string, texto: string, aceptar: string, peligro = false) =>
  (await dialogo({ titulo, texto, aceptar, cancelar: 'Cancelar', peligro })) !== null

export const avisar = (titulo: string, texto: string, clase?: Clase) => dialogo({ titulo, texto, clase, aceptar: 'Aceptar' })

const relojes = new Map<number, ReturnType<typeof setTimeout>>()
export function quitarNota(n: number) {
  clearTimeout(relojes.get(n))
  relojes.delete(n)
  avisos.notas = avisos.notas.filter((o) => o.n !== n)
}
export function notar(texto: string, tipo: TipoNota = 'exito') {
  // Repetir un aviso lo renueva; no se amontona.
  for (const o of avisos.notas) if (o.texto === texto && o.tipo === tipo) quitarNota(o.n)
  while (avisos.notas.length > 3) quitarNota(avisos.notas[0].n)
  const n = ++serie
  avisos.notas.push({ n, texto, tipo })
  relojes.set(n, setTimeout(() => quitarNota(n), tipo === 'error' ? 9000 : tipo === 'aviso' ? 6000 : 3500))
}
