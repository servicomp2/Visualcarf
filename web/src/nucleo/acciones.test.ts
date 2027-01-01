import { describe, expect, it } from 'vitest'
import {
  aNumero, cambiarControles, componer, Corte, ejecutar, Fallo, listaEn, mover, numerar, probar, renombrarEnTextos, valorDeTexto, variablesDe, VUELTAS,
  type Ambito, type Entorno, type Lectura,
} from './acciones'
import { revisar } from './generador'
import { crearControl, crearFormulario, type Accion, type Condiciones, type Operador, type Procedimiento, type Proyecto, type Valor } from './modelo'

const si = (control: string, operador: Operador, valor = ''): Condiciones => ({ unir: 'todas', lista: [{ control, operador, valor }] })
const pon = (v: string, valor: string): Accion => ({ tipo: 'poner', control: `@${v}`, valor })
const anota = (texto: string): Accion => ({ tipo: 'notificar', texto, clase: 'exito' })

/** Un formulario de mentira que apunta lo que se le pide. */
function entorno(datos: Record<string, Valor> = {}, respuestas: (boolean | string | null)[] = [], procedimientos: Procedimiento[] = []) {
  const notas: string[] = []
  const leer = (n: string, a: Ambito): Lectura | undefined => {
    const [t, k] = n.split('.')
    const v = n === 'error' ? a.error : n === 'vuelta' ? a.vuelta : n === 'afectados' ? a.afectados : a.parametros && n in a.parametros ? a.parametros[n].valor : k ? a.filas?.[t]?.[k] : datos[n]
    return v === undefined ? undefined : { valor: v as Valor, visible: String(v ?? '') }
  }
  const e: Entorno = {
    leer,
    valor: (d, a) => leer(d.replace('@', ''), a)?.valor ?? null,
    motivo: (c) => (datos[c] ? null : 'mal'),
    poner: (d, l) => void (datos[d.replace('@', '')] = l.valor),
    filas: async (t, c) => (notas.push(`leer ${t} ${c.map((k) => k.valor)}`), [{ n: 1 }, { n: 2 }, { n: 3 }]),
    preguntar: async () => respuestas.shift() as boolean,
    pedir: async () => respuestas.shift() as string | null,
    hacer: async (a) => {
      if (a.tipo === 'guardar') throw new Fallo('sin conexión')
      if ('texto' in a) notas.push(a.texto)
    },
    vive: () => true,
    datos: () => ({
      insertar: async (t, v) => (notas.push(`crear ${t} ${JSON.stringify(v)}`), { ...v, id: 7 }),
      actualizar: async (t, k, v) => (notas.push(`cambiar ${t} ${k} ${JSON.stringify(v)}`), v),
      eliminar: async (t, k) => void notas.push(`borrar ${t} ${k}`),
      calcular: async () => '12.50',
    }),
    enLote: async (a, f) => {
      if (a.lote) return f(a)
      notas.push('iniciar')
      try {
        const v = await f({ ...a, lote: {} as Ambito['lote'] })
        notas.push('confirmar')
        return v
      } catch (x) {
        notas.push('deshacer')
        throw x
      }
    },
    clave: () => 'n',
    paraCampo: (_, __, l) => l.valor,
    procedimiento: (id) => procedimientos.find((q) => q.id === id),
    codigo: async (m, r, d) => (notas.push(`${m}.${r}(${d.join()})`), { valor: 42, visible: '42' }),
  }
  return { e, datos, notas }
}

