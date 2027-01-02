<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { tick, untrack } from 'svelte'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import Avisos from '../nucleo/Avisos.svelte'
  import BarraMenu from '../nucleo/BarraMenu.svelte'
  import { anchoUtil } from '../nucleo/reporte'
  import Icono from '../nucleo/Icono.svelte'
  import type { Opcion } from '../nucleo/ListaMenu.svelte'
  import { CATALOGO, MOTORES, PIEZAS } from '../nucleo/modelo'
  import AsistenteInforme from './AsistenteInforme.svelte'
  import CamposInforme from './CamposInforme.svelte'
  import { piezaInforme } from './informes'
  import LienzoInforme from './LienzoInforme.svelte'
  import AcercaDe from './AcercaDe.svelte'
  import Actualizacion from './Actualizacion.svelte'
  import { actualizar } from './actualizar.svelte'
  import Asistente from './Asistente.svelte'
  import BaseDatos from './BaseDatos.svelte'
  import Configuracion, { type Seccion } from './Configuracion.svelte'
  import EditorMenu from './EditorMenu.svelte'
  import Depuracion from './Depuracion.svelte'
  import Diagrama from './Diagrama.svelte'
  import EditorConsulta from './EditorConsulta.svelte'
  import EditorSql from './EditorSql.svelte'
  import Exportar from './Exportar.svelte'
  import Importar from './Importar.svelte'
  import { codigo } from './codigo.svelte'
  import EditorCodigo from './EditorCodigo.svelte'
  import { eventoPrincipal, eventosCodigo, rutinaLlamada } from './escritura'
  import { depuracion } from './depuracion.svelte'
  import EditorProcedimiento from './EditorProcedimiento.svelte'
  import GuardarPlantilla from './GuardarPlantilla.svelte'
  import EditorTabla from './EditorTabla.svelte'
  import { ide, type Alinear, type Arrastre, type Vista } from './estado.svelte'
  import Explorador from './Explorador.svelte'
  import Generar from './Generar.svelte'
  import Herramientas from './Herramientas.svelte'
  import icono from './icono.svg'
  import Inicio from './Inicio.svelte'
  import Lienzo from './Lienzo.svelte'
  import { pref, seguirPreferencias } from './preferencias.svelte'
  import Propiedades from './Propiedades.svelte'

  let lienzo = $state<Lienzo>()
  let lienzoInforme = $state<LienzoInforme>()
  let dialogo = $state<'generar' | null>(null)
  let configurar = $state<Seccion | null>(null)
  let errores = $state(false)
  let ocupado = $state(false)
  let asistente = $state(false)
  let acerca = $state(false)
  /** Los dos libros van con el programa: se abren con el lector de PDF del equipo. */
  const abrirLibro = (que: 'manual' | 'lenguaje') => invoke('acerca_abrir', { que }).catch((e) => notar(mensajeError(e), 'error'))

  const p = $derived(ide.proyecto)
  const vista = $derived(ide.vista)
  const conPropiedades = $derived(!!ide.formulario || (!!ide.informe && !ide.previa))
  const tabla = $derived(vista?.que === 'tabla' ? (ide.tablas.find((t) => t.nombre === vista.nombre) ?? null) : null)
  const ventana = getCurrentWindow()
  actualizar.iniciar()
  seguirPreferencias()
  depuracion.iniciar()

  // Al pararse la aplicación, se enseña la acción en la que está.
  $effect(() => {
    const s = depuracion.donde
    if (!s) return
    untrack(async () => {
      ide.mostrar(s.procedimiento ? { que: 'procedimiento', id: s.procedimiento } : { que: 'formulario', id: s.formulario! })
      if (s.control) ide.seleccion = [s.control]
      pref.propiedades = true
      ide.pestanaPropiedades = 'eventos'
      ventana.setFocus().catch(() => {})
      await tick()
      document.querySelector('.accion.aqui')?.scrollIntoView({ block: 'center' })
    })
  })

  // En el código, la línea en la que está.
  $effect(() => {
    const c = depuracion.parada?.codigo
    if (!c) return
    untrack(() => {
      const id = ide.idDeUnidad(c.unidad)
      if (id) ide.verCodigo(id, c.linea)
      ventana.setFocus().catch(() => {})
    })
  })
  // Se revisa al dejar de escribir y al cambiar lo que el código usa.
  const revisable = $derived(p && ide.conCodigo ? JSON.stringify([p.formularios, p.modulos, p.procedimientos, p.informes, p.variables]) : '')
  $effect(() => {
    void [revisable, ide.tablas, ide.conectado]
    if (revisable) untrack(() => codigo.pronto(() => JSON.parse(JSON.stringify(ide.proyecto)), ide.tablas, ide.conectado))
  })
  /** El código de lo que está abierto: el del control elegido o el del formulario. */
  function verCodigo() {
    const f = ide.formulario
    if (!f) return
    const c = ide.elegidos.length === 1 ? ide.elegidos[0] : undefined
    const suya = c && eventosCodigo(c).map((e) => rutinaLlamada(f.codigo ?? '', e.rutina)).find(Boolean)
    if (suya) return ide.verCodigo(f.id, suya.linea + 1)
    const e = c && eventoPrincipal(c)
    if (e && !e.elemento) return ide.escribirEvento({ formulario: f, evento: e.evento, control: c })
    ide.verCodigo(f.id, 1)
  }

  $effect(() => {
    ventana.setTitle(p ? `${ide.sucio ? '• ' : ''}${p.nombre} - VisualCarf` : 'VisualCarf').catch(() => {})
  })
  ventana.onCloseRequested(async (e) => {
    e.preventDefault()
    if (!ide.sucio || (await preguntar('Hay cambios sin guardar', 'Si sales ahora, se perderán.', 'Salir sin guardar', true))) await ventana.destroy()
  })

  // Los servidores piden la contraseña al abrir el proyecto.
  let atendido = ''
  $effect(() => {
    if (p?.conexion && p.conexion.motor !== 'sqlite' && !ide.conectado && !ide.conectando && atendido !== ide.ruta) {
      atendido = ide.ruta
      configurar = 'conexion'
    }
    if (!p) atendido = ''
  })

  $effect(() => {
    if (!pref.autoguardar || !p) return
    const reloj = setInterval(() => ide.sucio && ide.guardar(), pref.autoguardar * 60_000)
    return () => clearInterval(reloj)
  })

  async function guardar() {
    if (await ide.guardar()) notar('Proyecto guardado')
  }
  async function unaVez(tarea: () => Promise<unknown>) {
    if (ocupado) return
    ocupado = true
    try {
      await tarea()
    } finally {
      ocupado = false
    }
  }
  const ejecutar = () => (depuracion.parada ? depuracion.pedir('seguir') : ide.probando && depuracion.activa ? ventana.setFocus() : unaVez(() => ide.ejecutar()))
  const generar = () => unaVez(async () => {
    if (await ide.preparar()) dialogo = 'generar'
  })

  function arrastrar(e: PointerEvent, dato: Arrastre) {
    if (e.button !== 0 || (!ide.formulario && (!ide.informe || ide.previa))) return
    const { clientX, clientY } = e
    const mover = (e: PointerEvent) => {
      if (ide.arrastre || Math.hypot(e.clientX - clientX, e.clientY - clientY) > 4) ide.arrastre = { dato, x: e.clientX, y: e.clientY }
    }
    const fin = (e: PointerEvent) => {
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', fin)
      removeEventListener('pointercancel', fin)
      if (ide.arrastre && e.type === 'pointerup') (ide.informe ? lienzoInforme : lienzo)?.soltarEn(e.clientX, e.clientY)
      ide.arrastre = null
    }
    addEventListener('pointermove', mover)
    addEventListener('pointerup', fin)
    addEventListener('pointercancel', fin)
  }

  /** Doble clic o Intro: lo coloca debajo de lo que ya hay. */
  function colocar(dato: Arrastre) {
    const r = ide.informe
    if (r && !ide.previa) {
      const i = ide.seccion ?? r.secciones.findIndex((s) => s.tipo === 'detalle')
      const l = r.secciones[i].elementos
      const x = l.length ? Math.max(...l.map((e) => e.x + e.ancho)) + 8 : 0
      // Sin sitio a la derecha, en una línea nueva debajo.
      const cabe = x + 100 <= anchoUtil(r)
      return ide.soltarEnInforme(dato, i, cabe ? x : 0, cabe ? Math.min(2, ...l.map((e) => e.y)) : Math.max(...l.map((e) => e.y + e.alto)) + 4)
    }
    const f = ide.formulario
    if (!f) return
    const y = Math.max(0, ...f.controles.filter((c) => !CATALOGO[c.tipo].bandeja).map((c) => c.y + c.alto))
    if (y + 24 <= f.alto - 32) return ide.soltar(dato, 24, y + 24)
    // Sin sitio debajo, en cascada: que ninguno tape por completo a otro.
    let n = 24
    while (n < Math.min(f.ancho, f.alto) - 48 && f.controles.some((c) => Math.abs(c.x - n) < 8 && Math.abs(c.y - n) < 8)) n += 16
    ide.soltar(dato, n, n)
  }
  const rotulo = (d: Arrastre) => (d.que === 'control' ? PIEZAS.flatMap((g) => g.piezas).find((q) => q.id === d.pieza)!.nombre : d.que === 'tabla' ? d.tabla : d.que === 'plantilla' ? (p?.plantillas?.find((q) => q.id === d.id)?.nombre ?? '') : d.que === 'elemento' ? piezaInforme(d.pieza)!.nombre : d.que === 'cita' ? d.cita : d.que === 'dato' ? (d.relacion ?? d.campo) : d.campo)

  const ALINEAR: [Alinear, string, string][] = [
    ['izquierda', 'Alinear a la izquierda', 'alinear_izquierda'], ['centro_h', 'Centrar en horizontal', 'centrar_h'], ['derecha', 'Alinear a la derecha', 'alinear_derecha'],
    ['arriba', 'Alinear arriba', 'alinear_arriba'], ['centro_v', 'Centrar en vertical', 'centrar_v'], ['abajo', 'Alinear abajo', 'alinear_abajo'],
    ['ancho', 'Igualar ancho', 'igual_ancho'], ['alto', 'Igualar alto', 'igual_alto'], ['repartir_h', 'Repartir en horizontal', 'repartir_h'], ['repartir_v', 'Repartir en vertical', 'repartir_v'],
  ]
  /** Los menús, la barra de herramientas y los atajos usan la misma lista de órdenes. */
  interface Orden {
    texto: string
    icono?: string
    atajo?: string
    hacer: () => unknown
    activo?: boolean
    marcado?: boolean
  }
  const ordenes = $derived.by<Record<string, Orden>>(() => {
    const disena = !!ide.informe && !ide.previa
    const f = !!ide.formulario || disena
    const n = disena ? ide.elementos.length : ide.elegidos.length
    const uno = n > 0
    return {
      formulario: { texto: 'Formulario nuevo', icono: 'formulario', atajo: 'Ctrl+N', hacer: () => ide.nuevoFormulario() },
      informe: { texto: 'Informe nuevo', icono: 'reporte', hacer: () => (ide.creandoInforme = {}) },
      procedimiento: { texto: 'Procedimiento nuevo', icono: 'procedimiento', hacer: () => ide.nuevoProcedimiento() },
      modulo: { texto: 'Módulo nuevo', icono: 'codigo', hacer: () => ide.nuevoModulo('modulo') },
      clase: { texto: 'Clase nueva', icono: 'clase', hacer: () => ide.nuevoModulo('clase') },
      codigo: { texto: 'Código', icono: 'codigo', atajo: 'F7', activo: !!ide.formulario, hacer: verCodigo },
      objeto: { texto: 'Formulario', icono: 'formulario', atajo: 'Mayús+F7', activo: ide.unidad?.clase === 'formulario', hacer: () => ide.mostrar({ que: 'formulario', id: ide.unidad!.id }) },
      tabla: { texto: 'Tabla nueva', icono: 'tabla', activo: ide.conectado, hacer: () => ide.mostrar({ que: 'tabla_nueva' }) },
      consulta: { texto: 'Consulta nueva', icono: 'consulta', activo: ide.propias.length > 0, hacer: () => ide.nuevaConsulta() },
      base: { texto: 'Administrar la base de datos', icono: 'base', activo: ide.conectado, hacer: () => ide.mostrar({ que: 'base' }) },
      diagrama: { texto: 'Diagrama de tablas', icono: 'diagrama', activo: ide.conectado, hacer: () => ide.mostrar({ que: 'diagrama' }) },
      sql: { texto: 'Órdenes SQL', icono: 'sql', activo: ide.conectado, hacer: () => ide.mostrar({ que: 'sql' }) },
      importar: { texto: 'Importar datos…', icono: 'importar', activo: ide.conectado, hacer: () => (ide.importando = {}) },
      exportar: { texto: 'Exportar a SQL…', icono: 'descargar', activo: ide.propias.length > 0, hacer: () => (ide.exportando = {}) },
      guardar: { texto: 'Guardar', icono: 'guardar', atajo: 'Ctrl+S', activo: ide.sucio, hacer: guardar },
      cerrar: { texto: 'Cerrar proyecto', icono: 'inicio', hacer: () => ide.cerrar() },
      salir: { texto: 'Salir', icono: 'salir', hacer: () => ventana.close() },
      deshacer: { texto: 'Deshacer', icono: 'deshacer', atajo: 'Ctrl+Z', activo: ide.puedeDeshacer, hacer: () => ide.deshacer() },
      rehacer: { texto: 'Rehacer', icono: 'rehacer', atajo: 'Ctrl+Y', activo: ide.puedeRehacer, hacer: () => ide.rehacer() },
      cortar: { texto: 'Cortar', icono: 'cortar', atajo: 'Ctrl+X', activo: uno, hacer: () => (ide.copiar(), ide.eliminarElegidos()) },
      copiar: { texto: 'Copiar', icono: 'copiar', atajo: 'Ctrl+C', activo: uno, hacer: () => ide.copiar() },
      pegar: { texto: 'Pegar', icono: 'pegar', atajo: 'Ctrl+V', activo: f, hacer: () => ide.pegar() },
      duplicar: { texto: 'Duplicar', atajo: 'Ctrl+D', activo: uno, hacer: () => (ide.copiar(), ide.pegar()) },
      eliminar: { texto: 'Eliminar', icono: 'eliminar', atajo: 'Supr', activo: uno, hacer: () => ide.eliminarElegidos() },
      todo: { texto: 'Seleccionar todo', atajo: 'Ctrl+A', activo: f, hacer: () => (ide.informe ? ide.elegirElementos(ide.informe.secciones.flatMap((s) => s.elementos.map((e) => e.id))) : (ide.seleccion = ide.formulario?.controles.map((c) => c.id) ?? [])) },
      herramientas: { texto: 'Caja de herramientas', marcado: pref.herramientas, hacer: () => (pref.herramientas = !pref.herramientas) },
      explorador: { texto: 'Explorador del proyecto', marcado: pref.explorador, hacer: () => (pref.explorador = !pref.explorador) },
      propiedades: { texto: 'Propiedades', atajo: 'F4', marcado: pref.propiedades, hacer: () => (pref.propiedades = !pref.propiedades) },
      errores: { texto: 'Lista de errores', marcado: errores, hacer: () => (errores = !errores) },
      asistente: { texto: 'Asistente', icono: 'asistente', marcado: asistente, hacer: () => (asistente = !asistente) },
      cuadricula: { texto: 'Cuadrícula', icono: 'cuadricula', marcado: pref.mostrarCuadricula, hacer: () => (pref.mostrarCuadricula = !pref.mostrarCuadricula) },
      guias: { texto: 'Guías de alineación', marcado: pref.guias, hacer: () => (pref.guias = !pref.guias) },
      propio: { texto: 'Guardar como control propio…', icono: 'estrella', activo: !!ide.formulario && uno, hacer: () => (ide.guardandoPlantilla = true) },
      frente: { texto: 'Traer al frente', icono: 'al_frente', activo: uno, hacer: () => ide.apilar('frente') },
      fondo: { texto: 'Enviar al fondo', icono: 'al_fondo', activo: uno, hacer: () => ide.apilar('fondo') },
      ...Object.fromEntries(ALINEAR.map(([k, texto, icono]) => [`al-${k}`, { texto, icono, activo: n > 1, hacer: () => ide.alinear(k) }])),
      aplicacion: { texto: 'Propiedades de la aplicación', icono: 'propiedades', hacer: () => (configurar = 'aplicacion') },
      variables: { texto: 'Variables de la aplicación', icono: 'variable', hacer: () => (configurar = 'variables') },
      usuarios: { texto: 'Usuarios y permisos', icono: 'usuarios', hacer: () => (configurar = 'usuarios') },
      conexion: { texto: 'Conexión con la base de datos', icono: 'base', hacer: () => (configurar = 'conexion') },
      ejecutar: { texto: depuracion.parada ? 'Continuar' : 'Ejecutar', icono: 'ejecutar', atajo: 'F5', activo: !ocupado, hacer: ejecutar },
      sin_depurar: { texto: 'Ejecutar sin depurar', atajo: 'Ctrl+F5', activo: !ocupado, hacer: () => unaVez(() => ide.ejecutar(false)) },
      pausar: { texto: ide.conCodigo ? 'Pausar en la siguiente acción o línea' : 'Pausar en la siguiente acción', icono: 'pausa', activo: depuracion.activa && !depuracion.parada, hacer: () => depuracion.pedir('pausar') },
      paso: { texto: 'Paso a paso', icono: 'paso', atajo: 'F8', activo: !!depuracion.parada, hacer: () => depuracion.pedir('paso') },
      sobre: { texto: 'Paso sin entrar en procedimientos', icono: 'paso_sobre', atajo: 'Mayús+F8', activo: !!depuracion.parada, hacer: () => depuracion.pedir('sobre') },
      depuracion: { texto: 'Depuración y salida', icono: 'depurar', marcado: depuracion.abierta, hacer: () => (depuracion.abierta = !depuracion.abierta) },
      detener: { texto: 'Detener', icono: 'detener', atajo: 'Mayús+F5', activo: ide.probando, hacer: () => ide.detener() },
      generar: { texto: 'Generar aplicación', icono: 'generar', activo: !ocupado, hacer: generar },
      configuracion: { texto: 'Configuración', icono: 'ajustes', hacer: () => (configurar = 'entorno') },
      manual: { texto: 'Manual de usuario', icono: 'documento', hacer: () => abrirLibro('manual') },
      lenguaje: { texto: 'Referencias del lenguaje', icono: 'codigo', hacer: () => abrirLibro('lenguaje') },
      buscar_version: { texto: 'Buscar actualizaciones', icono: 'actualizar', activo: actualizar.configurada && !actualizar.buscando, hacer: () => actualizar.buscar() },
      acerca: { texto: 'Acerca de VisualCarf', icono: 'informacion', hacer: () => (acerca = true) },
    }
  })
  const MENUS = $derived<[string, string[]][]>([
    ['Archivo', ['formulario', 'informe', 'procedimiento', ...(ide.conCodigo ? ['modulo', 'clase'] : []), 'tabla', 'consulta', '-', 'guardar', 'cerrar', '-', 'salir']],
    ['Editar', ['deshacer', 'rehacer', '-', 'cortar', 'copiar', 'pegar', 'duplicar', 'eliminar', '-', 'todo']],
    ['Ver', [...(ide.conCodigo ? ['codigo', 'objeto', '-'] : []), 'herramientas', 'explorador', 'propiedades', 'errores', 'depuracion', 'asistente', '-', 'cuadricula', 'guias']],
    ['Formato', [...ALINEAR.slice(0, 6).map(([k]) => `al-${k}`), '-', 'al-ancho', 'al-alto', '-', 'al-repartir_h', 'al-repartir_v', '-', 'frente', 'fondo', '-', 'propio']],
    ['Proyecto', ['aplicacion', 'variables', 'usuarios', 'conexion', '-', 'generar']],
    ['Base de datos', ['tabla', 'consulta', '-', 'base', 'diagrama', ...(pref.sql ? ['sql'] : []), '-', 'importar', 'exportar', '-', 'conexion']],
    ['Depurar', ['ejecutar', 'sin_depurar', 'detener', '-', 'pausar', 'paso', 'sobre', '-', 'depuracion', 'errores']],
    ['Herramientas', ['asistente', 'configuracion']],
    ['Ayuda', ['manual', 'lenguaje', '-', 'buscar_version', 'acerca']],
  ])
  const menus = $derived<Opcion[]>(MENUS.map(([texto, l]) => ({
    id: texto, texto, activo: true,
    hijos: l.map((k, i) => (k === '-' ? { id: `s${i}`, texto: '-', activo: true } : { id: k, activo: true, ...ordenes[k] })),
  })))
  const BARRA = ['formulario', 'informe', 'tabla', 'guardar', '-', 'cortar', 'copiar', 'pegar', '-', 'deshacer', 'rehacer', '-', '*ejecutar', 'pausar', 'paso', 'sobre', 'detener', '*generar', '-', ...ALINEAR.map(([k]) => `al-${k}`), '-', 'frente', 'fondo']

  const avisosProyecto = $derived(errores && p ? ide.avisos() : [])
  /** «frmClientes.btnNuevo: …» lleva a ese control. */
  function irAlError(t: string) {
    const suyo = codigo.errores[codigo.textos().indexOf(t)]
    const unidad = suyo && ide.idDeUnidad(suyo.unidad)
    if (unidad) return ide.verCodigo(unidad, suyo.linea, suyo.columna)
    const [, form, control] = /^([^.:\s]+)(?:\.([^:\s]+))?/.exec(t) ?? []
    const i = p!.informes?.find((i) => i.nombre === form)
    if (i) return ide.mostrar({ que: 'informe', id: i.id })
    const k = p!.consultas?.find((c) => c.nombre === form)
    if (k) return ide.mostrar({ que: 'consulta', id: k.id })
    const q = p!.procedimientos?.find((q) => q.nombre === form)
    if (q) return ide.mostrar({ que: 'procedimiento', id: q.id })
    const f = p!.formularios.find((f) => f.nombre === form)
    if (!f) return
    ide.mostrar({ que: 'formulario', id: f.id })
    const c = f.controles.find((c) => c.nombre === control)
    if (c) ide.seleccion = [c.id]
  }
  const nombreCodigo = (id: string) => p!.modulos?.find((m) => m.id === id)?.nombre ?? `${p!.formularios.find((f) => f.id === id)?.nombre ?? ''} (código)`
  const nombreVista = (v: NonNullable<Vista>) => (v.que === 'formulario' ? (p!.formularios.find((f) => f.id === v.id)?.nombre ?? '') : v.que === 'informe' ? (p!.informes?.find((i) => i.id === v.id)?.nombre ?? '') : v.que === 'procedimiento' ? (p!.procedimientos?.find((q) => q.id === v.id)?.nombre ?? '') : v.que === 'consulta' ? (p!.consultas?.find((c) => c.id === v.id)?.nombre ?? '') : v.que === 'tabla' ? v.nombre : v.que === 'codigo' ? nombreCodigo(v.id) : { tabla_nueva: 'Tabla nueva', base: 'Base de datos', diagrama: 'Diagrama', sql: 'Órdenes SQL' }[v.que])
  const ICONO_VISTA: Record<NonNullable<Vista>['que'], string> = { formulario: 'formulario', informe: 'reporte', procedimiento: 'procedimiento', tabla: 'tabla', tabla_nueva: 'tabla', consulta: 'consulta', base: 'base', diagrama: 'diagrama', sql: 'sql', codigo: 'codigo' }
  const clave = (v: Vista) => JSON.stringify(v)

  function tecla(e: KeyboardEvent) {
    if (e.key === 'F5') e.preventDefault()
    if (!p || dialogo || configurar || acerca || ide.editandoMenu || ide.creandoInforme || ide.guardandoPlantilla || ide.importando || ide.exportando) return
    const hacer = (k: string) => {
      e.preventDefault()
      if (ordenes[k].activo !== false) ordenes[k].hacer()
    }
    if (e.key === 'F5') return hacer(e.shiftKey ? 'detener' : e.ctrlKey ? 'sin_depurar' : 'ejecutar')
    if (e.key === 'F8') return hacer(e.shiftKey ? 'sobre' : 'paso')
    if (e.key === 'F7' && ide.conCodigo) return hacer(e.shiftKey ? 'objeto' : 'codigo')
    if (e.key === 'F4' && !e.altKey) {
      e.preventDefault()
      pref.propiedades = true
      ide.pestanaPropiedades = 'propiedades'
      return
    }
    if (!e.ctrlKey && !e.metaKey) return
    const k = e.key.toLowerCase()
    if (k === 'r') return e.preventDefault()
    if (k === 's') return hacer('guardar')
    if (k === 'n') return hacer('formulario')
    // En un campo de texto, copiar, pegar y deshacer son los del propio campo.
    if ((e.target as HTMLElement).matches('input:not([type=checkbox], [type=radio]), textarea')) return
    const orden = { z: e.shiftKey ? 'rehacer' : 'deshacer', y: 'rehacer', c: 'copiar', x: 'cortar', v: 'pegar', d: 'duplicar', a: 'todo' }[k]
    if (orden) hacer(orden)
  }
