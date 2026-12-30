import { describe, expect, it } from 'vitest'
import { enmascarar, esAtajo, estilo, fallo, limpiar } from './formato'
import { contenedorEn, encajar, posicion, redimensionar } from './geometria'
import { colocar, conContenido, crearControl, crearFormulario, seVe, type Control } from './modelo'

const caja = (extra: Partial<Control>) => crearControl(crearFormulario('f', 'f'), 'texto', 0, 0, extra)

describe('formatos', () => {
  it('encaja en la máscara y deja borrar', () => {
    expect(enmascarar('L-00.000.000', 'V12345678')).toBe('V-12.345.678')
    expect(enmascarar('L-00.000.000', 'V-12.345.678')).toBe('V-12.345.678')
    expect(enmascarar('00/00', '12/')).toBe('12')
    expect(enmascarar('00/00', '12')).toBe('12')
    expect(enmascarar('00/00', '1a2b345')).toBe('12/34')
    expect(enmascarar('(000) 0', '(')).toBe('')
  })
  it('filtra según el formato', () => {
    expect(limpiar(caja({ formato: 'solo_numeros' }), 'a1b2-3')).toBe('123')
    expect(limpiar(caja({ formato: 'solo_texto' }), "José O'Hara 3")).toBe("José O'Hara ")
    expect(limpiar(caja({ formato: 'libre', mayusculas: 'mayusculas', largo: 3 }), 'ñandú')).toBe('ÑAN')
  })
  it('explica por qué no vale un valor', () => {
    expect(fallo(caja({ obligatorio: true }), ' ')).toBeTruthy()
    expect(fallo(caja({ formato: 'correo' }), 'ana@x')).toBeTruthy()
    expect(fallo(caja({ formato: 'correo' }), 'ana@x.com')).toBeNull()
    expect(fallo(caja({ formato: 'mascara', mascara: '00/00' }), '12')).toContain('00/00')
    expect(fallo({ ...caja({ minimo: 5 }), tipo: 'numero' }, '4')).toContain('5')
    expect(fallo(caja({ formato: 'correo' }), null)).toBeNull()
    expect(fallo(caja({ obligatorio: true, avisoVacio: 'Falta' }), null)).toBe('Falta')
    expect(fallo(caja({ formato: 'correo', avisoInvalido: 'Mal' }), 'x')).toBe('Mal')
    const regla = caja({ reglas: [{ operador: 'empieza', valor: 'J', texto: 'Con J' }] })
    expect([fallo(regla, 'x', () => false), fallo(regla, 'x', () => true), fallo(regla, '', () => false)]).toEqual(['Con J', null, null])
  })
  it('convierte el aspecto y los atajos', () => {
    expect(estilo(undefined)).toBe('')
    expect(estilo({ colorTexto: '#ff0000', borde: 'doble', negrita: false }, 'help')).toBe('cursor:help;color:#ff0000;font-weight:400;border-style:double;border-width:3px')
    const t = { key: 'N', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }
    expect(esAtajo('Ctrl+N', t)).toBe(true)
    expect(esAtajo('Ctrl+Mayús+N', t)).toBe(false)
    expect(esAtajo('F5', { ...t, key: 'F5' })).toBe(false)
  })
})

describe('contenedores', () => {
  const f = crearFormulario('f', 'f')
  const tab = crearControl(f, 'pestanas', 0, 0)
  const grupo = crearControl(f, 'grupo', 0, 0, { dentro: { id: tab.id, pagina: 1 } })
  const texto = crearControl(f, 'texto', 0, 0, { dentro: { id: grupo.id, pagina: 0 } })
  for (const c of [tab, texto, grupo]) colocar(f, c)
  it('ordena, agrupa y oculta lo que va dentro', () => {
    expect(f.controles.map((c) => c.tipo)).toEqual(['pestanas', 'grupo', 'texto'])
    expect(conContenido(f, [tab.id]).size).toBe(3)
    const ve = (pagina: number, oculto = '') => seVe(f, texto, () => pagina, (c) => c.id !== oculto)
    expect([ve(0), ve(1), ve(1, grupo.id)]).toEqual([false, true, false])
  })
})

describe('anclas dentro de contenedores', () => {
  const f = crearFormulario('f', 'f')
  Object.assign(f, { ancho: 400, alto: 300 })
  const lados = (izquierda: boolean, derecha: boolean) => ({ izquierda, derecha, arriba: true, abajo: false })
  const panel = crearControl(f, 'panel', 200, 0, { ancho: 200, alto: 100, anclas: lados(true, true) })
  const boton = crearControl(f, 'boton', 300, 10, { ancho: 80, alto: 30, anclas: lados(false, true), dentro: { id: panel.id, pagina: 0 } })
  const texto = crearControl(f, 'texto', 210, 50, { ancho: 60, alto: 30, dentro: { id: panel.id, pagina: 0 } })
  f.controles.push(panel, boton, texto)
  it('el contenido sigue a su contenedor en la aplicación', () => {
    expect(posicion(panel, f)).toBe('left:200px;right:0px;top:0px;height:100px')
    expect(posicion(boton, f)).toBe('right:20px;width:80px;top:10px;height:30px')
    const suelto = { ...panel, anclas: lados(false, true) }
    expect(posicion(texto, { ...f, controles: [suelto] })).toBe('right:130px;width:60px;top:50px;height:30px')
  })
  it('y en el diseñador al cambiar la medida', () => {
    redimensionar(f, 500, 300)
    expect([panel.ancho, boton.x, texto.x]).toEqual([300, 400, 210])
    encajar(f, panel, { x: 220, y: 20 })
    expect([boton.x, boton.y, texto.x]).toEqual([420, 30, 230])
    expect(contenedorEn(f, 230, 30, new Set(), () => 0)?.id).toBe(panel.id)
  })
})
