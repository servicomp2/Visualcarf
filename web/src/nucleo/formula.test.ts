import { describe, expect, it } from 'vitest'
import { AYUDA, errorDeFormula, evaluar } from './formula'
import type { Lectura } from './acciones'
import type { Valor } from './modelo'

const datos: Record<string, Valor> = { cantidad: 3, precio: '19.90', iva: 16, nombre: 'Ana', vacio: null, alta: '2024-01-31', activo: true, '$tasa': '36.5' }
const leer = (n: string): Lectura | undefined => (n === 'tbl.total' ? { valor: '1', visible: '1', lista: ['1.5', '2.5', null] } : n in datos ? { valor: datos[n], visible: String(datos[n] ?? '') } : undefined)
const f = (s: string) => evaluar(s, leer)

describe('fórmulas', () => {
  it('calculan con el orden habitual', () => {
    expect(f('={cantidad}*{precio}*(1+{iva}/100)')).toBe('69.252')
    expect(f('= 2 + 3 * 4 ^ 2')).toBe('50')
    expect(f('=-2 + 1,5')).toBe('-0.5')
    expect(f('=100*16%')).toBe('16')
    expect(f('=0,1+0,2')).toBe('0.3')
    expect(f('=10-3-2')).toBe('5')
    expect(f('={$tasa}*2')).toBe('73')
    expect(f('={vacio}+1')).toBe('1')
  })
  it('deciden y comparan', () => {
    expect(f('=SI({cantidad}>=3; "Mucho"; "Poco")')).toBe('Mucho')
    expect(f('=si({cantidad}=0; 1/0; 7)')).toBe('7')
    expect(f('=Y({activo}; {nombre}="ana"; NO(VACIO({nombre})))')).toBe(true)
    expect(f('=O(VACIO({vacio}); 1/0)')).toBe(true)
    expect(f('=SIERROR(1/0; "—")')).toBe('—')
    expect(f('=SIVACIO({vacio}; 5)')).toBe('5')
  })
  it('usan funciones de texto, números y fechas', () => {
    expect(f('=MAYÚSCULAS("ñandú") & "-" & RELLENAR({cantidad}; 4; "0")')).toBe('ÑANDÚ-0003')
    expect(f('=EXTRAER("abcdef";2;3) & IZQUIERDA("xy";1) & DERECHA("xyz";2)')).toBe('bcdxyz')
    expect(f('=REDONDEAR(1,005;2)')).toBe('1.01')
    expect(f('=REDONDEAR(-2,5)')).toBe('-3')
    expect(f('=SUMARMESES({alta};1)')).toBe('2024-02-29')
    expect(f('=SUMARDIAS("2024-12-31";1)')).toBe('2025-01-01')
    expect(f('=SUMARMESES("31/01/2026";1)')).toBe('2026-02-28')
    expect(f('="31/12/2026" + 1')).toBe('2027-01-01')
    expect(f('="2026-12-31 10:00" - 1')).toBe('2026-12-30 10:00:00')
    expect(f('="31/12/2026" - "2026-12-01"')).toBe('30')
    expect(f('="31/12/2026" = "2026-12-31"')).toBe(true)
    expect(f('="1/2/2026" > "31/1/2026"')).toBe(true)
    expect(f('=MAXIMO("1/2/2026"; "31/1/2026")')).toBe('2026-02-01')
    expect(f('=DIAS({alta};"2024-02-29")')).toBe('29')
    expect(f('=SUMA({tbl.total};1)')).toBe('5')
    expect(f('=PROMEDIO({tbl.total}) + CONTAR({tbl.total})')).toBe('4')
  })
  it('explican lo que está mal', () => {
    expect(errorDeFormula('=1+')).toContain('incompleta')
    expect(errorDeFormula('=(1+2')).toContain('Falta «)»')
    expect(errorDeFormula('=total*2')).toContain('{total}')
    expect(errorDeFormula('=NADA(1)')).toContain('No existe la función')
    expect(errorDeFormula('=SI(1)')).toContain('SI(condición')
    expect(errorDeFormula('=1 2')).toContain('fuera de sitio')
    expect(errorDeFormula('=1 @ 2')).toContain('@')
    expect(() => f('={otro}')).toThrow('No existe el dato «otro»')
    expect(() => f('=1/0')).toThrow('entre cero')
    expect(AYUDA.flatMap(([, l]) => l).length).toBeGreaterThan(35)
  })
})
