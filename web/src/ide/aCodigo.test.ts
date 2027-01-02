import { describe, expect, it } from 'vitest'
import { Maquina, type Anfitrion } from '../nucleo/codigo/maquina'
import { traducirProyecto } from '../nucleo/codigo/proyecto'
import { simple, type Dato as DatoCodigo } from '../nucleo/codigo/valores'
import { evaluar } from '../nucleo/formula'
import { crearControl, crearFormulario, type Accion, type Columna, type Condiciones, type Formulario, type Operador, type Proyecto, type Tabla, type Valor } from '../nucleo/modelo'
import { aCodigo, cambiarLlamadas, funcionDe, palabras } from './aCodigo'

const col = (nombre: string, tipo: Columna['tipo'], extra: Partial<Columna> = {}): Columna => ({ nombre, tipo, obligatoria: false, clave: false, automatica: false, referencia: null, ...extra })
const TABLAS: Tabla[] = [{ nombre: 'clientes', columnas: [col('id', 'entero', { clave: true, automatica: true }), col('nombre', 'texto'), col('saldo', 'decimal'), col('activo', 'booleano'), col('alta', 'fecha')] }]
const donde = (control: string, operador: Operador, valor = ''): Condiciones => ({ unir: 'todas', lista: [{ control, operador, valor }] })
const NADA: Condiciones = { unir: 'todas', lista: [] }

function proyecto(): { p: Proyecto; f: Formulario; id: Record<string, string> } {
  const f = crearFormulario('frmUno', 'Uno')
  f.tabla = 'clientes'
  for (const [tipo, nombre, extra] of [['texto', 'txtNombre', { campo: 'nombre' }], ['numero', 'numSaldo', {}], ['casilla', 'chkSi', {}], ['etiqueta', 'lblTotal', {}], ['pestanas', 'tabUno', {}], ['rejilla', 'tblClientes', { tabla: 'clientes' }]] as const)
    f.controles.push(crearControl(f, tipo, 0, 0, { nombre, ...extra }))
  const g = crearFormulario('frmDos', 'Dos')
  const p = {
    formato: 1, id: 'p', nombre: 'P', version: '1', tema: { acento: '#336699', modo: 'claro' }, conexion: null, inicio: f.id, formularios: [f, g],
    informes: [{ id: 'i', nombre: 'rptClientes', tabla: 'clientes' }], variables: [{ nombre: 'iva', inicial: '21' }],
    procedimientos: [{ id: 'q', nombre: 'Doble', parametros: ['n'], acciones: [{ tipo: 'devolver', valor: '={n} * 2' }] }],
    modulos: [{ id: 'm', nombre: 'Utiles', clase: 'modulo', codigo: 'Public Function Triple(n)\n    Return n * 3\nEnd Function\n' }],
  } as unknown as Proyecto
  return { p, f, id: Object.fromEntries(f.controles.map((c) => [c.nombre, c.id])) }
}
/** Convierte, comprueba que el resultado se entiende en el proyecto y lo devuelve. */
function pasa(lista: Accion[], base = proyecto()): string {
  const { p, f } = base
  const { lineas } = aCodigo(lista, { proyecto: p, tablas: TABLAS, formulario: f, datos: {}, fin: { clase: 'sub' }, usados: palabras('') })
  f.codigo = `Private Sub Form_Load()\n${lineas.join('\n')}\nEnd Sub\n`
  expect(traducirProyecto(p, TABLAS).errores.map((e) => `${e.linea}: ${e.mensaje}\n${f.codigo}`)).toEqual([])
  return lineas.map((l) => l.slice(4)).join('\n')
}

