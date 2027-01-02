import { describe, expect, it } from 'vitest'
import { revisar, tablasUsadas } from '../nucleo/generador'
import { crearControl, crearFormulario, type Columna, type Proyecto, type Tabla } from '../nucleo/modelo'
import { crearInforme } from '../nucleo/reporte'
import { agregarFuente, agregarSalida, calculosDe, crearConsulta, nombreConsulta, nombreFuente, quitarFuente, renombrarSalida, sellar } from './consultas'
import { altoCaja, colocarTablas, lineas } from './diagrama'
import { aTabla, deTabla } from './portapapeles'
import { renombrarCampo, renombrarTabla, rolesPorNombre, usosDeTabla } from './renombrar'

const col = (nombre: string, extra: Partial<Columna> = {}): Columna => ({ nombre, tipo: 'texto', obligatoria: false, clave: false, automatica: false, referencia: null, ...extra })
const id = col('id', { tipo: 'entero', clave: true, automatica: true })
const tablas: Tabla[] = [
  { nombre: 'clientes', columnas: [id, col('nombre'), col('ciudad')] },
  { nombre: 'ventas', columnas: [id, col('cliente', { tipo: 'entero', referencia: 'clientes' }), col('fecha', { tipo: 'fecha' }), col('total', { tipo: 'decimal' })] },
  { nombre: 'lineas', columnas: [id, col('venta', { tipo: 'entero', referencia: 'ventas', obligatoria: true })] },
]
const proyecto = (): Proyecto => ({
  formato: 1, id: 'p', nombre: 'P', version: '1.0.0', tema: { acento: '#005961', modo: 'claro' }, conexion: { motor: 'sqlite', archivo: 'd.db' }, inicio: null, formularios: [],
})

describe('consultas', () => {
  it('une las tablas por su relación, en los dos sentidos', () => {
    const c = crearConsulta('q')
    const v = agregarFuente(c, 'ventas', tablas)
    const k = agregarFuente(c, 'clientes', tablas)
    const l = agregarFuente(c, 'lineas', tablas)
    expect(v.union).toBeUndefined()
    // Una venta sin cliente sigue en la consulta.
    expect(k.union).toEqual({ campo: 'id', con: v.id, con_campo: 'cliente', todos: true })
    expect(l.union).toEqual({ campo: 'venta', con: v.id, con_campo: 'id', todos: false })
  })
  it('al quitar una tabla no deja nada suyo', () => {
    const c = crearConsulta('q')
    const k = agregarFuente(c, 'clientes', tablas)
    const v = agregarFuente(c, 'ventas', tablas)
    agregarSalida(c, k.id, 'id')
    agregarSalida(c, v.id, 'id')
    expect(c.campos.map((s) => s.nombre)).toEqual(['id', 'id_ventas'])
    c.orden = [{ nombre: 'id', descendente: false }]
    c.filtros = [{ de: k.id, campo: 'ciudad', operador: 'igual', valor: 'x' }]
    quitarFuente(c, k.id, tablas)
    expect(c).toMatchObject({ fuentes: [{ tabla: 'ventas' }], campos: [{ nombre: 'id_ventas' }], orden: [], filtros: [] })
    expect(c.fuentes[0].union).toBeUndefined()
  })
  it('nombres', () => {
    const c = crearConsulta('q')
    const a = agregarFuente(c, 'clientes', tablas)
    const b = agregarFuente(c, 'clientes', tablas)
    expect([a, b].map((f) => nombreFuente(c, f.id))).toEqual(['clientes (1)', 'clientes (2)'])
    agregarSalida(c, a.id, 'nombre')
    agregarSalida(c, a.id, 'ciudad')
    c.orden = [{ nombre: 'nombre', descendente: true }]
    expect(renombrarSalida(c, c.campos[0], 'Ciudad')).toMatch(/Ya hay/)
    expect(renombrarSalida(c, c.campos[0], 'mal nombre')).toMatch(/letras/)
    expect(renombrarSalida(c, c.campos[0], 'quien')).toBe('')
    expect(c.orden[0].nombre).toBe('quien')
    expect(nombreConsulta('clientes', [], tablas)).toBe('clientes2')
    expect(calculosDe('texto').map(([k]) => k)).toEqual(['contar'])
    expect(calculosDe('fecha').map(([k]) => k)).toEqual(['contar', 'minimo', 'maximo'])
  })
  it('la versión solo crece cuando cambia algo', () => {
    const c = { ...crearConsulta('q'), version: 50 }
    const igual = { ...c, version: 3 }
    const otra = { ...c, limite: 5, version: 3 }
    sellar([c], [igual], 10)
    sellar([c], [otra], 10)
    expect([igual.version, otra.version]).toEqual([50, 51])
  })
  it('sus tablas van con la aplicación y ella no', () => {
    const p = proyecto()
    const c = crearConsulta('resumen')
    agregarFuente(c, 'ventas', tablas)
    p.consultas = [c]
    const todas = [...tablas, { nombre: 'resumen', vista: true, columnas: [col('total')] }]
    const f = crearFormulario('frm', 'F')
    f.controles.push(crearControl(f, 'rejilla', 0, 0, { tabla: 'resumen', columnas: [{ campo: 'total', titulo: 'Total' }] }))
    p.formularios = [f]
    expect(tablasUsadas(p, todas).map((t) => t.nombre)).toEqual(['clientes', 'ventas'])
    expect(revisar(p, todas)).toEqual([])
    f.tabla = 'resumen'
    f.alAbrirse = [{ tipo: 'borrar_registros', tabla: 'resumen', filtro: { unir: 'todas', lista: [] } }]
    expect(revisar(p, todas).filter((a) => a.includes('es una consulta'))).toHaveLength(2)
  })
})

