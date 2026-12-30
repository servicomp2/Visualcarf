import { describe, expect, it } from 'vitest'
import { informeDesdeTabla } from './asistenteInforme'
import type { Fila, Tabla } from './modelo'
import { agregarGrupo, anchoUtil, calcular, crearInforme, darFormato, desplegar, paginar, partir, quitarGrupo, type Elemento, type Fuente, type Informe, type Medir, type Pagina, type TipoSeccion } from './reporte'

const col = (nombre: string, tipo: Tabla['columnas'][0]['tipo'], referencia: string | null = null) => ({ nombre, tipo, obligatoria: false, clave: nombre === 'id', automatica: false, referencia })
const ventas: Tabla = { nombre: 'ventas', columnas: [col('id', 'entero'), col('fecha', 'fecha'), col('cliente', 'entero', 'clientes'), col('zona', 'texto'), col('total', 'decimal')] }
const clientes: Tabla = { nombre: 'clientes', columnas: [col('id', 'entero'), col('nombre', 'texto')] }
const medir: Medir = (t, n) => t.length * n * 0.5
let n = 0
const el = (tipo: Elemento['tipo'], extra: Partial<Elemento> = {}): Elemento => ({ id: `e${n++}`, tipo, x: 0, y: 0, ancho: 200, alto: 20, ...extra })
const fuente = (filas: Fila[], extra: Partial<Fuente> = {}): Fuente => ({
  tabla: ventas, tablas: [ventas, clientes], filas, parametros: {}, ahora: new Date(2026, 11, 30, 9, 5),
  relacionados: { clientes: new Map([['1', { id: 1, nombre: 'Ana' }], ['2', { id: 2, nombre: 'Beto' }]]) }, ...extra,
})
const informe = () => crearInforme('infVentas', 'Ventas', 'ventas')
const de = (r: Informe, t: TipoSeccion, nivel?: number) => r.secciones.find((s) => s.tipo === t && (nivel === undefined || s.nivel === nivel))!
const textos = (p: Pagina) => p.trazos.flatMap((t) => (t.que === 'texto' ? [t.texto] : []))
const fila = (id: number, zona: string, total: string, fecha = '2026-01-15', cliente = 1): Fila => ({ id, zona, total, fecha, cliente })