describe('bloques a código: acciones', () => {
  const { f, id, p } = proyecto()
  const aviso: Accion = { tipo: 'notificar', texto: 'ya', clase: 'exito' }
  // Con `Record`, una acción nueva no compila hasta que se añade aquí.
  const TODAS: Record<Accion['tipo'], Accion> = {
    guardar: { tipo: 'guardar', callado: true }, nuevo: { tipo: 'nuevo' }, eliminar: { tipo: 'eliminar' }, cerrar: { tipo: 'cerrar' }, salir: { tipo: 'salir' },
    primero: { tipo: 'primero' }, anterior: { tipo: 'anterior' }, siguiente: { tipo: 'siguiente' }, ultimo: { tipo: 'ultimo' },
    mostrar: { tipo: 'mostrar', control: id.lblTotal }, ocultar: { tipo: 'ocultar', control: id.lblTotal }, activar: { tipo: 'activar', control: id.txtNombre }, desactivar: { tipo: 'desactivar', control: id.txtNombre },
    poner: { tipo: 'poner', control: id.numSaldo, valor: '={numSaldo} * (1 + {$iva} / 100)' }, sumar: { tipo: 'sumar', control: '@total', valor: '5' }, refrescar: { tipo: 'refrescar' },
    abrir: { tipo: 'abrir', formulario: p.formularios[1].id, datos: [{ nombre: 'quien', valor: '{txtNombre}' }] },
    informe: { tipo: 'informe', informe: 'i', modo: 'pdf', filtro: { unir: 'alguna', lista: [{ control: 'nombre', operador: 'empieza', valor: 'A' }, { control: 'activo', operador: 'marcado', valor: '' }] } },
    validar: { tipo: 'validar' }, enfocar: { tipo: 'enfocar', control: id.txtNombre }, marcar_error: { tipo: 'marcar_error', control: id.txtNombre, texto: 'Mal' },
    calcular: { tipo: 'calcular', control: id.numSaldo, a: '{numSaldo}', operacion: '%', b: '10' },
    mensaje: { tipo: 'mensaje', texto: 'Hola {txtNombre}\n"fin"', titulo: 'T', clase: 'aviso' }, notificar: aviso, notificar_sistema: { tipo: 'notificar_sistema', titulo: 'A', texto: 'B' },
    preguntar: { tipo: 'preguntar', texto: '¿Seguir?', si: 'Vale', no: 'Mejor no', entonces: [], sino: [aviso] },
    pedir: { tipo: 'pedir', texto: 'Ciudad', entrada: 'lista', opciones: ['A', 'B'], inicial: '', obligatorio: true, control: '@ciudad', cancelar: [] },
    si: { tipo: 'si', condiciones: donde(id.txtNombre, 'valido'), entonces: [aviso], sino: [{ tipo: 'si', condiciones: donde(id.chkSi, 'no_marcado'), entonces: [aviso], sino: [] }] },
    repetir: { tipo: 'repetir', veces: '3', acciones: [{ tipo: 'notificar', texto: '{vuelta}', clase: 'informacion' }, { tipo: 'continuar' }] },
    mientras: { tipo: 'mientras', condiciones: donde('@total', 'menor', '10'), acciones: [{ tipo: 'sumar', control: '@total', valor: '1' }, { tipo: 'romper' }] },
    por_cada: { tipo: 'por_cada', tabla: 'clientes', filtro: donde('nombre', 'contiene', 'a'), acciones: [{ tipo: 'transaccion', acciones: [{ tipo: 'continuar' }], error: [] }, { tipo: 'notificar', texto: '{clientes.nombre} {vuelta}', clase: 'error' }] },
    intentar: { tipo: 'intentar', acciones: [{ tipo: 'guardar' }], error: [{ tipo: 'mensaje', texto: '{error}' }] },
    transaccion: { tipo: 'transaccion', acciones: [{ tipo: 'guardar' }, { tipo: 'detener' }], error: [aviso] }, esperar: { tipo: 'esperar', ms: 100 },
    crear_registro: { tipo: 'crear_registro', tabla: 'clientes', valores: [{ nombre: 'nombre', valor: '{txtNombre}' }, { nombre: 'saldo', valor: '1,5' }, { nombre: 'alta', valor: 'hoy' }, { nombre: 'activo', valor: 'sí' }], control: '@nuevo' },
    cambiar_registros: { tipo: 'cambiar_registros', tabla: 'clientes', filtro: donde('saldo', 'mayor', '{numSaldo}'), valores: [{ nombre: 'saldo', valor: '={clientes.saldo} + 1' }] },
    borrar_registros: { tipo: 'borrar_registros', tabla: 'clientes', filtro: NADA },
    buscar: { tipo: 'buscar', tabla: 'clientes', filtro: donde('id', 'igual', '{tblClientes}'), entonces: [{ tipo: 'poner', control: '@n', valor: '{clientes.nombre}' }], sino: [aviso] },
    cuenta: { tipo: 'cuenta', tabla: 'clientes', filtro: donde('alta', 'menor_igual', '2026-01-31'), calculo: 'sumar', campo: 'saldo', control: id.numSaldo },
    llamar: { tipo: 'llamar', procedimiento: 'q', datos: [{ nombre: 'n', valor: '4' }], control: '@doble' }, devolver: { tipo: 'devolver', valor: '1' },
    codigo: { tipo: 'codigo', modulo: 'Utiles', rutina: 'Triple', datos: [{ nombre: 'n', valor: '4' }], control: '@triple' },
    respaldar: { tipo: 'respaldar' }, restaurar: { tipo: 'restaurar' }, usuarios: { tipo: 'usuarios' }, cambiar_clave: { tipo: 'cambiar_clave' }, cerrar_sesion: { tipo: 'cerrar_sesion' },
    romper: { tipo: 'repetir', veces: '2', acciones: [{ tipo: 'romper' }] }, continuar: { tipo: 'repetir', veces: '2', acciones: [{ tipo: 'continuar' }] }, detener: { tipo: 'detener' },
  }
  for (const [tipo, a] of Object.entries(TODAS))
    it(tipo, () => {
      // «Devolver» solo está en los procedimientos, que pasan a ser funciones.
      if (tipo === 'devolver') return void expect(funcionDe(p.procedimientos![0], p, TABLAS, new Set()).codigo).toContain('Return n * 2')
      expect(pasa([a], { p: structuredClone({ ...p, formularios: [f, p.formularios[1]] }), f: structuredClone(f), id }).trim()).not.toBe('')
    })
  it('todas las condiciones sobre registros', () => {
    const casos: [string, Operador, string][] = [['nombre', 'vacio', ''], ['nombre', 'no_vacio', ''], ['activo', 'marcado', ''], ['activo', 'no_marcado', ''], ['nombre', 'contiene', '{txtNombre}'], ['nombre', 'no_contiene', 'x'], ['nombre', 'empieza', 'x'], ['nombre', 'termina', 'x'], ['nombre', 'igual', 'x'], ['nombre', 'distinto', 'x'], ['saldo', 'mayor', '1'], ['saldo', 'mayor_igual', '1'], ['alta', 'menor', 'hoy'], ['saldo', 'menor_igual', '1']]
    for (const [c, o, v] of casos) pasa([{ tipo: 'borrar_registros', tabla: 'clientes', filtro: donde(c, o, v) }])
  })
  it('se lee bien', () => {
    const b = proyecto()
    expect(pasa([{ tipo: 'si', condiciones: donde(b.id.numSaldo, 'mayor', '100'), entonces: [{ tipo: 'mensaje', texto: 'Saldo de {txtNombre}' }], sino: [aviso] }], b)).toBe(
      'If numSaldo.Value > 100 Then\n    MsgBox "Saldo de " & txtNombre.Value, vbInformation\nElse\n    Notify "ya", vbSuccess\nEnd If',
    )
  })
  it('un procedimiento pasa a un módulo y quien lo usaba lo sigue usando', () => {
    const { p, f } = proyecto()
    f.alAbrirse = [{ tipo: 'llamar', procedimiento: 'q', datos: [{ nombre: 'n', valor: '4' }], control: '@d' }]
    const q = p.procedimientos![0]
    p.modulos![0].codigo += funcionDe(q, p, TABLAS, palabras(p.modulos![0].codigo)).codigo
    cambiarLlamadas(p, q, 'Utiles')
    p.procedimientos = []
    expect(f.alAbrirse).toEqual([{ tipo: 'codigo', modulo: 'Utiles', rutina: 'Doble', datos: [{ nombre: 'n', valor: '4' }], control: '@d' }])
    expect(traducirProyecto(p, TABLAS).errores).toEqual([])
  })
})

