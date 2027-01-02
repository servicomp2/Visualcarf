// Genera pantallas y controles a partir de las tablas.
import { listasDe, recorrer, todosLosElementos } from './acciones'
import { errorDeFormula, esFormula } from './formula'
import { citasDe, elementosDe, type Informe } from './reporte'
import { completar } from './herencia'
import {
  aTitulo, crearControl, crearFormulario, nombreLibre,
  type Accion, type Columna, type ColumnaRejilla, type Condiciones, type Control, type Formulario, type Procedimiento, type Proyecto, type Relacion, type Tabla, type TipoControl,
} from './modelo'

const POR_TIPO: Record<Columna['tipo'], TipoControl> = {
  texto: 'texto',
  texto_largo: 'texto_largo',
  entero: 'numero',
  decimal: 'numero',
  booleano: 'casilla',
  fecha: 'fecha',
  fecha_hora: 'fecha_hora',
  otro: 'texto',
}

const pascal = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1)).join('')

/** Campo más útil para identificar un registro: el primer texto o, si no hay, la clave. */
export function campoVisible(t: Tabla): string {
  return (t.columnas.find((c) => c.tipo === 'texto' && !c.clave) ?? t.columnas.find((c) => c.tipo === 'texto_largo' && !c.clave) ?? t.columnas.find((c) => c.clave) ?? t.columnas[0]).nombre
}

export function relacionDe(c: Columna, tablas: Tabla[]): Relacion | undefined {
  const t = c.referencia ? tablas.find((t) => t.nombre === c.referencia) : undefined
  return t && { tabla: t.nombre, mostrar: campoVisible(t) }
}

export function columnasRejilla(t: Tabla, tablas: Tabla[], maximo = 6): ColumnaRejilla[] {
  const utiles = t.columnas.filter((c) => !c.automatica && c.tipo !== 'texto_largo')
  return (utiles.length ? utiles : t.columnas).slice(0, maximo).map((c) => {
    const relacion = relacionDe(c, tablas)
    return { campo: c.nombre, titulo: aTitulo(c.nombre), ...(relacion && { relacion }) }
  })
}

/** Etiqueta y control para un campo, ya enlazados. Los añade al formulario. */
export function agregarCampo(f: Formulario, c: Columna, tablas: Tabla[], x: number, y: number): Control[] {
  const relacion = relacionDe(c, tablas)
  const tipo = relacion ? 'lista' : POR_TIPO[c.tipo]
  const titulo = aTitulo(c.nombre)
  const nuevos: Control[] = []
  const poner = (t: TipoControl, py: number, prefijo: string, extra: Partial<Control>) => {
    const control = crearControl(f, t, x, py, { nombre: nombreLibre(f, prefijo + pascal(c.nombre)), ...extra })
    f.controles.push(control)
    nuevos.push(control)
    return control
  }
  const comunes = { campo: c.nombre, obligatorio: c.obligatoria && !c.automatica && tipo !== 'casilla', activo: !c.automatica }
  if (tipo === 'casilla') {
    poner('casilla', y + 24, 'chk', { ...comunes, texto: titulo, ancho: 240 })
  } else {
    poner('etiqueta', y, 'lbl', { texto: titulo + (comunes.obligatorio ? ' *' : ''), estilo: 'secundario', ancho: 240 })
    const prefijo = { numero: 'num', fecha: 'fec', fecha_hora: 'fec', lista: 'lst' }[tipo as string] ?? 'txt'
    poner(tipo, y + 24, prefijo, { ...comunes, ...(relacion && { relacion }), ...(tipo === 'texto_largo' ? {} : { ancho: 240 }) })
  }
  return nuevos
}

/** Todos los campos editables en dos columnas. Devuelve los controles y la altura ocupada. */
export function agregarCampos(f: Formulario, t: Tabla, tablas: Tabla[], x: number, y: number) {
  const nuevos: Control[] = []
  let columna = 0
  let fila = y
  for (const c of t.columnas.filter((c) => !c.automatica)) {
    const largo = c.tipo === 'texto_largo' && !c.referencia
    if (largo && columna === 1) {
      columna = 0
      fila += 72
    }
    const puestos = agregarCampo(f, c, tablas, x + columna * 272, fila)
    nuevos.push(...puestos)
    if (largo) {
      puestos[puestos.length - 1].ancho = 512
      fila += 136
    } else if (columna === 1) {
      columna = 0
      fila += 72
    } else {
      columna = 1
    }
  }
  if (columna === 1) fila += 72
  return { nuevos, fin: fila }
}