describe('cambiar nombres', () => {
  const lleno = () => {
    const p = proyecto()
    const f = crearFormulario('frm', 'F')
    f.tabla = 'ventas'
    f.controles = [
      crearControl(f, 'lista', 0, 0, { nombre: 'lst', campo: 'cliente', relacion: { tabla: 'clientes', mostrar: 'nombre' } }),
      crearControl(f, 'rejilla', 0, 0, { nombre: 'tbl', tabla: 'clientes', columnas: [{ campo: 'nombre', titulo: 'N', formula: '={nombre}' }], filtro: { unir: 'todas', lista: [{ control: 'nombre', operador: 'igual', valor: '{nombre}' }] } }),
      crearControl(f, 'etiqueta', 0, 0, { nombre: 'nombre', texto: '{nombre} {tbl.nombre} {lst.nombre}' }),
    ]
    f.alAbrirse = [{ tipo: 'por_cada', tabla: 'clientes', filtro: { unir: 'todas', lista: [] }, acciones: [
      { tipo: 'poner', control: '@x', valor: '{clientes.nombre}' },
      { tipo: 'si', condiciones: { unir: 'todas', lista: [{ control: '@clientes.nombre', operador: 'vacio', valor: '' }] }, entonces: [], sino: [] },
      { tipo: 'cambiar_registros', tabla: 'clientes', filtro: { unir: 'todas', lista: [] }, valores: [{ nombre: 'nombre', valor: 'a' }] },
    ] }]
    p.formularios = [f]
    const i = crearInforme('inf', 'I', 'ventas')
    i.secciones[0].elementos = [{ id: 'e', tipo: 'texto', x: 0, y: 0, ancho: 9, alto: 9, texto: '{cliente.nombre} {nombre}' }, { id: 'g', tipo: 'campo', x: 0, y: 0, ancho: 9, alto: 9, campo: 'cliente', relacion: { tabla: 'clientes', mostrar: 'nombre' } }]
    p.informes = [i]
    const c = crearConsulta('q')
    const k = agregarFuente(c, 'clientes', tablas)
    agregarFuente(c, 'ventas', tablas)
    agregarSalida(c, k.id, 'nombre')
    p.consultas = [c]
    p.diagrama = { clientes: { x: 1, y: 2 } }
    return p
  }
  it('una tabla', () => {
    const p = lleno()
    renombrarTabla(p, 'clientes', 'socios')
    expect(JSON.stringify(p)).not.toContain('clientes')
    expect(p.diagrama).toEqual({ socios: { x: 1, y: 2 } })
    expect(JSON.stringify(p.formularios[0].alAbrirse)).toContain('{socios.nombre}')
    expect(usosDeTabla(p, 'socios')).toEqual(['frm', 'inf', 'q'])
  })
  it('un campo, sin tocar lo que solo se llama igual', () => {
    const p = lleno()
    renombrarCampo(p, 'clientes', 'nombre', 'alias', [{ tabla: 'ventas', campo: 'cliente' }])
    const [lst, tbl, eti] = p.formularios[0].controles
    expect(lst.relacion!.mostrar).toBe('alias')
    expect(tbl.columnas![0]).toMatchObject({ campo: 'alias', formula: '={alias}' })
    // El valor cita al control «nombre», no al campo.
    expect(tbl.filtro!.lista[0]).toMatchObject({ control: 'alias', valor: '{nombre}' })
    expect(eti.texto).toBe('{nombre} {tbl.alias} {lst.nombre}')
    const acciones = JSON.stringify(p.formularios[0].alAbrirse)
    for (const s of ['{clientes.alias}', '@clientes.alias', '"nombre":"alias"']) expect(acciones).toContain(s)
    expect(p.informes![0].secciones[0].elementos[0].texto).toBe('{cliente.alias} {nombre}')
    expect(p.informes![0].secciones[0].elementos[1].relacion!.mostrar).toBe('alias')
    // La columna del resultado conserva su nombre.
    expect(p.consultas![0].campos[0]).toMatchObject({ campo: 'alias', nombre: 'nombre' })
  })
  it('un campo que une una consulta y que lleva un control', () => {
    const p = lleno()
    renombrarCampo(p, 'ventas', 'cliente', 'socio')
    expect(p.formularios[0].controles[0].campo).toBe('socio')
    expect(p.consultas![0].fuentes[1].union!.campo).toBe('socio')
    expect(p.informes![0].secciones[0].elementos[0].texto).toBe('{socio.nombre} {nombre}')
  })
})

