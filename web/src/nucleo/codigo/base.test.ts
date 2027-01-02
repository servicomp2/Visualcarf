import { beforeEach, describe, expect, it } from 'vitest'
import type { Datos, Lote } from '../api'
import type { Columna, Fila, Tabla, Valor } from '../modelo'
import { BaseCodigo, MIEMBROS_BASE, MIEMBROS_REGISTRO } from './base'
import { Maquina, type Anfitrion } from './maquina'
import { Objeto } from './objetos'
import { traducir, type Contexto } from './traducir'
import { Fecha, type Dato } from './valores'

// Un SQLite de verdad, en memoria. El SQL estándar se prueba en Rust; aquí, lo que el código hace con él.
interface Sqlite {
  exec(s: string): void
  prepare(s: string): { all(...v: unknown[]): Fila[]; run(...v: unknown[]): { changes: number; lastInsertRowid: number } }
}
const { DatabaseSync } = (globalThis as unknown as { process: { getBuiltinModule(n: string): { DatabaseSync: new (r: string) => Sqlite } } }).process.getBuiltinModule('node:sqlite')

const col = (nombre: string, tipo: Columna['tipo'], extra: Partial<Columna> = {}): Columna => ({ nombre, tipo, obligatoria: false, clave: false, automatica: false, referencia: null, ...extra })
const CLIENTES: Tabla = { nombre: 'Clientes', columnas: [col('id', 'entero', { clave: true, automatica: true }), col('nombre', 'texto'), col('saldo', 'decimal'), col('activo', 'booleano'), col('alta', 'fecha')] }

let db: Sqlite
let base: BaseCodigo
let cambios = 0
const enSqlite = (v: unknown) => (typeof v === 'boolean' ? Number(v) : v)
function datos(): Datos {
  const obtener = async (t: string, k: Valor) => db.prepare(`SELECT * FROM "${t}" WHERE id = ?`).all(enSqlite(k))[0] ?? null
  return {
    async hacer(orden: string, v: unknown[]) {
      const q = db.prepare(orden)
      if (!/^select/i.test(orden)) return { columnas: [], filas: [], afectados: Number(q.run(...v.map(enSqlite)).changes) }
      const filas = q.all(...v.map(enSqlite))
      const nombres = Object.keys(filas[0] ?? { id: 0 })
      return { columnas: nombres.map((n) => ({ nombre: n, tipo: CLIENTES.columnas.find((c) => c.nombre === n)?.tipo ?? (typeof filas[0]?.[n] === 'string' ? 'fecha' as const : 'decimal' as const) })), filas, afectados: 0 }
    },
    obtener,
    async insertar(t: string, v: Fila) {
      const n = Object.keys(v)
      const r = db.prepare(`INSERT INTO "${t}" (${n.join()}) VALUES (${n.map(() => '?').join()})`).run(...Object.values(v).map(enSqlite))
      return (await obtener(t, Number(r.lastInsertRowid)))!
    },
    async actualizar(t: string, k: Valor, v: Fila) {
      db.prepare(`UPDATE "${t}" SET ${Object.keys(v).map((n) => `${n} = ?`).join()} WHERE id = ?`).run(...Object.values(v).map(enSqlite), k)
      return (await obtener(t, k))!
    },
    async eliminar(t: string, k: Valor) { db.prepare(`DELETE FROM "${t}" WHERE id = ?`).run(k) },
  } as unknown as Datos
}
beforeEach(() => {
  db = new DatabaseSync(':memory:')
  db.exec("CREATE TABLE Clientes (id INTEGER PRIMARY KEY, nombre TEXT, saldo NUMERIC, activo BOOLEAN, alta DATE); INSERT INTO Clientes VALUES (1, 'Ana', 10, 1, '2026-01-31'), (2, 'Bea', 20, 0, NULL), (3, 'Leo', NULL, 1, '2025-12-01')")
  cambios = 0
  base = new BaseCodigo({
    datos: datos(), tablas: () => [CLIENTES], alCambiar: () => cambios++,
    async iniciar() {
      db.exec('BEGIN')
      const volver: (() => void)[] = []
      const luego = new Set<() => void>()
      return {
        datos: datos(), alDeshacer: (f: () => void) => volver.push(f), alConfirmar: (f: () => void) => luego.add(f),
        async confirmar() { db.exec('COMMIT'); luego.forEach((f) => f()) },
        async deshacer() { volver.reverse().forEach((f) => f()); db.exec('ROLLBACK') },
      } as unknown as Lote
    },
  })
})

const contexto: Contexto = {
  objetos: () => ({ DB: { nombre: 'DB', miembros: ['Clientes', ...MIEMBROS_BASE] } }),
  funciones: {},
  tipos: { clientes: { nombre: 'Clientes', miembros: [...CLIENTES.columnas.map((c) => c.nombre), ...MIEMBROS_REGISTRO], nuevo: true } },
}
const anfitrion: Anfitrion = {
  objeto: () => base,
  leer: (o, n) => (o as Objeto).leer(n),
  poner: (o, n, v) => (o as Objeto).poner(n, v),
  llamar: (o, n, d) => (o as Objeto).llamar(n, d),
  recorrer: (o) => (o as Objeto).recorrer(),
  funcion: () => null,
  crear: (t) => base.crear(t),
}
const traduce = (cuerpo: string) => traducir([{ nombre: 'M', clase: 'modulo', codigo: `Function F()\n${cuerpo}\nEnd Function` }], contexto)
async function da(cuerpo: string): Promise<Dato> {
  const { programa, errores } = traduce(cuerpo)
  expect(errores).toEqual([])
  return new Maquina(programa, anfitrion).llamarEn('M', 'F')
}

