// Preguntas y avisos, compartidos por el IDE y las aplicaciones.

interface Pregunta {
  titulo: string
  texto: string
  aceptar: string
  peligro: boolean
  soloAviso: boolean
  responder: (si: boolean) => void
}

export const avisos = $state<{ pregunta: Pregunta | null; nota: { texto: string; tipo: 'exito' | 'error' } | null }>({
  pregunta: null,
  nota: null,
})

export function preguntar(titulo: string, texto: string, aceptar: string, peligro = false): Promise<boolean> {
  return new Promise((ok) => {
    avisos.pregunta?.responder(false)
    avisos.pregunta = {
      titulo, texto, aceptar, peligro, soloAviso: false,
      responder: (si) => {
        avisos.pregunta = null
        ok(si)
      },
    }
  })
}

export function avisar(titulo: string, texto: string): Promise<boolean> {
  const p = preguntar(titulo, texto, 'Aceptar')
  avisos.pregunta!.soloAviso = true
  return p
}

let reloj: ReturnType<typeof setTimeout>
export function notar(texto: string, tipo: 'exito' | 'error' = 'exito') {
  clearTimeout(reloj)
  avisos.nota = { texto, tipo }
  reloj = setTimeout(() => (avisos.nota = null), tipo === 'error' ? 9000 : 3500)
}
