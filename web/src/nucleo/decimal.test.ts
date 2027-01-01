import { describe, expect, it } from 'vitest'
import { absoluto, cadena, comparar, Decimal, dividir, encajar, escribir, fijo, leerNumero, modoDe, multiplicar, negar, piso, potencia, raiz, redondear, restar, resto, sumar, truncar, type Modo, type Num } from './decimal'

const n = (s: string) => leerNumero(s)!
const da = (x: Num) => x.toString()

describe('cálculo decimal', () => {
  it('no tiene los fallos del punto flotante', () => {
    expect(sumar(0.1, 0.2)).toBe(0.3)
    expect(restar(0.3, 0.1)).toBe(0.2)
    expect(multiplicar(1.1, 1.1)).toBe(1.21)
    expect(multiplicar(4.35, 100)).toBe(435)
    expect(restar(1, 0.9)).toBe(0.1)
    expect(resto(1, 0.1)).toBe(0)
    expect(dividir(0.3, 0.1)).toBe(3)
    let s: Num = 0
    for (let i = 0; i < 10_000; i++) s = sumar(s, 0.01)
    expect(s).toBe(100)
  })
  it('conserva todas las cifras', () => {
    expect(da(sumar(n('99999999999999999999999999999999.99'), 0.01))).toBe('100000000000000000000000000000000')
    expect(da(multiplicar(n('123456789012345678.1234'), n('98765432109876543.21')))).toBe(new Decimal(1234567890123456781234n * 9876543210987654321n, 6).toString())
    expect(da(sumar(9007199254740991, 2))).toBe('9007199254740993')
    expect(da(n('1e21'))).toBe('1000000000000000000000')
    expect(n('1e-7')).toBe(1e-7)
    expect(cadena(1e-7)).toBe('0.0000001')
  })
  it('redondea como a mano, también los negativos', () => {
    const casos: [number, number, number][] = [[1.005, 2, 1.01], [2.675, 2, 2.68], [-1.005, 2, -1.01], [2.5, 0, 3], [-2.5, 0, -3], [0.5, 0, 1], [1.45, 1, 1.5], [1234.5, -2, 1200], [1.2, 5, 1.2], [1250, -2, 1300]]
    for (const [x, d, r] of casos) expect(redondear(x, d)).toBe(r)
    expect([fijo(1.005, 2), fijo(-0.001, 2), fijo(3, 2), fijo(2.5, 0)]).toEqual(['1.01', '0.00', '3.00', '3'])
    expect([truncar(-2.7), piso(-2.1), piso(2.9), piso(-2)]).toEqual([-2, -3, 2, -2])
  })
  it('tiene los modos de redondeo de COBOL', () => {
    const valores = [2.5, -2.5, 3.5, 2.1, -2.1, 2.9]
    const con = (m: Modo) => valores.map((v) => redondear(v, 0, m))
    expect(con('normal')).toEqual([3, -3, 4, 2, -2, 3])
    expect(con('par')).toEqual([2, -2, 4, 2, -2, 3])
    expect(con('cortar')).toEqual([2, -2, 3, 2, -2, 2])
    expect(con('alejar')).toEqual([3, -3, 4, 3, -3, 3])
    expect(con('arriba')).toEqual([3, -2, 4, 3, -2, 3])
    expect(con('abajo')).toEqual([2, -3, 3, 2, -3, 2])
    expect(redondear(2.25, 2, 'exacto')).toBe(2.25)
    expect(() => redondear(2.255, 2, 'exacto')).toThrow('más decimales')
    expect(() => modoDe('raro')).toThrow('no es una forma')
  })
  it('un dato con medida avisa si no cabe', () => {
    expect([encajar(99999999.994, 10, 2), encajar(-1.005, 10, 2), encajar(0.999, 3, 3)]).toEqual([99999999.99, -1.01, 0.999])
    expect(() => encajar(99999999.995, 10, 2)).toThrow('8 cifras enteras y 2 decimales')
    expect(() => encajar(-10, 1, 0)).toThrow('1 cifra entera')
  })
  it('lo que no termina no se nota al volver', () => {
    const tercio = dividir(1, 3)
    expect(comparar(multiplicar(tercio, 3), 1)).toBe(0)
    expect(cadena(multiplicar(tercio, 3))).toBe('1')
    expect(cadena(tercio)).toBe('0.333333333333333333')
    expect(comparar(multiplicar(raiz(2), raiz(2)), 2)).toBe(0)
    expect([raiz(144), raiz(0.25), raiz(0)]).toEqual([12, 0.5, 0])
    expect(raiz(2).toString()).toBe('1.4142135623730950488016887242096980785696718753769')
  })
  it('eleva con las mismas cifras', () => {
    expect([potencia(2, 10), potencia(2, -1), potencia(-2, 3), potencia(0, 0), potencia(1.1, 2)]).toEqual([1024, 0.5, -8, 1, 1.21])
    expect(potencia(8, dividir(1, 3))).toBe(2)
    expect(potencia(2, 0.5).toString()).toBe('1.41421356237309504880168872420969807857')
    // El interés mensual equivalente al 12 % anual.
    const mes = potencia(1.12, dividir(1, 12))
    expect(comparar(redondear(potencia(mes, 12), 30), 1.12)).toBe(0)
    expect(potencia(1000000, 1.5)).toBe(1e9)
  })
  it('avisa en vez de dar un resultado falso', () => {
    expect(() => dividir(1, 0)).toThrow('entre cero')
    expect(() => potencia(0, -1)).toThrow('entre cero')
    expect(() => raiz(-1)).toThrow('negativo')
    expect(() => potencia(-8, 0.5)).toThrow('negativo')
    expect(() => potencia(10, 60)).toThrow('demasiado grande')
    expect(() => potencia(10, 99999)).toThrow('demasiado grande')
    expect([leerNumero('abc'), leerNumero(''), leerNumero('.'), leerNumero('1,5')]).toEqual([null, null, null, null])
  })
  it('coincide con la aritmética entera en miles de operaciones al azar', () => {
    let semilla = 7
    const azar = (m: number) => (semilla = (semilla * 48271) % 2147483647) % m
    const uno = () => {
      const c = azar(7)
      const v = BigInt(azar(1e9)) * BigInt(azar(1e9)) * (azar(2) ? 1n : -1n)
      return { v: v * 10n ** BigInt(8 - c), x: n(new Decimal(v, c).toString()) }
    }
    for (let i = 0; i < 3000; i++) {
      const [a, b] = [uno(), uno()]
      const igual = (r: Num, v: bigint, e: number) => {
        const s = new Decimal(v, e).toString().replace(/\.?0+$/, '')
        if (da(r) !== (s === '-0' ? '0' : s) && comparar(r, n(new Decimal(v, e).toString())) !== 0) throw new Error(`${a.x} ${b.x}: ${r} y no ${s}`)
      }
      igual(sumar(a.x, b.x), a.v + b.v, 8)
      igual(restar(a.x, b.x), a.v - b.v, 8)
      igual(multiplicar(a.x, b.x), a.v * b.v, 16)
      expect(comparar(a.x, b.x)).toBe(a.v < b.v ? -1 : a.v > b.v ? 1 : 0)
      if (b.v) expect(comparar(multiplicar(dividir(a.x, b.x), b.x), a.x)).toBe(0)
      expect(signoBien(a.x, a.v)).toBe(true)
    }
  })
  it('se escribe con los separadores de la persona', () => {
    const llano = (s: string) => s.replace(/[^\d-]/g, '')
    expect(llano(escribir(n('12345678901234567890.125'), 2))).toBe('1234567890123456789013')
    expect(llano(escribir(1.5, 0, 6))).toBe('15')
    expect(escribir(7, 0, 0, false, 4)).toBe('0007')
    expect(escribir(-0.001, 2)).toMatch(/^0[.,]00$/)
  })
})
const signoBien = (x: Num, v: bigint) => comparar(absoluto(x), x) === (v < 0n ? 1 : 0) && comparar(negar(negar(x)), x) === 0