describe('comparaciones', () => {
  it.each<[Operador, Valor, Valor, boolean]>([
    ['vacio', '  ', '', true], ['vacio', null, '', true], ['vacio', 0, '', false], ['no_vacio', 'a', '', true],
    ['igual', 'ANA', 'ana', true], ['igual', 'ana', 'aná', false], ['igual', 10, '10,0', true], ['igual', '0414', '414', false], ['igual', '', '', true], ['distinto', 'a', 'b', true],
    ['mayor', '10', '9', true], ['mayor', '9', '10', false], ['menor', null, '5', false], ['mayor_igual', '5', '5', true], ['menor_igual', '-2', '-1,5', true],
    ['contiene', 'Caracas', 'ACA', true], ['no_contiene', 'Caracas', 'x', true], ['empieza', 'J-123', 'j-', true], ['termina', 'a.pdf', '.PDF', true],
    ['marcado', true, '', true], ['no_marcado', null, '', true], ['igual', false, 'no', true], ['igual', true, 'sí', true],
    ['igual', '2026-12-30', 'hoy', true], ['menor', '2026-12-29', 'hoy', true], ['mayor', '2027-01-02', '30/12/2026', true], ['igual', '2026-12-30T08:15', '2026-12-30', true], ['mayor', '2026-12-30T08:15', '2026-12-30T08:00', true],
  ])('%s %j %j', (op, a, b, r) => expect(probar(op, a, b, '2026-12-30')).toBe(r))

  it('entiende los números como se escriben', () => {
    expect(['1.234,5', '1234.5', '0,16', '', ' 7 '].map(aNumero)).toEqual([1234.5, 1234.5, 0.16, 0, 7])
    expect(() => aNumero('doce')).toThrow('doce')
  })
  it('compone textos y conserva los valores', () => {
    const leer = (n: string) => (n === 'f' ? { valor: '2026-01-02', visible: '2 ene 2026' } : undefined)
    expect(componer('Día {f}, {nada}', leer)).toBe('Día 2 ene 2026, {nada}')
    expect([valorDeTexto('{f}', leer), valorDeTexto('a {f}', leer)]).toEqual(['2026-01-02', 'a 2 ene 2026'])
  })
})

describe('registros, procedimientos y transacciones', () => {
  const todas: Condiciones = { unir: 'todas', lista: [] }
  it('crea, cambia, borra y cuenta en cualquier tabla', async () => {
    const { e, notas, datos } = entorno({ quita: 1 })
    await ejecutar([
      { tipo: 'crear_registro', tabla: 'ventas', valores: [{ nombre: 'total', valor: '={quita} * 5' }], control: '@nuevo' },
      { tipo: 'cambiar_registros', tabla: 'productos', filtro: todas, valores: [{ nombre: 'n', valor: '={productos.n} - {quita}' }] },
      anota('{afectados}'),
      { tipo: 'borrar_registros', tabla: 'productos', filtro: si('n', 'mayor', '{quita}') },
      { tipo: 'cuenta', tabla: 'ventas', filtro: todas, calculo: 'sumar', campo: 'total', control: '@suma' },
    ], e)
    expect(notas.filter((n) => !n.startsWith('leer'))).toEqual([
      'crear ventas {"total":"5"}', 'iniciar', 'cambiar productos 1 {"n":"0"}', 'cambiar productos 2 {"n":"1"}', 'cambiar productos 3 {"n":"2"}', 'confirmar', '3',
      'iniciar', 'borrar productos 1', 'borrar productos 2', 'borrar productos 3', 'confirmar',
    ])
    expect(String(datos.suma)).toBe('12.5')
  })
  it('guarda todo o nada', async () => {
    const { e, notas } = entorno()
    await ejecutar([{ tipo: 'transaccion', acciones: [{ tipo: 'borrar_registros', tabla: 't', filtro: todas }, { tipo: 'guardar' }], error: [anota('falló: {error}')] }], e)
    // Lo de dentro usa la misma transacción: solo hay una.
    expect(notas.filter((n) => /iniciar|confirmar|deshacer|falló/.test(n))).toEqual(['iniciar', 'deshacer', 'falló: sin conexión'])
    const { e: otro, notas: suyas } = entorno()
    await ejecutar([{ tipo: 'repetir', veces: '3', acciones: [{ tipo: 'transaccion', acciones: [anota('x'), { tipo: 'romper' }], error: [] }] }], otro)
    expect(suyas).toEqual(['iniciar', 'x', 'confirmar'])
  })
  it('usa procedimientos con datos y resultado', async () => {
    const iva: Procedimiento = { id: 'p1', nombre: 'Iva', parametros: ['base'], acciones: [{ tipo: 'devolver', valor: '={base} * 0,16' }, anota('no llega')] }
    const eterno: Procedimiento = { id: 'p2', nombre: 'Eterno', parametros: [], acciones: [{ tipo: 'llamar', procedimiento: 'p2', datos: [], control: '' }] }
    const { e, notas, datos } = entorno({ total: '200' }, [], [iva, eterno])
    await ejecutar([{ tipo: 'llamar', procedimiento: 'p1', datos: [{ nombre: 'base', valor: '{total}' }], control: '@r' }, anota('sigue')], e)
    expect([String(datos.r), notas]).toEqual(['32', ['sigue']])
    await expect(ejecutar([{ tipo: 'llamar', procedimiento: 'p2', datos: [], control: '' }], e)).rejects.toThrow('sin terminar')
  })
  it('numera igual que se lee en el editor', () => {
    const f = crearFormulario('f', 'f')
    f.alAbrirse = [anota('a'), { tipo: 'si', condiciones: todas, entonces: [anota('b')], sino: [anota('c'), { tipo: 'repetir', veces: '1', acciones: [anota('d')] }] }]
    const p = { formularios: [f], procedimientos: [{ id: 'q', nombre: 'q', parametros: [], acciones: [anota('e')] }] } as unknown as Proyecto
    expect(numerar(p).map((s) => s.n)).toEqual(['1', '2', '2a.1', '2b.1', '2b.2', '2b.2.1', '1'])
    expect(f.alAbrirse[1].sitio).toBe(1)
  })
})

