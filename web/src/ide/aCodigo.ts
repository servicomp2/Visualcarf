// Pasa a código lo que hacen unos bloques, para seguir desde ahí escribiendo. El resultado hace lo mismo que ellos.
import { listasDe, listasDeControl, recorrer } from '../nucleo/acciones'
import { claveDe } from '../nucleo/api'
import { malNombre } from '../nucleo/codigo/proyecto'
import { arbolDe, esFormula, type Nodo } from '../nucleo/formula'
import { CATALOGO, type Accion, type Asignacion, type Columna, type Condicion, type Condiciones, type Control, type Formulario, type Operador, type Procedimiento, type Proyecto, type Tabla } from '../nucleo/modelo'
import { Fallo } from '../nucleo/valores'

type T = 'numero' | 'texto' | 'logico' | 'fecha' | '?'
/** `p`: lo fuerte que se une, para poner solo los paréntesis que hacen falta. */
interface Trozo {
  e: string
  t: T
  p: number
}
const SUELTO = 12
const PESO: Record<string, number> = { Or: 1, And: 2, Not: 3, '=': 4, '<>': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '&': 5, '+': 6, '-': 6, Mod: 7, '*': 9, '/': 9, '^': 11 }
const uno = (e: string, t: T): Trozo => ({ e, t, p: SUELTO })
const entre = (x: Trozo, p: number) => (x.p < p ? `(${x.e})` : x.e)
/** `a - (b - c)` los necesita a la derecha; `a + b + c`, no. */
const une = (op: string, a: Trozo, b: Trozo, t: T): Trozo => ({ e: `${entre(a, PESO[op])} ${op} ${entre(b, PESO[op] + 1)}`, t, p: PESO[op] })

const IDENTIFICADOR = /^[\p{L}_][\p{L}\p{N}_]*$/u
const NUMERO = /^-?(0|[1-9]\d*)([.,]\d+)?$/
const FECHA = /^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d)?)?$/
const SI = ['true', 'sí', 'si', '1']
/** Un texto entre comillas. Los saltos de línea no caben dentro. */
const comillas = (s: string): Trozo => {
  const l = s.split(/\r?\n/).map((x) => `"${x.replaceAll('"', '""')}"`)
  return l.length === 1 ? uno(l[0], 'texto') : { e: l.join(' & vbNewLine & '), t: 'texto', p: PESO['&'] }
}
const deColumna = (c: Columna | undefined): T => (!c ? '?' : c.tipo === 'entero' || c.tipo === 'decimal' ? 'numero' : c.tipo === 'booleano' ? 'logico' : c.tipo.startsWith('fecha') ? 'fecha' : 'texto')
const deControl: Partial<Record<Control['tipo'], T>> = { numero: 'numero', deslizador: 'numero', progreso: 'numero', casilla: 'logico', interruptor: 'logico', fecha: 'fecha', calendario: 'fecha', fecha_hora: 'fecha' }
const CON_REGISTROS: Control['tipo'][] = ['rejilla', 'arbol', 'vista_lista']
/** Palabras de SQL que, como nombre de un campo, necesitan comillas. */
const SQL = new Set('all and as asc between by case check column constraint create current_date current_user default delete desc distinct drop else end exists from full group having in index inner insert into is join key left like limit natural not null offset on or order outer primary references right select set table then to union unique update user using values when where'.split(' '))

export interface Sitio {
  proyecto: Proyecto
  tablas: Tabla[]
  /** Con lo que hereda. En un procedimiento no hay. */
  formulario: Formulario | null
  /** Lo que recibe: los datos del procedimiento o del evento, por el nombre que tienen en los bloques. */
  datos: Record<string, string>
  /** Cómo se termina: un evento sale; un procedimiento detiene también a quien lo llamó. */
  fin: { clase: 'sub' } | { clase: 'function'; nombre: string } | { clase: 'todo' }
  /** Nombres que no se pueden usar para las variables nuevas, en minúsculas. */
  usados: Set<string>
}
/** Las líneas del cuerpo, ya sangradas, y lo que cambia un poco al pasarlo. */
export function aCodigo(lista: Accion[], s: Sitio): { lineas: string[]; avisos: string[] } {
  const e = new Escritor(s)
  e.bloque(lista, 1)
  return { lineas: [...e.declaradas.map((d) => `    Dim ${d}`), ...e.lineas], avisos: [...e.avisos] }
}

class Escritor {
  lineas: string[] = []
  declaradas: string[] = []
  avisos = new Set<string>()
  private sangria = 1
  /** Registro con el que trabaja cada bucle o búsqueda. */
  private filas: Record<string, string> = {}
  private vuelta = ''
  private afectados = ''
  /** Lo que rodea a la acción: para salir de una transacción hay que cerrarla antes. */
  private alrededor: ('For' | 'Do' | 'transaccion')[] = []
  /** Órdenes que tienen que ir antes de la que se está escribiendo. */
  private previas: string[] = []
  constructor(private s: Sitio) {}

