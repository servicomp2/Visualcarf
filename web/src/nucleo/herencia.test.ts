import { describe, expect, it } from 'vitest'
import { revisar } from './generador'
import { antepasados, completar } from './herencia'
import { crearControl, crearFormulario, type Proyecto } from './modelo'

function caso() {
  const base = { ...crearFormulario('frmBase', 'Base'), ancho: 400, alto: 300, tabla: 'clientes', alAbrirse: [{ tipo: 'validar' as const }] }
  base.controles.push(crearControl(base, 'boton', 300, 260, { nombre: 'btnCerrar', ancho: 80, alto: 30, anclas: { izquierda: false, arriba: false, derecha: true, abajo: true } }), crearControl(base, 'menu', 0, 0, { nombre: 'mnuBase' }))
  const hijo = { ...crearFormulario('frmHijo', 'Hijo'), ancho: 600, alto: 500, base: base.id, alAbrirse: [{ tipo: 'refrescar' as const }] }
  hijo.controles.push(crearControl(hijo, 'texto', 10, 10, { nombre: 'txtUno' }))
  return { base, hijo, p: { formularios: [base, hijo], informes: [] } as unknown as Proyecto }
}

describe('herencia de formularios', () => {
  it('lleva los controles a la medida del que hereda y suma las acciones', () => {
    const { base, hijo, p } = caso()
    const c = completar(p, hijo)
    expect(c.controles.map((k) => k.nombre)).toEqual(['btnCerrar', 'mnuBase', 'txtUno'])
    expect([c.controles[0].x, c.controles[0].y]).toEqual([500, 460])
    expect(c.alAbrirse!.map((a) => a.tipo)).toEqual(['validar', 'refrescar'])
    expect([c.titulo, c.tabla]).toEqual(['Hijo', 'clientes'])
    expect([base.controles[0].x, hijo.controles.length]).toEqual([300, 1])
    expect(completar(p, base)).toBe(base)
  })
  it('el menú propio sustituye al heredado', () => {
    const { hijo, p } = caso()
    hijo.controles.push(crearControl(hijo, 'menu', 0, 0, { nombre: 'mnuHijo' }))
    expect(completar(p, hijo).controles.filter((c) => c.tipo === 'menu').map((c) => c.nombre)).toEqual(['mnuHijo'])
  })
  it('un círculo no se queda dando vueltas', () => {
    const { base, hijo, p } = caso()
    Object.assign(base, { base: hijo.id })
    expect(antepasados(p, hijo).map((f) => f.nombre)).toEqual(['frmBase'])
  })
  it('avisa de los nombres repetidos y admite usar los controles heredados', () => {
    const { base, hijo, p } = caso()
    base.tabla = null as never
    base.alAbrirse = []
    hijo.alAbrirse = [{ tipo: 'enfocar', control: base.controles[0].id }] as never
    expect(revisar(p, []).filter((t) => t.startsWith('frmHijo'))).toEqual([])
    hijo.controles[0].nombre = 'btnCerrar'
    expect(revisar(p, []).join()).toContain('frmHijo.btnCerrar: ya hay un control con ese nombre en el formulario del que hereda')
  })
})