describe('ejecución', () => {
  it('decide, también con varias condiciones', async () => {
    const { e, notas, datos } = entorno({ edad: '20', ok: 'x' })
    await ejecutar([{ tipo: 'si', condiciones: si('@edad', 'mayor_igual', '18'), entonces: [anota('mayor')], sino: [anota('menor')] }], e)
    datos.edad = '5'
    const dos: Condiciones = { unir: 'alguna', lista: [{ control: '@edad', operador: 'mayor', valor: '18' }, { control: 'ok', operador: 'valido', valor: '' }] }
    await ejecutar([{ tipo: 'si', condiciones: dos, entonces: [anota('alguna')], sino: [] }, { tipo: 'si', condiciones: { ...dos, unir: 'todas' }, entonces: [], sino: [anota('no todas')] }], e)
    expect(notas).toEqual(['mayor', 'alguna', 'no todas'])
  })
  it('repite, salta y sale de los bucles', async () => {
    const { e, notas, datos } = entorno({ t: '0', x: '0' })
    await ejecutar([
      { tipo: 'repetir', veces: '5', acciones: [
        { tipo: 'si', condiciones: si('@vuelta', 'igual', '2'), entonces: [{ tipo: 'continuar' }], sino: [] },
        { tipo: 'si', condiciones: si('@vuelta', 'igual', '4'), entonces: [{ tipo: 'romper' }], sino: [] },
        anota('v{vuelta}')] },
      { tipo: 'por_cada', tabla: 'ventas', filtro: si('n', 'mayor', '{x}'), acciones: [{ tipo: 'sumar', control: '@t', valor: '{ventas.n}' }] },
      { tipo: 'mientras', condiciones: si('@x', 'menor', '3'), acciones: [{ tipo: 'sumar', control: '@x', valor: '1' }] },
      { tipo: 'calcular', control: '@iva', a: '{t}', operacion: '%', b: '16' },
    ], e)
    expect(notas).toEqual(['v1', 'v3', 'leer ventas 0'])
    expect(datos).toMatchObject({ t: '6', x: '3', iva: '0.96' })
  })
  it('corta un bucle que no termina', async () => {
    const { e } = entorno({ x: '1' })
    await expect(ejecutar([{ tipo: 'mientras', condiciones: si('@x', 'igual', '1'), acciones: [] }], e)).rejects.toThrow('vueltas')
    expect(VUELTAS).toBeGreaterThan(1000)
  })
  it('atiende los errores y sigue', async () => {
    const { e, notas } = entorno({ cero: '0' })
    await ejecutar([
      { tipo: 'intentar', acciones: [{ tipo: 'guardar' }, anota('nunca')], error: [anota('Falló: {error}')] },
      { tipo: 'intentar', acciones: [{ tipo: 'calcular', control: '@y', a: '1', operacion: '/', b: '{cero}' }], error: [anota('{error}')] },
    ], e)
    expect(notas).toEqual(['Falló: sin conexión', 'No se puede dividir entre cero.'])
    await expect(ejecutar([{ tipo: 'guardar' }, anota('nunca')], e)).rejects.toThrow('sin conexión')
    expect(notas).toHaveLength(2)
  })
  it('pregunta, pide datos y se detiene al cancelar', async () => {
    const { e, notas, datos } = entorno({}, [true, false, 'Ana', null])
    const pregunta: Accion = { tipo: 'preguntar', texto: '¿?', si: 'Sí', no: 'No', entonces: [anota('sí')], sino: [anota('no')] }
    const pide: Accion = { tipo: 'pedir', texto: 'Nombre', entrada: 'texto', opciones: [], inicial: '', obligatorio: true, control: '@quien', cancelar: [anota('cancelado')] }
    await ejecutar([pregunta, pregunta, pide], e)
    expect(datos.quien).toBe('Ana')
    // Cancelar no es un error: «Intentar» no lo atiende.
    await expect(ejecutar([{ tipo: 'intentar', acciones: [pide], error: [anota('mal')] }, anota('nunca')], e)).rejects.toBeInstanceOf(Corte)
    expect(notas).toEqual(['sí', 'no', 'cancelado'])
  })
})

