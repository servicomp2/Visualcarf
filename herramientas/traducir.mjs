// Traduce el código de un proyecto como lo hace el IDE, para probar el motor sin abrirlo.
// Uso: node herramientas/traducir.mjs proyecto.vcarf salida.vcarf
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const web = resolve(import.meta.dirname, '../web')
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href.replace(/index\.cjs$/, 'dist/node/index.js'))
const s = await createServer({ root: web, configFile: `${web}/vite.config.ts`, mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'error', appType: 'custom' })
try {
  const { conPrograma, traducirProyecto } = await s.ssrLoadModule('/src/nucleo/codigo/proyecto.ts')
  const p = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  const { errores } = traducirProyecto(p, p.esquema ?? [])
  for (const e of errores) console.error(`${e.unidad}, línea ${e.linea}: ${e.mensaje}`)
  if (errores.length) process.exitCode = 1
  else writeFileSync(process.argv[3], JSON.stringify(conPrograma(p, p.esquema ?? [])))
} finally {
  await s.close()
}