describe('bloques a código: fórmulas', () => {
  const DATOS: Record<string, Valor> = { a: 7, b: '2.5', c: null, t: 'Ana María', s: 'factura-01', f: '2026-02-28', v: true }
  const FORMULAS = [
    '={a} + {b}', '={a} - ({b} - 1)', '=2 ^ 3 ^ 2', '=-{a} ^ 2', '=(1 + 2) * 3', '={a} * 10%', '={t} & " " & {a}', '=10 / 4 / 2', '=1 / 3 * 3', '={a} - 1 - 2', '={a} / (2 * 5)',
    '=SI({a} > 5; "sí"; "no")', '=SI(Y({a} > 5; {a} < 6); 1; 2)', '=O({a} = 1; {a} = 7)', '=NO({a} = 7)', '=VACIO({c})', '=SIVACIO({c}; "nada")', '=SIERROR(1 / 0; "mal")', '=SIERROR({a}; 0) + 1',
    '=SUMA({a}; {b}; {c})', '=PROMEDIO({a}; {b}; {c})', '=MINIMO({a}; {b})', '=MAXIMO({a}; {b})', '=CONTAR({a}; {c}; {t})', '=REDONDEAR(2.345; 2)', '=REDONDEAR(2.5; 0; "par")', '=ENTERO(-2.7)', '=ABSOLUTO(-3)', '=RESTO(17; 5)', '=RAIZ(16)',
    '=MAYUSCULAS({t})', '=MINUSCULAS({t})', '=RECORTAR(" x ")', '=LARGO({t})', '=IZQUIERDA({t}; 3)', '=DERECHA({t}; 2)', '=EXTRAER({t}; 5; 3)', '=REEMPLAZAR({s}; "-"; "/")', '=RELLENAR({a}; 4; "0")', '=CONTIENE({t}; "MAR")',
    '=SUMARDIAS({f}; 1)', '=SUMARMESES("2026-01-31"; 1)', '=DIAS({f}; "2026-03-02")', '=ANIO({f})', '=MES({f})', '=DIA({f})', '={a} <> 7', '={t} = "ANA MARÍA"', '={a} >= {b}', '=FORMATO(1234.5; 2)', '=FORMATO({a})',
  ]
  const comun = (v: Valor) => (typeof v === 'string' && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) ? String(Number(v)) : typeof v === 'number' ? String(v) : v)
  for (const formula of FORMULAS)
    it(formula, async () => {
      const { p } = proyecto()
      const nombres = Object.keys(DATOS)
      const { codigo } = funcionDe({ id: 'x', nombre: 'Prueba', parametros: nombres, acciones: [{ tipo: 'devolver', valor: formula }] }, p, TABLAS, new Set())
      p.modulos![0].codigo = codigo
      const { programa, errores } = traducirProyecto(p, TABLAS)
      expect(errores.map((e) => `${e.mensaje}\n${codigo}`)).toEqual([])
      const sale = await new Maquina(programa, {} as Anfitrion).llamarEn('Utiles', 'Prueba', Object.values(DATOS) as DatoCodigo[])
      const espera = evaluar(formula, (n) => ({ valor: DATOS[n], visible: String(DATOS[n] ?? '') }))
      expect(comun(simple(sale)), codigo).toEqual(comun(espera))
    })
})
