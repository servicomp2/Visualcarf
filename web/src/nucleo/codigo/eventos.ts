// Los eventos, con el nombre que tienen en el código. Lo usan el IDE y la aplicación.
import { todosLosElementos, type Evento } from '../acciones'
import { antepasados } from '../herencia'
import { CATALOGO, type Control, type ElementoMenu, type Formulario, type Proyecto, type TipoControl } from '../modelo'

/** Cómo se llama en el código cada evento de un control, y los datos que recibe. */
export const EVENTOS: Partial<Record<Evento, { nombre: string; datos?: string }>> = {
  clic: { nombre: 'Click' }, dobleClic: { nombre: 'DblClick' }, cambio: { nombre: 'Change' }, entrar: { nombre: 'GotFocus' }, salir: { nombre: 'LostFocus' },
  tecla: { nombre: 'KeyPress', datos: 'tecla As String' }, ratonEntrar: { nombre: 'MouseEnter' }, ratonSalir: { nombre: 'MouseLeave' }, ratonMover: { nombre: 'MouseMove' },
  elegirFila: { nombre: 'RowSelect' }, alSoltar: { nombre: 'DragDrop', datos: 'dato' },
  alAbrirse: { nombre: 'Load' }, antesGuardar: { nombre: 'BeforeSave' }, alGuardar: { nombre: 'AfterSave' }, alCerrarse: { nombre: 'Unload' }, alError: { nombre: 'Error', datos: 'mensaje As String' },
}
const SIN_ACENTOS = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** Los elementos de un menú no tienen nombre: se toma de su texto. */
export function nombreDeElemento(c: Control, e: ElementoMenu): string {
  const nombre = (o: ElementoMenu) => SIN_ACENTOS(o.texto).replace(/[^\p{L}\p{N}]+(\p{L})?/gu, (_, l = '') => l.toUpperCase()).replace(/^\d/, '_$&') || 'Elemento'
  const suyo = nombre(e)
  const iguales = todosLosElementos(c.elementos).filter((o) => nombre(o).toLowerCase() === suyo.toLowerCase())
  const n = iguales.findIndex((o) => o.id === e.id)
  return n > 0 ? `${suyo}${n + 1}` : suyo
}
/** La rutina que atiende un evento: «btnGuardar_Click», «Form_Load», «mnuPrincipal_Abrir_Click». */
export function rutinaDe(evento: Evento, c?: Control, e?: ElementoMenu): string {
  const ev = EVENTOS[evento]
  if (!ev) return ''
  const nombre = c?.tipo === 'temporizador' && evento === 'clic' ? 'Timer' : ev.nombre
  return [c ? c.nombre : 'Form', e && nombreDeElemento(c!, e), nombre].filter(Boolean).join('_')
}
const CON_CLIC: TipoControl[] = ['boton', 'enlace', 'etiqueta', 'imagen', 'figura']
/** Eventos que tiene un control al que se le puede escribir código. */
export function eventosDe(c: Control | null): Evento[] {
  if (!c) return ['alAbrirse', 'antesGuardar', 'alGuardar', 'alCerrarse', 'alError']
  if (c.tipo === 'temporizador') return ['clic']
  if (CATALOGO[c.tipo].bandeja) return []
  return [
    ...(CON_CLIC.includes(c.tipo) ? (['clic'] as const) : []), 'dobleClic', ...(CATALOGO[c.tipo].dato || c.editable ? (['cambio'] as const) : []), ...(c.tabla || c.tipo === 'rejilla' ? (['elegirFila'] as const) : []),
    'entrar', 'salir', 'tecla', 'ratonEntrar', 'ratonSalir', 'ratonMover', 'alSoltar',
  ]
}

/** El código que se ejecuta con un formulario: el de los que hereda y el suyo. */
export const unidadesDelFormulario = (p: Pick<Proyecto, 'formularios'>, f: Formulario): string[] => [...antepasados(p, f), f].map((o) => o.nombre)