  private pon(linea: string) {
    for (const l of this.previas.splice(0)) this.lineas.push('    '.repeat(this.sangria) + l)
    this.lineas.push('    '.repeat(this.sangria) + linea)
  }
  private dentro(hacer: () => void) {
    this.sangria++
    hacer()
    this.sangria--
  }
  private nueva(base: string, tipo = ''): string {
    let n = base
    for (let i = 2; this.s.usados.has(n.toLowerCase()); i++) n = `${base}${i}`
    this.s.usados.add(n.toLowerCase())
    this.declaradas.push(tipo ? `${n} As ${tipo}` : n)
    return n
  }
  private valeNombre(n: string, que: string): string {
    const mal = malNombre(n)
    if (mal) throw new Fallo(`El nombre de ${que} «${n}» no vale en el código: ${mal}. Cámbialo antes de pasarlo.`)
    return n
  }
  private tabla(n: string): Tabla {
    const t = this.s.tablas.find((t) => t.nombre === n)
    if (!t) throw new Fallo(n ? `La tabla «${n}» no existe.` : 'Falta elegir la tabla de una acción.')
    if (!IDENTIFICADOR.test(n)) throw new Fallo(`La tabla «${n}» tiene un nombre que no vale en el código. Cámbialo antes de pasarlo.`)
    return t
  }
  private columna(t: Tabla, n: string): Columna {
    const c = t.columnas.find((c) => c.nombre === n)
    if (!c) throw new Fallo(`El campo «${n}» no existe en «${t.nombre}».`)
    return c
  }
  private control(id: string): Control {
    const c = this.s.formulario?.controles.find((c) => c.id === id)
    if (!c) throw new Fallo('Una acción usa un control que ya no existe.')
    this.valeNombre(c.nombre, 'control')
    return c
  }

  // ---- Datos ----

  private delControl(c: Control): Trozo {
    this.valeNombre(c.nombre, 'control')
    if (CATALOGO[c.tipo].dato) {
      const campo = this.s.tablas.find((t) => t.nombre === this.s.formulario?.tabla)?.columnas.find((k) => k.nombre === c.campo)
      return uno(`${c.nombre}.Value`, campo ? deColumna(campo) : (deControl[c.tipo] ?? 'texto'))
    }
    if (c.tipo === 'pestanas') return { e: `${c.nombre}.Tab + 1`, t: 'numero', p: PESO['+'] }
    if (c.tabla && CON_REGISTROS.includes(c.tipo)) {
      const k = claveDe(this.tabla(c.tabla))
      if (!k) throw new Fallo(`La tabla «${c.tabla}» no tiene un campo clave.`)
      return uno(`${c.nombre}.Field("${k.nombre}")`, deColumna(k))
    }
    return uno(`${c.nombre}.Caption`, 'texto')
  }
  /** Un dato citado: «{txtNombre}», «{clientes.ciudad}», «{$iva}», «{fecha}»… */
  private cita(n: string, lista = false): Trozo {
    const { formulario: f, datos } = this.s
    const [a, campo] = n.split('.')
    if (campo) {
      const c = f?.controles.find((c) => c.nombre.toLowerCase() === a.toLowerCase() && c.tabla)
      if (c) {
        this.valeNombre(c.nombre, 'control')
        const k = this.s.tablas.find((t) => t.nombre === c.tabla)?.columnas.find((k) => k.nombre === campo)
        return uno(`${c.nombre}.${lista && c.editable ? 'Column' : 'Field'}("${campo}")`, deColumna(k))
      }
      const fila = this.filas[a]
      if (!fila) throw new Fallo(`«{${n}}» solo se puede pasar a código dentro de un bucle o una búsqueda en «${a}».`)
      const k = this.columna(this.tabla(a), campo)
      return uno(IDENTIFICADOR.test(campo) ? `${fila}.${campo}` : `${fila}("${campo}")`, deColumna(k))
    }
    if (n.startsWith('$')) {
      this.valeNombre(n.slice(1), 'variable')
      return uno(`Globals.${n.slice(1)}`, '?')
    }
    const dato = Object.entries(datos).find(([k]) => k.toLowerCase() === n.toLowerCase())
    if (dato) return uno(dato[1], '?')
    switch (n) {
      case 'fecha': return uno('Date', 'fecha')
      case 'hora': return uno('Time', 'texto')
      case 'error': return uno('Err.Description', 'texto')
      case 'vuelta': return uno(this.vuelta || '0', 'numero')
      case 'afectados': return uno(this.afectados || '0', 'numero')
      case 'tecla': case 'soltado': return uno('""', 'texto')
      case 'usuario': return uno('Application.User', 'texto')
      case 'nombre_usuario': return uno('Application.UserName', 'texto')
      case 'rol': return uno('Application.Role', 'texto')
      case 'registro_nuevo': return uno('Me.IsNew', 'logico')
      case 'hay_cambios': return uno('Me.Changed', 'logico')
    }
    const c = f?.controles.find((c) => c.nombre.toLowerCase() === n.toLowerCase())
    return c ? this.delControl(c) : uno(`Vars.${n}`, '?')
  }
  /** El dato que se compara o se cambia: un control o una variable. */
  private dato(d: string): Trozo {
    return d.startsWith('@') ? this.cita(d.slice(1)) : this.delControl(this.control(d))
  }
  /** Lo que hay que escribir para poner un valor en un control o en una variable. */
  private asigna(d: string, v: (t: T) => Trozo) {
    if (d.startsWith('@')) {
      const n = d.slice(1)
      if (!/^\$?[\p{L}_][\p{L}\p{N}_]*$/u.test(n)) throw new Fallo('A una acción le falta el control o la variable.')
      const recibido = this.s.datos[n]
      return this.pon(`${n.startsWith('$') ? this.cita(n).e : (recibido ?? `Vars.${n}`)} = ${v('?').e}`)
    }
    const c = this.control(d)
    if (c.tipo === 'pestanas') {
      const x = this.numero(v('numero'))
      return this.pon(`${c.nombre}.Tab = ${/^\d+$/.test(x.e) ? Number(x.e) - 1 : `${entre(x, PESO['-'])} - 1`}`)
    }
    if (!CATALOGO[c.tipo].dato) return this.pon(`${c.nombre}.Caption = ${v('texto').e}`)
    const destino = this.delControl(c)
    this.pon(`${destino.e} = ${v(destino.t).e}`)
  }
  private literal(s: string, t: T): Trozo {
    const limpio = s.trim()
    if (!limpio) return uno(t === 'texto' ? '""' : 'Nothing', t)
    if (t === 'logico') return uno(SI.includes(limpio.toLowerCase()) ? 'True' : 'False', t)
    if (t !== 'texto' && NUMERO.test(limpio)) return { e: limpio.replace(',', '.'), t: 'numero', p: limpio.startsWith('-') ? 10 : SUELTO }
    if (t === 'fecha' && ['hoy', 'ahora'].includes(limpio.toLowerCase())) return uno('Date', t)
    if (t !== 'texto' && FECHA.test(limpio)) return uno(`"${limpio.replace('T', ' ')}"`, 'fecha')
    return comillas(s)
  }
  /** Lo escrito en una casilla de valor: un dato, un texto con citas o una fórmula. */
  private valor(s: string, t: T): Trozo {
    if (esFormula(s)) return this.nodo(arbolDe(s))
    const sola = /^\s*\{([^{}]+)\}\s*$/.exec(s)
    if (sola) return this.cita(sola[1])
    return /\{\$?[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)?\}/u.test(s) ? this.texto(s) : this.literal(s, t)
  }
  private texto(s: string): Trozo {
    if (esFormula(s)) return this.nodo(arbolDe(s))
    const partes = s.split(/(\{\$?[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)?\})/u).filter(Boolean).map((x) => (/^\{.*\}$/.test(x) ? this.cita(x.slice(1, -1)) : comillas(x)))
    if (!partes.length) return uno('""', 'texto')
    if (partes.length === 1) return partes[0]
    return { e: partes.map((x) => entre(x, PESO['&'])).join(' & '), t: 'texto', p: PESO['&'] }
  }
  private numero(x: Trozo): Trozo {
    return x.t === 'numero' ? x : /^"-?\d+([.,]\d+)?"$/.test(x.e) ? uno(x.e.slice(1, -1).replace(',', '.'), 'numero') : uno(`CDbl(${x.e})`, 'numero')
  }
  /** En una suma hay que decir que son números: dos textos se unirían. */
  private opera(op: '+' | '-' | '*' | '/' | '^', a: Trozo, b: Trozo): Trozo {
    // «{vence} + 30» es otra fecha y «{vence} - HOY()», días.
    if (op === '+' && a.t === 'fecha') return une(op, a, this.numero(b), 'fecha')
    if (op === '+' && b.t === 'fecha') return une(op, this.numero(a), b, 'fecha')
    if (op === '-' && a.t === 'fecha') return une(op, a, b, b.t === 'numero' ? 'fecha' : b.t === 'fecha' ? 'numero' : '?')
    return une(op, op === '+' && a.t !== 'numero' && b.t !== 'numero' ? this.numero(a) : a, b, 'numero')
  }

