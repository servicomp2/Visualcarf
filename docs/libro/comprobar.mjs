// Comprueba los ejemplos del manual con el propio programa.
// Uso: node docs/libro/comprobar.mjs ejemplos.json
// ```vb              rutinas de un formulario      ```vb trozo          líneas sueltas
// ```vb modulo Uno   un módulo                     ```vb clase Uno      una clase
// ```vb mal          tiene que dar error           ```formula           una por línea; tras → va el resultado
// ```sql             se ejecuta con SQLite sobre una copia de «Mi Tienda»; ```sql cambia, si no es un SELECT
import { copyFileSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

const raiz = resolve(import.meta.dirname, '../..')
const web = `${raiz}/web`
const guia = `${raiz}/target/libro/proyecto/mi-tienda`
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href.replace(/index\.cjs$/, 'dist/node/index.js'))
const s = await createServer({ root: web, configFile: `${web}/vite.config.ts`, mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'error', appType: 'custom' })
const fallos = []
let hechos = 0
try {
  const { traducirProyecto } = await s.ssrLoadModule('/src/nucleo/codigo/proyecto.ts')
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
    } else if (e.idioma === 'sql') {
      const copia = `${raiz}/target/libro/comprobar.db`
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
      const { errores } = traducirProyecto(p, p.esquema)
      if (clase === 'mal') { if (!errores.length) falla('tendría que dar error y no lo da') }
      else for (const x of errores) falla(`${x.unidad}, línea ${x.linea}: ${x.mensaje}`)
    }
  }
} finally {
  await s.close()
}
for (const f of fallos) console.error(f)
console.log(`${hechos} ejemplos comprobados, ${fallos.length} fallos`)
if (fallos.length) process.exitCode = 1
