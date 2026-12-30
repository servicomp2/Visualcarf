// Genera pantallas y controles a partir de las tablas.
import { listasDe, recorrer, todosLosElementos } from './acciones'
import { citasDe, elementosDe, type Informe } from './reporte'
import {
  aTitulo, crearControl, crearFormulario, nombreLibre,
  type Accion, type Columna, type ColumnaRejilla, type Control, type Formulario, type Proyecto, type Relacion, type Tabla, type TipoControl,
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

/** Listado con buscador y ficha para crear, editar y eliminar. */
export function generarPantallas(p: Proyecto, t: Tabla, tablas: Tabla[]): Formulario[] {
  const base = pascal(t.nombre)
  const titulo = aTitulo(t.nombre)

  const ficha = crearFormulario(nombreFormulario(p, `frm${base}Ficha`), titulo)
  ficha.enMenu = false
  ficha.tabla = t.nombre
  ficha.ancho = 560
  Object.assign(ficha.ventana!, { borde: 'fija', minimizar: false, maximizar: false })
  const { fin } = agregarCampos(ficha, t, tablas, 24, 24)
  ficha.alto = fin + 64
  const boton = (f: Formulario, nombre: string, texto: string, x: number, y: number, extra: Partial<Control>) =>
    f.controles.push(crearControl(f, 'boton', x, y, { nombre, texto, ...extra }))
  const pie = { izquierda: false, derecha: true, arriba: false, abajo: true }
  boton(ficha, 'btnGuardar', 'Guardar', 416, fin + 8, { estilo: 'principal', anclas: pie, clic: [{ tipo: 'guardar' }, { tipo: 'cerrar' }] })
  boton(ficha, 'btnCancelar', 'Cancelar', 288, fin + 8, { anclas: pie, clic: [{ tipo: 'cerrar' }] })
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
  const pendientes = p.formularios.flatMap((f) => [
    f.tabla,
    ...listasDe(f).flatMap((l) => [...recorrer(l.acciones)].map(({ accion: a }) => (a.tipo === 'por_cada' ? a.tabla : null))),
    ...f.controles.flatMap((c) => [c.tabla, c.relacion?.tabla, c.grafico?.relacion?.tabla, ...(c.columnas ?? []).map((k) => k.relacion?.tabla)]),
  ])
  for (const i of p.informes ?? []) pendientes.push(i.tabla, ...elementosDe(i).map((e) => e.relacion?.tabla))
  const usadas = new Set<string>()
  while (pendientes.length) {
    const nombre = pendientes.pop()
    const t = nombre && !usadas.has(nombre) ? tablas.find((t) => t.nombre === nombre) : undefined
    if (!t) continue
    usadas.add(t.nombre)
    pendientes.push(...t.columnas.map((c) => c.referencia))
  }
  return tablas.filter((t) => usadas.has(t.nombre))
}

const ESPECIALES = ['pagina', 'paginas', 'fecha', 'hora', 'registro', 'grupo']
function conocida(i: Informe, t: Tabla, tablas: Tabla[], cita: string): boolean {
  if (ESPECIALES.includes(cita) || i.parametros.some((q) => q.nombre === cita)) return true
  const [campo, otro] = cita.split('.')
  const c = t.columnas.find((k) => k.nombre === campo)
  return !!c && (!otro || !!tablas.find((q) => q.nombre === c.referencia)?.columnas.some((k) => k.nombre === otro))
}

const DE_REGISTRO: Accion['tipo'][] = ['guardar', 'nuevo', 'eliminar', 'primero', 'anterior', 'siguiente', 'ultimo']

/** Problemas que harían fallar la aplicación en otro equipo. */
export function revisar(p: Proyecto, tablas: Tabla[]): string[] {
  const avisos: string[] = []
  const tabla = (n: string | null | undefined) => tablas.find((t) => t.nombre === n)
  const existe = (id: string) => p.formularios.some((f) => f.id === id)
  const acciones = (f: Formulario, donde: string, lista: Accion[], evento: string) => {
    const hay = (id: string) => (id.startsWith('@') ? id.length > 1 : f.controles.some((c) => c.id === id))
    for (const { accion: a, bucles } of recorrer(lista)) {
      const di = (que: string) => avisos.push(`${donde}: ${que}`)
      if (a.tipo === 'abrir' && !existe(a.formulario)) di('abre un formulario que ya no existe.')
      if ('control' in a && !hay(a.control)) di(a.control && a.control !== '@' ? 'una acción usa un control que ya no existe.' : 'a una acción le falta el control o la variable.')
      if (DE_REGISTRO.includes(a.tipo) && !f.tabla) di('la acción necesita que el formulario tenga una tabla.')
      if (a.tipo === 'guardar' && evento === 'antesGuardar') di('«Guardar el registro» no puede ir dentro de «Antes de guardar».')
      if ((a.tipo === 'romper' || a.tipo === 'continuar') && !bucles) di('«Salir del bucle» y «Pasar a la siguiente vuelta» solo sirven dentro de un bucle.')
      if (a.tipo === 'si' || a.tipo === 'mientras') {
        if (!a.condiciones.lista.length) di('falta la condición de una acción.')
        // Los campos de un registro se leen como «@tabla.campo».
        if (a.condiciones.lista.some((k) => !hay(k.control))) di('una condición usa un control que ya no existe.')
      }
      if (a.tipo === 'por_cada') {
        const t = tabla(a.tabla)
        if (!t) di(a.tabla ? `la tabla «${a.tabla}» no existe.` : 'elige la tabla que se recorre.')
        else for (const k of a.filtro.lista) if (!t.columnas.some((q) => q.nombre === k.control)) di(`el campo «${k.control}» no existe en «${t.nombre}».`)
      }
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
  for (const f of p.formularios) {
    if (f.tabla && !tabla(f.tabla)) avisos.push(`${f.nombre}: la tabla «${f.tabla}» no existe.`)
    for (const c of f.controles) {
      const donde = `${f.nombre}.${c.nombre}`
      if (c.campo && !f.tabla) avisos.push(`${donde}: tiene un campo, pero el formulario no tiene tabla.`)
      if (c.campo && tabla(f.tabla) && !tabla(f.tabla)!.columnas.some((k) => k.nombre === c.campo))
        avisos.push(`${donde}: el campo «${c.campo}» no existe.`)
      if (c.relacion && !tabla(c.relacion.tabla)) avisos.push(`${donde}: la tabla «${c.relacion.tabla}» no existe.`)
      if (c.tipo === 'rejilla') {
        const t = tabla(c.tabla)
        if (!t) avisos.push(`${donde}: elige la tabla que debe mostrar.`)
        for (const k of c.columnas ?? [])
          if (t && !t.columnas.some((q) => q.nombre === k.campo)) avisos.push(`${donde}: el campo «${k.campo}» no existe.`)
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
    if (f.menu && !f.controles.some((o) => o.id === f.menu)) avisos.push(`${f.nombre}: su menú contextual ya no existe.`)
    for (const l of listasDe(f)) acciones(f, [f.nombre, l.control?.nombre].filter(Boolean).join('.') + (l.elemento ? ` «${l.elemento.texto}»` : ''), l.acciones, l.evento)
  }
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
