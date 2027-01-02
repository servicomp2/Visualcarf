// Comprueba los ejemplos del manual con el propio programa.
// Uso: node docs/libro/comprobar.mjs ejemplos.json
// ```vb              rutinas de un formulario      ```vb trozo          líneas sueltas
// ```vb modulo Uno   un módulo                     ```vb clase Uno      una clase
// ```vb mal          tiene que dar error           ```vb da             «expresión → resultado», una por línea: se calcula
// ```vb corre        se ejecuta: lo que enseña cada MsgBox es lo que dice su «' → …». Con rutinas propias, empieza por Main
// ```formula           una por línea; tras → va el resultado
// ```sql             se ejecuta con SQLite sobre una copia de «Mi Tienda»; ```sql cambia, si no es un SELECT
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const raiz = resolve(import.meta.dirname, '../..')
const web = `${raiz}/web`
const guia = `${raiz}/target/libro/proyecto/mi-tienda`
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href.replace(/index\.cjs$/, 'dist/node/index.js'))
const s = await createServer({ root: web, configFile: `${web}/vite.config.ts`, mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'error', appType: 'custom' })
const temporal = dirname(resolve(process.argv[2]))
const fallos = []
const ordenes = []
let hechos = 0
try {
  const { traducirProyecto } = await s.ssrLoadModule('/src/nucleo/codigo/proyecto.ts')
  const { Maquina } = await s.ssrLoadModule('/src/nucleo/codigo/maquina.ts')
  const { texto: escribir } = await s.ssrLoadModule('/src/nucleo/codigo/valores.ts')
  const { CATALOGO } = await s.ssrLoadModule('/src/nucleo/modelo.ts')
  const { errorDeFormula, evaluar } = await s.ssrLoadModule('/src/nucleo/formula.ts')
  const base = JSON.parse(readFileSync(`${guia}/mi-tienda.vcarf`, 'utf8'))
  base.variables = [{ nombre: 'iva', valor: '16' }]
  base.procedimientos = [{ id: 'p1', nombre: 'PrecioConIva', parametros: ['precio'], acciones: [] }]
  base.informes = [{ id: 'i1', nombre: 'infFacturas', titulo: 'Ventas por cliente', tabla: 'facturas', secciones: [], grupos: [], orden: [], parametros: [] }]
  const prefijos = Object.entries(CATALOGO).map(([tipo, c]) => [c.prefijo, tipo]).sort((a, b) => b[0].length - a[0].length)
  const modulos = new Map()
  let capitulo = ''
  for (const e of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
    if (e.capitulo !== capitulo) { modulos.clear(); capitulo = e.capitulo }
    const falla = (m) => fallos.push(`Capítulo ${e.capitulo}, ${e.idioma} ${e.info}: ${m}\n${e.texto.split('\n').map((l, i) => `  ${i + 1}  ${l}`).join('\n')}`)
    hechos++
    if (e.idioma === 'formula') {
      for (const l of e.texto.split('\n').filter((l) => l.trim())) {
        const [f, esperado] = l.split('→').map((x) => x.trim())
        const mal = errorDeFormula(f.replace(/^=/, ''))
        if (mal) falla(`${f}: ${mal}`)
        else if (esperado && !f.includes('{')) {
          const v = evaluar(f.replace(/^=/, ''), () => null)
          const t = v === true ? 'Sí' : v === false ? 'No' : String(v).replace('.', ',')
          if (t !== esperado) falla(`${f} da ${t} y el libro dice ${esperado}`)
        }
      }
    } else if (e.info === 'da' || e.info === 'corre') {
      const filas = e.texto.split('\n').filter((l) => l.trim())
      const entero = e.info === 'corre' && /^(Public |Private )?(Sub|Function|Property)\b/m.test(e.texto)
      const esperado = e.info === 'da' ? filas.map((l) => l.split(' → ').slice(1).join(' → ').trim()) : filas.filter((l) => l.includes("' → ")).map((l) => l.split("' → ")[1].trim())
      const codigo = e.info === 'da' ? `Sub Main()\n${filas.map((l) => `MsgBox ${l.split(' → ')[0].trim()}`).join('\n')}\nEnd Sub` : entero ? e.texto : `Sub Main()\n${e.texto}\nEnd Sub`
      const p = { ...structuredClone(base), modulos: [...modulos.values(), { id: 'x', nombre: 'Ejemplo', clase: 'modulo', codigo }] }
      const { programa, errores } = traducirProyecto(p, p.esquema)
      for (const x of errores) falla(`${x.unidad}, línea ${x.linea}: ${x.mensaje}`)
      if (errores.length) continue
      const dichos = []
      try {
        await new Maquina(JSON.parse(JSON.stringify(programa)), { funcion: (_, d) => (dichos.push(escribir(d[0]).replace(/\r?\n/g, '⏎').trim()), 1) }).llamarEn('Ejemplo', 'Main')
      } catch (x) { dichos.push(`Error: ${x.message}`) }
      if (!esperado.length) falla('no dice qué tiene que salir')
      if (dichos.join('|') !== esperado.join('|')) falla(`da ${dichos.join(' | ')} y el libro dice ${esperado.join(' | ')}`)
    } else if (e.idioma === 'sql') {
      ordenes.push({ sql: e.texto.trim(), datos: (e.texto.match(/\?/g) ?? []).length, hacer: !e.texto.includes('?'), falla, mal: e.info === 'mal' })
      if (e.info === 'mal' || /\bYEAR\(|\bCONCAT\(|\bTRUE\b/.test(e.texto)) continue
      const copia = `${temporal}/comprobar.db`
      copyFileSync(`${guia}/datos.db`, copia)
      const db = new DatabaseSync(copia)
      try { e.info.includes('cambia') ? db.exec(e.texto) : db.prepare(e.texto).all() } catch (x) { falla(x.message) } finally { db.close(); rmSync(copia) }
    } else {
      const p = structuredClone(base)
      const [clase, nombre] = e.info.split(' ')
      const trozo = clase === 'trozo' || (clase === 'mal' && !/\b(Sub|Function)\b/.test(e.texto))
      const f = p.formularios.find((f) => f.nombre === 'frmFacturasFicha')
      if (clase === 'modulo' || clase === 'clase') modulos.set(nombre, { id: nombre, nombre, clase, codigo: e.texto })
      else {
        f.codigo = trozo ? `Private Sub Form_Load()\n${e.texto}\nEnd Sub\n` : e.texto
        for (const [n] of e.texto.matchAll(/\b[a-z]{3}[A-ZÁÉÍÓÚ]\w*/g)) {
          const tipo = prefijos.find(([x]) => n.startsWith(x))?.[1]
          if (!tipo || n.startsWith('frm') || n.startsWith('inf') || f.controles.some((c) => c.nombre.toLowerCase() === n.toLowerCase())) continue
          f.controles.push({ id: n, tipo, nombre: n, x: 0, y: 0, ancho: 10, alto: 10, anclas: {}, visible: true, activo: true, ...structuredClone(CATALOGO[tipo].inicial), ...(tipo === 'rejilla' ? { tabla: 'lineas' } : {}) })
        }
      }
      p.modulos = [...modulos.values()]
      const { errores, consultas } = traducirProyecto(p, p.esquema)
      for (const c of consultas) ordenes.push({ sql: c.sql, datos: c.datos, falla })
      if (clase === 'mal') { if (!errores.length) falla('tendría que dar error y no lo da') }
      else for (const x of errores) falla(`${x.unidad}, línea ${x.linea}: ${x.mensaje}`)
    }
  }
  // El SQL pasa por el mismo sitio que en las aplicaciones.
  if (ordenes.length) {
    const [db, lista] = [`${temporal}/sql.db`, `${temporal}/sql.json`]
    copyFileSync(`${guia}/datos.db`, db)
    writeFileSync(lista, JSON.stringify(ordenes.map(({ sql, datos, hacer }) => ({ sql, datos, hacer }))))
    const r = JSON.parse(execFileSync('cargo', ['run', '-q', '-p', 'vcarf-datos', '--example', 'comprobar_sql', '--', db, lista], { cwd: raiz, encoding: 'utf8', env: { ...process.env, CARGO_TARGET_DIR: `${raiz}/target` } }))
    r.forEach((m, i) => { if (ordenes[i].mal ? !m : m) ordenes[i].falla(ordenes[i].mal ? 'el SQL tendría que dar error' : `SQL: ${m}\n${ordenes[i].sql}`) })
    rmSync(db)
  }
} finally {
  await s.close()
}
for (const f of fallos) console.error(f)
console.log(`${hechos} ejemplos y ${ordenes.length} órdenes SQL comprobados, ${fallos.length} fallos`)
if (fallos.length) process.exitCode = 1
