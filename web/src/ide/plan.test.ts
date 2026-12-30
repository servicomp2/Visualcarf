import { describe, expect, it } from 'vitest'
import esquema from '../../../ide/src/ia/plan.schema.json'
import { revisar } from '../nucleo/generador'
import { CATALOGO, type Proyecto } from '../nucleo/modelo'
import { comprobar, contexto, describir, tablaDe, type Operacion } from './plan'

const proyecto = (): Proyecto => ({
  formato: 1, id: 'p', nombre: 'P', version: '1', tema: { acento: '#005961', modo: 'claro' },
  conexion: { motor: 'postgres', servidor: 'secreto.local', puerto: 1, base: 'b', usuario: 'usuario_x', cifrado: false }, inicio: null, formularios: [],
})
const campo = (nombre: string, tipo: 'texto' | 'decimal' | 'fecha' | 'entero' = 'texto', relacion = '') => ({ nombre, tipo, obligatorio: false, relacion })
const control = (o: object): Operacion => ({
  op: 'agregar_control', formulario: 'frmPanel', tipo: 'boton', nombre: '', x: 24, y: 24, ancho: 120, alto: 32, texto: '', campo: '', tabla: '', estilo: 'normal',
  estirar: false, abrir: '', acciones: [], grafico: { forma: 'barras', grupo: '', periodo: '', calculo: 'contar', campo: '' }, ...o,
}) as Operacion
const plan: Operacion[] = [
  { op: 'crear_tabla', nombre: 'clientes', campos: [campo('nombre'), campo('id', 'entero')] },
  { op: 'crear_tabla', nombre: 'ventas', campos: [campo('cliente', 'texto', 'clientes'), campo('fecha', 'fecha'), campo('total', 'decimal')] },
  { op: 'agregar_campo', tabla: 'clientes', campo: { ...campo('correo'), obligatorio: true } },
  { op: 'generar_pantallas', tabla: 'clientes' },
  { op: 'generar_pantallas', tabla: 'ventas' },
  { op: 'crear_formulario', nombre: 'frmPanel', titulo: 'Resumen', tabla: '', en_menu: true, ancho: 400, alto: 300 },
  control({ tipo: 'grafico', x: 24, y: 24, ancho: 600, alto: 280, texto: 'Por mes', tabla: 'ventas', grafico: { forma: 'lineas', grupo: 'fecha', periodo: 'mes', calculo: 'sumar', campo: 'total' } }),
  control({ y: 320, texto: 'Nueva venta', estilo: 'principal', acciones: [{ tipo: 'abrir', formulario: 'frmVentasFicha', texto: '' }] }),
  { op: 'cambiar_tema', acento: '#7a3e00', modo: 'oscuro' },
]

describe('plan de la IA', () => {
  it('construye una aplicación completa sin avisos', () => {
    const original = proyecto()
    const p = comprobar(original, [], plan)
    expect(original.formularios).toEqual([])
    expect(p.formularios.map((f) => f.nombre)).toEqual(['frmClientes', 'frmClientesFicha', 'frmVentas', 'frmVentasFicha', 'frmPanel'])
    const panel = p.formularios[4]
    expect(panel.ancho).toBe(648)
    expect(panel.controles[1].clic).toEqual([{ tipo: 'abrir', formulario: p.formularios[3].id }])
    const t1 = tablaDe(plan[0] as never, [])
    const t2 = tablaDe(plan[1] as never, [t1])
    expect(t1.columnas.map((c) => c.nombre)).toEqual(['id', 'nombre'])
    expect(t2.columnas[1]).toMatchObject({ tipo: 'entero', referencia: 'clientes' })
    t1.columnas.push({ ...t1.columnas[1], nombre: 'correo' })
    expect(revisar(p, [t1, t2])).toEqual([])
    for (const o of plan) expect(describir(o)).not.toContain('undefined')
  })
  it('rechaza el plan entero si un paso no es posible', () => {
    const malos: [Operacion, RegExp][] = [
      [{ op: 'generar_pantallas', tabla: 'nada' }, /Paso 10.*no existe/],
      [{ op: 'crear_tabla', nombre: 'x; drop', campos: [] }, /válido/],
      [{ op: 'crear_tabla', nombre: 'Ventas', campos: [] }, /Ya existe/],
      [control({ tipo: 'texto', campo: 'nombre' }), /no tiene tabla/],
      [control({ tipo: 'grafico', tabla: 'ventas', grafico: { forma: 'barras', grupo: 'fecha', periodo: '', calculo: 'sumar', campo: 'fecha' } }), /numérico/],
      [control({ x: -5 }), /medida x/],
      [{ op: 'cambiar_tema', acento: 'red;', modo: 'claro' }, /color/],
      [{ op: 'borrar_todo' } as never, /desconocida/],
    ]
    for (const [o, error] of malos) expect(() => comprobar(proyecto(), [], [...plan, o])).toThrow(error)
  })
  it('no envía datos de conexión', () => {
    const texto = JSON.stringify(contexto(comprobar(proyecto(), [], plan), [], 'frmPanel'))
    expect(texto).not.toMatch(/secreto|usuario_x/)
    expect(texto).toContain('frmVentasFicha')
  })
  it('el esquema coincide con los controles que existen', () => {
    const agregar = esquema.properties.operaciones.items.anyOf.find((o) => o.properties.op.enum[0] === 'agregar_control')!
    expect([...agregar.properties.tipo!.enum].sort()).toEqual(Object.keys(CATALOGO).sort())
    expect(Object.keys(control({})).sort()).toEqual([...agregar.required].sort())
  })
})
