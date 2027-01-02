// Preferencias del IDE en este equipo. No forman parte de ningún proyecto.
import { aplicarTema } from '../nucleo/api'

const INICIALES = {
  modo: 'claro' as 'claro' | 'oscuro' | 'sistema',
  acento: '#005961',
  cuadricula: 8,
  mostrarCuadricula: true,
  ajustar: true,
  /** Líneas que alinean los controles al arrastrarlos. */
  guias: true,
  /** Minutos entre guardados automáticos; 0, desactivado. */
  autoguardar: 0,
  orden: 'categorias' as 'categorias' | 'alfabetico',
  descripcion: true,
  herramientas: true,
  explorador: true,
  propiedades: true,
  /** Editor de órdenes SQL, para quien lo conozca. */
  sql: false,
  /** El editor SQL usa el de VisualCarf, que da lo mismo en todas las bases, y no el propio de la que esté abierta. */
  sqlComun: true,
  /** Escribir código, además de los bloques. */
  codigo: false,
}

function leer(): typeof INICIALES {
  try {
    return { ...INICIALES, ...JSON.parse(localStorage.getItem('preferencias') ?? '{}') }
  } catch {
    return { ...INICIALES }
  }
}

export const pref = $state(leer())
export const paso = () => (pref.ajustar ? pref.cuadricula : 1)

/** Se llama una vez, desde la ventana principal. */
export function seguirPreferencias() {
  $effect(() => localStorage.setItem('preferencias', JSON.stringify(pref)))
  $effect(() => {
    const { modo, acento } = pref
    aplicarTema(document.documentElement, { modo, acento })
    if (modo !== 'sistema') return
    const m = matchMedia('(prefers-color-scheme: dark)')
    const al = () => aplicarTema(document.documentElement, { modo, acento })
    m.addEventListener('change', al)
    return () => m.removeEventListener('change', al)
  })
}
