import { describe, expect, it } from 'vitest'
import esquema from '../../../ide/src/ia/plan.schema.json'
import { revisar } from '../nucleo/generador'
import { CATALOGO, type Proyecto } from '../nucleo/modelo'
import { ACCIONES } from './logica'
import { comprobar, contexto, describir, tablaDe, type AccionPlan, type Operacion } from './plan'

const proyecto = (): Proyecto => ({
  formato: 1, id: 'p', nombre: 'P', version: '1', tema: { acento: '#005961', modo: 'claro' },
  conexion: { motor: 'postgres', servidor: 'secreto.local', puerto: 1, base: 'b', usuario: 'usuario_x', cifrado: false }, inicio: null, formularios: [],
})
const campo = (nombre: string, tipo: 'texto' | 'decimal' | 'fecha' | 'entero' = 'texto', relacion = '') => ({ nombre, tipo, obligatorio: false, relacion })
const control = (o: object): Operacion => ({
  op: 'agregar_control', formulario: 'frmPanel', tipo: 'boton', nombre: '', x: 24, y: 24, ancho: 120, alto: 32, texto: '', campo: '', tabla: '', estilo: 'normal',
  estirar: false, abrir: '', acciones: [], formato: 'libre', mascara: '', opciones: [], intervalo: 0, editable: false, enlace: '', calculo: '', elementos: [], grafico: { forma: 'barras', grupo: '', periodo: '', calculo: 'contar', campo: '' }, ...o,
}) as Operacion
const plan: Operacion[] = [
  { op: 'crear_tabla', nombre: 'clientes', campos: [campo('nombre'), campo('id', 'entero')] },
  { op: 'crear_tabla', nombre: 'ventas', campos: [campo('cliente', 'texto', 'clientes'), campo('fecha', 'fecha'), campo('total', 'decimal')] },
  { op: 'agregar_campo', tabla: 'clientes', campo: { ...campo('correo'), obligatorio: true } },
  { op: 'generar_pantallas', tabla: 'clientes', detalle: '' },
  { op: 'generar_pantallas', tabla: 'ventas', detalle: '' },
  { op: 'crear_formulario', nombre: 'frmPanel', titulo: 'Resumen', tabla: '', en_menu: true, ancho: 400, alto: 300 },
  control({ tipo: 'grafico', x: 24, y: 24, ancho: 600, alto: 280, texto: 'Por mes', tabla: 'ventas', grafico: { forma: 'lineas', grupo: 'fecha', periodo: 'mes', calculo: 'sumar', campo: 'total' } }),
  control({ y: 320, texto: 'Nueva venta', estilo: 'principal', acciones: [{ tipo: 'abrir', formulario: 'frmVentasFicha', control: '', texto: '' }] }),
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
      [{ op: 'generar_pantallas', tabla: 'nada', detalle: '' }, /Paso 10.*no existe/],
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
  it('crea informes y botones que los abren', () => {
    const informe = (o: object) => ({ op: 'crear_informe', nombre: 'infVentas', titulo: 'Ventas', tabla: 'ventas', campos: ['cliente', 'fecha', 'total'], grupos: [{ campo: 'fecha', periodo: 'mes' }], totales: ['total'], papel: 'carta', horizontal: false, ...o }) as Operacion
    const abrir = { tipo: 'informe', formulario: 'infVentas', control: '', texto: '', valor: 'pdf', condiciones: [{ dato: 'total', operador: 'mayor', valor: '0' }] } as AccionPlan
    const p = comprobar(proyecto(), [], [...plan, informe({}), control({ nombre: 'btnInforme', y: 400, texto: 'Informe', acciones: [abrir] })])
    const i = p.informes![0]
    expect(p.formularios[4].controles[2].clic).toEqual([{ tipo: 'informe', informe: i.id, modo: 'pdf', filtro: { unir: 'todas', lista: [{ control: 'total', operador: 'mayor', valor: '0' }] } }])
    expect(i.grupos).toMatchObject([{ campo: 'fecha', periodo: 'mes' }])
    const t1 = tablaDe(plan[0] as never, [])
    t1.columnas.push({ ...t1.columnas[1], nombre: 'correo' })
    const tablas = [t1, tablaDe(plan[1] as never, [t1])]
    expect(revisar(p, tablas)).toEqual([])
    const ctx = JSON.stringify(contexto(p, tablas, null))
    expect(ctx).toContain('"formulario":"infVentas"')
    expect(() => comprobar(proyecto(), [], [...plan, informe({ totales: ['cliente'] })])).toThrow(/sumar/)
    expect(() => comprobar(proyecto(), [], [...plan, informe({ campos: ['nada'] })])).toThrow(/no existe/)
  })
  it('no envía datos de conexión', () => {
    const texto = JSON.stringify(contexto(comprobar(proyecto(), [], plan), [], 'frmPanel'))
    expect(texto).not.toMatch(/secreto|usuario_x/)
    expect(texto).toContain('frmVentasFicha')
  })
  it('pone menús, formatos, temporizadores y ventanas', () => {
    const a = (tipo: 'poner' | 'salir', control = '', texto = '') => ({ tipo, formulario: '', control, texto })
    const nada = { x: 0, y: 0, ancho: 0, alto: 0 }
    const p = comprobar(proyecto(), [], [
      { op: 'crear_formulario', nombre: 'frmA', titulo: 'A', tabla: '', en_menu: true, ancho: 400, alto: 300 },
      control({ formulario: 'frmA', tipo: 'grupo', nombre: 'grpDatos', x: 8, y: 8, ancho: 300, alto: 200 }),
      control({ formulario: 'frmA', tipo: 'texto', nombre: 'txtCedula', x: 24, y: 40, formato: 'mascara', mascara: 'L-00' }),
      control({ formulario: 'frmA', tipo: 'temporizador', nombre: 'tmrHora', ...nada, intervalo: 500, acciones: [a('poner', 'txtCedula', '{hora}')] }),
      control({ formulario: 'frmA', tipo: 'menu', nombre: 'mnuA', ...nada, elementos: [{ grupo: 'Archivo', texto: 'Salir', icono: 'salir', atajo: 'Ctrl+Q', acciones: [a('salir')] }] }),
      { op: 'cambiar_aspecto', formulario: 'frmA', control: 'txtCedula', color_texto: '#ff0000', color_fondo: '', tamano: 0, negrita: true, borde: 'doble', cursor: 'help' },
      { op: 'cambiar_ventana', formulario: 'frmA', titulo: 'Fija', ancho: 420, alto: 300, borde: 'fija', minimizar: true, maximizar: false },
    ])
    const f = p.formularios[0]
    const de = (n: string) => f.controles.find((c) => c.nombre === n)!
    expect(de('txtCedula')).toMatchObject({ mascara: 'L-00', cursor: 'help', aspecto: { colorTexto: '#ff0000', negrita: true, borde: 'doble' }, dentro: { id: de('grpDatos').id, pagina: 0 } })
    expect(de('tmrHora')).toMatchObject({ intervalo: 500, clic: [{ tipo: 'poner', control: de('txtCedula').id, valor: '{hora}' }] })
    expect(de('mnuA').elementos![0]).toMatchObject({ texto: 'Archivo', hijos: [{ texto: 'Salir', atajo: 'Ctrl+Q' }] })
    expect([f.ventana!.borde, f.ancho, f.titulo]).toEqual(['fija', 420, 'Fija'])
    expect(revisar(p, [])).toEqual([])
    expect(JSON.stringify(contexto(p, [], null))).toContain('"control":"txtCedula"')
  })

  it('pone condiciones, bucles y validación, y los lee igual', () => {
    const a = (tipo: string, extra: object = {}) => ({ tipo, formulario: '', control: '', texto: '', ...extra }) as AccionPlan
    const acciones = [
      a('por_cada', { tabla: 'ventas', unir: 'todas', condiciones: [{ dato: 'total', operador: 'mayor', valor: '10' }] }),
      a('si', { unir: 'alguna', condiciones: [{ dato: '@ventas.total', operador: 'mayor', valor: '100' }, { dato: 'txtMax', operador: 'vacio', valor: '' }] }),
      a('calcular', { control: '@suma', texto: '{suma}', operacion: '+', valor: '{ventas.total}' }),
      a('sino'), a('romper'), a('fin'), a('fin'),
      a('intentar'), a('preguntar', { texto: '¿Seguir?' }), a('mensaje', { texto: '{suma}', clase: 'exito' }), a('fin'), a('sino'), a('notificar', { texto: '{error}', clase: 'error' }), a('fin'),
    ]
    const base = [plan[0], plan[1], { op: 'crear_formulario', nombre: 'frmPanel', titulo: 'R', tabla: '', en_menu: true, ancho: 400, alto: 300 }, control({ tipo: 'texto', nombre: 'txtMax' }), control({ nombre: 'btnSumar', y: 80 })] as Operacion[]
    const poner = (l: AccionPlan[], evento = 'clic', c = 'btnSumar') => ({ op: 'poner_acciones', formulario: 'frmPanel', control: c, evento, acciones: l }) as Operacion
    const p = comprobar(proyecto(), [], [...base, poner(acciones), poner([a('detener')], 'antesGuardar', ''),
      { op: 'cambiar_validacion', formulario: 'frmPanel', control: 'txtMax', obligatorio: true, aviso_vacio: 'Falta', aviso_invalido: '', reglas: [{ operador: 'empieza', valor: 'A', texto: 'Con A' }] }])
    const f = p.formularios[0]
    const [max, boton] = f.controles
    expect(boton.clic).toMatchObject([
      { tipo: 'por_cada', tabla: 'ventas', filtro: { lista: [{ control: 'total' }] }, acciones: [{ tipo: 'si', condiciones: { unir: 'alguna', lista: [{ control: '@ventas.total' }, { control: max.id }] }, entonces: [{ tipo: 'calcular', a: '{suma}', b: '{ventas.total}' }], sino: [{ tipo: 'romper' }] }] },
      { tipo: 'intentar', acciones: [{ tipo: 'preguntar', entonces: [{ tipo: 'mensaje' }], sino: [] }], error: [{ tipo: 'notificar', texto: '{error}' }] },
    ])
    expect(max).toMatchObject({ obligatorio: true, avisoVacio: 'Falta', reglas: [{ operador: 'empieza' }] })
    // La IA recibe lo que hay con la misma forma en la que lo escribe.
    const leido = contexto(p, [], null).formularios[0]
    expect(leido.eventos).toEqual({ antesGuardar: [{ tipo: 'detener' }] })
    const otra = comprobar(proyecto(), [], [...base, poner(JSON.parse(JSON.stringify(leido.controles[1].eventos.clic)))])
    expect(contexto(otra, [], null).formularios[0].controles[1].eventos).toEqual(leido.controles[1].eventos)

    for (const [malas, motivo] of [
      [[a('si')], 'fin'], [[a('fin')], 'sin su bloque'], [[a('repetir', { valor: '2' }), a('sino'), a('fin')], 'no admite'], [[a('romper')], 'bucle'],
      [[a('poner', { control: 'txtNada' })], 'txtNada'], [[a('por_cada', { tabla: 'ventas', condiciones: [{ dato: 'zz', operador: 'vacio', valor: '' }] }), a('fin')], 'zz'],
    ] as [AccionPlan[], string][])
      expect(() => comprobar(proyecto(), [], [...base, poner(malas)])).toThrow(motivo)
    expect(() => comprobar(proyecto(), [], [...base, poner([], 'siVacio')])).toThrow('siVacio')
  })

  it('crea procedimientos, variables y líneas de detalle, y los lee igual', () => {
    const a = (tipo: string, extra: object = {}) => ({ tipo, formulario: '', control: '', texto: '', ...extra }) as AccionPlan
    const tabla = (nombre: string, campos: [string, string, string?][]) => ({ op: 'crear_tabla', nombre, campos: campos.map(([nombre, tipo, relacion]) => ({ nombre, tipo, obligatorio: false, relacion: relacion ?? '' })) }) as Operacion
    const acciones = [
      a('transaccion'),
      a('crear_registro', { tabla: 'productos', valores: [{ nombre: 'nombre', valor: '{nombre}' }], control: '@$ultimo' }),
      a('buscar', { tabla: 'productos', condiciones: [{ dato: 'nombre', operador: 'igual', valor: '{nombre}' }] }), a('devolver', { texto: '{productos.precio}' }), a('sino'), a('devolver', { texto: '0' }), a('fin'),
      a('sino'), a('mensaje', { texto: '{error}', clase: 'error' }), a('fin'),
    ]
    const base = [
      tabla('productos', [['nombre', 'texto'], ['precio', 'decimal']]), tabla('facturas', [['fecha', 'fecha'], ['total', 'decimal']]),
      tabla('lineas', [['factura', 'entero', 'facturas'], ['producto', 'entero', 'productos'], ['cantidad', 'decimal'], ['precio', 'decimal'], ['importe', 'decimal']]),
      { op: 'crear_variable', nombre: 'ultimo', inicial: '0' },
      { op: 'crear_procedimiento', nombre: 'Alta', datos: ['nombre'], acciones },
      { op: 'generar_pantallas', tabla: 'facturas', detalle: 'lineas' },
    ] as Operacion[]
    const p = comprobar(proyecto(), [], base)
    const ficha = p.formularios.find((f) => f.tabla === 'facturas')!
    const lineas = ficha.controles.find((c) => c.editable)!
    expect(lineas).toMatchObject({ tabla: 'lineas', enlace: 'factura' })
    expect(lineas.columnas!.find((k) => k.campo === 'importe')!.formula).toBe('={cantidad} * {precio}')
    expect(lineas.columnas!.find((k) => k.campo === 'precio')!.copiar).toEqual({ columna: 'producto', campo: 'precio' })
    expect(ficha.controles.find((c) => c.campo === 'total')!.calculo).toBe(`=SUMA({${lineas.nombre}.importe})`)
    const leido = contexto(p, [], null).procedimientos![0]
    const otra = comprobar(proyecto(), [], [...base.slice(0, 4), { op: 'crear_procedimiento', nombre: 'Alta', datos: ['nombre'], acciones: JSON.parse(JSON.stringify(leido.acciones)) }])
    expect(contexto(otra, [], null).procedimientos![0]).toEqual(leido)
    for (const [malas, motivo] of [[[a('llamar', { formulario: 'Nada' })], 'Nada'], [[a('poner', { control: '@$nada' })], 'nada'], [[a('crear_registro', { tabla: 'productos', valores: [{ nombre: 'zz', valor: '' }] })], 'zz']] as [AccionPlan[], string][])
      expect(() => comprobar(proyecto(), [], [...base, { op: 'crear_procedimiento', nombre: 'Otro', datos: [], acciones: malas }])).toThrow(motivo)
    expect(() => comprobar(proyecto(), [], [...base.slice(0, 3), { op: 'generar_pantallas', tabla: 'productos', detalle: 'facturas' }])).toThrow('relacionado')
  })

  it('el esquema coincide con los controles que existen', () => {
    const agregar = esquema.properties.operaciones.items.anyOf.find((o) => o.properties.op.enum[0] === 'agregar_control')!
    expect([...agregar.properties.tipo!.enum].sort()).toEqual(Object.keys(CATALOGO).sort())
    expect(Object.keys(control({})).sort()).toEqual([...agregar.required].sort())
    // Toda acción del editor se puede pedir a la IA, menos las de código: el asistente trabaja con bloques.
    const tipos = agregar.properties.acciones!.items.properties.tipo.enum
    expect([...tipos].sort()).toEqual([...ACCIONES.flatMap(([, l]) => l.map(([k]) => k)).filter((k) => k !== 'codigo'), 'sino', 'fin'].sort())
  })
})
