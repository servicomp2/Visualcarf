// Saca del propio programa las tablas de los apéndices, para que el manual no se olvide de nada.
// Uso: node docs/libro/referencia.mjs salida.json
// Se detiene si el programa tiene algo que aquí no está explicado.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const raiz = resolve(import.meta.dirname, '../..')
const web = `${raiz}/web`
const { createServer } = await import(pathToFileURL(createRequire(`${web}/package.json`).resolve('vite')).href.replace(/index\.cjs$/, 'dist/node/index.js'))
const s = await createServer({ root: web, configFile: `${web}/vite.config.ts`, mode: 'test', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'error', appType: 'custom' })
const de = (ruta) => s.ssrLoadModule(`/src/${ruta}`)
const textos = JSON.parse(readFileSync(`${import.meta.dirname}/textos.json`, 'utf8'))
const faltan = []
const explicar = (grupo, nombre) => textos[grupo]?.[nombre] ?? (faltan.push(`${grupo}.${nombre}`), '')

const fuente = (r) => readFileSync(`${raiz}/${r}`, 'utf8')
/** Lo que necesitan las referencias del lenguaje: las palabras, cómo se usa cada parte y todos los mensajes de error. */
function lenguaje(P, V, B, W, E, controles) {
  const sintaxis = fuente('web/src/nucleo/codigo/sintaxis.ts')
  const reservadas = /RESERVADAS = new Set\('([^']+)'/.exec(sintaxis)[1].split(' ')
  // «On Error» y otras que solo cuentan en su sitio.
  const otras = ['error', 'explicit', 'collection', 'class_initialize', 'me', 'err', 'iif']
  const valores = fuente('web/src/nucleo/codigo/valores.ts')
  const tipos = [...[.../const TIPOS[^{]*\{[^}]*\}> = \{([\s\S]*?)\n\}/.exec(valores)[1].matchAll(/^  (\w+):/gm)].map((m) => m[1]), ...[.../const IGUALES[^{]*\{(.*)\}/.exec(valores)[1].matchAll(/(\w+): '/g)].map((m) => m[1])]
  const acceso = {}
  for (const c of controles) for (const [n, m] of Object.entries(P.miembrosDe(c.tipo))) {
    const clase = m.llama ? 'Método' : m.pone ? 'Propiedad' : 'Propiedad, solo se lee'
    acceso[n] = acceso[n] && acceso[n] !== clase ? 'Propiedad' : clase
  }
  const sql = fuente('crates/datos/src/estandar.rs')
  const palabrasSql = [...new Set([.../RESERVADAS: [^=]*= \[([\s\S]*?)\];/.exec(sql)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]))].filter((n) => !['RIGHT', 'FULL', 'CROSS'].includes(n))
  const funcionesSql = /Hay ([A-Z_, ]+ y [A-Z_]+)\./.exec(sql)[1].split(/, | y /)
  // Lo que va entre «${}» cambia en cada caso: se enseña con puntos suspensivos.
  const mensajes = (rutas, patron) => [...new Set(rutas.flatMap((r) => [...fuente(r).matchAll(patron)].map((m) => limpio(m[2]))))].filter((t) => /\s/.test(t) && !/^…?[^a-záéíóúñ]*$/i.test(t)).sort((a, b) => a.replace(/^[«…]+/, '').localeCompare(b.replace(/^[«…]+/, ''), 'es'))
  const limpio = (t) => {
    let r = '', hondo = 0
    for (let i = 0; i < t.length; i++) {
      if (!hondo && t.startsWith('${', i)) { hondo = 1; i++; r += '…' }
      else if (hondo) hondo += t[i] === '{' ? 1 : t[i] === '}' ? -1 : 0
      else r += t[i]
    }
    return r.replace(/\{[^{} ]*\}/g, '…').replace(/\\(["'`])/g, '$1').replace(/…+/g, '…')
  }
  const c = 'web/src/nucleo/codigo/'
  const alto = /(?:alto\(|mensaje: |new Alto\()(?:[^'`"\n(]*\? )?(['`])((?:\\.|\$\{(?:[^{}]|\{[^{}]*\}|`[^`]*`)*\}|(?!\1)[^\\])*)\1/g
  const fallo = /new Fallo\((?:[^'`"\n]*\? )?(['`])((?:\\.|\$\{(?:[^{}]|\{[^{}]*\}|`[^`]*`)*\}|(?!\1)[^\\])*)\1/g
  const malo = /malo\((?:format!\()?(")((?:\\.|[^"\\])*)"/g
  return {
    reservadas: [...reservadas].sort(), acceso,
    mensajes: {
      escribir: mensajes([`${c}lexico.ts`, `${c}sintaxis.ts`, `${c}traducir.ts`], alto),
      ejecutar: mensajes(['maquina', 'valores', 'objetos', 'pantalla', 'base', 'ventana'].map((n) => `${c}${n}.ts`).concat('web/src/nucleo/decimal.ts', 'web/src/nucleo/valores.ts'), fallo),
      sql: mensajes(['crates/datos/src/estandar.rs'], malo),
    },
    todo: [...new Set([...reservadas, ...otras, ...tipos, ...Object.keys(V.CONSTANTES), ...palabrasSql, ...funcionesSql, ...Object.values(E.EVENTOS).map((e) => e.nombre), 'Timer',
      ...Object.keys(acceso), ...P.MIEMBROS_FORMULARIO, ...P.MIEMBROS_OTRO, ...B.MIEMBROS_BASE, ...B.MIEMBROS_TABLA, ...B.MIEMBROS_REGISTRO, ...B.MIEMBROS_REGISTROS, ...W.MIEMBROS_APLICACION, ...W.MIEMBROS_INFORME])],
    conTitulo: [...Object.values(V.FUNCIONES).map((q) => q.uso.split(/[( ]/)[0]), ...Object.keys(W.DE_PANTALLA), 'IIf'],
  }
}
try {
  const { CATALOGO, PIEZAS } = await de('nucleo/modelo.ts')
  const { filasControl, eventosControl, filasFormulario, eventosFormulario } = await de('ide/filas.ts')
  const L = await de('ide/logica.ts')
  const { AYUDA } = await de('nucleo/formula.ts')
  const I = await de('ide/informes.ts')
  const V = await de('nucleo/codigo/valores.ts')
  const B = await de('nucleo/codigo/base.ts')
  const P = await de('nucleo/codigo/pantalla.ts')
  const W = await de('nucleo/codigo/ventana.ts')
  const E = await de('nucleo/codigo/eventos.ts')

  const col = (nombre, tipo, mas = {}) => ({ nombre, tipo, obligatoria: false, clave: false, automatica: false, referencia: null, ...mas })
  const tablas = [
    { nombre: 'categorias', columnas: [col('id', 'entero', { clave: true }), col('nombre', 'texto'), col('depende', 'entero', { referencia: 'categorias' })] },
    { nombre: 'ventas', columnas: [col('id', 'entero', { clave: true }), col('fecha', 'fecha'), col('categoria', 'entero', { referencia: 'categorias' }), col('total', 'decimal')] },
  ]
  const grafico = { forma: 'barras', grupo: 'fecha', periodo: 'mes', calculo: 'sumar', campo: 'total', porValor: false, limite: 12, cadaSegundos: 0 }
  // Las propiedades dependen de otras: se prueba cada control en todos sus estados.
  const estados = [{}, { obligatorio: true }, { relacion: { tabla: 'categorias', mostrar: 'nombre' } }, { tabla: 'ventas' }, { tabla: 'categorias' }, { tabla: 'ventas', editable: true }, { tabla: 'ventas', editable: true, enlace: 'categoria' }, { formato: 'mascara' }, { tabla: 'ventas', grafico }, { carpeta: true }]
  const opciones = (o) => (o.opciones && !['campo', 'tabla', 'relacion', 'mostrar', 'padre', 'detalle', 'campoImagen', 'enlace', 'grafico.grupo', 'grafico.campo', 'menu', 'alAbrir', 'base'].includes(o.id) ? o.opciones.map(([, t]) => t) : [])
  const ficha = (o) => ({ id: o.id, cat: o.cat, nombre: o.nombre, ayuda: o.ayuda, opciones: opciones(o) })
  const controles = Object.entries(CATALOGO).map(([tipo, c]) => {
    const props = new Map(), eventos = new Map()
    for (const e of estados) {
      if (e.relacion && !['lista', 'combo', 'opciones', 'lista_visible', 'casillas'].includes(tipo)) continue
      if (e.grafico && tipo !== 'grafico') continue
      if (e.formato && tipo !== 'texto') continue
      const o = { id: 'c1', tipo, nombre: `${c.prefijo}Uno`, x: 0, y: 0, ancho: c.ancho, alto: c.alto, anclas: {}, visible: true, activo: true, ...structuredClone(c.inicial), ...structuredClone(e) }
      const f = { id: 'f1', nombre: 'frmUno', titulo: 'Uno', ancho: 800, alto: 600, tabla: 'categorias', controles: [o], enMenu: true }
      const p = { formularios: [f, { ...f, id: 'f2', nombre: 'frmDos', controles: [] }], informes: [], procedimientos: [], variables: [] }
      for (const k of filasControl(p, f, o, tablas)) if (!props.has(k.id)) props.set(k.id, ficha(k))
      for (const k of eventosControl(o)) if (!eventos.has(k.id)) eventos.set(k.id, { id: k.id, nombre: k.nombre, ayuda: k.ayuda.replace(/\{\w+Uno\.campo\}/, '{nombre.campo}'), codigo: k.id === 'clic' && tipo === 'temporizador' ? 'Timer' : (E.EVENTOS[k.id]?.nombre ?? '') })
    }
    const piezas = PIEZAS.flatMap((g) => g.piezas.filter((q) => q.tipo === tipo).map((q) => ({ nombre: q.nombre, categoria: g.categoria })))
    return { tipo, nombre: c.nombre, prefijo: c.prefijo, piezas, para: explicar('controles', tipo), props: [...props.values()], eventos: [...eventos.values()], codigo: Object.keys(P.miembrosDe(tipo)) }
  })
  for (const n of new Set(controles.flatMap((c) => c.codigo))) explicar('miembros', n)

  const f = { id: 'f1', nombre: 'frmUno', titulo: 'Uno', ancho: 800, alto: 600, tabla: null, controles: [], enMenu: true }
  const dos = { ...f, id: 'f2', nombre: 'frmDos' }
  const miembros = (grupo, l) => l.map((n) => ({ nombre: n, ayuda: explicar(grupo, n) }))

  const informe = { id: 'i1', nombre: 'infUno', titulo: 'Uno', tabla: 'ventas', papel: 'carta', horizontal: false, grupos: [], orden: [], parametros: [], filtro: { unir: 'todas', lista: [] }, margenes: { izquierda: 38, derecha: 38, arriba: 38, abajo: 38 }, secciones: [] }
  const unir = (l) => [...new Map(l.flat().reverse().map((k) => [k.id, ficha(k)])).values()].reverse()
  const elementos = [
    ['texto', { texto: 'x' }], ['campo', { campo: 'total', formato: 'moneda' }], ['campo', { campo: 'categoria' }], ['total', { calculo: 'sumar', campo: 'total' }], ['formula', { a: '', b: '', operacion: '*', formato: 'numero' }],
    ['linea', {}], ['recuadro', {}], ['imagen', {}], ['grafico', { grafico }],
  ].map(([tipo, mas]) => I.filasElemento(informe, { id: 'e', tipo, x: 0, y: 0, ancho: 10, alto: 10, ...mas }, tablas))
  const secciones = ['titulo', 'grupo', 'detalle', 'resumen'].map((tipo) => I.filasSeccion({ tipo, alto: 100, visible: true, elementos: [] }))

  const salida = {
    controles,
    formulario: { props: filasFormulario({ formularios: [f, dos], inicio: null }, f, tablas).map(ficha), eventos: eventosFormulario().map((k) => ({ id: k.id, nombre: k.nombre, ayuda: k.ayuda, codigo: E.EVENTOS[k.id]?.nombre ?? '' })) },
    acciones: L.ACCIONES.map(([grupo, l]) => ({ grupo, lista: l.map(([tipo, nombre]) => ({ nombre, ayuda: explicar('acciones', tipo) })) })),
    sistema: L.SISTEMA.map(([n, t]) => ({ nombre: `{${n}}`, ayuda: t })),
    formulas: AYUDA.map(([grupo, l]) => ({ grupo, lista: l.map(([uso, ayuda]) => ({ nombre: uso, ayuda })) })),
    funciones: [...Object.values(V.FUNCIONES), ...Object.values(W.DE_PANTALLA)].map((q) => ({ nombre: q.uso, ayuda: q.ayuda })),
    constantes: Object.entries(V.CONSTANTES).map(([n]) => { const [nombre, ayuda] = explicar('constantes', n); return { nombre, ayuda } }),
    miembros: Object.fromEntries([...new Set(controles.flatMap((c) => c.codigo))].map((n) => [n, textos.miembros?.[n] ?? ''])),
    ...lenguaje(P, V, B, W, E, controles),
    me: miembros('me', P.MIEMBROS_FORMULARIO), otro: miembros('otro', P.MIEMBROS_OTRO), aplicacion: miembros('aplicacion', W.MIEMBROS_APLICACION), informeCodigo: miembros('informe', W.MIEMBROS_INFORME),
    db: miembros('db', B.MIEMBROS_BASE), tabla: miembros('tabla', B.MIEMBROS_TABLA), registro: miembros('registro', B.MIEMBROS_REGISTRO), recordset: miembros('recordset', B.MIEMBROS_REGISTROS),
    informe: { informe: unir([I.filasInforme(informe, tablas)]), seccion: unir(secciones), elemento: unir(elementos), piezas: I.PIEZAS_INFORME.map((g) => ({ categoria: g.categoria, piezas: g.piezas.map((q) => q.nombre) })) },
  }
  if (faltan.length) {
    console.error(`Falta explicar en textos.json: ${faltan.join(', ')}`)
    process.exitCode = 1
  }
  // Las ayudas nombran las tablas de muestra de arriba: en el libro valen para cualquiera.
  const generales = [
    ['Campo de «categorias» en el que se guarda.', 'Campo de la tabla en el que se guarda.'],
    ['Campo de «ventas» que señala al registro de «categorias».', 'Campo que señala al registro del formulario.'],
    ['Qué se lee de «categorias» en lugar de su clave.', 'Qué campo de la otra tabla se lee en lugar de su clave.'],
  ]
  let r = JSON.stringify(salida, null, 1)
  for (const [de, a] of generales) r = r.replaceAll(de, a)
  if (/«(categorias|ventas)»/.test(r)) throw new Error('Una ayuda nombra una tabla de muestra')
  writeFileSync(process.argv[2], r)
} finally {
  await s.close()
}