describe('edición', () => {
  const lista = (): Accion[] => [anota('a'), { tipo: 'si', condiciones: si('c1', 'vacio'), entonces: [anota('b')], sino: [] }, anota('c')]
  it('entra y sale de los bloques al mover, y vuelve por el mismo camino', () => {
    const l = lista()
    const recorrido = []
    for (let r = mover(l, [0], 1); r; r = mover(l, r, 1)) recorrido.push(r.join('.'))
    expect(recorrido).toEqual(['0.entonces.0', '0.entonces.1', '0.sino.0', '1', '2'])
    let r = [2] as (string | number)[]
    for (let n = 0; n < 5; n++) r = mover(l, r, -1)!
    expect(l).toEqual(lista())
    expect([mover(l, [0], -1), l]).toEqual([null, lista()])
    expect(listaEn(l, [1, 'entonces'])).toHaveLength(1)
  })
  it('cambia controles y nombres también dentro de los bloques', () => {
    const l = lista()
    cambiarControles(l, (id) => (id === 'c1' ? 'c2' : id))
    expect(l[1]).toMatchObject({ condiciones: { lista: [{ control: 'c2' }] } })
    const f = crearFormulario('f', 'f')
    const c = crearControl(f, 'boton', 0, 0, { clic: [{ tipo: 'si', condiciones: si('x', 'igual', '{txtA}'), entonces: [pon('total', '{TXTA} {txtAb}')], sino: [] }] })
    f.controles.push(c)
    renombrarEnTextos(f, 'txtA', 'txtB')
    expect(c.clic).toMatchObject([{ condiciones: { lista: [{ valor: '{txtB}' }] }, entonces: [{ valor: '{txtB} {txtAb}' }] }])
    expect(variablesDe(f)).toEqual(['total'])
  })
  it('revisa lo que fallaría', () => {
    const f = { ...crearFormulario('frm', 'f'), antesGuardar: [{ tipo: 'guardar' }, { tipo: 'romper' }] as Accion[] }
    f.tabla = 'ventas'
    f.alError = [
      { tipo: 'si', condiciones: { unir: 'todas', lista: [] }, entonces: [{ tipo: 'enfocar', control: 'zz' }], sino: [] },
      { tipo: 'por_cada', tabla: 'nada', filtro: si('q', 'vacio'), acciones: [{ tipo: 'romper' }] },
      { tipo: 'poner', control: '', valor: '' }, { tipo: 'poner', control: '@bien', valor: '' },
      { tipo: 'pedir', texto: '', entrada: 'lista', opciones: [], inicial: '', obligatorio: true, control: '@x', cancelar: [] },
    ]
    const p: Proyecto = { formato: 1, id: 'p', nombre: 'P', version: '1', tema: { acento: '#000000', modo: 'claro' }, conexion: null, inicio: f.id, formularios: [f] }
    const t = [{ nombre: 'ventas', columnas: [{ nombre: 'id', tipo: 'entero' as const, obligatoria: true, clave: true, automatica: true, referencia: null }] }]
    expect(revisar(p, t).map((s) => s.replace(/^frm: /, ''))).toEqual([
      expect.stringContaining('Antes de guardar'), expect.stringContaining('dentro de un bucle'), expect.stringContaining('falta la condición'),
      expect.stringContaining('ya no existe'), expect.stringContaining('«nada» no existe'), expect.stringContaining('le falta'), expect.stringContaining('opciones'),
    ])
  })
})
