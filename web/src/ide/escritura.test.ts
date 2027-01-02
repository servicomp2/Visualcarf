import { renombrarCampo, renombrarControlEnCodigo, renombrarMiembroEnCodigo, renombrarTabla, renombrarUnidadEnCodigo } from './renombrar'
import { describe, expect, it } from 'vitest'
import { contextoDe } from '../nucleo/codigo/proyecto'
import type { Unidad } from '../nucleo/codigo/traducir'
import { crearFormulario, type Accion, type Columna, type Control, type Proyecto, type Tabla } from '../nucleo/modelo'
import { avisosFunciones, sangradoDeCierre, alSaltar, colorear, escribirEvento, eventosCodigo, renombrarEnCodigo, sugerir } from './escritura'

const control = (nombre: string, tipo: Control['tipo'], extra: Partial<Control> = {}) => ({ id: nombre, nombre, tipo, x: 0, y: 0, ancho: 10, alto: 10, visible: true, activo: true, ...extra }) as Control
const campo = (nombre: string, tipo: Columna['tipo']): Columna => ({ nombre, tipo, obligatoria: false, clave: nombre === 'id', automatica: false, referencia: null })
const tablas: Tabla[] = [{ nombre: 'Clientes', columnas: [campo('id', 'entero'), campo('saldo', 'decimal')] }]
const p = {
  nombre: 'P', formularios: [{ id: 'f', nombre: 'frmUno', titulo: '', ancho: 1, alto: 1, enMenu: true, tabla: null, controles: [control('txtNombre', 'texto'), control('btnUno', 'boton')] }, { id: 'g', nombre: 'frmDos', titulo: '', ancho: 1, alto: 1, enMenu: true, tabla: null, controles: [] }],
} as unknown as Proyecto
const caja: Unidad = { nombre: 'Caja', clase: 'modulo', codigo: 'Public saldo\nPrivate nada\nPublic Function Da()\nEnd Function' }
/** Lo que se sugiere donde está la barra. */
function donde(codigo: string, mas: Unidad[] = [caja]) {
  const posicion = codigo.indexOf('|')
  const u: Unidad = { nombre: 'frmUno', clase: 'formulario', codigo: codigo.replace('|', '') }
  return sugerir(u, posicion, [u, ...mas], contextoDe(p, tablas)).lista.map((s) => s.texto)
}

describe('escribir código', () => {
  it('no pierde ni una letra al colorear', () => {
    const c = 'Private Sub A() \' hola "x"\n  x = "a ""b"" c" & 12.5 \' ñ\nRem todo If\nd = #31/12/2026#\nme.If.b = Len(1)'
    expect(colorear(c).map((l) => l.map((t) => t.t).join('')).join('\n')).toBe(c)
    expect(colorear('If x = "If" Then \' If')[0]).toEqual([{ c: 'palabra', t: 'If' }, { c: '', t: ' x = ' }, { c: 'texto', t: '"If"' }, { c: '', t: ' ' }, { c: 'palabra', t: 'Then' }, { c: '', t: ' ' }, { c: 'comentario', t: "' If" }])
  })
  it('sangra y cierra', () => {
    const al = (s: string) => alSaltar(s.replace('|', ''), s.indexOf('|'))
    expect(al('Private Sub A()|')).toEqual({ sangrado: '    ', cierre: 'End Sub' })
    expect(al('Private Sub A()|\nEnd Sub')).toEqual({ sangrado: '    ', cierre: '' })
    expect(al('Function A()|\nSub B()\nEnd Sub')).toEqual({ sangrado: '    ', cierre: 'End Function' })
    expect(al("    If a Then ' si|").sangrado).toBe('        ')
    expect(al('    If a Then b = 1|').sangrado).toBe('    ')
  })
  it('cambia un nombre solo donde lo es', () => {
    const c = 'Private Sub btnUno_Click()\nbtnUno.Caption = "btnUno" \' btnUno\nMe.btnUno.Visible = x.btnUno\nbtnUnoDos = 1\nEnd Sub'
    expect(renombrarEnCodigo(c, 'btnUno', 'btnOk')).toBe('Private Sub btnOk_Click()\nbtnOk.Caption = "btnUno" \' btnUno\nMe.btnOk.Visible = x.btnUno\nbtnUnoDos = 1\nEnd Sub')
  })
  it('escribe los eventos', () => {
    const e = eventosCodigo(control('mnu', 'menu', { elementos: [{ id: '1', texto: 'Abrir caja', activo: true, acciones: [], hijos: [] }] }))
    expect(e.map((x) => x.rutina)).toEqual(['mnu_AbrirCaja_Click'])
    expect(escribirEvento(eventosCodigo(null)[1])).toBe('Private Function Form_BeforeSave() As Boolean\n    \n    Form_BeforeSave = True\nEnd Function\n')
  })
  it('sugiere lo que tiene cada cosa', () => {
    expect(donde('txtNombre.Te|')).toEqual(['Text', 'ErrorText', 'ToolTipText'])
    expect(donde('Me.txtNombre.SetF|')).toEqual(['SetFocus'])
    expect(donde('Caja.|')).toEqual(['Da', 'saldo'])
    expect(donde('DB.Clien|')).toEqual(['Clientes'])
    expect(donde('DB.Clientes.Whe|')).toEqual(['Where'])
    expect(donde('For Each c In DB.Clientes\nc.sal|')).toEqual(['saldo'])
    expect(donde('Dim c As New Clientes\nc.Sav|')).toEqual(['Save'])
    expect(donde('With txtNombre\n.Tex|')[0]).toBe('Text')
    expect(donde('frmDos.Sh|')).toEqual(['Show'])
    expect(donde('txtN|')).toEqual(['txtNombre'])
    expect(donde('Dim x As Cur|')).toEqual(['Currency'])
    expect(donde('x = MsgB|')).toEqual(['MsgBox'])
  })
  it('calla donde no toca', () => {
    for (const s of ['x = "txtN|', "' txtN|", 'Dim txtN|', 'x = 1.|', '|']) expect(donde(s)).toEqual([])
  })
})