</script>

<svelte:window onkeydown={tecla} oncontextmenu={(e) => { if (!(e.target as Element).closest('input, textarea')) e.preventDefault() }} />

{#snippet panel(titulo: string, cerrar: () => void)}
  <h2>{titulo}<button title="Ocultar" aria-label="Ocultar {titulo}" onclick={cerrar}><Icono nombre="cerrar" medida={12} /></button></h2>
{/snippet}

{#if !p}
  <Inicio alAcercaDe={() => (acerca = true)} alConfigurar={() => (configurar = 'entorno')} />
{:else}
  <div class={['ide', { arrastrando: ide.arrastre }]}>
    <header>
      <div class="menus">
        <img src={icono} alt="" width="20" height="20" />
        <BarraMenu opciones={menus} alElegir={(o) => ordenes[o.id]?.hacer()} />
        <button class="nombre" onclick={() => (configurar = 'aplicacion')} title="Propiedades de la aplicación">{p.nombre}{ide.sucio ? ' •' : ''}</button>
      </div>
      <div class="herramientas" role="toolbar" aria-label="Principal">
        {#each BARRA as k, i (i)}
          {#if k === '-'}<i></i>
          {:else}
            {const o = $derived(ordenes[k.replace('*', '')])}
            <button class={{ 'con-texto': k.startsWith('*') }} disabled={o.activo === false} title={o.atajo ? `${o.texto} (${o.atajo})` : o.texto} aria-label={o.texto} onclick={() => o.hacer()}>
              <Icono nombre={o.icono!} />{#if k.startsWith('*')}{o.texto}{/if}
            </button>
          {/if}
        {/each}
        <span class="hueco"></span>
        <button class="con-texto" aria-pressed={asistente} onclick={() => (asistente = !asistente)}><Icono nombre="asistente" />Asistente</button>
        <button title="Configuración" aria-label="Configuración" onclick={() => (configurar = 'entorno')}><Icono nombre="ajustes" /></button>
      </div>
    </header>

    <div class="cuerpo">
      {#if pref.herramientas}
        <aside class="izquierda">
          {@render panel(ide.informe ? 'Campos' : 'Caja de herramientas', () => (pref.herramientas = false))}
          <div class="contenido">{#if ide.informe}<CamposInforme alArrastrar={arrastrar} alColocar={colocar} />{:else}<Herramientas alArrastrar={arrastrar} alColocar={colocar} />{/if}</div>
        </aside>
      {/if}

      <div class="centro">
        {#if ide.abiertas.length}
          <div class="documentos" role="tablist">
            {#each ide.abiertas as v (clave(v))}
              <div class={['documento', { activo: clave(v) === clave(vista) }]}>
                <button role="tab" aria-selected={clave(v) === clave(vista)} onclick={() => ide.mostrar(v)} onauxclick={(e) => { if (e.button === 1) ide.cerrarPestana(v) }}>
                  <Icono nombre={ICONO_VISTA[v.que]} medida={14} />{nombreVista(v)}
                </button>
                <button class="equis" aria-label="Cerrar {nombreVista(v)}" onclick={() => ide.cerrarPestana(v)}><Icono nombre="cerrar" medida={10} /></button>
              </div>
            {/each}
          </div>
        {/if}
        <main>
          {#if ide.formulario}
            {#key ide.formulario.id}<Lienzo bind:this={lienzo} />{/key}
          {:else if ide.informe}
            {#key ide.informe.id}<LienzoInforme bind:this={lienzoInforme} />{/key}
          {:else if ide.procedimiento}
            {#key ide.procedimiento.id}<EditorProcedimiento procedimiento={ide.procedimiento} />{/key}
          {:else if ide.unidad}
            {#key ide.unidad.id}<EditorCodigo unidad={ide.unidad} />{/key}
          {:else if vista?.que === 'tabla_nueva'}
            <EditorTabla tabla={null} />
          {:else if tabla}
            {#key tabla.nombre}<EditorTabla {tabla} />{/key}
          {:else if ide.consulta}
            {#key ide.consulta.id}<EditorConsulta consulta={ide.consulta} />{/key}
          {:else if ide.conectado && vista?.que === 'base'}<BaseDatos />
          {:else if ide.conectado && vista?.que === 'diagrama'}<Diagrama />
          {:else if ide.conectado && vista?.que === 'sql'}<EditorSql />
          {:else}
            <div class="nada">
              <p>Crea una tabla y genera sus pantallas, o empieza con un formulario vacío.</p>
              <div>
                <button class="btn principal" onclick={() => ide.mostrar({ que: 'tabla_nueva' })} disabled={!ide.conectado}>Crear tabla</button>
                <button class="btn" onclick={() => ide.nuevoFormulario()}>Formulario vacío</button>
              </div>
            </div>
          {/if}
        </main>
        {#if depuracion.abierta}
          <section class="errores depura">{@render panel('Depuración y salida', () => (depuracion.abierta = false))}<Depuracion /></section>
        {/if}
        {#if errores}
          <section class="errores">
            {@render panel(`Lista de errores (${avisosProyecto.length})`, () => (errores = false))}
            <div>
              {#each avisosProyecto as t, i (i)}<button onclick={() => irAlError(t)}><Icono nombre="error" medida={14} />{t}</button>
              {:else}<p><Icono nombre="correcto" medida={14} />No hay errores. La aplicación se puede generar.</p>{/each}
            </div>
          </section>
        {/if}
      </div>

      {#if pref.explorador || (pref.propiedades && conPropiedades)}
        <aside class="derecha">
          {#if pref.explorador}
            <section class="explora">{@render panel('Explorador del proyecto', () => (pref.explorador = false))}<div class="contenido"><Explorador alArrastrar={arrastrar} alColocar={colocar} alConfigurar={(q) => (configurar = q)} /></div></section>
          {/if}
          {#if pref.propiedades && conPropiedades}
            <section class="props">{@render panel('Propiedades', () => (pref.propiedades = false))}<div class="contenido"><Propiedades /></div></section>
          {/if}
        </aside>
      {/if}
      {#if asistente}{#key ide.ruta}<div class="asiste"><Asistente alCerrar={() => (asistente = false)} /></div>{/key}{/if}
    </div>

    <footer class={{ probando: ide.probando }}>
      <span>{depuracion.parada ? 'Aplicación en pausa' : ide.probando ? 'Aplicación en marcha' : ide.sucio ? 'Cambios sin guardar' : 'Listo'}</span>
      <button onclick={() => (configurar = 'conexion')}>{p.conexion ? MOTORES[p.conexion.motor].nombre : 'Sin base de datos'}: {ide.conectado ? 'conectado' : 'sin conexión'}</button>
      <span class="hueco"></span>
      {#if ide.informe}
        {#if ide.elementos.length === 1}{const e = $derived(ide.elementos[0])}<span>X {e.x}  Y {e.y}</span><span>{e.ancho} × {e.alto}</span>
        {:else if ide.elementos.length}<span>{ide.elementos.length} elementos</span>{:else}<span>Informe</span>{/if}
      {:else if ide.elegidos.length > 1}<span>{ide.elegidos.length} controles</span>
      {:else if ide.elegidos.length && !CATALOGO[ide.elegidos[0].tipo].bandeja}
        {const c = $derived(ide.elegidos[0])}<span>X {c.x}  Y {c.y}</span><span>{c.ancho} × {c.alto}</span>
      {:else if ide.formulario}<span>Formulario: {ide.formulario.ancho} × {ide.formulario.alto}</span>{/if}
    </footer>
  </div>
  {#if ide.arrastre}<div class="fantasma" style="left:{ide.arrastre.x + 12}px;top:{ide.arrastre.y + 12}px">{rotulo(ide.arrastre.dato)}</div>{/if}

  {#if ide.creandoInforme}<AsistenteInforme tabla={ide.creandoInforme.tabla} alCerrar={() => (ide.creandoInforme = null)} />{/if}
  {#if ide.importando}<Importar tabla={ide.importando.tabla} alCerrar={() => (ide.importando = null)} />{/if}
  {#if ide.exportando}<Exportar tabla={ide.exportando.tabla} filtro={ide.exportando.filtro} alCerrar={() => (ide.exportando = null)} />{/if}
  {#if ide.guardandoPlantilla}<GuardarPlantilla alCerrar={() => (ide.guardandoPlantilla = false)} />{/if}
  {#if dialogo === 'generar'}<Generar alCerrar={() => (dialogo = null)} />{/if}
  {#if ide.editandoMenu}
    {const c = $derived(ide.formulario?.controles.find((c) => c.id === ide.editandoMenu))}
    {#if c}{#key c.id}<EditorMenu control={c} alCerrar={() => (ide.editandoMenu = null)} />{/key}{/if}
  {/if}
{/if}
{#if configurar}<Configuracion seccion={configurar} alCerrar={() => (configurar = null)} />{/if}
{#if acerca}<AcercaDe alCerrar={() => (acerca = false)} />{/if}
<Actualizacion />
<Avisos />

<style>
  .ide { display: flex; flex-direction: column; height: 100%; }
  .ide.arrastrando { cursor: grabbing; user-select: none; -webkit-user-select: none; }
  header { flex: none; background: var(--superficie); border-bottom: 1px solid var(--linea); }
  .menus { display: flex; align-items: center; height: 32px; padding-left: 10px; }
  .nombre { margin-left: 12px; padding: 2px 10px; border: 1px solid var(--linea); border-radius: 3px; background: var(--fondo); font-size: 13px; font-weight: 500; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nombre:hover { background: var(--resalte); }
  .herramientas { display: flex; align-items: center; gap: 1px; height: 36px; padding: 0 8px; overflow: hidden; }
  .herramientas button { display: flex; flex: none; align-items: center; justify-content: center; gap: 6px; min-width: 28px; height: 28px; padding: 0 5px; border: 1px solid transparent; border-radius: 3px; background: none; font-size: 13px; cursor: pointer; }
  .herramientas button:hover:not(:disabled) { border-color: var(--linea); background: var(--resalte); }
  .herramientas button:disabled { opacity: 0.35; cursor: default; }
  .herramientas button[aria-pressed='true'] { border-color: var(--acento); background: var(--resalte); }
  .herramientas .con-texto { padding: 0 9px; }
  .herramientas i { flex: none; width: 1px; height: 20px; margin: 0 5px; background: var(--linea); }
  .hueco { flex: 1; }
  .cuerpo { flex: 1; display: flex; min-height: 0; background: color-mix(in srgb, var(--fondo) 88%, var(--borde)); }
  h2 { display: flex; flex: none; align-items: center; justify-content: space-between; height: 26px; padding: 0 4px 0 8px; background: var(--resalte); font-size: 12px; font-weight: 500; }
  h2 button { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  h2 button:hover { background: var(--superficie); }
  aside { display: flex; flex: none; flex-direction: column; min-height: 0; background: var(--superficie); }
  .contenido { flex: 1; min-height: 0; }
  .izquierda { width: 206px; border-right: 1px solid var(--linea); }
  .derecha { width: 292px; border-left: 1px solid var(--linea); }
  .derecha section { display: flex; flex-direction: column; min-height: 0; }
  .explora { flex: 2; }
  .props { flex: 3; border-top: 1px solid var(--linea); }
  .asiste { display: grid; flex: none; width: 330px; min-height: 0; }
  .centro { display: flex; flex: 1; flex-direction: column; min-width: 0; }
  .documentos { display: flex; flex: none; height: 28px; overflow: auto hidden; border-bottom: 2px solid var(--acento); }
  .documento { display: flex; flex: none; align-items: center; background: var(--superficie); border-right: 1px solid var(--linea); }
  .documento > button { display: flex; align-items: center; gap: 6px; height: 100%; padding: 0 4px 0 10px; border: 0; background: none; font-size: 13px; cursor: pointer; }
  .documento .equis { padding: 0 8px 0 4px; opacity: 0.6; }
  .documento .equis:hover { opacity: 1; }
  .documento.activo { background: var(--acento); color: var(--sobre-acento); --i-azul: var(--sobre-acento); }
  main { flex: 1; min-width: 0; min-height: 0; }
  main > :global(.editor) { background: var(--fondo); }
  .nada { height: 100%; display: grid; place-content: center; gap: 16px; text-align: center; }
  .nada div { display: flex; justify-content: center; gap: 8px; }
  .errores { flex: none; display: flex; flex-direction: column; height: 150px; border-top: 1px solid var(--linea); background: var(--superficie); font-size: 13px; }
  .errores.depura { height: 230px; }
  .errores div { flex: 1; overflow: auto; }
  .errores div button, .errores p { display: flex; align-items: center; gap: 8px; width: 100%; padding: 4px 10px; border: 0; background: none; text-align: left; }
  .errores div button:hover { background: var(--resalte); }
  footer { display: flex; flex: none; align-items: center; gap: 18px; height: 24px; padding: 0 12px; background: var(--acento); color: var(--sobre-acento); font-size: 12px; }
  footer.probando { background: var(--i-ambar); color: #10171a; }
  footer span { white-space: pre; }
  footer button { padding: 0; border: 0; background: none; cursor: pointer; }
  footer button:hover { text-decoration: underline; }
  .fantasma { position: fixed; z-index: 80; padding: 5px 10px; border-radius: var(--radio); background: var(--acento); color: var(--sobre-acento); font-weight: 500; pointer-events: none; }
</style>