export function nombreFormulario(p: Pick<Proyecto, 'formularios'>, base: string): string {
  const usados = new Set(p.formularios.map((f) => f.nombre.toLowerCase()))
  let nombre = base
  for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `${base}${n}`
  return nombre
}

/** Tablas cuyos registros dependen de los de otra: las líneas de una factura. */
export const detallesDe = (t: Tabla, tablas: Tabla[]) => tablas.filter((o) => o.nombre !== t.nombre && o.columnas.some((c) => c.referencia === t.nombre))

/** Tabla que se edita con las líneas del registro del formulario. */
export function agregarDetalle(f: Formulario, hija: Tabla, tablas: Tabla[], x: number, y: number, ancho = 560): Control {
  const enlace = hija.columnas.find((c) => c.referencia === f.tabla)!.nombre
  const numericas = (patron: RegExp) => hija.columnas.find((c) => (c.tipo === 'decimal' || c.tipo === 'entero') && !c.referencia && patron.test(c.nombre))
  const cantidad = numericas(/^(cantidad|unidades|cant)$/i)
  const precio = numericas(/^precio/i)
  const importe = numericas(/^(importe|subtotal|total|monto)$/i)
  const columnas: ColumnaRejilla[] = columnasRejilla({ ...hija, columnas: hija.columnas.filter((c) => c.nombre !== enlace) }, tablas, 12)
  for (const k of columnas) {
    if (cantidad && precio && importe && k.campo === importe.nombre) k.formula = `={${cantidad.nombre}} * {${precio.nombre}}`
    // El precio se trae del producto, si allí se llama igual.
    const de = columnas.find((o) => o.relacion && tablas.find((t) => t.nombre === o.relacion!.tabla)?.columnas.some((c) => c.nombre === k.campo && !c.clave))
    if (precio && k.campo === precio.nombre && de) k.copiar = { columna: de.campo, campo: k.campo }
    if (cantidad && k.campo === cantidad.nombre) k.inicial = '1'
  }
  const c = crearControl(f, 'rejilla', x, y, {
    nombre: nombreLibre(f, `tbl${pascal(hija.nombre)}`), tabla: hija.nombre, enlace, editable: true, buscador: false, columnas, ancho, alto: 240,
    anclas: { izquierda: true, derecha: true, arriba: true, abajo: true },
  })
  f.controles.push(c)
  // El total del registro es la suma de sus líneas.
  if (importe) {
    const total = tablas.find((t) => t.nombre === f.tabla)?.columnas.find((k) => k.tipo === 'decimal' && /^(total|importe|monto)$/i.test(k.nombre))
    const destino = total && f.controles.find((k) => k.campo === total.nombre)
    if (destino) destino.calculo = `=SUMA({${c.nombre}.${importe.nombre}})`
  }
  return c
}

/** Listado con buscador y ficha para crear, editar y eliminar. */
export function generarPantallas(p: Proyecto, t: Tabla, tablas: Tabla[], detalle?: Tabla): Formulario[] {
  const base = pascal(t.nombre)
  const titulo = aTitulo(t.nombre)

  const ficha = crearFormulario(nombreFormulario(p, `frm${base}Ficha`), titulo)
  ficha.enMenu = false
  ficha.tabla = t.nombre
  ficha.ancho = 560
  Object.assign(ficha.ventana!, { borde: 'fija', minimizar: false, maximizar: false })
  let { fin } = agregarCampos(ficha, t, tablas, 24, 24)
  if (detalle) {
    ficha.ancho = 760
    Object.assign(ficha.ventana!, { borde: 'redimensionable', maximizar: true })
    agregarDetalle(ficha, detalle, tablas, 24, fin, 712)
    fin += 256
  }
  ficha.alto = fin + 64
  const boton = (f: Formulario, nombre: string, texto: string, x: number, y: number, extra: Partial<Control>) =>
    f.controles.push(crearControl(f, 'boton', x, y, { nombre, texto, ...extra }))
  const pie = { izquierda: false, derecha: true, arriba: false, abajo: true }
  boton(ficha, 'btnGuardar', 'Guardar', ficha.ancho - 144, fin + 8, { estilo: 'principal', anclas: pie, clic: [{ tipo: 'guardar' }, { tipo: 'cerrar' }] })
  boton(ficha, 'btnCancelar', 'Cancelar', ficha.ancho - 272, fin + 8, { anclas: pie, clic: [{ tipo: 'cerrar' }] })
  boton(ficha, 'btnEliminar', 'Eliminar', 24, fin + 8, {
    estilo: 'peligro',
    anclas: { ...pie, izquierda: true, derecha: false },
    clic: [{ tipo: 'eliminar' }, { tipo: 'cerrar' }],
  })

  const listado = crearFormulario(nombreFormulario(p, `frm${base}`), titulo)
  listado.controles.push(
    crearControl(listado, 'etiqueta', 24, 24, { nombre: 'lblTitulo', texto: titulo, estilo: 'titulo', ancho: 400, alto: 32 }),
  )
  boton(listado, 'btnNuevo', 'Nuevo', 656, 24, {
    estilo: 'principal',
    anclas: { izquierda: false, derecha: true, arriba: true, abajo: false },
    clic: [{ tipo: 'abrir', formulario: ficha.id }],
  })
  listado.controles.push(
    crearControl(listado, 'rejilla', 24, 72, {
      nombre: `tbl${base}`,
      ancho: 752,
      alto: 464,
      anclas: { izquierda: true, derecha: true, arriba: true, abajo: true },
      tabla: t.nombre,
      columnas: columnasRejilla(t, tablas),
      alAbrir: ficha.id,
    }),
  )
  return [listado, ficha]
}