  // ---- Fórmulas ----

  private nodo(k: Nodo): Trozo {
    switch (k.t) {
      case 'valor': return typeof k.v === 'boolean' ? uno(k.v ? 'True' : 'False', 'logico') : typeof k.v === 'string' && NUMERO.test(k.v) ? uno(k.v, 'numero') : comillas(String(k.v ?? ''))
      case 'cita': return this.cita(k.n)
      case 'menos': return { e: `-${entre(this.nodo(k.a), 11)}`, t: 'numero', p: 10 }
      case 'ciento': return this.opera('/', this.nodo(k.a), uno('100', 'numero'))
      case 'op': {
        const [a, b] = [this.nodo(k.a), this.nodo(k.b)]
        if (k.op === '&') return une('&', a, b, 'texto')
        return PESO[k.op] === 4 ? une(k.op, a, b, 'logico') : this.opera(k.op as '+', a, b)
      }
      case 'fn': return this.funcion(k.n, k.args)
    }
  }
  private funcion(n: string, args: Nodo[]): Trozo {
    const f = (nombre: string, t: T, ...l: Trozo[]) => uno(`${nombre}(${l.map((x) => x.e).join(', ')})`, t)
    if (n === 'SIERROR') {
      // Sin Try no se puede: se calcula antes, en una variable.
      const v = this.nueva('calculo')
      const fuera = this.previas.splice(0)
      const a = this.nodo(args[0])
      const deA = this.previas.splice(0)
      const b = this.nodo(args[1])
      const deB = this.previas.splice(0)
      this.previas.push(...fuera, 'Try', ...[...deA, `${v} = ${a.e}`].map((l) => `    ${l}`), 'Catch', ...[...deB, `${v} = ${b.e}`].map((l) => `    ${l}`), 'End Try')
      return uno(v, a.t === b.t ? a.t : '?')
    }
    const conListas = ['SUMA', 'PROMEDIO', 'MINIMO', 'MAXIMO', 'CONTAR'].includes(n)
    const v = args.map((a) => (conListas && a.t === 'cita' ? this.cita(a.n, true) : this.nodo(a)))
    const [a, b, c] = v
    const nada = uno('Nothing', '?')
    const junta = (op: 'And' | 'Or') => v.slice(1).reduce((x, y) => une(op, x, y, 'logico'), v[0])
    switch (n) {
      case 'SI': return f('IIf', c && b.t === c.t ? b.t : '?', a, b, c ?? nada)
      case 'Y': return junta('And')
      case 'O': return junta('Or')
      case 'NO': return { e: `Not ${entre(a, 4)}`, t: 'logico', p: 3 }
      case 'VACIO': return f('IsEmpty', 'logico', a)
      case 'SIVACIO': return f('IIf', a.t === b.t ? a.t : '?', f('IsEmpty', 'logico', a), b, a)
      case 'SUMA': return f('Sum', 'numero', ...v)
      case 'PROMEDIO': return f('Avg', 'numero', ...v)
      case 'MINIMO': return f('Min', 'numero', ...v)
      case 'MAXIMO': return f('Max', 'numero', ...v)
      case 'CONTAR': return f('CountA', 'numero', ...v)
      case 'REDONDEAR': return f('Round', 'numero', ...v)
      case 'ENTERO': return f('Fix', 'numero', a)
      case 'ABSOLUTO': return f('Abs', 'numero', a)
      case 'RESTO': return une('Mod', a, b, 'numero')
      case 'RAIZ': return f('Sqr', 'numero', a)
      case 'ALEATORIO': {
        const cuantos = NUMERO.test(a.e) && NUMERO.test(b.e) ? String(Number(b.e) - Number(a.e) + 1) : `(${entre(b, PESO['-'])} - ${entre(a, PESO['-'] + 1)} + 1)`
        return { e: `Int(Rnd() * ${cuantos}) + ${entre(a, PESO['+'] + 1)}`, t: 'numero', p: PESO['+'] }
      }
      case 'MAYUSCULAS': return f('UCase', 'texto', a)
      case 'MINUSCULAS': return f('LCase', 'texto', a)
      case 'RECORTAR':
        this.avisos.add('RECORTAR también quitaba los espacios repetidos de dentro del texto; Trim solo quita los de los lados.')
        return f('Trim', 'texto', a)
      case 'LARGO': return f('Len', 'numero', a)
      case 'IZQUIERDA': return f('Left', 'texto', a, b)
      case 'DERECHA': return f('Right', 'texto', a, b)
      case 'EXTRAER': return f('Mid', 'texto', a, b, c)
      case 'REEMPLAZAR': return f('Replace', 'texto', a, b, c)
      case 'RELLENAR': return f('PadLeft', 'texto', a, b, c)
      case 'CONTIENE': return une('>', f('InStr', 'numero', a, b), uno('0', 'numero'), 'logico')
      case 'FORMATO': {
        if (!b || NUMERO.test(b.e)) {
          const d = b ? Math.min(8, Math.max(0, Number(b.e))) : 2
          return f('Format', 'texto', a, uno(`"#,##0${d ? `.${'0'.repeat(d)}` : ''}"`, 'texto'))
        }
        return f('Format', 'texto', a, uno(`"#,##0." & String(${b.e}, "0")`, 'texto'))
      }
      case 'FECHATEXTO': return f('Format', 'texto', a, uno('"Long Date"', 'texto'))
      case 'HOY': return uno('Date', 'fecha')
      case 'SUMARDIAS': return f('DateAdd', 'fecha', uno('"d"', 'texto'), b, a)
      case 'SUMARMESES': return f('DateAdd', 'fecha', uno('"m"', 'texto'), b, a)
      case 'DIAS': return f('DateDiff', 'numero', uno('"d"', 'texto'), a, b)
      case 'EDAD': return { e: `DateDiff("yyyy", ${a.e}, Date) - IIf(Format(Date, "mmdd") < Format(${a.e}, "mmdd"), 1, 0)`, t: 'numero', p: PESO['-'] }
      case 'ANIO': return f('Year', 'numero', a)
      case 'MES': return f('Month', 'numero', a)
      case 'DIA': return f('Day', 'numero', a)
    }
    throw new Fallo(`La función «${n}» no se puede pasar a código.`)
  }