describe('datos del informe', () => {
  it('agrupa, ordena y totaliza por nivel', () => {
    const r = informe()
    agregarGrupo(r, { campo: 'zona', periodo: null, descendente: false, repetir: true })
    agregarGrupo(r, { campo: 'fecha', periodo: 'mes', descendente: true, repetir: false })
    de(r, 'grupo', 0).elementos.push(el('texto', { texto: 'Zona {grupo}' }))
    de(r, 'detalle').elementos.push(el('campo', { campo: 'id' }))
    de(r, 'pie_grupo', 0).elementos.push(el('total', { campo: 'total', calculo: 'sumar' }))
    de(r, 'resumen').elementos.push(el('total', { campo: 'total', calculo: 'sumar' }), el('total', { calculo: 'contar' }))
    r.orden = [{ campo: 'total', descendente: true }]
    const d = desplegar(r, fuente([fila(1, 'Sur', '0.1'), fila(2, 'Norte', '5'), fila(3, 'Sur', '0.2'), fila(4, 'Sur', '9', '2026-02-01')]))
    expect(d.tramos.map((t) => `${t.seccion.tipo}${t.seccion.nivel ?? ''}`)).toEqual([
      'titulo', 'grupo0', 'grupo1', 'detalle', 'pie_grupo1', 'pie_grupo0', 'grupo0', 'grupo1', 'detalle', 'pie_grupo1', 'grupo1', 'detalle', 'detalle', 'pie_grupo1', 'pie_grupo0', 'resumen',
    ])
    expect(d.tramos.filter((t) => t.seccion.tipo === 'detalle').map((t) => t.piezas[0].valor)).toEqual([2, 4, 3, 1])
    expect(d.tramos.filter((t) => t.seccion.tipo === 'grupo' && t.seccion.nivel === 0).map((t) => t.piezas[0].texto)).toEqual(['Zona Norte', 'Zona Sur'])
    expect(d.tramos.filter((t) => t.seccion.tipo === 'pie_grupo' && t.seccion.nivel === 0).map((t) => t.piezas[0].valor)).toEqual([5, 9.3])
    expect(d.tramos.at(-1)!.piezas.map((p) => p.valor)).toEqual([14.3, 4])
    quitarGrupo(r, 0)
    expect(r.secciones.map((s) => s.nivel).filter((k) => k !== undefined)).toEqual([0, 0])
  })
  it('lee tablas relacionadas, fórmulas, acumulados y parámetros', () => {
    const r = informe()
    de(r, 'titulo').elementos.push(el('texto', { texto: 'Desde {desde} · {fecha_x}' }))
    de(r, 'detalle').elementos.push(
      el('campo', { campo: 'cliente', relacion: { tabla: 'clientes', mostrar: 'nombre' } }), el('texto', { texto: '{cliente.nombre} n.º {registro}' }),
      el('formula', { a: '{total}', operacion: '%', b: '16' }), el('formula', { a: '{total}', operacion: '/', b: '0' }), el('total', { campo: 'total', acumulado: true }),
    )
    const d = desplegar(r, fuente([fila(1, 'A', '10'), fila(2, 'A', '20', '2026-01-01', 2)], { parametros: { desde: 'enero' } }))
    expect(d.tramos[0].piezas[0].texto).toBe('Desde enero · {fecha_x}')
    expect(d.tramos[1].piezas.map((p) => p.valor)).toEqual(['Ana', 'Ana n.º 1', 1.6, null, 10])
    expect(d.tramos[2].piezas.map((p) => p.valor)).toEqual(['Beto', 'Beto n.º 2', 3.2, null, 30])
  })
  it('oculta y resalta según condiciones', () => {
    const r = informe()
    const si = (valor: string) => ({ unir: 'todas' as const, lista: [{ control: 'total', operador: 'menor' as const, valor }] })
    de(r, 'detalle').ocultar = si('1')
    de(r, 'detalle').elementos.push(el('campo', { campo: 'total', resaltes: [{ condiciones: si('5'), color: '#ff0000' }] }))
    const d = desplegar(r, fuente([fila(1, 'A', '0.5'), fila(2, 'A', '3'), fila(3, 'A', '8')]))
    expect(d.tramos.filter((t) => t.registro !== undefined).map((t) => [t.piezas[0].valor, t.piezas[0].color])).toEqual([['3', '#ff0000'], ['8', undefined]])
  })
  it('calcula sin errores de decimales', () => {
    expect(calcular('sumar', Array(1000).fill('0.1'))).toBe(100)
    expect(calcular('sumar', ['-1.5', '0.25', null])).toBe(-1.25)
    expect(calcular('promedio', [1, 2, null])).toBe(1.5)
    expect([calcular('minimo', ['10', '9']), calcular('maximo', ['2026-01-02', '2026-03-01']), calcular('maximo', [])]).toEqual(['9', '2026-03-01', null])
  })
  it('da formato a números y fechas', () => {
    const con = (extra: Partial<Elemento>) => el('campo', extra)
    expect(darFormato('-5', 'decimal', con({ formato: 'moneda', simbolo: 'Bs' }))).toMatch(/^-Bs 5[.,]00$/)
    expect(darFormato('12345.678', 'decimal', con({ formato: 'entero' }))).toMatch(/^12.346$/)
    expect(darFormato('2026-01-05', 'fecha', con({ formato: 'fecha_larga' }))).toContain('2026')
    expect(darFormato(null, 'decimal', con({ formato: 'moneda' }))).toBe('')
  })
})