/** Tablas que la aplicación necesita, incluidas las relacionadas. */
export function tablasUsadas(p: Proyecto, tablas: Tabla[]): Tabla[] {
  const deAcciones = (l: Accion[]) => [...recorrer(l)].map(({ accion: a }) => ('tabla' in a ? a.tabla : null))
  const pendientes = p.formularios.flatMap((f) => [
    f.tabla,
    ...listasDe(f).flatMap((l) => deAcciones(l.acciones)),
    ...f.controles.flatMap((c) => [c.tabla, c.relacion?.tabla, c.grafico?.relacion?.tabla, ...(c.columnas ?? []).map((k) => k.relacion?.tabla)]),
  ])
  for (const q of p.procedimientos ?? []) pendientes.push(...deAcciones(q.acciones))
  for (const i of p.informes ?? []) pendientes.push(i.tabla, ...elementosDe(i).map((e) => e.relacion?.tabla))
  // En el código, también pueden estar dentro de una consulta escrita.
  const codigo = [...p.formularios, ...(p.modulos ?? [])].map((o) => o.codigo ?? '').join('\n').toLowerCase()
  if (codigo.trim()) pendientes.push(...tablas.filter((t) => codigo.includes(t.nombre.toLowerCase())).map((t) => t.nombre))
  // El motor crea las consultas: necesitan sus tablas.
  for (const c of p.consultas ?? []) pendientes.push(...c.fuentes.map((f) => f.tabla))
  const usadas = new Set<string>()
  while (pendientes.length) {
    const nombre = pendientes.pop()
    const t = nombre && !usadas.has(nombre) ? tablas.find((t) => t.nombre === nombre) : undefined
    if (!t) continue
    usadas.add(t.nombre)
    pendientes.push(...t.columnas.map((c) => c.referencia))
  }
  return tablas.filter((t) => usadas.has(t.nombre) && !t.vista)
}

const ESPECIALES = ['pagina', 'paginas', 'fecha', 'hora', 'registro', 'grupo']
function conocida(i: Informe, t: Tabla, tablas: Tabla[], cita: string): boolean {
  if (ESPECIALES.includes(cita) || i.parametros.some((q) => q.nombre === cita)) return true
  const [campo, otro] = cita.split('.')
  const c = t.columnas.find((k) => k.nombre === campo)
  return !!c && (!otro || !!tablas.find((q) => q.nombre === c.referencia)?.columnas.some((k) => k.nombre === otro))
}

/** Un procedimiento visto como un formulario sin controles, para lo que solo entiende de formularios. */
export const contextoDe = (q: Procedimiento | null): Formulario => ({ ...crearFormulario(q?.nombre ?? '', q?.nombre ?? ''), id: q?.id ?? '', alAbrirse: q?.acciones ?? [] })

const DE_REGISTRO: Accion['tipo'][] = ['guardar', 'nuevo', 'eliminar', 'primero', 'anterior', 'siguiente', 'ultimo']