  // ---- Condiciones ----

  private compara(op: Operador, a: Trozo, s: string): Trozo {
    const b = () => this.valor(s, a.t)
    const texto = (x: Trozo) => x.e
    switch (op) {
      case 'vacio': return uno(`IsEmpty(${a.e})`, 'logico')
      case 'no_vacio': return { e: `Not IsEmpty(${a.e})`, t: 'logico', p: 3 }
      case 'marcado': return a.t === 'logico' ? a : uno(`CBool(${a.e})`, 'logico')
      case 'no_marcado': return { e: a.t === 'logico' ? `Not ${entre(a, 4)}` : `Not CBool(${a.e})`, t: 'logico', p: 3 }
      case 'contiene': return une('>', uno(`InStr(${a.e}, ${texto(this.valor(s, 'texto'))})`, 'numero'), uno('0', 'numero'), 'logico')
      case 'no_contiene': return une('=', uno(`InStr(${a.e}, ${texto(this.valor(s, 'texto'))})`, 'numero'), uno('0', 'numero'), 'logico')
      case 'empieza': return une('=', uno(`InStr(${a.e}, ${texto(this.valor(s, 'texto'))})`, 'numero'), uno('1', 'numero'), 'logico')
      case 'termina': {
        const x = this.valor(s, 'texto')
        return une('=', uno(`Right(${a.e}, Len(${x.e}))`, 'texto'), x, 'logico')
      }
    }
    const SIGNO: Partial<Record<Operador, string>> = { igual: '=', distinto: '<>', mayor: '>', mayor_igual: '>=', menor: '<', menor_igual: '<=' }
    if (!s.trim() && (op === 'igual' || op === 'distinto')) return this.compara(op === 'igual' ? 'vacio' : 'no_vacio', a, s)
    const r = une(SIGNO[op]!, a, b(), 'logico')
    // En los bloques, lo que está vacío no es menor que nada.
    return (op === 'menor' || op === 'menor_igual') && !/^(Date|Globals|Application)/.test(a.e) && a.t !== 'logico' ? une('And', { e: `Not IsEmpty(${a.e})`, t: 'logico', p: 3 }, r, 'logico') : r
  }
  private condicion(c: Condiciones): Trozo {
    if (!c.lista.length) throw new Fallo('Falta la condición de una acción.')
    const una = (k: Condicion): Trozo => {
      if (k.operador === 'valido' || k.operador === 'no_valido') {
        const v = `${this.control(k.control).nombre}.Valid`
        return k.operador === 'valido' ? uno(v, 'logico') : { e: `Not ${v}`, t: 'logico', p: 3 }
      }
      return this.compara(k.operador, esFormula(k.control) ? this.nodo(arbolDe(k.control)) : this.dato(k.control), k.valor)
    }
    const op = c.unir === 'todas' ? 'And' : 'Or'
    return c.lista.map(una).reduce((a, b) => une(op, a, b, 'logico'))
  }
  /** `DB.Clientes.Where("ciudad = ?", x)`. */
  private registros(tabla: string, c: Condiciones): string {
    const t = this.tabla(tabla)
    const datos: string[] = []
    const una = (k: Condicion): string => {
      const col = this.columna(t, k.control)
      const q = /^[a-z_][a-z0-9_]*$/.test(col.nombre) && !SQL.has(col.nombre) ? col.nombre : `"${col.nombre.replaceAll('"', '""')}"`
      const tipo = deColumna(col)
      const dato = (x = this.valor(k.valor, tipo)) => {
        datos.push((tipo === 'numero' && x.t !== 'numero' ? this.numero(x) : x).e)
        return '?'
      }
      const parecido = (antes: string, tras: string) => {
        if (tipo !== 'texto') throw new Fallo(`«${col.nombre}» no es un campo de texto: esa condición no se puede pasar a código.`)
        const x = this.valor(k.valor, 'texto')
        const literal = /^"[^"]*"$/.test(x.e)
        dato(uno(literal ? `"${antes}${x.e.slice(1, -1)}${tras}"` : [antes && `"${antes}"`, entre(x, 6), tras && `"${tras}"`].filter(Boolean).join(' & '), 'texto'))
        return `LOWER(${q}) LIKE LOWER(?)`
      }
      const vacio = tipo === 'texto' ? `(${q} IS NULL OR ${q} = '')` : `${q} IS NULL`
      const lleno = tipo === 'texto' ? `${q} <> ''` : `${q} IS NOT NULL`
      switch (k.operador) {
        case 'vacio': return vacio
        case 'no_vacio': return lleno
        case 'marcado': return dato(uno('True', 'logico')), `${q} = ?`
        case 'no_marcado': return dato(uno('False', 'logico')), `(${q} IS NULL OR ${q} = ?)`
        case 'contiene': return parecido('%', '%')
        case 'no_contiene': return `(${q} IS NULL OR NOT ${parecido('%', '%')})`
        case 'empieza': return parecido('', '%')
        case 'termina': return parecido('%', '')
        case 'igual': return !k.valor.trim() ? vacio : (dato(), tipo === 'texto' ? `LOWER(${q}) = LOWER(?)` : `${q} = ?`)
        case 'distinto': return !k.valor.trim() ? lleno : (dato(), tipo === 'texto' ? `(${q} IS NULL OR LOWER(${q}) <> LOWER(?))` : `(${q} IS NULL OR ${q} <> ?)`)
        case 'mayor': case 'mayor_igual': case 'menor': case 'menor_igual':
          return dato(), `${q} ${{ mayor: '>', mayor_igual: '>=', menor: '<', menor_igual: '<=' }[k.operador]} ?`
      }
      throw new Fallo('Una condición no se puede pasar a código.')
    }
    if (!c.lista.length) return `DB.${tabla}`
    const que = c.lista.map(una).join(c.unir === 'todas' ? ' AND ' : ' OR ')
    return `DB.${tabla}.Where(${[comillas(que).e, ...datos].join(', ')})`
  }

  // ---- Acciones ----

  bloque(lista: Accion[], sangria = this.sangria) {
    this.sangria = sangria
    lista.forEach((a, i) => this.accion(a, lista.slice(i + 1)))
  }
  private valores(fila: string, tabla: string, l: Asignacion[]) {
    const t = this.tabla(tabla)
    for (const v of l) {
      const c = this.columna(t, v.nombre)
      if (!IDENTIFICADOR.test(v.nombre)) throw new Fallo(`El campo «${v.nombre}» tiene un nombre que no vale en el código. Cámbialo antes de pasarlo.`)
      const x = this.valor(v.valor, deColumna(c))
      this.pon(`${fila}.${v.nombre} = ${x.e}`)
    }
  }
  private conFila(tabla: string, fila: string, hacer: () => void) {
    const antes = this.filas
    this.filas = { ...antes, [tabla]: fila }
    hacer()
    this.filas = antes
  }
  private bucle(t: 'For' | 'Do', lista: Accion[], antes?: () => void) {
    this.alrededor.push(t)
    this.dentro(() => {
      antes?.()
      this.bloque(lista)
    })
    this.alrededor.pop()
  }
  /** Lo de dentro se guarda entero o no se guarda. */
  private transaccion(hacer: () => void, siFalla?: () => void) {
    this.pon('DB.BeginTrans')
    this.pon('Try')
    this.alrededor.push('transaccion')
    this.dentro(() => {
      hacer()
      this.pon('DB.CommitTrans')
    })
    this.alrededor.pop()
    this.pon('Catch')
    this.dentro(() => {
      this.pon('DB.Rollback')
      if (siFalla) siFalla()
      else this.pon('Err.Raise Err.Description')
    })
    this.pon('End Try')
  }
  private cerrarTransacciones(hasta: number, orden: 'DB.CommitTrans' | 'DB.Rollback') {
    for (const _ of this.alrededor.slice(hasta).filter((x) => x === 'transaccion')) this.pon(orden)
  }
  private si(condiciones: Condiciones, entonces: Accion[], sino: Accion[], palabra = 'If'): void {
    this.pon(`${palabra} ${this.condicion(condiciones).e} Then`)
    this.dentro(() => this.bloque(entonces))
    const [otra] = sino
    // «Si no, si…» se lee mejor seguido. Lo que necesita un cálculo antes no puede.
    if (sino.length === 1 && otra.tipo === 'si' && !JSON.stringify(otra.condiciones).toUpperCase().includes('SIERROR')) return this.si(otra.condiciones, otra.entonces, otra.sino, 'ElseIf')
    if (sino.length) {
      this.pon('Else')
      this.dentro(() => this.bloque(sino))
    }
    this.pon('End If')
  }
  private decide(condicion: string, si: Accion[], no: Accion[]) {
    this.pon(`If ${condicion} Then`)
    this.dentro(() => this.bloque(si))
    if (no.length) {
      this.pon('Else')
      this.dentro(() => this.bloque(no))
    }
    this.pon('End If')
  }
  private terminar() {
    this.cerrarTransacciones(0, 'DB.Rollback')
    const { fin } = this.s
    if (fin.clase === 'function') this.pon(`${fin.nombre} = False`)
    this.pon(fin.clase === 'sub' ? 'Exit Sub' : fin.clase === 'function' ? 'Exit Function' : 'Application.Stop')
  }

  private accion(a: Accion, despues: Accion[]) {
    const llama = (que: string, datos: string[]) => {
      if (a.tipo !== 'llamar' && a.tipo !== 'codigo') return
      if (a.control) this.asigna(a.control, () => uno(`${que}(${datos.join(', ')})`, '?'))
      else this.pon(`${que}${datos.length ? ` ${datos.join(', ')}` : ''}`)
    }
    const usa = (cita: string, l: Accion[]) => JSON.stringify(l).includes(cita)
    switch (a.tipo) {
      case 'guardar': return this.pon(`Me.Save${a.callado ? ' True' : ''}`)
      case 'eliminar': return this.pon(`Me.Delete${a.callado ? ' True' : ''}`)
      case 'nuevo': return this.pon('Me.AddNew')
      case 'validar': return this.pon('Me.Validate')
      case 'cerrar': return this.pon('Me.Close')
      case 'primero': return this.pon('Me.MoveFirst')
      case 'anterior': return this.pon('Me.MovePrevious')
      case 'siguiente': return this.pon('Me.MoveNext')
      case 'ultimo': return this.pon('Me.MoveLast')
      case 'refrescar': return this.pon('Application.Refresh')
      case 'salir': return this.pon('Application.Quit')
      case 'respaldar': return this.pon('Application.Backup')
      case 'restaurar': return this.pon('Application.Restore')
      case 'usuarios': return this.pon('Application.ManageUsers')
      case 'cambiar_clave': return this.pon('Application.ChangePassword')
      case 'cerrar_sesion': return this.pon('Application.LogOff')
      case 'mostrar': case 'ocultar': return this.pon(`${this.control(a.control).nombre}.Visible = ${a.tipo === 'mostrar' ? 'True' : 'False'}`)
      case 'activar': case 'desactivar': return this.pon(`${this.control(a.control).nombre}.Enabled = ${a.tipo === 'activar' ? 'True' : 'False'}`)
      case 'enfocar': return this.pon(`${this.control(a.control).nombre}.SetFocus`)
      case 'marcar_error': return this.pon(`${this.control(a.control).nombre}.ErrorText = ${this.texto(a.texto || 'El valor no es válido.').e}`)
      case 'poner': return this.asigna(a.control, (t) => this.valor(a.valor, t))
      case 'sumar': return this.asigna(a.control, () => this.opera('+', this.dato(a.control), this.numero(this.valor(a.valor, 'numero'))))
      case 'calcular': return this.asigna(a.control, () => {
        const [x, y] = [this.numero(this.valor(a.a || '0', 'numero')), this.numero(this.valor(a.b || '0', 'numero'))]
        return a.operacion === '%' ? this.opera('/', this.opera('*', x, y), uno('100', 'numero')) : this.opera(a.operacion, x, y)
      })
      case 'mensaje': {
        const clase = { informacion: 'vbInformation', exito: 'vbSuccess', aviso: 'vbExclamation', error: 'vbCritical' }[a.clase ?? 'informacion']
        return this.pon(`MsgBox ${this.texto(a.texto).e}, ${clase}${a.titulo ? `, ${this.texto(a.titulo).e}` : ''}`)
      }
      case 'notificar': {
        const clase = { informacion: '', exito: ', vbSuccess', aviso: ', vbExclamation', error: ', vbCritical' }[a.clase]
        return this.pon(`Notify ${this.texto(a.texto).e}${clase}`)
      }
      case 'notificar_sistema': return this.pon(`Application.Notify ${this.texto(a.titulo).e}, ${this.texto(a.texto).e}`)
      case 'preguntar': {
        const botones = a.si === 'Sí' && a.no === 'No' && !a.titulo ? [] : [comillas(a.si).e, comillas(a.no).e, ...(a.titulo ? [this.texto(a.titulo).e] : [])]
        const pregunta = `Ask(${[this.texto(a.texto).e, ...botones].join(', ')})`
        return a.entonces.length || !a.sino.length ? this.decide(pregunta, a.entonces, a.sino) : this.decide(`Not ${pregunta}`, a.sino, [])
      }
      case 'pedir': {
        const v = this.nueva('respuesta')
        const tipo = { texto: '', parrafo: '"memo"', numero: '"number"', fecha: '"date"', contrasena: '"password"', lista: `Array(${a.opciones.map((o) => comillas(o).e).join(', ')})` }[a.entrada]
        const datos = [this.texto(a.texto).e, a.titulo ? this.texto(a.titulo).e : '""', a.inicial ? this.valor(a.inicial, 'texto').e : '""', tipo]
        while (datos.length > 1 && (!datos.at(-1) || datos.at(-1) === '""')) datos.pop()
        this.pon(`${v} = InputBox(${datos.join(', ')})`)
        // Solo cancelar deja de dar una respuesta; vacío también cuenta si el dato era obligatorio.
        this.pon(`If ${a.obligatorio ? `IsEmpty(${v})` : `IsNull(${v})`} Then`)
        this.dentro(() => {
          this.bloque(a.cancelar)
          this.terminar()
        })
        this.pon('End If')
        return this.asigna(a.control, () => uno(v, '?'))
      }
      case 'si': return this.si(a.condiciones, a.entonces, a.sino)
      case 'repetir': {
        const v = this.nueva('vuelta', 'Integer')
        const antes = this.vuelta
        this.pon(`For ${v} = 1 To ${this.numero(this.valor(a.veces || '0', 'numero')).e}`)
        this.vuelta = v
        this.bucle('For', a.acciones)
        this.vuelta = antes
        return this.pon('Next')
      }
      case 'mientras': {
        const cuenta = this.contar(usa('{vuelta}', a.acciones))
        const c = this.condicion(a.condiciones)
        if (this.previas.length) {
          // La condición necesita un cálculo antes: se hace en cada vuelta.
          const previas = this.previas.splice(0)
          this.pon('Do')
          this.bucle('Do', a.acciones, () => {
            this.previas.push(...previas)
            this.pon(`If Not ${entre(c, 4)} Then Exit Do`)
            cuenta.sumar()
          })
        } else {
          this.pon(`Do While ${c.e}`)
          this.bucle('Do', a.acciones, cuenta.sumar)
        }
        this.pon('Loop')
        return cuenta.fin()
      }
      case 'por_cada': {
        const cuenta = this.contar(usa('{vuelta}', a.acciones))
        const v = this.nueva('registro', this.tabla(a.tabla).nombre)
        this.pon(`For Each ${v} In ${this.registros(a.tabla, a.filtro)}`)
        this.conFila(a.tabla, v, () => this.bucle('For', a.acciones, cuenta.sumar))
        this.pon('Next')
        return cuenta.fin()
      }
      case 'intentar':
        this.pon('Try')
        this.dentro(() => this.bloque(a.acciones))
        this.pon('Catch')
        this.dentro(() => this.bloque(a.error))
        return this.pon('End Try')
      case 'transaccion': return this.transaccion(() => this.bloque(a.acciones), a.error.length ? () => this.bloque(a.error) : undefined)
      case 'esperar': return this.pon(`Sleep ${a.ms}`)
      case 'romper': case 'continuar': {
        const k = this.alrededor.findLastIndex((x) => x !== 'transaccion')
        if (k < 0) throw new Fallo('«Salir del bucle» y «Pasar a la siguiente vuelta» solo sirven dentro de un bucle.')
        this.cerrarTransacciones(k, 'DB.CommitTrans')
        return this.pon(`${a.tipo === 'romper' ? 'Exit' : 'Continue'} ${this.alrededor[k]}`)
      }
      case 'detener': return this.terminar()
      case 'devolver': {
        const v = this.valor(a.valor, '?')
        this.cerrarTransacciones(0, 'DB.CommitTrans')
        return this.pon(`Return ${v.e}`)
      }
      case 'crear_registro': {
        const t = this.tabla(a.tabla)
        const v = this.nueva('nuevo', t.nombre)
        this.pon(`Set ${v} = New ${t.nombre}`)
        this.valores(v, a.tabla, a.valores)
        this.pon(`${v}.Save`)
        const k = claveDe(t)
        if (a.control && k) this.asigna(a.control, () => uno(`${v}.${k.nombre}`, deColumna(k)))
        if (usa('{afectados}', despues)) this.pon(`${this.cuantos()} = 1`)
        return
      }
      case 'cambiar_registros': {
        const v = this.nueva('registro', this.tabla(a.tabla).nombre)
        const n = usa('{afectados}', despues) ? this.cuantos() : ''
        if (n) this.pon(`${n} = 0`)
        return this.transaccion(() => {
          this.pon(`For Each ${v} In ${this.registros(a.tabla, a.filtro)}`)
          this.dentro(() => {
            this.conFila(a.tabla, v, () => this.valores(v, a.tabla, a.valores))
            this.pon(`${v}.Save`)
            if (n) this.pon(`${n} = ${n} + 1`)
          })
          this.pon('Next')
        })
      }
      case 'borrar_registros': {
        const n = usa('{afectados}', despues) ? `${this.cuantos()} = ` : ''
        // Sin condiciones, el código pide decirlo con todas las letras.
        return this.pon(a.filtro.lista.length ? `${n}${this.registros(a.tabla, a.filtro)}.Delete` : n ? `${n}DB.Execute("DELETE FROM ${this.nombreSql(a.tabla)}")` : `DB.Execute "DELETE FROM ${this.nombreSql(a.tabla)}"`)
      }
      case 'buscar': {
        const v = this.nueva('registro', this.tabla(a.tabla).nombre)
        this.pon(`Set ${v} = ${this.registros(a.tabla, a.filtro)}.First`)
        if (!a.entonces.length) return this.decide(`${v} Is Nothing`, a.sino, [])
        this.pon(`If Not ${v} Is Nothing Then`)
        this.dentro(() => this.conFila(a.tabla, v, () => this.bloque(a.entonces)))
        if (a.sino.length) {
          this.pon('Else')
          this.dentro(() => this.bloque(a.sino))
        }
        return this.pon('End If')
      }
      case 'cuenta': {
        const f = { contar: 'Count', sumar: 'Sum', promedio: 'Avg', minimo: 'Min', maximo: 'Max' }[a.calculo]
        const col = a.calculo === 'contar' ? undefined : this.columna(this.tabla(a.tabla), a.campo)
        return this.asigna(a.control, () => uno(`${this.registros(a.tabla, a.filtro)}.${f}${col ? `("${col.nombre}")` : ''}`, col && ['minimo', 'maximo'].includes(a.calculo) ? deColumna(col) : 'numero'))
      }
      case 'abrir': {
        const f = this.s.proyecto.formularios.find((f) => f.id === a.formulario)
        if (!f) throw new Fallo('Una acción abre un formulario que ya no existe.')
        this.valeNombre(f.nombre, 'formulario')
        for (const d of a.datos ?? []) {
          if (!IDENTIFICADOR.test(d.nombre)) throw new Fallo(`«${d.nombre}» no vale como nombre en el código.`)
          this.pon(`${f.nombre}.${d.nombre} = ${this.valor(d.valor, '?').e}`)
        }
        return this.pon(`${f.nombre}.Show${a.clave && f.tabla ? ` ${this.valor(a.clave, '?').e}` : ''}`)
      }
      case 'informe': {
        const i = this.s.proyecto.informes?.find((i) => i.id === a.informe)
        if (!i) throw new Fallo('Una acción abre un informe que ya no existe.')
        this.valeNombre(i.nombre, 'informe')
        const t = i.tabla ? this.s.tablas.find((t) => t.nombre === i.tabla) : undefined
        const SIGNO: Partial<Record<Operador, string>> = { igual: '=', distinto: '<>', mayor: '>', mayor_igual: '>=', menor: '<', menor_igual: '<=', contiene: 'like', no_contiene: 'not like', empieza: 'starts', termina: 'ends', vacio: '=', no_vacio: '<>', marcado: '=', no_marcado: '=' }
        const donde = a.filtro.lista.map((k) => {
          const v = k.operador === 'vacio' || k.operador === 'no_vacio' ? 'Nothing' : k.operador === 'marcado' ? 'True' : k.operador === 'no_marcado' ? 'False' : this.valor(k.valor, deColumna(t?.columnas.find((c) => c.nombre === k.control))).e
          return `.Where("${k.control}", "${SIGNO[k.operador]}", ${v})`
        }).join('')
        const que = a.modo === 'ver' ? 'Show' : a.modo === 'imprimir' ? 'Print' : `Export "${a.modo}"`
        return this.pon(`Reports.${i.nombre}${donde}${donde && a.filtro.unir === 'alguna' ? '.Any' : ''}.${que}`)
      }
      case 'llamar': {
        const q = this.s.proyecto.procedimientos?.find((q) => q.id === a.procedimiento)
        if (!q) throw new Fallo('Una acción usa un procedimiento que ya no existe.')
        const datos = q.parametros.map((n) => this.valor(a.datos.find((d) => d.nombre === n)?.valor ?? '', '?').e)
        while (datos.at(-1) === 'Nothing') datos.pop()
        return llama(this.valeNombre(q.nombre, 'procedimiento'), datos)
      }
      case 'codigo': return llama(`${a.modulo}.${a.rutina}`, a.datos.map((d) => this.valor(d.valor, '?').e))
    }
  }
  private nombreSql = (n: string) => (/^[a-z_][a-z0-9_]*$/.test(n) && !SQL.has(n) ? n : `""${n}""`)
  private cuantos() { return (this.afectados ||= this.nueva('afectados', 'Integer')) }
  /** Cuenta las vueltas de un bucle que no lo hace por sí mismo, si alguien las lee. */
  private contar(hace: boolean) {
    const antes = this.vuelta
    if (!hace) return { sumar: () => {}, fin: () => {} }
    const v = this.nueva('vuelta', 'Integer')
    this.pon(`${v} = 0`)
    this.vuelta = v
    return { sumar: () => this.pon(`${v} = ${v} + 1`), fin: () => void (this.vuelta = antes) }
  }
}