describe('páginas', () => {
  const muchas = (cuantas: number, zona: (i: number) => string = () => 'A') => Array.from({ length: cuantas }, (_, i) => fila(i + 1, zona(i), '1'))
  const base = () => {
    const r = informe()
    de(r, 'encabezado').elementos.push(el('texto', { texto: 'Página {pagina} de {paginas}' }))
    de(r, 'detalle').elementos.push(el('campo', { campo: 'id' }))
    de(r, 'pie').elementos.push(el('total', { campo: 'total' }))
    return r
  }
  it('reparte, repite el encabezado y totaliza por página', () => {
    const p = paginar(desplegar(base(), fuente(muchas(100))), medir)
    expect(p.length).toBe(3)
    expect(p.map((h) => textos(h)[0])).toEqual(['Página 1 de 3', 'Página 2 de 3', 'Página 3 de 3'])
    expect(p.flatMap((h) => textos(h).slice(1, -1))).toEqual(muchas(100).map((q) => String(q.id)))
    expect(p.reduce((s, h) => s + Number(textos(h).at(-1)), 0)).toBe(100)
    for (const h of p) for (const t of h.trazos) expect(t.y).toBeLessThanOrEqual(h.alto - 48)
  })
  it('no deja solo el encabezado de un grupo y lo repite al seguir', () => {
    const r = base()
    agregarGrupo(r, { campo: 'zona', periodo: null, descendente: false, repetir: true })
    de(r, 'grupo').elementos.push(el('texto', { texto: 'G {grupo}' }))
    for (let k = 20; k < 60; k++) {
      const p = paginar(desplegar(r, fuente(muchas(120, (i) => (i < k ? 'A' : 'B')))), medir)
      for (const h of p) {
        const t = textos(h).slice(1, -1)
        expect(t.at(-1)).not.toMatch(/^G /)
        if (t.length) expect(t[0]).toMatch(/^G /)
      }
    }
  })
  it('salta de página por grupo sin dejar hojas en blanco', () => {
    const r = base()
    agregarGrupo(r, { campo: 'zona', periodo: null, descendente: false, repetir: false })
    de(r, 'grupo').saltoAntes = true
    r.secciones = r.secciones.filter((s) => s.tipo !== 'titulo' && s.tipo !== 'resumen')
    expect(paginar(desplegar(r, fuente(muchas(9, (i) => 'ABC'[i % 3]))), medir).length).toBe(3)
  })
  it('un texto que crece empuja lo de debajo y, si no cabe, sigue en otra página', () => {
    const r = informe()
    const largo = Array.from({ length: 400 }, (_, i) => `palabra${i}`).join(' ')
    de(r, 'detalle').elementos.push(el('texto', { texto: largo, crece: true }), el('texto', { texto: 'FIN', y: 24 }))
    const p = paginar(desplegar(r, fuente([fila(1, 'A', '1')])), medir)
    expect(p.length).toBeGreaterThan(1)
    expect(p.flatMap(textos).join(' ')).toBe(`${largo} FIN`)
  })
  it('parte y recorta textos', () => {
    const m = (s: string) => s.length
    expect(partir('uno dos tres', 7, m)).toEqual(['uno dos', 'tres'])
    expect(partir('abcdefgh', 3, m)).toEqual(['abc', 'def', 'gh'])
    expect(partir('a\n\nb', 5, m)).toEqual(['a', '', 'b'])
    const r = informe()
    de(r, 'detalle').elementos.push(el('texto', { texto: 'x'.repeat(100), ancho: 60 }))
    expect(textos(paginar(desplegar(r, fuente([fila(1, 'A', '1')])), medir)[0])).toEqual(['xxxxxxxxx…'])
  })
  it('sin registros sale una página con el título', () => {
    const r = base()
    de(r, 'titulo').elementos.push(el('texto', { texto: 'Ventas' }))
    expect(paginar(desplegar(r, fuente([])), medir).map(textos)).toEqual([['Página 1 de 1', 'Ventas', '0']])
  })
})

describe('informe a partir de una tabla', () => {
  const col = (nombre: string, tipo: string, extra = {}) => ({ nombre, tipo, clave: false, automatica: false, obligatoria: false, unica: false, referencia: null, ...extra }) as never
  const clientes = { nombre: 'clientes', columnas: [col('id', 'entero', { clave: true, automatica: true }), col('nombre', 'texto')] }
  const ventas = { nombre: 'ventas', columnas: [col('id', 'entero', { clave: true, automatica: true }), col('fecha', 'fecha'), col('cliente', 'entero', { referencia: 'clientes' }), col('total', 'decimal')] }
  const encargo = (papel: 'carta' | 'recibo') => ({ nombre: 'infVentas', titulo: 'Ventas', tabla: ventas, campos: ['fecha', 'cliente', 'total'], grupos: [{ campo: 'cliente', periodo: null }], totales: ['total'], papel, horizontal: false, acento: '#005961' })
  it('alinea títulos y totales con su columna y lee la tabla relacionada', () => {
    const i = informeDesdeTabla(encargo('carta'), [clientes, ventas])
    const en = (t: string) => i.secciones.find((s) => s.tipo === t)!.elementos
    const campo = en('detalle').find((e) => e.campo === 'total')!
    const titulo = en('encabezado').find((e) => e.texto === 'Total')!
    const total = en('pie_grupo').find((e) => e.tipo === 'total')!
    expect([titulo.x, titulo.ancho, titulo.alineacion]).toEqual([campo.x, campo.ancho, 'derecha'])
    expect([total.x, total.ancho, total.decimales]).toEqual([campo.x, campo.ancho, 2])
    expect(i.grupos[0].relacion).toEqual({ tabla: 'clientes', mostrar: 'nombre' })
    expect(en('detalle').some((e) => e.campo === 'cliente')).toBe(false)
  })
  it('nada se sale del papel, tampoco en un recibo', () => {
    for (const papel of ['carta', 'recibo'] as const) {
      const i = informeDesdeTabla(encargo(papel), [clientes, ventas])
      for (const s of i.secciones) for (const e of s.elementos) {
        expect(e.x + e.ancho, `${papel} ${s.tipo} ${e.texto ?? e.campo}`).toBeLessThanOrEqual(anchoUtil(i))
        expect(e.y + e.alto).toBeLessThanOrEqual(s.alto)
        expect(e.ancho).toBeGreaterThan(0)
      }
    }
  })
})