describe('código: base de datos', () => {
  it('recorre una tabla con condiciones', async () => {
    expect(await da('Dim c, s\nFor Each c In DB.Clientes.Where("saldo > ?", 5).OrderBy("nombre DESC")\ns = s & c.Nombre & ":" & c!saldo + 1 & " "\nNext\nF = s')).toBe('Bea:21 Ana:11 ')
    expect(await da('Dim c, s\nFor Each c In DB.Clientes\ns = s & c.id\nNext\nF = s')).toBe('123')
  })
  it('hace totales y busca', async () => {
    expect(await da('F = DB.Clientes.Count & "," & DB.Clientes.Where("activo = ?", True).Count & "," & DB.Clientes.Sum("saldo") & "," & DB.Clientes.Where("id > 9").Sum("saldo") & "," & DB.Clientes.Max("alta")')).toBe('3,2,30,0,31/01/2026')
    expect(await da('F = DB.Clientes.Find(2).nombre & DB.Clientes(1).nombre & (DB.Clientes.Find(99) Is Nothing) & DB.Clientes.Where("id = 9").Exists')).toBe('BeaAnaSíNo')
    expect(await da('F = DB.Clientes.Find(1).alta')).toEqual(new Fecha('2026-01-31'))
  })
  it('crea, cambia y borra registros', async () => {
    expect(await da('Dim c As New Clientes\nc.nombre = "Eva"\nc.saldo = "7.5"\nc.alta = "2026-05-01"\nF = c.IsNew\nc.Save\nF = F & c.id & c.IsNew\nc.saldo = c.saldo * 2\nc.Save\nF = F & DB.Clientes.Find(c.id).saldo')).toBe('Sí4No15')
    expect(await da('Dim c As Clientes\nSet c = DB.Clientes.Find(4)\nc.Delete\nF = DB.Clientes.Count')).toBe(3)
    expect(await da('F = DB.Clientes.Where("saldo IS NULL").Update("saldo", 1) & DB.Clientes.Where("saldo < ?", 5).Delete')).toBe('11')
    expect(cambios).toBe(5)
    await expect(da('DB.Clientes.Delete')).rejects.toThrow('Falta Where')
    await expect(da('Dim c As New Clientes\nc.saldo = "mucho"')).rejects.toThrow('No se puede guardar en «saldo»')
  })
  it('lee con Recordset, como en VB6', async () => {
    expect(await da('Dim rs As Recordset, s\nSet rs = DB.OpenRecordset("SELECT id, nombre FROM Clientes WHERE id < ?", 3)\nDo Until rs.EOF\ns = s & rs!nombre & rs("id") & rs.Fields("nombre")\nrs.MoveNext\nLoop\nF = s & rs.RecordCount\nrs.Close')).toBe('Ana1AnaBea2Bea2')
    expect(await da('F = DB.Value("SELECT nombre FROM Clientes WHERE id = ?", 3) & DB.Execute("DELETE FROM Clientes WHERE id = 3")')).toBe('Leo1')
    await expect(da('Dim rs\nSet rs = DB.Query("SELECT id FROM Clientes")\nrs.id = 1')).rejects.toThrow('solo se lee')
  })
  it('deshace las transacciones, también en los objetos', async () => {
    expect(await da('Dim c As New Clientes\nDB.BeginTrans\nc.nombre = "Eva"\nc.Save\nDB.Clientes.Where("id < 3").Delete\nDB.Rollback\nF = DB.Clientes.Count & c.IsNew')).toBe('3Sí')
    expect(cambios).toBe(0)
    await da('DB.BeginTrans\nDB.Clientes.Find(1).Delete\nDB.CommitTrans')
    expect(cambios).toBe(1)
    // Lo que se deja a medias se deshace.
    await da('DB.BeginTrans\nDB.Clientes.Find(2).Delete')
    expect(await base.cerrar()).toBe(true)
    expect(db.prepare('SELECT id FROM Clientes').all()).toHaveLength(2)
  })
  it('señala tablas y campos que no existen, y recoge el SQL para comprobarlo', () => {
    const r = traduce('Dim c As New Clientes\nc.nombr = 1\nDB.Cliente.Count\nF = DB.Clientes.Where("x = ?", 1, 2).OrderBy("y").First\nDB.Execute "DELETE FROM z"')
    expect(r.errores.map((e) => `${e.linea}: ${e.mensaje}`)).toEqual(['3: «Clientes» no tiene «nombr». ¿Querías decir «nombre»?', '4: «DB» no tiene «Cliente». ¿Querías decir «Clientes»?'])
    expect(r.consultas.map((c) => [c.sitio.linea, c.sql, c.datos])).toEqual([[5, 'SELECT * FROM "Clientes" ORDER BY y', 0], [5, 'SELECT * FROM "Clientes" WHERE (x = ?)', 2], [6, 'DELETE FROM z', 0]])
  })
})

describe('código: transacciones una dentro de otra', () => {
  const cuantos = () => db.prepare('SELECT COUNT(*) AS n FROM Clientes').all()[0].n
  const anade = 'DB.Execute "INSERT INTO Clientes (nombre) VALUES (\'X\')"\n'
  it('se guardan con la de fuera', async () => {
    await da(`DB.BeginTrans\n${anade}DB.BeginTrans\n${anade}DB.CommitTrans\nDB.CommitTrans`)
    expect(cuantos()).toBe(5)
  })
  it('si la de dentro se deshace, no se guarda nada', async () => {
    await expect(da(`DB.BeginTrans\n${anade}DB.BeginTrans\n${anade}DB.Rollback\nDB.CommitTrans`)).rejects.toThrow('no se ha guardado nada')
    expect(cuantos()).toBe(3)
  })
})