/** Todas las palabras de un código, para no repetir un nombre. */
export const palabras = (codigo: string) => new Set((codigo.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []).map((s) => s.toLowerCase()))

/** Un procedimiento como función pública. */
export function funcionDe(q: Procedimiento, p: Proyecto, tablas: Tabla[], usados: Set<string>): { codigo: string; avisos: string[] } {
  const mal = malNombre(q.nombre)
  if (mal) throw new Fallo(`«${q.nombre}» no vale como nombre en el código: ${mal}. Cámbialo antes de pasarlo.`)
  for (const d of q.parametros) if (malNombre(d)) throw new Fallo(`El dato «${d}» no vale como nombre en el código: ${malNombre(d)}. Cámbialo antes de pasarlo.`)
  const propios = new Set([...usados, q.nombre.toLowerCase(), ...q.parametros.map((d) => d.toLowerCase())])
  const { lineas, avisos } = aCodigo(q.acciones, { proyecto: p, tablas, formulario: null, datos: Object.fromEntries(q.parametros.map((d) => [d, d])), fin: { clase: 'todo' }, usados: propios })
  return { codigo: `Public Function ${q.nombre}(${q.parametros.map((d) => `Optional ${d}`).join(', ')})\n${lineas.join('\n') || '    '}\nEnd Function\n`, avisos }
}
/** Quien usaba el procedimiento pasa a usar la función del módulo. */
export function cambiarLlamadas(p: Proyecto, q: Procedimiento, modulo: string) {
  const listas = [...p.formularios.flatMap((f) => listasDe(f)), ...(p.plantillas ?? []).flatMap((t) => t.controles.flatMap(listasDeControl))].map((l) => l.acciones).concat((p.procedimientos ?? []).map((o) => o.acciones))
  for (const l of listas)
    for (const { accion: a } of recorrer(l)) {
      if (a.tipo !== 'llamar' || a.procedimiento !== q.id) continue
      const datos = q.parametros.map((nombre) => ({ nombre, valor: a.datos.find((d) => d.nombre === nombre)?.valor ?? '' }))
      const { control, pausa } = a
      for (const k of Object.keys(a)) delete (a as unknown as Record<string, unknown>)[k]
      Object.assign(a, { tipo: 'codigo', modulo, rutina: q.nombre, datos, control, ...(pausa && { pausa }) })
    }
}
