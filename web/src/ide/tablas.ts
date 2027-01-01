// Lo que se hace con una tabla entera, desde el explorador y desde su editor.
import { invoke } from '@tauri-apps/api/core'
import { mensajeError } from '../nucleo/api'
import { avisar, dialogo, notar, preguntar } from '../nucleo/avisos.svelte'
import type { Columna, Predeterminado, Tabla, Tipo } from '../nucleo/modelo'
import { ide, MAXIMO_CONTADO } from './estado.svelte'
import { renombrarCampo, renombrarTabla, usosDeTabla } from './renombrar'

export const TIPOS: [Tipo, string][] = [
  ['texto', 'Texto'], ['texto_largo', 'Texto largo'], ['entero', 'Número entero'], ['decimal', 'Número decimal'],
  ['booleano', 'Sí / No'], ['fecha', 'Fecha'], ['fecha_hora', 'Fecha y hora'],
]
export const nombreTipo = (c: Pick<Columna, 'tipo' | 'nativo'>) => TIPOS.find(([t]) => t === c.tipo)?.[1] ?? c.nativo ?? ''
/** Cifras de un campo decimal a cada lado de la coma. Si no lo dice, las de siempre: 14 y 4. */
export function medidaDe(nativo: string | undefined): { enteras: number; decimales: number } {
  const m = /^(?:numeric|decimal)\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)/i.exec(nativo ?? '')
  const decimales = Number(m?.[2] ?? 0)
  return m ? { enteras: Number(m[1]) - decimales, decimales } : { enteras: 14, decimales: 4 }
}
export const conMedida = (m: { enteras: number; decimales: number }) => `NUMERIC(${m.enteras + m.decimales},${m.decimales})`
export const ICONO_TIPO: Record<string, string> = { texto: 'solo_texto', texto_largo: 'texto_largo', entero: 'solo_numeros', decimal: 'solo_numeros', booleano: 'casilla', fecha: 'fecha', fecha_hora: 'fecha_hora' }
export const iconoCampo = (c: Columna) => (c.clave ? 'candado' : c.referencia ? 'enlace' : (ICONO_TIPO[c.tipo] ?? 'texto'))
export const columnaVacia = (): Columna => ({ nombre: '', tipo: 'texto', obligatoria: false, clave: false, automatica: false, referencia: null })

const cifras = new Intl.NumberFormat('es')
export const cantidad = (n: number | undefined) => (n === undefined ? '' : n >= MAXIMO_CONTADO ? `más de ${cifras.format(MAXIMO_CONTADO)}` : cifras.format(n))
export const registros = (n: number) => `${cifras.format(n)} ${n === 1 ? 'registro' : 'registros'}`

export function textoPredeterminado(p: Predeterminado | null | undefined, tipo: Tipo): string {
  if (!p) return ''
  if (p.que === 'ahora') return tipo === 'fecha' ? 'Hoy' : 'Ahora'
  if (p.que === 'expresion') return 'Lo calcula la base'
  return tipo === 'booleano' ? (['1', 'true', 't'].includes(p.valor) ? 'Sí' : 'No') : p.valor
}

/** Cambia la base y vuelve a leerla. Devuelve si salió bien; si no, avisa. */
export async function cambiarBase(orden: string, datos: Record<string, unknown>, despues?: () => void): Promise<boolean> {
  try {
    await invoke(orden, datos)
    despues?.()
    await ide.leerTablas()
    return true
  } catch (e) {
    await avisar('No se ha podido hacer', mensajeError(e), 'error')
    // Puede haber cambiado desde otro sitio.
    await ide.leerTablas().catch(() => {})
    return false
  }
}

const pedirNombre = async (titulo: string, texto: string, inicial: string, aceptar: string) =>
  (await dialogo({ titulo, texto, aceptar, cancelar: 'Cancelar', entrada: { tipo: 'texto', opciones: [], inicial, obligatorio: true } }))?.trim() ?? null

export async function pedirNombreTabla(t: Tabla) {
  const nuevo = await pedirNombre('Cambiar el nombre de la tabla', 'Los formularios, informes y consultas que la usan seguirán funcionando.', t.nombre, 'Cambiar')
  if (!nuevo || nuevo === t.nombre) return
  const antes = t.nombre
  await cambiarBase('tabla_renombrar', { actual: antes, nuevo }, () => {
    ide.reescribir((p) => renombrarTabla(p, antes, nuevo))
    for (const v of ide.abiertas) if (v.que === 'tabla' && v.nombre === antes) v.nombre = nuevo
    if (ide.vista?.que === 'tabla' && ide.vista.nombre === antes) ide.vista = { que: 'tabla', nombre: nuevo }
  })
}

export function renombrarColumna(tabla: string, actual: string, nuevo: string) {
  const relaciones = ide.tablas.flatMap((t) => t.columnas.filter((c) => c.referencia === tabla).map((c) => ({ tabla: t.nombre, campo: c.nombre })))
  return cambiarBase('columna_renombrar', { tabla, actual, nuevo }, () => ide.reescribir((p) => renombrarCampo(p, tabla, actual, nuevo, relaciones)))
}

export async function duplicarTabla(t: Tabla) {
  const nueva = await pedirNombre('Duplicar la tabla', `Nombre de la copia de «${t.nombre}».`, `${t.nombre}_copia`, 'Seguir')
  if (!nueva) return
  const opciones = ['Estructura y registros', 'Solo la estructura']
  const que = await dialogo({ titulo: 'Duplicar la tabla', texto: 'Qué se copia', aceptar: 'Duplicar', cancelar: 'Cancelar', entrada: { tipo: 'lista', opciones, inicial: opciones[0], obligatorio: true } })
  if (que === null) return
  if (await cambiarBase('tabla_duplicar', { origen: t.nombre, nueva, conDatos: que === opciones[0] })) {
    ide.mostrar({ que: 'tabla', nombre: nueva })
    notar(`Tabla «${nueva}» creada`)
  }
}

export async function vaciarTabla(t: Tabla) {
  const n = ide.recuentos[t.nombre]
  if (!(await preguntar('Vaciar la tabla', `Se borrarán todos los registros de «${t.nombre}»${n ? ` (${cantidad(n)})` : ''}. La tabla y sus campos se quedan. No se puede deshacer.`, 'Vaciar', true))) return
  if (await cambiarBase('tabla_vaciar', { tabla: t.nombre })) notar(`«${t.nombre}» está vacía`)
}

export async function eliminarTabla(t: Tabla) {
  const usos = usosDeTabla(ide.proyecto!, t.nombre)
  const aviso = usos.length ? ` Se usa en ${usos.join(', ')}, que dejarán de funcionar.` : ''
  if (!(await preguntar('Eliminar tabla', `Se borrará «${t.nombre}» con todos sus registros.${aviso} No se puede deshacer.`, 'Eliminar tabla', true))) return
  await cambiarBase('tabla_eliminar', { tabla: t.nombre }, () => {
    const v = ide.abiertas.find((v) => v.que === 'tabla' && v.nombre === t.nombre)
    if (v) ide.cerrarPestana(v)
  })
}