/** Problemas que harían fallar la aplicación en otro equipo. */
export function revisar(p: Proyecto, tablas: Tabla[]): string[] {
  const avisos: string[] = []
  const tabla = (n: string | null | undefined) => tablas.find((t) => t.nombre === n)
  const existe = (id: string) => p.formularios.some((f) => f.id === id)
  const globales = new Set((p.variables ?? []).map((v) => v.nombre))
  /** Una fórmula mal escrita o una variable que no existe. */
  const texto = (di: (que: string) => void, s: string | undefined) => {
    if (!s) return
    const mal = esFormula(s) ? errorDeFormula(s) : null
    if (mal) di(`hay una fórmula mal escrita. ${mal}`)
    for (const m of s.matchAll(/\{\$([\p{L}\p{N}_]+)\}/gu)) if (!globales.has(m[1])) di(`la variable de la aplicación «${m[1]}» no existe.`)
  }
  const condiciones = (di: (que: string) => void, t: Tabla | undefined, c: Condiciones) => {
    if (t) for (const k of c.lista) if (!t.columnas.some((q) => q.nombre === k.control)) di(`el campo «${k.control}» no existe en «${t.nombre}».`)
    for (const k of c.lista) texto(di, k.valor)
  }
  const acciones = (f: Formulario, donde: string, lista: Accion[], evento: string) => {
    const hay = (id: string) => (id.startsWith('@$') ? globales.has(id.slice(2)) : id.startsWith('@') ? id.length > 1 : esFormula(id) ? !errorDeFormula(id) : f.controles.some((c) => c.id === id))
    for (const { accion: a, bucles } of recorrer(lista)) {
      const di = (que: string) => avisos.push(`${donde}: ${que}`)
      if (a.tipo === 'abrir' && !existe(a.formulario)) di('abre un formulario que ya no existe.')
      const opcional = a.tipo === 'llamar' || a.tipo === 'codigo' || a.tipo === 'crear_registro'
      if ('control' in a && !(opcional && !a.control) && !hay(a.control)) di(a.control && a.control !== '@' ? 'una acción usa un control que ya no existe.' : 'a una acción le falta el control o la variable.')
      if (DE_REGISTRO.includes(a.tipo) && !f.tabla) di('la acción necesita que el formulario tenga una tabla.')
      if (a.tipo === 'guardar' && evento === 'antesGuardar') di('«Guardar el registro» no puede ir dentro de «Antes de guardar».')
      if ((a.tipo === 'romper' || a.tipo === 'continuar') && !bucles) di('«Salir del bucle» y «Pasar a la siguiente vuelta» solo sirven dentro de un bucle.')
      if (a.tipo === 'si' || a.tipo === 'mientras') {
        if (!a.condiciones.lista.length) di('falta la condición de una acción.')
        // Los campos de un registro se leen como «@tabla.campo».
        if (a.condiciones.lista.some((k) => !hay(k.control))) di('una condición usa un control que ya no existe.')
      }
      if ('tabla' in a) {
        const t = tabla(a.tabla)
        if (!t) di(a.tabla ? `la tabla «${a.tabla}» no existe.` : 'elige la tabla de una acción.')
        else if (t.vista && ['crear_registro', 'cambiar_registros', 'borrar_registros'].includes(a.tipo)) di(`«${t.nombre}» es una consulta: sus registros no se pueden cambiar.`)
        else {
          if ('filtro' in a) condiciones(di, t, a.filtro)
          if ('valores' in a) for (const v of a.valores) if (!t.columnas.some((q) => q.nombre === v.nombre)) di(`el campo «${v.nombre}» no existe en «${t.nombre}».`)
          if (['crear_registro', 'cambiar_registros', 'borrar_registros'].includes(a.tipo) && t.columnas.filter((c) => c.clave).length !== 1) di(`«${t.nombre}» necesita un campo clave para cambiar sus registros.`)
          if (a.tipo === 'cambiar_registros' && !a.valores.length) di('falta qué se cambia en los registros.')
          if (a.tipo === 'cuenta' && a.calculo !== 'contar' && !t.columnas.some((q) => q.nombre === a.campo)) di('elige el campo que se calcula.')
        }
      }
      if (a.tipo === 'llamar') {
        const q = p.procedimientos?.find((q) => q.id === a.procedimiento)
        if (!q) di(a.procedimiento ? 'usa un procedimiento que ya no existe.' : 'elige el procedimiento que se usa.')
        else for (const d of a.datos) if (!q.parametros.includes(d.nombre)) di(`«${q.nombre}» no recibe ningún dato llamado «${d.nombre}».`)
      }
      if (a.tipo === 'devolver' && evento !== 'procedimiento') di('«Devolver un valor» solo sirve dentro de un procedimiento.')
      if (['usuarios', 'cambiar_clave', 'cerrar_sesion'].includes(a.tipo) && !p.roles?.length) di('esa acción necesita que la aplicación pida usuario. Se activa en su configuración.')
      for (const v of [...Object.values(a), ...('valores' in a ? a.valores : 'datos' in a ? (a.datos ?? []) : []).map((d) => d.valor)]) if (typeof v === 'string') texto(di, v)
      if (a.tipo === 'informe') {
        const i = p.informes?.find((i) => i.id === a.informe)
        if (!i) di('abre un informe que ya no existe.')
        else for (const k of a.filtro.lista) if (!tabla(i.tabla)?.columnas.some((q) => q.nombre === k.control)) di(`el campo «${k.control}» no existe en el informe «${i.nombre}».`)
      }
      if (a.tipo === 'pedir' && a.entrada === 'lista' && !a.opciones.length) di('faltan las opciones de la lista que se pide.')
    }
  }
  if (!p.formularios.length) avisos.push('El proyecto no tiene formularios.')
  if (p.inicio && !existe(p.inicio)) avisos.push('El formulario de inicio ya no existe.')
  if (p.formularios.length && !p.formularios.some((f) => f.enMenu || f.id === p.inicio))
    avisos.push('Ningún formulario aparece en el menú ni es el de inicio.')
  for (const propio of p.formularios) {
    // Se revisa lo suyo, contando con lo que hereda.
    const f = completar(p, propio)
    if (propio.base && f === propio) avisos.push(`${f.nombre}: el formulario del que hereda ya no existe.`)
    const ajenos = new Set(f.controles.filter((c) => !propio.controles.some((k) => k.id === c.id)).map((c) => c.nombre.toLowerCase()))
    if (propio.tabla && !tabla(propio.tabla)) avisos.push(`${f.nombre}: la tabla «${f.tabla}» no existe.`)
    if (tabla(propio.tabla)?.vista) avisos.push(`${f.nombre}: «${f.tabla}» es una consulta. Elige una tabla y enseña la consulta en una Tabla de datos.`)
    for (const c of propio.controles) {
      if (ajenos.has(c.nombre.toLowerCase())) avisos.push(`${f.nombre}.${c.nombre}: ya hay un control con ese nombre en el formulario del que hereda.`)
      const donde = `${f.nombre}.${c.nombre}`
      if (c.campo && !f.tabla) avisos.push(`${donde}: tiene un campo, pero el formulario no tiene tabla.`)
      if (c.campo && tabla(f.tabla) && !tabla(f.tabla)!.columnas.some((k) => k.nombre === c.campo))
        avisos.push(`${donde}: el campo «${c.campo}» no existe.`)
      const di = (que: string) => avisos.push(`${donde}: ${que}`)
      for (const s of [c.calculo, c.direccion, ...(c.columnas ?? []).flatMap((k) => [k.formula, k.inicial])]) texto(di, s)
      if (['arbol', 'vista_lista'].includes(c.tipo) || c.editable) {
        const t = tabla(c.tabla)
        if (!t && c.tipo !== 'arbol' && !c.editable) di('elige la tabla que debe mostrar.')
        if (t && c.tipo !== 'rejilla' && !t.columnas.some((k) => k.nombre === c.mostrar)) di('elige el campo que se lee en cada registro.')
        if (t && t.columnas.filter((k) => k.clave).length !== 1) di(`«${t.nombre}» necesita un campo clave.`)
      }
      if (c.filtro) condiciones(di, tabla(c.tabla), c.filtro)
      if (c.enlace) {
        if (!f.tabla) di('enseña solo los datos del registro, pero el formulario no tiene tabla.')
        else if (tabla(c.tabla) && !tabla(c.tabla)!.columnas.some((k) => k.nombre === c.enlace)) di(`el campo «${c.enlace}» no existe.`)
      }
      if (c.relacion && tabla(c.relacion.tabla)?.vista) di(`«${c.relacion.tabla}» es una consulta: las opciones tienen que salir de una tabla.`)
      if (c.relacion && !tabla(c.relacion.tabla)) avisos.push(`${donde}: la tabla «${c.relacion.tabla}» no existe.`)
      if (c.tipo === 'rejilla') {
        const t = tabla(c.tabla)
        if (!t) avisos.push(`${donde}: elige la tabla que debe mostrar.`)
        for (const k of c.columnas ?? [])
          if (t && !k.formula && !t.columnas.some((q) => q.nombre === k.campo)) avisos.push(`${donde}: el campo «${k.campo}» no existe.`)
      }
      if (c.tipo === 'grafico' && c.grafico) {
        const t = tabla(c.tabla)
        const g = c.grafico
        if (!t) avisos.push(`${donde}: elige la tabla del gráfico.`)
        else if (!t.columnas.some((k) => k.nombre === g.grupo)) avisos.push(`${donde}: elige el campo por el que se agrupa.`)
        else if (g.calculo !== 'contar' && !t.columnas.some((k) => k.nombre === g.campo))
          avisos.push(`${donde}: elige el campo que se calcula.`)
      }
      if (c.alAbrir && !existe(c.alAbrir)) avisos.push(`${donde}: abre un formulario que ya no existe.`)
      if (c.tipo === 'navegador' && !f.tabla) avisos.push(`${donde}: necesita que el formulario tenga una tabla.`)
      if (c.menu && !f.controles.some((o) => o.id === c.menu)) avisos.push(`${donde}: su menú contextual ya no existe.`)
      const atajos = new Set<string>()
      for (const e of todosLosElementos(c.elementos)) {
        const atajo = e.atajo?.toLowerCase().replaceAll(' ', '')
        if (atajo && atajos.has(atajo)) avisos.push(`${donde}: el atajo ${e.atajo} está repetido.`)
        if (atajo) atajos.add(atajo)
      }
    }
    if (propio.menu && !f.controles.some((o) => o.id === f.menu)) avisos.push(`${f.nombre}: su menú contextual ya no existe.`)
    for (const l of listasDe(propio)) acciones(f, [f.nombre, l.control?.nombre].filter(Boolean).join('.') + (l.elemento ? ` «${l.elemento.texto}»` : ''), l.acciones, l.evento)
  }
  for (const q of p.procedimientos ?? []) acciones(contextoDe(q), q.nombre, q.acciones, 'procedimiento')
  for (const r of p.roles ?? [])
    if (!p.formularios.some((f) => (r.formularios[f.id] ?? ['ver']).includes('ver') && (f.enMenu || f.id === p.inicio))) avisos.push(`El rol «${r.nombre}» no puede ver ningún formulario del menú.`)
  if (p.roles?.length && !p.conexion) avisos.push('Los usuarios necesitan una base de datos.')
  for (const i of p.informes ?? []) {
    const t = tabla(i.tabla)
    if (!t) {
      avisos.push(`${i.nombre}: ${i.tabla ? `la tabla «${i.tabla}» no existe.` : 'elige la tabla del informe.'}`)
      continue
    }
    const hay = (n: string | null | undefined) => t.columnas.some((k) => k.nombre === n)
    const falta = (n: string) => avisos.push(`${i.nombre}: el campo «${n}» no existe en «${t.nombre}».`)
    for (const g of i.grupos) if (!hay(g.campo)) falta(g.campo)
    for (const o of i.orden) if (!hay(o.campo)) falta(o.campo)
    for (const k of i.filtro.lista) if (!hay(k.control)) falta(k.control)
    for (const e of elementosDe(i)) {
      if (e.tipo === 'campo' && !e.campo) avisos.push(`${i.nombre}: a un campo le falta elegir qué muestra.`)
      else if (e.campo && !hay(e.campo)) falta(e.campo)
      if (e.tipo === 'total' && e.calculo !== 'contar' && !e.campo) avisos.push(`${i.nombre}: elige el campo de un total.`)
      if (e.tipo === 'grafico' && !hay(e.grafico?.grupo)) avisos.push(`${i.nombre}: elige el campo por el que se agrupa el gráfico.`)
    }
    for (const n of citasDe(i)) if (!conocida(i, t, tablas, n)) avisos.push(`${i.nombre}: «{${n}}» no es un campo ni un parámetro.`)
  }
  if (p.conexion?.motor === 'sqlite')
    for (const t of tablasUsadas(p, tablas)) {
      if (t.columnas.filter((c) => c.clave).length !== 1) avisos.push(`${t.nombre}: necesita una clave primaria de un solo campo.`)
      for (const c of t.columnas) if (c.tipo === 'otro') avisos.push(`${t.nombre}.${c.nombre}: tipo «${c.nativo}» no admitido.`)
    }
  return [...new Set(avisos)]
}
