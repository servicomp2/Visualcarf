import { describe, expect, it } from 'vitest'
import { deFilas, deLineas, type Rama } from './arbol'
import { encajar, guias, SEPARACION } from './geometria'
import { ANCHO_BARRA, crearControl, crearFormulario } from './modelo'

const caja = (x: number, y: number, ancho = 100, alto = 30) => ({ x, y, ancho, alto })
const marco = caja(0, 0, 1000, 800)

describe('guías de alineación', () => {
  it('acerca los bordes que casi coinciden', () => {
    const r = guias(caja(103, 300), [caja(100, 100)], marco)
    expect([r.dx, r.dy]).toEqual([-3, 0])
    expect(r.lineas).toContainEqual({ eje: 'x', en: 100, desde: 100, hasta: 330 })
  })
  it('deja la separación habitual con el vecino de la fila', () => {
    const r = guias(caja(211, 102), [caja(100, 100)], marco)
    expect([r.dx, r.dy]).toEqual([200 + SEPARACION - 211, -2])
    expect(r.lineas.some((l) => l.hueco === SEPARACION)).toBe(true)
  })
  it('señala el centro y no tira de lo que está lejos', () => {
    expect(guias(caja(452, 200), [], marco).dx).toBe(-2)
    expect(guias(caja(300, 200), [caja(100, 100)], marco)).toEqual({ dx: 0, dy: 0, lineas: [] })
  })
  it('al estirar solo mira el borde que se mueve', () => {
    expect(guias(caja(98, 300, 105), [caja(100, 100)], marco, 5, { x: ['fin'], y: [] })).toMatchObject({ dx: -3, dy: 0 })
  })
})

describe('divisor', () => {
  it('lo de cada parte sigue a su parte', () => {
    const f = crearFormulario('frm', 'F')
    const lados = { izquierda: true, arriba: true, derecha: true, abajo: false }
    const d = crearControl(f, 'divisor', 0, 0, { nombre: 'div', ancho: 406, alto: 100, vertical: true, division: 200 })
    f.controles.push(d)
    const dentro = (pagina: number, x: number) => crearControl(f, 'boton', x, 10, { nombre: `b${pagina}`, ancho: 180, alto: 30, anclas: { ...lados }, dentro: { id: d.id, pagina } })
    const [a, b] = [dentro(0, 10), dentro(1, 200 + ANCHO_BARRA + 10)]
    f.controles.push(a, b)
    encajar(f, d, { division: 250 })
    expect([a.x, a.ancho, b.x, b.ancho]).toEqual([10, 230, 266, 130])
    encajar(f, d, { ancho: 506 })
    expect([a.ancho, b.x, b.ancho]).toEqual([230, 266, 230])
  })
})

describe('ramas de un árbol', () => {
  const ver = (l: Rama[]): unknown[] => l.map((r) => (r.hijos.length ? [r.texto, ver(r.hijos)] : r.texto))
  it('de líneas con sangría', () => {
    expect(ver(deLineas(['A', '  B', '    C', '  D', '', 'E']))).toEqual([['A', [['B', ['C']], 'D']], 'E'])
  })
  it('de registros, sin perder los que no tienen padre o van en círculo', () => {
    const f = (id: number, dentro: number | null) => ({ id, dentro, nombre: `n${id}` })
    expect(ver(deFilas([f(1, null), f(2, 1), f(3, 99), f(4, 5), f(5, 4)], 'id', 'dentro', (r) => String(r.nombre)))).toEqual([['n1', ['n2']], 'n3', 'n4', 'n5'])
  })
})
