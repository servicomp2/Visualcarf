import { describe, expect, it } from 'vitest'
import { aCsv, aExcel, alistar, aTexto, aWord } from './exportar'
import type { Fila, Tabla } from './modelo'
import { agregarGrupo, crearInforme, desplegar, paginar, type Elemento, type TipoSeccion } from './reporte'

const col = (nombre: string, tipo: Tabla['columnas'][0]['tipo']) => ({ nombre, tipo, obligatoria: false, clave: nombre === 'id', automatica: false, referencia: null })
const t: Tabla = { nombre: 'ventas', columnas: [col('id', 'entero'), col('fecha', 'fecha'), col('zona', 'texto'), col('nota', 'texto'), col('total', 'decimal'), col('pagada', 'booleano')] }
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const filas: Fila[] = [
  { id: 1, fecha: '2026-01-15', zona: 'Sur', nota: '=1+1', total: '1234.5', pagada: true },
  { id: 2, fecha: '2026-02-01', zona: 'Norte & Ñ <x>', nota: 'dice "hola"; adiós', total: '-3', pagada: false },
  { id: 3, fecha: '2026-02-03', zona: 'Sur', nota: '', total: '0.25', pagada: null },
]
let n = 0
function preparar() {
  const r = crearInforme('inf', 'Ventas: enero/febrero', 'ventas')
  const pon = (s: TipoSeccion, tipo: Elemento['tipo'], x: number, extra: Partial<Elemento> = {}) => r.secciones.find((q) => q.tipo === s)!.elementos.push({ id: `e${n++}`, tipo, x, y: 4, ancho: 110, alto: 20, ...extra })
  agregarGrupo(r, { campo: 'zona', periodo: null, descendente: false, repetir: false })
  pon('titulo', 'texto', 0, { texto: 'Ventas', tamano: 24, negrita: true, alto: 40, color: '#005961', ancho: 300 })
  pon('titulo', 'imagen', 600, { imagen: PNG, alto: 40 })
  pon('encabezado', 'recuadro', 0, { ancho: 700, fondo: '#eef4f4' })
  pon('pie', 'imagen', 600, { imagen: PNG })
  pon('pie', 'texto', 0, { texto: 'Página {pagina} de {paginas}' })
  ;['id', 'fecha', 'nota', 'total', 'pagada'].forEach((campo, i) => {
    pon('encabezado', 'texto', i * 120, { texto: { id: 'Número', total: 'Importe' }[campo] ?? campo, negrita: true })
    pon('detalle', 'campo', i * 120, { campo, ...(campo === 'total' && { formato: 'moneda', simbolo: 'Bs' }) })
  })
  pon('grupo', 'texto', 0, { texto: 'Zona {grupo}', cursiva: true })
  pon('pie_grupo', 'total', 360, { campo: 'total', calculo: 'sumar' })
  const d = desplegar(r, { tabla: t, tablas: [t], filas, relacionados: {}, parametros: {}, ahora: new Date(2026, 11, 30) })
  return { d, paginas: paginar(d, (s, tam) => s.length * tam * 0.5) }
}

describe('exportar', () => {
  it('CSV: un registro por línea, con comillas y sin fórmulas', () => {
    const { d } = preparar()
    const l = aCsv(d).split('\r\n')
    expect(l[0]).toBe('\ufeffNúmero;fecha;nota;Importe;pagada')
    expect(l[1]).toMatch(/^2;2026-02-01;"dice ""hola""; adiós";-3;No$/)
    expect(l[2]).toMatch(/^1;2026-01-15;'=1\+1;1234[.,]5;Sí$/)
    expect(l.length).toBe(5)
    expect(aCsv(d, ',').split('\r\n')[2]).toBe("1,2026-01-15,'=1+1,1234.5,Sí")
  })
  it('texto: columnas alineadas', () => {
    const l = aTexto(preparar().paginas).split('\r\n')
    const cabecera = l.find((s) => s.includes('Número'))!
    const uno = l.find((s) => s.includes('=1+1'))!
    expect(uno.indexOf('=1+1')).toBe(cabecera.indexOf('nota'))
    expect(l.at(-1)).toBe('Página 1 de 1')
  })
  it('Excel: números, fechas y textos en su sitio', () => {
    const partes = aExcel(preparar().d)
    const hoja = partes.find((p) => p.ruta.endsWith('sheet1.xml'))!.texto!
    expect(hoja).toContain('<v>46037</v>') // 15/01/2026
    expect(hoja).toContain('<v>1234.5</v>')
    expect(hoja).toContain('Zona Norte &amp; Ñ &lt;x&gt;')
    expect(partes.find((p) => p.ruta === 'xl/workbook.xml')!.texto).toContain('name="Ventas  enero febrero"')
  })
  it('Word: cada imagen se guarda una vez', async () => {
    const { d, paginas } = preparar()
    const { paginas: listas, imagenes } = await alistar(paginas, async (q) => (q.que === 'imagen' ? q.imagen : null))
    expect(imagenes.length).toBe(1)
    const word = aWord(d, listas, imagenes)
    expect(word.find((p) => p.ruta === 'word/document.xml')!.texto!.match(/r:embed="img1"/g)!.length).toBe(2)
  })
})
