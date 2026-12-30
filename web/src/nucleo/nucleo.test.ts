import { describe, expect, it } from 'vitest'
import { agregarCampo, generarPantallas, revisar, tablasUsadas } from './generador'
import { estirar, mover, posicion } from './geometria'
import { aArchivo, aTitulo, crearControl, crearFormulario, type Columna, type Proyecto, type Tabla } from './modelo'

const col = (nombre: string, extra: Partial<Columna> = {}): Columna => ({
  nombre, tipo: 'texto', obligatoria: false, clave: false, automatica: false, referencia: null, ...extra,
})
const id = col('id', { tipo: 'entero', clave: true, automatica: true })
const clientes: Tabla = { nombre: 'clientes', columnas: [id, col('nombre', { obligatoria: true }), col('activo', { tipo: 'booleano' }), col('notas', { tipo: 'texto_largo' })] }
const ventas: Tabla = { nombre: 'ventas', columnas: [id, col('cliente', { tipo: 'entero', referencia: 'clientes' }), col('fecha', { tipo: 'fecha' })] }
const suelta: Tabla = { nombre: 'suelta', columnas: [col('x', { tipo: 'otro', nativo: 'BLOB' })] }
const tablas = [clientes, suelta, ventas]
const proyecto = (): Proyecto => ({
  formato: 1, id: 'p', nombre: 'P', version: '1.0.0', tema: { acento: '#005961', modo: 'claro' },
  conexion: { motor: 'sqlite', archivo: 'datos.db' }, inicio: null, formularios: [],
})

describe('geometría', () => {
  const caja = { x: 80, y: 80, ancho: 80, alto: 40 }
  it('estira dejando fijo el lado opuesto', () => {
    expect(estirar(caja, 'no', -17, 9)).toEqual({ x: 64, y: 88, ancho: 96, alto: 32 })
    expect(estirar(caja, 'o', 500, 0)).toEqual({ x: 144, y: 80, ancho: 16, alto: 40 })
    expect(estirar(caja, 'se', -500, -500)).toEqual({ x: 80, y: 80, ancho: 16, alto: 16 })
  })
  it('mueve el grupo sin deformarlo en los bordes', () => {
    const [a, b] = mover([caja, { ...caja, x: 101 }], -500, 3)
    expect([a.x, b.x, a.y]).toEqual([0, 21, 80])
  })
  it('ancla a los bordes', () => {
    const f = { ancho: 400, alto: 300 }
    const c = crearControl(crearFormulario('f', 'f'), 'boton', 300, 200, { ancho: 80, alto: 40 })
    expect(posicion(c, f)).toBe('left:300px;width:80px;top:200px;height:40px')
    c.anclas = { izquierda: true, derecha: true, arriba: false, abajo: true }
    expect(posicion(c, f)).toBe('left:300px;right:20px;bottom:60px;height:40px')
  })
})

describe('nombres', () => {
  it('limpia y embellece', () => {
    expect(aArchivo('  Mi Tienda ñandú! ')).toBe('mi-tienda-nandu')
    expect(aTitulo('fecha_alta')).toBe('Fecha alta')
    expect(aTitulo('nombreCliente')).toBe('Nombre cliente')
  })
})

describe('generador', () => {
  it('crea listado y ficha sin avisos', () => {
    const p = proyecto()
    p.formularios.push(...generarPantallas(p, clientes, tablas), ...generarPantallas(p, ventas, tablas))
    expect(p.formularios.map((f) => f.nombre)).toEqual(['frmClientes', 'frmClientesFicha', 'frmVentas', 'frmVentasFicha'])
    expect(revisar(p, tablas)).toEqual([])
    const ficha = p.formularios[1]
    expect(ficha.controles.find((c) => c.campo === 'nombre')).toMatchObject({ tipo: 'texto', nombre: 'txtNombre', obligatorio: true })
    expect(ficha.controles.some((c) => c.campo === 'id')).toBe(false)
    expect(p.formularios[3].controles.find((c) => c.campo === 'cliente')).toMatchObject({ tipo: 'lista', relacion: { tabla: 'clientes', mostrar: 'nombre' } })
    for (const f of p.formularios) {
      expect(new Set(f.controles.map((c) => c.nombre)).size).toBe(f.controles.length)
      for (const c of f.controles) expect(c.x + c.ancho <= f.ancho && c.y + c.alto <= f.alto).toBe(true)
    }
  })
  it('no pisa formularios ni controles existentes', () => {
    const p = proyecto()
    p.formularios.push(...generarPantallas(p, clientes, tablas))
    expect(generarPantallas(p, clientes, tablas).map((f) => f.nombre)).toEqual(['frmClientes2', 'frmClientesFicha2'])
    const f = crearFormulario('f', 'f')
    agregarCampo(f, clientes.columnas[1], tablas, 0, 0)
    expect(agregarCampo(f, clientes.columnas[1], tablas, 0, 80).map((c) => c.nombre)).toEqual(['lblNombre2', 'txtNombre2'])
  })
  it('incluye las tablas relacionadas y solo las usadas', () => {
    const p = proyecto()
    p.formularios.push(...generarPantallas(p, ventas, tablas))
    expect(tablasUsadas(p, tablas).map((t) => t.nombre)).toEqual(['clientes', 'ventas'])
  })
  it('comprueba los gráficos e incluye sus tablas', () => {
    const p = proyecto()
    const f = crearFormulario('frm', 'f')
    const g = crearControl(f, 'grafico', 0, 0, { tabla: 'ventas' })
    f.controles.push(g)
    p.formularios.push(f)
    expect(revisar(p, tablas)).toEqual([`frm.${g.nombre}: elige el campo por el que se agrupa.`])
    g.grafico!.grupo = 'fecha'
    expect(revisar(p, tablas)).toEqual([])
    g.grafico!.calculo = 'sumar'
    expect(revisar(p, tablas)).toHaveLength(1)
    expect(tablasUsadas(p, tablas).map((t) => t.nombre)).toEqual(['clientes', 'ventas'])
  })
  it('avisa de lo que fallaría', () => {
    const p = proyecto()
    const f = crearFormulario('frm', 'f')
    f.controles.push(
      crearControl(f, 'boton', 0, 0, { clic: [{ tipo: 'abrir', formulario: 'nada' }, { tipo: 'guardar' }] }),
      crearControl(f, 'rejilla', 0, 0, { tabla: 'suelta', columnas: [{ campo: 'zz', titulo: 'z' }] }),
    )
    p.formularios.push(f)
    expect(revisar(p, tablas)).toHaveLength(5)
  })
})