describe('ayudas del editor de código', () => {
  const cierre = (c: string) => sangradoDeCierre(c, c.length)
  it('coloca los finales a la altura de su principio', () => {
    expect(cierre('Sub A()\n    If x Then\n        y = 1\n        End If')).toBe('    ')
    expect(cierre('Sub A()\n    For i = 1 To 3\n        If x Then\n        End If\n        Next')).toBe('    ')
    expect(cierre('Sub A()\n    If x Then\n        y = 1\n        Else')).toBe('    ')
    expect(cierre('Select Case n\n        Case 1')).toBe('    ')
    expect(cierre('    If x Then y = 1\n    Next')).toBe(null)
    expect(cierre('x = 1')).toBe(null)
  })
  it('una palabra completa no se ofrece cambiar por otra', () => {
    const u = { nombre: 'M', clase: 'modulo' as const, codigo: 'If' }
    expect(sugerir(u, 2, [u], { objetos: () => ({}), funciones: {} }).exacta).toBe(true)
    expect(sugerir({ ...u, codigo: 'Ms' }, 2, [u], { objetos: () => ({}), funciones: {} })).toMatchObject({ exacta: false, lista: [{ texto: 'MsgBox' }] })
  })
  it('cambia los nombres en todo el código del proyecto', () => {
    const f = crearFormulario('frmUno', 'Uno')
    const g = crearFormulario('frmDos', 'Dos')
    f.tabla = 'clientes'
    f.codigo = 'Private Sub txtA_Change()\n    txtA.Text = "txtA" & Me.nombre\nEnd Sub'
    g.codigo = 'Sub X()\n    frmUno.txtA.Text = txtA\n    Dim c As clientes\n    c.nombre = otro.nombre\n    Reports.r1.Show\nEnd Sub'
    const p = { formularios: [f, g], modulos: [{ id: 'm', nombre: 'M', clase: 'modulo', codigo: 'Function F()\n    For Each r In DB.clientes\n        F = F & r.nombre\n    Next\nEnd Function' }] } as unknown as Proyecto
    renombrarControlEnCodigo(p, f, 'txtA', 'txtB')
    expect(f.codigo).toBe('Private Sub txtB_Change()\n    txtB.Text = "txtA" & Me.nombre\nEnd Sub')
    expect(g.codigo).toContain('frmUno.txtB.Text = txtA')
    renombrarCampo(p, 'clientes', 'nombre', 'titulo')
    expect(f.codigo).toContain('Me.titulo')
    expect(g.codigo).toContain('c.titulo = otro.nombre')
    expect(p.modulos![0].codigo).toContain('r.titulo')
    renombrarTabla(p, 'clientes', 'personas')
    expect(p.modulos![0].codigo).toContain('In DB.personas')
    expect(g.codigo).toContain('As personas')
    renombrarMiembroEnCodigo(p, 'Reports', 'r1', 'r2')
    renombrarUnidadEnCodigo(p, 'frmUno', 'frmTres')
    expect(g.codigo).toContain('frmTres.txtB.Text')
    expect(g.codigo).toContain('Reports.r2.Show')
  })
  it('avisa de las funciones que ya no están', () => {
    const f = crearFormulario('frmUno', 'Uno')
    const usa = (rutina: string, n: number): Accion => ({ tipo: 'codigo', modulo: 'M', rutina, datos: Array.from({ length: n }, () => ({ nombre: 'x', valor: '1' })), control: '' })
    f.alAbrirse = [usa('F', 1), usa('G', 1), usa('F', 0), usa('P', 0)]
    const p = { formularios: [f], modulos: [{ id: 'm', nombre: 'M', clase: 'modulo', codigo: 'Function F(x)\nEnd Function\nPrivate Sub P()\nEnd Sub' }] } as unknown as Proyecto
    expect(avisosFunciones(p)).toHaveLength(3)
  })
})