describe('portapapeles', () => {
  it('lee lo que copia Excel', () => {
    expect(deTabla('a\tb\r\nc\t\r\n')).toEqual([['a', 'b'], ['c', '']])
    expect(deTabla('"uno\ndos ""x"""\t2')).toEqual([['uno\ndos "x"', '2']])
    expect(deTabla('"Sol" S.A.\t1')).toEqual([['"Sol" S.A.', '1']])
    expect(deTabla('solo')).toEqual([['solo']])
  })
  it('ida y vuelta', () => {
    const t = [['a\tb', '"c"'], ['d\ne', '']]
    expect(deTabla(aTabla(t))).toEqual(t)
  })
})

describe('diagrama', () => {
  it('coloca cada tabla tras las que usa, sin taparse', () => {
    const s = colocarTablas(tablas)
    expect(s.clientes.x).toBeLessThan(s.ventas.x)
    expect(s.ventas.x).toBeLessThan(s.lineas.x)
    const sueltas = [1, 2, 3].map((n): Tabla => ({ nombre: `t${n}`, columnas: [id, col('a')] }))
    const y = sueltas.map((t) => colocarTablas(sueltas)[t.nombre].y)
    expect(y[1]).toBeGreaterThanOrEqual(y[0] + altoCaja(sueltas[0]))
    expect(y[2]).toBeGreaterThanOrEqual(y[1] + altoCaja(sueltas[1]))
    // Las que ya se movieron se quedan donde están.
    expect(colocarTablas(tablas, { ventas: { x: 5, y: 900 } }).ventas).toEqual({ x: 5, y: 900 })
  })
  it('admite tablas que dependen entre ellas', () => {
    const a: Tabla = { nombre: 'a', columnas: [id, col('b', { referencia: 'b' }), col('padre', { referencia: 'a' })] }
    const b: Tabla = { nombre: 'b', columnas: [id, col('a', { referencia: 'a' })] }
    expect(lineas([a, b], colocarTablas([a, b]))).toHaveLength(3)
  })
})

it('los roles pasan de su clave a su nombre al abrir un proyecto', () => {
  const p = {
    roles: [{ id: 'k7', nombre: 'Ventas', formularios: {} }],
    formularios: [{
      codigo: 'If Application.Role = "admin" Then x = "admin"',
      alAbrir: [{ tipo: 'si', condiciones: { unir: 'todas', lista: [{ control: '@rol', operador: 'igual', valor: 'admin' }, { control: '@rol', operador: 'distinto', valor: 'k7' }, { control: 'c1', operador: 'igual', valor: 'admin' }] } }],
      texto: '=SI({rol} = "admin"; "admin"; "otro")',
    }],
  }
  const antes = JSON.stringify(p)
  rolesPorNombre(p as never)
  expect(JSON.stringify(p)).toBe(antes.replace('Role = \\"admin', 'Role = \\"Administración').replace('"valor":"admin"', '"valor":"Administración"').replace('"valor":"k7"', '"valor":"Ventas"').replace('{rol} = \\"admin', '{rol} = \\"Administración'))
  const una = JSON.stringify(p)
  rolesPorNombre(p as never)
  expect(JSON.stringify(p)).toBe(una)
})
