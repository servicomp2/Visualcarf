import { describe, expect, it } from 'vitest'
import type { Datos } from './api'
import { Detalle } from './detalle.svelte'
import type { Control, Tabla } from './modelo'

const col = (nombre: string, tipo: string, k = {}) => ({ nombre, tipo, obligatoria: false, clave: false, automatica: false, referencia: null, ...k })
const lineas = { nombre: 'lineas', columnas: [col('id', 'entero', { clave: true, automatica: true }), col('factura', 'entero'), col('cantidad', 'decimal'), col('precio', 'decimal'), col('importe', 'decimal')] } as unknown as Tabla
const control = {
  id: 'c', nombre: 'tblLineas', tipo: 'rejilla', tabla: 'lineas', editable: true, enlace: 'factura',
  columnas: [{ campo: 'cantidad', titulo: 'Cantidad', inicial: '1' }, { campo: 'precio', titulo: 'Precio' }, { campo: 'importe', titulo: 'Importe', formula: '={cantidad} * {precio}' }],
} as unknown as Control
const base = (alInsertar = async () => {}) => {
  const hechos: unknown[] = []
  const d = {
    insertar: async (_: string, v: object) => { await alInsertar(); hechos.push(['insertar', v]); return { id: 1, ...v } },
    actualizar: async (_: string, k: unknown, v: object) => { hechos.push(['actualizar', k, v]); return { id: k, ...v } },
    eliminar: async (_: string, k: unknown) => { hechos.push(['eliminar', k]) },
  } as unknown as Datos
  return { d, hechos }
}

describe('Detalle', () => {
  it('guarda las filas con su enlace y sus fórmulas', async () => {
    const t = new Detalle(() => control, () => [lineas])
    const f = t.agregar()
    await t.cambiar(f, 'precio', '2.5')
    const { d, hechos } = base()
    await t.guardar(d, 9)
    expect(hechos).toEqual([['insertar', { cantidad: '1', precio: '2.5', importe: '2.5', factura: 9 }]].map(([a, v]) => [a, expect.objectContaining({ ...(v as object), importe: expect.anything() })]))
    expect(t.pendiente).toBe(false)
  })
  it('no pierde lo que se escribe mientras se guarda', async () => {
    const t = new Detalle(() => control, () => [lineas])
    const f = t.agregar()
    await t.cambiar(f, 'cantidad', '2')
    const { d } = base(() => t.cambiar(f, 'precio', '7'))
    await t.guardar(d, 9)
    expect(t.filas[0].valores.precio).toBe('7')
    expect(t.pendiente).toBe(true)
  })
  it('marca la fila con un número mal escrito y no guarda nada', async () => {
    const t = new Detalle(() => control, () => [lineas])
    await t.cambiar(t.agregar(), 'precio', 'dos')
    const { d, hechos } = base()
    await expect(t.guardar(d, 9)).rejects.toThrow('Fila 1')
    expect(hechos).toEqual([])
  })
})
