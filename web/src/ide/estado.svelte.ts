import { invoke } from '@tauri-apps/api/core'
import { cambiarControles, listasDe, listasDeControl, numerar, recorrer, renombrarEnTextos, todosLosElementos, type Evento } from '../nucleo/acciones'
import { mensajeError, type Filtro } from '../nucleo/api'
import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
import { agregarCampo, agregarCampos, agregarDetalle, columnasRejilla, contextoDe, generarPantallas, nombreFormulario, revisar, tablasUsadas } from '../nucleo/generador'
import { ajustar, contenedorEn, encajar } from '../nucleo/geometria'
import { antepasados, completar } from '../nucleo/herencia'
import {
  aArchivo, CATALOGO, colocar, conContenido, crearControl, crearFormulario, heredados, nombreLibre, nuevoId, PIEZAS,
  type Accion, type Conexion, type Consulta, type Control, type Formulario, type ElementoMenu, type Modulo, type Plantilla, type Procedimiento, type Proyecto, type Tabla,
} from '../nucleo/modelo'
import { anchoUtil, citasDe, elementosDe, ordenarSecciones, type Elemento, type Informe, type Seccion } from '../nucleo/reporte'
import { agregarFuente, crearConsulta, nombreConsulta, sellar } from './consultas'
import { depuracion } from './depuracion.svelte'
import { aTitulo, nombreInforme, piezaInforme } from './informes'
import { rutinaDe } from '../nucleo/codigo/eventos'
import { hayCodigo, malNombre, traducirProyecto } from '../nucleo/codigo/proyecto'
import { aCodigo, cambiarLlamadas, funcionDe, palabras } from './aCodigo'
import { codigo } from './codigo.svelte'
import { avisosFunciones, escribirEvento, eventosCodigo, renombrarEnCodigo, rutinaLlamada } from './escritura'
import { paso, pref } from './preferencias.svelte'
import { renombrarMiembroEnCodigo, renombrarTabla, renombrarUnidadEnCodigo, rolesPorNombre, usosDeTabla } from './renombrar'
import { aplicarAlProyecto, columnaDe, comprobar, tablaDe, type Operacion } from './plan'

/** Lo que se arrastra desde la caja de controles o desde las tablas. */
export type Arrastre =
  | { que: 'control'; pieza: string }
  | { que: 'plantilla'; id: string }
  | { que: 'tabla'; tabla: string }
  | { que: 'campo'; tabla: string; campo: string }
  /** En los informes: un elemento, un campo (o uno de su tabla relacionada) y un dato que se cita. */
  | { que: 'elemento'; pieza: string }
  | { que: 'dato'; campo: string; relacion?: string }
  | { que: 'cita'; cita: string }

export type Vista = { que: 'formulario'; id: string } | { que: 'informe'; id: string } | { que: 'procedimiento'; id: string } | { que: 'tabla'; nombre: string } | { que: 'tabla_nueva' } | { que: 'consulta'; id: string } | { que: 'base' } | { que: 'diagrama' } | { que: 'sql' } | { que: 'codigo'; id: string } | null

/** Un sitio donde se escribe código. */
export interface UnidadAbierta {
  id: string
  nombre: string
  clase: 'formulario' | Modulo['clase']
  codigo: string
}
/** El evento de un control, de un elemento de su menú o, sin control, del formulario. */
export interface DeEvento {
  formulario: Formulario
  evento: Evento
  control?: Control
  elemento?: ElementoMenu
}

class Estado {
  proyecto = $state<Proyecto | null>(null)
  ruta = $state('')
  tablas = $state.raw<Tabla[]>([])
  conectado = $state(false)
  /** Mientras se crea el proyecto: la contraseña ya se ha escrito y no hay que volver a pedirla. */
  conectando = $state(false)
  vista = $state<Vista>(null)
  seleccion = $state<string[]>([])
  arrastre = $state<{ dato: Arrastre; x: number; y: number } | null>(null)
  /** Cambia cuando se modifican datos, para refrescar las vistas previas. */
  refresco = $state(0)
  /** Pestañas de documentos abiertos. */
  abiertas = $state<NonNullable<Vista>[]>([])
  /** Pestaña que se está diseñando en cada control de pestañas. */
  paginas = $state<Record<string, number>>({})
  pestanaPropiedades = $state<'propiedades' | 'eventos'>('propiedades')
  /** Menú abierto en su editor. */
  editandoMenu = $state<string | null>(null)
  probando = $state(false)
  /** Se está poniendo nombre a un control propio. */
  guardandoPlantilla = $state(false)
  #atras = $state.raw<string[]>([])
  #adelante = $state.raw<string[]>([])
  #guardado = $state('')
  #grupo = ''
  #hora = 0
  #copiados: Control[] = []
  #copiadosInforme: { seccion: string; elemento: Elemento }[] = []
  /** Sección elegida del informe, si no hay elementos elegidos. */
  seccion = $state<number | null>(null)
  /** El informe abierto se ve con sus datos y no en diseño. */
  previa = $state(false)
  /** Asistente de informes abierto, con la tabla propuesta. */
  creandoInforme = $state<{ tabla?: string } | null>(null)
  /** Asistentes de importar y de exportar, con lo que se propone. */
  importando = $state<{ tabla?: string } | null>(null)
  exportando = $state<{ tabla?: string; filtro?: Filtro } | null>(null)
  /** Registros de cada tabla. Se cuentan aparte, sin hacer esperar. */
  recuentos = $state.raw<Record<string, number>>({})
  /** Por qué no se ha podido publicar una consulta, por su identificador. */
  fallosConsultas = $state.raw<Record<string, string>>({})
  /** Consultas que esta sesión ha puesto en la base, por su nombre. */
  #publicadas = new Map<string, string>()
  #cola: Promise<void> = Promise.resolve()
  #espera: ReturnType<typeof setTimeout> | undefined

  formulario = $derived.by<Formulario | null>(() => {
    const v = this.vista
    return v?.que === 'formulario' ? (this.proyecto?.formularios.find((f) => f.id === v.id) ?? null) : null
  })
  procedimiento = $derived.by<Procedimiento | null>(() => {
    const v = this.vista
    return v?.que === 'procedimiento' ? (this.proyecto?.procedimientos?.find((q) => q.id === v.id) ?? null) : null
  })
  /** Lo que pueden usar las acciones que se editan: el formulario o, en un procedimiento, solo sus datos. */
  /** Lo que ven las acciones: el formulario abierto con lo que hereda, o el procedimiento. */
  contexto = $derived<Formulario>(this.formulario ? completar(this.proyecto!, this.formulario) : contextoDe(this.procedimiento))
  parametros = $derived<string[]>(this.procedimiento?.parametros ?? [])
  informe = $derived.by<Informe | null>(() => {
    const v = this.vista
    return v?.que === 'informe' ? (this.proyecto?.informes?.find((i) => i.id === v.id) ?? null) : null
  })
  consulta = $derived.by<Consulta | null>(() => {
    const v = this.vista
    return v?.que === 'consulta' ? (this.proyecto?.consultas?.find((c) => c.id === v.id) ?? null) : null
  })
  /** El código abierto: el de un formulario, un módulo o una clase. */
  unidad = $derived.by<UnidadAbierta | null>(() => {
    const v = this.vista
    if (v?.que !== 'codigo') return null
    const m = this.proyecto?.modulos?.find((m) => m.id === v.id)
    if (m) return m
    const f = this.proyecto?.formularios.find((f) => f.id === v.id)
    return f ? { id: f.id, nombre: f.nombre, clase: 'formulario', codigo: f.codigo ?? '' } : null
  })
  /** El código está oculto hasta que se activa o se abre un proyecto que ya lo lleva. */
  conCodigo = $derived(pref.codigo || (!!this.proyecto && (!!this.proyecto.modulos?.length || hayCodigo(this.proyecto))))
  /** Las tablas en las que se pueden guardar registros: todas menos las consultas. */
  propias = $derived(this.tablas.filter((t) => !t.vista))
  elementos = $derived(this.informe ? elementosDe(this.informe).filter((e) => this.seleccion.includes(e.id)) : [])
  elegidos = $derived(this.formulario?.controles.filter((c) => this.seleccion.includes(c.id)) ?? [])
  pagina = (id: string) => this.paginas[id] ?? 0
  sucio = $derived(!!this.proyecto && JSON.stringify(this.proyecto) !== this.#guardado)
  puedeDeshacer = $derived(this.#atras.length > 0)
  puedeRehacer = $derived(this.#adelante.length > 0)

  // ---- Historial ----

  /** Aplica un cambio que se puede deshacer. Los seguidos del mismo grupo cuentan como uno. */
  cambiar(hacer: () => void, grupo = '') {
    this.anotar(grupo)
    hacer()
  }

  anotar(grupo = '') {
    const ahora = Date.now()
    const seguido = grupo !== '' && grupo === this.#grupo && ahora - this.#hora < 1000
    this.#grupo = grupo
    this.#hora = ahora
    if (seguido) return
    this.#atras = [...this.#atras.slice(-99), JSON.stringify(this.proyecto)]
    this.#adelante = []
  }

  /** Un cambio que ya está en la base alcanza también a lo que se puede deshacer: no hay vuelta atrás para él. */
  reescribir(hacer: (p: Proyecto) => void) {
    const en = (s: string) => {
      const p = JSON.parse(s)
      hacer(p)
      return JSON.stringify(p)
    }
    this.#atras = this.#atras.map(en)
    this.#adelante = this.#adelante.map(en)
    hacer(this.proyecto!)
  }

  #volver(de: string[]): string[] {
    const antes = $state.snapshot(this.proyecto?.consultas ?? []) as Consulta[]
    const p: Proyecto = JSON.parse(de[de.length - 1])
    sellar(antes, p.consultas ?? [])
    this.proyecto = p
    if (JSON.stringify(antes) !== JSON.stringify(p.consultas ?? [])) this.sincronizar()
    this.#grupo = ''
    this.seleccion = []
    this.seccion = null
    this.#limpiarPestanas()
    return de.slice(0, -1)
  }
  /** Quita las pestañas de lo que ya no existe. */
  #limpiarPestanas() {
    const existe = (v: NonNullable<Vista>) =>
      v.que === 'formulario' ? this.proyecto?.formularios.some((f) => f.id === v.id) : v.que === 'informe' ? this.proyecto?.informes?.some((i) => i.id === v.id) : v.que === 'procedimiento' ? this.proyecto?.procedimientos?.some((q) => q.id === v.id) : v.que === 'consulta' ? this.proyecto?.consultas?.some((c) => c.id === v.id) : v.que === 'codigo' ? this.proyecto?.modulos?.some((m) => m.id === v.id) || this.proyecto?.formularios.some((f) => f.id === v.id) : v.que === 'tabla' ? !this.conectado || this.tablas.some((t) => t.nombre === v.nombre) : true
    this.abiertas = this.abiertas.filter(existe)
    if (this.vista && !existe(this.vista)) this.vista = this.abiertas.at(-1) ?? null
  }
  deshacer() {
    if (!this.#atras.length) return
    this.#adelante = [...this.#adelante, JSON.stringify(this.proyecto)]
    this.#atras = this.#volver(this.#atras)
  }
  rehacer() {
    if (!this.#adelante.length) return
    this.#atras = [...this.#atras, JSON.stringify(this.proyecto)]
    this.#adelante = this.#volver(this.#adelante)
  }

  // ---- Proyecto ----

  async crear(nombre: string, carpeta: string, conexion: Conexion) {
    const { limpia, contrasena } = separar(conexion)
    const p: Proyecto = {
      formato: 1, id: nuevoId() + nuevoId(), nombre, version: '1.0.0', tema: { acento: '#005961', modo: 'claro' },
      conexion: limpia, inicio: null, formularios: [],
    }
    const ruta = await invoke<string>('proyecto_crear', { carpeta, archivo: aArchivo(nombre), proyecto: p })
    this.conectando = true
    try {
      await this.#cargar(p, ruta)
      await this.conectar(contrasena)
    } finally {
      this.conectando = false
    }
  }

  async abrir(ruta: string) {
    await this.#cargar(await invoke<Proyecto>('proyecto_abrir', { ruta }), ruta)
    // PostgreSQL necesita la contraseña, que no se guarda en el proyecto.
    if (this.proyecto?.conexion?.motor === 'sqlite') await this.conectar()
  }

  async #cargar(p: Proyecto, ruta: string) {
    await invoke('desconectar')
    codigo.vaciar()
    rolesPorNombre(p)
    this.proyecto = p
    this.ruta = ruta
    this.#guardado = JSON.stringify(p)
    this.#atras = []
    this.#adelante = []
    this.tablas = []
    this.recuentos = {}
    this.#publicadas.clear()
    this.fallosConsultas = {}
    this.conectado = false
    this.seleccion = []
    this.abiertas = []
    this.paginas = {}
    this.vista = null
    const primero = p.formularios.find((f) => f.id === p.inicio) ?? p.formularios[0]
    if (primero) this.mostrar({ que: 'formulario', id: primero.id })
    await invoke('reciente_anotar', { ruta }).catch((e) => notar(mensajeError(e), 'error'))
  }

  async cerrar(): Promise<boolean> {
    if (this.sucio && !(await preguntar('Hay cambios sin guardar', 'Si cierras el proyecto, se perderán.', 'Cerrar sin guardar', true)))
      return false
    await invoke('desconectar')
    this.proyecto = null
    return true
  }

  async conectar(contrasena = '') {
    const c = this.proyecto?.conexion
    if (!c) return
    await invoke('conectar', { ruta: this.ruta, conexion: c.motor === 'sqlite' ? c : { ...c, contrasena } })
    this.conectado = true
    await this.leerTablas()
    await this.sincronizar(false)
  }

  /** Prueba la conexión nueva antes de aceptarla. */
  async cambiarConexion(conexion: Conexion) {
    const { limpia } = separar(conexion)
    await invoke('conectar', { ruta: this.ruta, conexion })
    if (JSON.stringify(limpia) !== JSON.stringify(this.proyecto!.conexion)) this.cambiar(() => (this.proyecto!.conexion = limpia))
    this.conectado = true
    this.#publicadas.clear()
    await this.leerTablas()
    await this.sincronizar(false)
  }

  async leerTablas() {
    this.tablas = await invoke<Tabla[]>('base_estructura')
    this.refresco++
  }
  async contar() {
    if (!this.conectado) return
    const r = await invoke<[string, number][]>('base_recuentos', { maximo: MAXIMO_CONTADO }).catch(() => [])
    this.recuentos = Object.fromEntries(r)
  }

  // ---- Consultas ----

  /** Deja en la base las consultas tal como están en el proyecto. Sin `mandar`, respeta las que sean más nuevas. */
  sincronizar(mandar = true): Promise<void> {
    clearTimeout(this.#espera)
    this.#cola = this.#cola.then(() => this.#publicar(mandar)).catch((e) => notar(mensajeError(e), 'error'))
    return this.#cola
  }
  async #publicar(mandar: boolean) {
    if (!this.conectado || !this.proyecto) return
    const ruta = this.ruta
    const consultas = $state.snapshot(this.proyecto.consultas ?? []) as Consulta[]
    const fallos: Record<string, string> = {}
    let hecho = false
    for (const nombre of [...this.#publicadas.keys()])
      if (!consultas.some((c) => c.nombre === nombre)) {
        await invoke('consulta_quitar', { nombre })
        this.#publicadas.delete(nombre)
        hecho = true
      }
    for (const c of consultas) {
      const texto = JSON.stringify(c)
      if (this.#publicadas.get(c.nombre) === texto) continue
      try {
        await invoke('consultas_poner', { consultas: [c], mandar })
        this.#publicadas.set(c.nombre, texto)
        hecho = true
      } catch (e) {
        fallos[c.id] = mensajeError(e).replace(`Consulta «${c.nombre}»: `, '')
      }
    }
    if (ruta !== this.ruta) return
    this.fallosConsultas = fallos
    if (hecho) await this.leerTablas()
  }
  /** Tras restaurar una copia, la base ya no tiene lo que se publicó. */
  republicar() {
    this.#publicadas.clear()
    return this.sincronizar()
  }

  nuevaConsulta(tabla?: string) {
    const p = this.proyecto!
    const c = crearConsulta(nombreConsulta(tabla ? `consulta_${tabla}` : 'consulta', p.consultas ?? [], this.tablas))
    if (tabla) agregarFuente(c, tabla, this.tablas)
    this.cambiar(() => {
      p.consultas = [...(p.consultas ?? []), c]
      this.mostrar({ que: 'consulta', id: c.id })
    })
  }
  cambiarConsulta(c: Consulta, hacer: (c: Consulta) => void, grupo = '') {
    this.cambiar(() => {
      const antes = $state.snapshot(c) as Consulta
      hacer(c)
      sellar([antes], [c])
    }, grupo)
    clearTimeout(this.#espera)
    this.#espera = setTimeout(() => this.sincronizar(), 700)
  }
  /** Devuelve por qué no se puede usar ese nombre. */
  renombrarConsulta(c: Consulta, nombre: string): string {
    const antes = c.nombre
    if (nombre === antes) return ''
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nombre) || nombre.length > 60) return 'Usa letras, números y guion bajo, empezando por letra.'
    const otro = (n: string) => n !== antes && n.toLowerCase() === nombre.toLowerCase()
    if (this.tablas.some((t) => otro(t.nombre)) || this.proyecto!.consultas!.some((o) => o !== c && otro(o.nombre))) return `Ya existe «${nombre}».`
    this.cambiarConsulta(c, () => {
      renombrarTabla(this.proyecto!, antes, nombre)
      c.nombre = nombre
    })
    return ''
  }
  duplicarConsulta(c: Consulta) {
    const p = this.proyecto!
    const copia = { ...($state.snapshot(c) as Consulta), id: nuevoId(), nombre: nombreConsulta(`${c.nombre}_copia`, p.consultas!, this.tablas), version: Date.now() }
    this.cambiar(() => {
      p.consultas!.push(copia)
      this.mostrar({ que: 'consulta', id: copia.id })
    })
    this.sincronizar()
  }
  async eliminarConsulta(c: Consulta) {
    const p = this.proyecto!
    const usos = usosDeTabla(p, c.nombre)
    const texto = usos.length ? `Se usa en ${usos.join(', ')}, que dejarán de funcionar.` : 'No se usa en ningún sitio. Los registros de sus tablas no cambian.'
    if (!(await preguntar(`Eliminar «${c.nombre}»`, `${texto} Puedes deshacerlo.`, 'Eliminar', true))) return
    this.cambiar(() => {
      p.consultas = p.consultas?.filter((o) => o.id !== c.id)
      this.#limpiarPestanas()
    })
    this.sincronizar()
  }

  async guardar(): Promise<boolean> {
    if (!this.proyecto) return false
    try {
      if (this.conectado) {
        const esquema = tablasUsadas(this.proyecto, this.tablas)
        if (JSON.stringify(esquema) !== JSON.stringify(this.proyecto.esquema)) this.proyecto.esquema = esquema
      }
      const texto = JSON.stringify(this.proyecto)
      await invoke('proyecto_guardar', { ruta: this.ruta, proyecto: JSON.parse(texto) })
      this.#guardado = texto
      return true
    } catch (e) {
      notar(mensajeError(e), 'error')
      return false
    }
  }

  /** Guarda y comprueba que la aplicación pueda funcionar. */
  async preparar(): Promise<boolean> {
    if (!this.proyecto) return false
    if (!this.conectado) {
      await avisar('Sin conexión', 'Conecta la base de datos para comprobar el proyecto.')
      return false
    }
    try {
      await this.leerTablas()
    } catch (e) {
      notar(mensajeError(e), 'error')
      return false
    }
    await this.sincronizar()
    await codigo.revisar($state.snapshot(this.proyecto) as Proyecto, this.tablas, true)
    const fallos = this.avisos()
    if (fallos.length) {
      await avisar('Revisa esto antes de continuar', fallos.slice(0, 8).map((f) => `• ${f}`).join('\n') + (fallos.length > 8 ? `\ny ${fallos.length - 8} más.` : ''))
      return false
    }
    return this.guardar()
  }

  /** Todo lo que impide generar la aplicación. */
  avisos = () => [...this.avisosConsultas(), ...codigo.textos(), ...avisosFunciones(this.proyecto!), ...revisar(this.proyecto!, this.tablas)]
  avisosConsultas = () => (this.proyecto?.consultas ?? []).filter((c) => this.fallosConsultas[c.id]).map((c) => `${c.nombre}: ${this.fallosConsultas[c.id]}`)

  async ejecutar(depurar = true) {
    if (!(await this.preparar())) return
    try {
      const p = $state.snapshot(this.proyecto) as Proyecto
      depuracion.empezar(depurar ? numerar(p) : [], depurar ? p : null, this.tablas)
      const programa = hayCodigo(p) ? traducirProyecto(p, this.tablas, depurar).programa : null
      await invoke('ejecutar', { ruta: this.ruta, proyecto: p, programa, paradas: $state.snapshot(codigo.paradas), depurar })
      this.probando = true
      const mirar = async () => {
        this.probando = await invoke<boolean>('prueba_activa').catch(() => false)
        if (this.probando) setTimeout(mirar, 1000)
        else depuracion.terminar()
      }
      setTimeout(mirar, 1000)
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
  }

  async detener() {
    await invoke('prueba_detener')
    this.probando = false
    depuracion.terminar()
  }

  // ---- Formularios ----

  nuevoFormulario() {
    const p = this.proyecto!
    this.cambiar(() => {
      const f = crearFormulario(nombreFormulario(p, 'frmNuevo'), 'Formulario nuevo')
      p.formularios.push(f)
      this.mostrar({ que: 'formulario', id: f.id })
    })
  }

  async eliminarFormulario(f: Formulario) {
    const p = this.proyecto!
    if (!(await preguntar('Eliminar formulario', `Se eliminará «${f.nombre}» con sus controles. Puedes deshacerlo.`, 'Eliminar', true))) return
    this.cambiar(() => {
      p.formularios = p.formularios.filter((o) => o.id !== f.id)
      if (p.inicio === f.id) p.inicio = null
      for (const o of p.formularios) if (o.base === f.id) delete o.base
      this.#limpiarPestanas()
    })
  }

  duplicarFormulario(f: Formulario) {
    const p = this.proyecto!
    // Los identificadores nuevos se sustituyen en todo el texto: contenedores, menús y acciones siguen apuntando bien.
    let texto = JSON.stringify($state.snapshot(f))
    const elementos = (l: Control['elementos']): string[] => (l ?? []).flatMap((e) => [e.id, ...elementos(e.hijos)])
    for (const id of [f.id, ...f.controles.flatMap((c) => [c.id, ...elementos(c.elementos)])]) texto = texto.replaceAll(`"${id}"`, `"${nuevoId()}"`)
    const copia: Formulario = { ...JSON.parse(texto), nombre: nombreFormulario(p, `${f.nombre}Copia`) }
    if (copia.codigo) copia.codigo = renombrarEnCodigo(copia.codigo, f.nombre, copia.nombre, false)
    this.cambiar(() => p.formularios.push(copia))
    this.mostrar({ que: 'formulario', id: copia.id })
  }

  // ---- Código ----

  cambiarCodigo(id: string, texto: string) {
    const o = this.proyecto!.modulos?.find((m) => m.id === id) ?? this.proyecto!.formularios.find((f) => f.id === id)
    if (o && (o.codigo ?? '') !== texto) this.cambiar(() => (o.codigo = texto), `codigo.${id}`)
  }
  verCodigo(id: string, linea?: number, columna?: number) {
    this.mostrar({ que: 'codigo', id })
    if (linea) codigo.ir = { id, linea, columna }
  }
  idDeUnidad = (nombre: string) => [...(this.proyecto?.modulos ?? []), ...(this.proyecto?.formularios ?? [])].find((o) => o.nombre === nombre)?.id
  /** Por qué no se puede usar un nombre en el código, o nada. */
  malNombreDeUnidad(nombre: string, id = ''): string {
    const mal = malNombre(nombre)
    if (mal) return `Ese nombre no vale: ${mal}.`
    const p = this.proyecto!
    return [...(p.modulos ?? []), ...p.formularios, ...(p.procedimientos ?? [])].some((o) => o.id !== id && o.nombre.toLowerCase() === nombre.toLowerCase()) ? 'Ese nombre ya está en uso.' : ''
  }
  #moduloNuevo(clase: Modulo['clase']): Modulo {
    const p = this.proyecto!
    let n = 1
    const nombre = () => `${clase === 'clase' ? 'Clase' : 'Modulo'}${n}`
    while (this.malNombreDeUnidad(nombre())) n++
    const m: Modulo = { id: nuevoId(), nombre: nombre(), clase, codigo: '' }
    p.modulos = [...(p.modulos ?? []), m]
    return p.modulos.at(-1)!
  }
  nuevoModulo(clase: Modulo['clase']) {
    this.cambiar(() => this.verCodigo(this.#moduloNuevo(clase).id, 1))
  }
  renombrarModulo(m: Modulo, nombre: string): string {
    if (nombre === m.nombre) return ''
    const mal = this.malNombreDeUnidad(nombre, m.id)
    if (mal) return mal
    const antes = m.nombre
    const p = this.proyecto!
    this.cambiar(() => {
      renombrarUnidadEnCodigo(p, antes, nombre)
      for (const l of [...p.formularios.flatMap((f) => listasDe(f).map((l) => l.acciones)), ...(p.procedimientos ?? []).map((q) => q.acciones)]) for (const { accion: a } of recorrer(l)) if (a.tipo === 'codigo' && a.modulo === antes) a.modulo = nombre
      m.nombre = nombre
    })
    codigo.renombrar(antes, nombre)
    return ''
  }
  async eliminarModulo(m: Modulo) {
    if (!(await preguntar(`Eliminar «${m.nombre}»`, 'Se eliminará con todo su código. Puedes deshacerlo.', 'Eliminar', true))) return
    this.cambiar(() => {
      this.proyecto!.modulos = this.proyecto!.modulos?.filter((o) => o.id !== m.id)
      this.#limpiarPestanas()
    })
  }
  /** Lleva a la rutina de un evento; si no existe, la escribe. */
  escribirEvento({ formulario: f, evento, control, elemento }: DeEvento) {
    const nombre = rutinaDe(evento, control, elemento)
    const suya = rutinaLlamada(f.codigo ?? '', nombre)
    if (suya) return this.verCodigo(f.id, suya.linea + 1)
    const e = eventosCodigo(control ?? null).find((e) => e.rutina === nombre)
    if (!e) return
    const antes = (f.codigo ?? '').trimEnd()
    this.cambiar(() => (f.codigo = `${antes}${antes ? '\n\n' : ''}${escribirEvento(e)}`))
    this.verCodigo(f.id, rutinaLlamada(f.codigo!, nombre)!.linea + 1, 5)
  }
  /** Las acciones de un evento pasan al principio de su rutina y dejan de estar en los bloques. */
  async eventoACodigo({ formulario: f, evento, control, elemento }: DeEvento) {
    const p = this.proyecto!
    const lista = elemento ? elemento.acciones : (((control ?? f) as unknown as Record<string, Accion[] | undefined>)[evento])
    const nombre = rutinaDe(evento, control, elemento)
    const e = eventosCodigo(control ?? null).find((e) => e.rutina === nombre)
    if (!lista?.length || !e) return
    try {
      const suya = rutinaLlamada(f.codigo ?? '', nombre)
      const dato = suya?.parametros[0]?.nombre ?? e.datos.split(' ')[0]
      const DATO: Partial<Record<Evento, string>> = { tecla: 'tecla', alSoltar: 'soltado', alError: 'error' }
      const entero = completar(p, f)
      const usados = palabras(`${f.codigo ?? ''} ${entero.controles.map((c) => c.nombre).join(' ')} ${[...(p.modulos ?? []), ...p.formularios, ...(p.procedimientos ?? [])].map((o) => o.nombre).join(' ')}`)
      const { lineas, avisos } = aCodigo($state.snapshot(lista) as Accion[], {
        proyecto: p, tablas: this.tablas, formulario: entero, datos: dato && DATO[evento] ? { [DATO[evento]!]: dato } : {},
        fin: evento === 'antesGuardar' || evento === 'alCerrarse' ? { clase: 'function', nombre } : { clase: 'sub' }, usados,
      })
      const antes = (f.codigo ?? '').trimEnd()
      const texto = suya ? antes.split('\n').toSpliced(suya.linea, 0, ...lineas).join('\n') : `${antes}${antes ? '\n\n' : ''}${escribirEvento(e, `${lineas.join('\n')}\n`)}`
      this.cambiar(() => {
        f.codigo = texto.trimEnd() + '\n'
        if (suya) codigo.mover(f.nombre, suya.linea, lineas.length)
        lista.splice(0)
      })
      this.verCodigo(f.id, rutinaLlamada(f.codigo!, nombre)!.linea + 1)
      if (avisos.length) await avisar('Ya está en código', avisos.map((a) => `• ${a}`).join('\n'))
    } catch (x) {
      await avisar('No se puede pasar a código', mensajeError(x))
    }
  }
  /** Un procedimiento pasa a ser una función pública, y quien lo usaba usa la función. */
  async procedimientoACodigo(q: Procedimiento) {
    const p = this.proyecto!
    try {
      const existente = p.modulos?.find((m) => m.clase === 'modulo')
      const { codigo: texto, avisos } = funcionDe($state.snapshot(q) as Procedimiento, p, this.tablas, palabras(existente?.codigo ?? ''))
      if (existente && rutinaLlamada(existente.codigo, q.nombre)) throw new Error(`«${existente.nombre}» ya tiene una rutina que se llama «${q.nombre}».`)
      let id = ''
      this.cambiar(() => {
        const m = existente ?? this.#moduloNuevo('modulo')
        id = m.id
        const antes = m.codigo.trimEnd()
        m.codigo = `${antes}${antes ? '\n\n' : ''}${texto}`
        cambiarLlamadas(p, q, m.nombre)
        p.procedimientos = p.procedimientos?.filter((o) => o.id !== q.id)
        this.#limpiarPestanas()
      })
      this.verCodigo(id, rutinaLlamada(p.modulos!.find((m) => m.id === id)!.codigo, q.nombre)!.linea + 1)
      if (avisos.length) await avisar('Ya está en código', avisos.map((a) => `• ${a}`).join('\n'))
    } catch (x) {
      await avisar('No se puede pasar a código', mensajeError(x))
    }
  }
  /** Los elementos de un menú dan nombre a sus rutinas: al cambiar su texto, cambian con él. */
  cambiarElementos(c: Control, elementos: ElementoMenu[]) {
    const f = this.formulario!
    this.cambiar(() => {
      const antes = todosLosElementos(c.elementos).map((e) => [e.id, rutinaDe('clic', c, e)] as const)
      c.elementos = elementos
      if (!f.codigo) return
      const ahora = new Map(todosLosElementos(c.elementos).map((e) => [e.id, rutinaDe('clic', c, e)]))
      // En dos pasos: dos elementos pueden haberse cambiado el nombre entre ellos.
      const cambios = antes.filter(([id, n]) => ahora.has(id) && ahora.get(id) !== n)
      for (const [id, n] of cambios) f.codigo = renombrarEnCodigo(f.codigo, n, `${n}__${id}`, false)
      for (const [id, n] of cambios) f.codigo = renombrarEnCodigo(f.codigo, `${n}__${id}`, ahora.get(id)!, false)
    })
  }

  // ---- Procedimientos y variables ----

  nuevoProcedimiento() {
    const p = this.proyecto!
    const usados = new Set((p.procedimientos ?? []).map((q) => q.nombre.toLowerCase()))
    let nombre = 'Procedimiento1'
    for (let n = 2; usados.has(nombre.toLowerCase()); n++) nombre = `Procedimiento${n}`
    this.cambiar(() => {
      const q: Procedimiento = { id: nuevoId(), nombre, parametros: [], acciones: [] }
      p.procedimientos = [...(p.procedimientos ?? []), q]
      this.mostrar({ que: 'procedimiento', id: q.id })
    })
  }
  /** Dónde se usa un procedimiento. */
  usosDe(id: string): string[] {
    const p = this.proyecto!
    const lo = (l: Parameters<typeof recorrer>[0]) => [...recorrer(l)].some(({ accion: a }) => a.tipo === 'llamar' && a.procedimiento === id)
    return [
      ...p.formularios.filter((f) => listasDe(f).some((l) => lo(l.acciones))).map((f) => f.nombre),
      ...(p.procedimientos ?? []).filter((q) => q.id !== id && lo(q.acciones)).map((q) => q.nombre),
    ]
  }
  async eliminarProcedimiento(q: Procedimiento) {
    const p = this.proyecto!
    const usos = this.usosDe(q.id)
    const texto = usos.length ? `Se usa en ${usos.join(', ')}, que dejarán de funcionar.` : 'No se usa en ningún sitio.'
    if (!(await preguntar(`Eliminar «${q.nombre}»`, `${texto} Puedes deshacerlo.`, 'Eliminar', true))) return
    this.cambiar(() => {
      p.procedimientos = p.procedimientos?.filter((o) => o.id !== q.id)
      this.#limpiarPestanas()
    })
  }
  /** Cambia el nombre de una variable de la aplicación en todos los sitios que la citan. */
  renombrarGlobal(antes: string, ahora: string) {
    this.cambiar(() => {
      const texto = JSON.stringify($state.snapshot(this.proyecto)).replaceAll(`"@$${antes}"`, () => `"@$${ahora}"`).replaceAll(`{$${antes}}`, () => `{$${ahora}}`)
      this.proyecto = JSON.parse(texto)
      this.proyecto!.variables!.find((v) => v.nombre === antes)!.nombre = ahora
      renombrarMiembroEnCodigo(this.proyecto!, 'Globals', antes, ahora)
    })
  }

  // ---- Controles propios ----

  guardarPlantilla(nombre: string) {
    const f = this.formulario
    if (!f || !this.seleccion.length) return
    const ids = conContenido(f, this.seleccion)
    const controles = $state.snapshot(f.controles.filter((c) => ids.has(c.id) && !CATALOGO[c.tipo].bandeja && !['menu', 'barra_herramientas', 'barra_estado'].includes(c.tipo))) as Control[]
    if (!controles.length) return notar('Elige controles que se vean en el formulario.', 'error')
    const [x, y] = [Math.min(...controles.map((c) => c.x)), Math.min(...controles.map((c) => c.y))]
    for (const c of controles) {
      c.x -= x
      c.y -= y
      if (c.dentro && !ids.has(c.dentro.id)) delete c.dentro
    }
    const p = this.proyecto!
    this.cambiar(() => {
      const antes = p.plantillas?.find((q) => q.nombre.toLowerCase() === nombre.toLowerCase())
      if (antes) antes.controles = controles
      else p.plantillas = [...(p.plantillas ?? []), { id: nuevoId(), nombre, controles }]
    })
    notar(`«${nombre}» está en la caja de herramientas`)
  }
  async eliminarPlantilla(q: Plantilla) {
    if (!(await preguntar(`Quitar «${q.nombre}»`, 'Los formularios que ya lo usan no cambian.', 'Quitar', true))) return
    this.cambiar(() => (this.proyecto!.plantillas = this.proyecto!.plantillas?.filter((o) => o.id !== q.id)))
  }

  generar(t: Tabla, detalle?: Tabla) {
    const p = this.proyecto!
    this.cambiar(() => {
      const nuevos = generarPantallas(p, t, this.tablas, detalle)
      p.formularios.push(...nuevos)
      this.mostrar({ que: 'formulario', id: nuevos[0].id })
    })
    notar('Listado y ficha creados')
  }

  /** Aplica una propuesta de la IA: primero se ensaya entera y luego, las tablas y las pantallas. */
  async aplicarPlan(plan: Operacion[]) {
    const p = this.proyecto!
    if (!this.conectado && plan.some((o) => o.op !== 'cambiar_tema')) throw new Error('Conecta la base de datos antes de aplicar los cambios.')
    await this.leerTablas()
    comprobar($state.snapshot(p) as Proyecto, this.tablas, plan)
    for (const o of plan) {
      if (o.op === 'crear_tabla') await invoke('tabla_crear', { tabla: tablaDe(o, this.tablas) })
      else if (o.op === 'agregar_campo')
        await invoke('columna_agregar', { tabla: o.tabla, columna: { ...columnaDe(o.campo, this.tablas, ''), obligatoria: false } })
      else continue
      await this.leerTablas()
    }
    const antes = new Set([...p.formularios, ...(p.informes ?? [])].map((f) => f.id))
    this.cambiar(() => {
      for (const o of plan) aplicarAlProyecto(p, this.tablas, o)
    })
    const nuevo = p.formularios.findLast((f) => !antes.has(f.id) && f.enMenu)
    const informe = p.informes?.findLast((i) => !antes.has(i.id))
    if (nuevo) this.mostrar({ que: 'formulario', id: nuevo.id })
    else if (informe) this.mostrar({ que: 'informe', id: informe.id })
  }

  mostrar(v: Vista) {
    if (v) {
      const ya = this.abiertas.find((o) => JSON.stringify(o) === JSON.stringify(v))
      // La tabla recién creada ocupa la pestaña en la que se creó.
      const nueva = this.abiertas.findIndex((o) => o.que === 'tabla_nueva')
      if (!ya && v.que === 'tabla' && this.vista?.que === 'tabla_nueva' && nueva >= 0) this.abiertas[nueva] = v
      else if (!ya) this.abiertas.push(v)
    }
    this.vista = v
    this.seleccion = []
    this.seccion = null
    this.previa = false
  }

  cerrarPestana(v: NonNullable<Vista>) {
    const i = this.abiertas.findIndex((o) => JSON.stringify(o) === JSON.stringify(v))
    const activa = JSON.stringify(this.vista) === JSON.stringify(v)
    this.abiertas.splice(i, 1)
    if (activa) this.mostrar(this.abiertas[Math.min(i, this.abiertas.length - 1)] ?? null)
  }

  // ---- Informes ----

  anadirInforme(i: Informe) {
    const p = this.proyecto!
    this.cambiar(() => {
      p.informes = [...(p.informes ?? []), i]
      this.mostrar({ que: 'informe', id: i.id })
    })
  }
  async eliminarInforme(i: Informe) {
    const p = this.proyecto!
    if (!(await preguntar('Eliminar informe', `Se eliminará «${i.nombre}». Puedes deshacerlo.`, 'Eliminar', true))) return
    this.cambiar(() => {
      p.informes = p.informes?.filter((o) => o.id !== i.id)
      this.#limpiarPestanas()
    })
  }
  duplicarInforme(i: Informe) {
    const copia = structuredClone($state.snapshot(i)) as Informe
    copia.id = nuevoId()
    copia.nombre = nombreInforme(this.proyecto!, `${i.nombre}Copia`)
    for (const e of elementosDe(copia)) e.id = nuevoId()
    this.anadirInforme(copia)
  }

  elegirElementos(ids: string[]) {
    this.seleccion = ids
    this.seccion = null
  }
  elegirSeccion(i: number) {
    this.seleccion = []
    this.seccion = i
  }
  #seccionDe(id: string): Seccion {
    return this.informe!.secciones.find((s) => s.elementos.some((e) => e.id === id))!
  }

  /** Tras arrastrarlos, cada elemento pasa a la sección sobre la que ha quedado. `tope` es dónde empieza cada una. */
  recolocar(tope: number[]) {
    const r = this.informe!
    for (const e of [...this.elementos]) {
      const de = r.secciones.findIndex((s) => s.elementos.some((q) => q.id === e.id))
      const y = tope[de] + e.y
      const centro = y + e.alto / 2
      let a = tope.findLastIndex((t) => centro >= t)
      if (a < 0) a = 0
      const s = r.secciones[a]
      if (a !== de) {
        r.secciones[de].elementos = r.secciones[de].elementos.filter((q) => q.id !== e.id)
        s.elementos.push(e)
      }
      const nuevo = s.elementos.find((q) => q.id === e.id)!
      nuevo.y = Math.max(0, Math.round(y - tope[a]))
      s.alto = Math.max(s.alto, nuevo.y + nuevo.alto)
    }
  }

  soltarEnInforme(d: Arrastre, i: number, x: number, y: number) {
    const r = this.informe!
    const s = r.secciones[i]
    const util = anchoUtil(r)
    const n = Math.max(1, paso() / 2)
    const origen = d.que === 'campo' ? d.tabla : ''
    // Arrastrar una columna desde el explorador del proyecto equivale a tomarla de la lista de campos.
    if (d.que === 'campo') {
      if (r.tabla && r.tabla !== d.tabla) {
        const por = this.tablas.find((t) => t.nombre === r.tabla)?.columnas.find((c) => c.referencia === origen)
        if (!por) return notar(`«${d.tabla}» no está relacionada con «${r.tabla}», la tabla de este informe.`, 'error')
        d = { que: 'dato', campo: por.nombre, relacion: d.campo }
      } else d = { que: 'dato', campo: d.campo }
    } else if (d.que === 'tabla') return notar('Arrastra los campos uno a uno, o crea un informe nuevo desde esa tabla.', 'informacion')
    else if (d.que === 'control') return
    const dato = d
    const t = this.tablas.find((t) => t.nombre === (r.tabla ?? origen))
    const col = dato.que === 'dato' ? t?.columnas.find((c) => c.nombre === dato.campo) : undefined
    if (dato.que === 'plantilla') return
    let extra: Partial<Elemento> & Pick<Elemento, 'tipo'>
    let medida = { ancho: 140, alto: 20 }
    let numerico = false
    if (dato.que === 'elemento') {
      const p = piezaInforme(dato.pieza)!
      extra = structuredClone(p.extra)
      medida = { ancho: p.ancho, alto: p.alto }
    } else if (dato.que === 'cita') extra = { tipo: 'texto', texto: `{${dato.cita}}` }
    else {
      if (!t || !col) return
      const relacion = dato.relacion && col.referencia ? { tabla: col.referencia, mostrar: dato.relacion } : undefined
      const tipo = relacion ? this.tablas.find((o) => o.nombre === relacion.tabla)?.columnas.find((c) => c.nombre === relacion.mostrar)?.tipo : col.tipo
      numerico = tipo === 'entero' || tipo === 'decimal'
      extra = { tipo: 'campo', campo: col.nombre, ...(relacion && { relacion }), ...(tipo === 'decimal' && { formato: 'numero', decimales: 2 }), alineacion: numerico ? 'derecha' : 'izquierda' }
      medida.ancho = tipo === 'texto' ? 180 : tipo === 'texto_largo' ? 240 : 100
    }
    this.cambiar(() => {
      if (t && !r.tabla) r.tabla = t.nombre
      const e: Elemento = { id: nuevoId(), ...medida, ...extra, x: 0, y: Math.max(0, Math.round(y / n) * n) }
      e.ancho = Math.min(e.ancho, util)
      e.x = Math.max(0, Math.min(util - e.ancho, Math.round(x / n) * n))
      s.elementos.push(e)
      s.alto = Math.max(s.alto, e.y + e.alto)
      // Un campo en los detalles lleva su título en el encabezado de página, si hay sitio.
      const cab = r.secciones.find((q) => q.tipo === 'encabezado')
      if (dato.que === 'dato' && s.tipo === 'detalle' && cab?.visible) {
        const libre = !cab.elementos.some((q) => q.tipo !== 'recuadro' && q.tipo !== 'linea' && q.x < e.x + e.ancho && e.x < q.x + q.ancho)
        const otro = cab.elementos.find((q) => q.tipo === 'texto')
        const alto = 20
        if (libre) {
          cab.elementos.push({
            id: nuevoId(), tipo: 'texto', x: e.x, y: otro?.y ?? Math.max(0, cab.alto - alto - 4), ancho: e.ancho, alto, texto: aTitulo(dato.relacion ?? col!.nombre), negrita: true,
            alineacion: numerico ? 'derecha' : 'izquierda', ...(otro?.color && { color: otro.color }), ...(otro?.tamano && { tamano: otro.tamano }),
          })
        }
      }
      this.elegirElementos([e.id])
    })
  }

  get puedeTotalizar() {
    const e = this.elementos[0]
    const c = this.tablas.find((t) => t.nombre === this.informe?.tabla)?.columnas.find((c) => c.nombre === e?.campo)
    return this.elementos.length === 1 && e.tipo === 'campo' && !e.relacion && !c?.referencia && !c?.clave && (c?.tipo === 'entero' || c?.tipo === 'decimal')
  }
  /** Suma el campo elegido en cada pie de grupo y en el del informe, debajo de su columna. */
  totalizar() {
    if (!this.puedeTotalizar) return
    const r = this.informe!
    const e = this.elementos[0]
    this.cambiar(() => {
      for (const s of r.secciones) {
        if ((s.tipo !== 'pie_grupo' && s.tipo !== 'resumen') || s.elementos.some((q) => q.tipo === 'total' && q.campo === e.campo && q.x === e.x)) continue
        const { id: _, ocultar: __, resaltes: ___, crece: ____, ...igual } = $state.snapshot(e) as Elemento
        const hermano = s.elementos.find((q) => q.tipo === 'total')
        const nuevo: Elemento = { ...igual, id: nuevoId(), tipo: 'total', calculo: 'sumar', negrita: true, y: hermano?.y ?? 6 }
        s.elementos.push(nuevo)
        s.alto = Math.max(s.alto, nuevo.y + nuevo.alto + 2)
        s.visible = true
      }
    })
    notar(r.grupos.length ? 'Totales añadidos en los grupos y al final' : 'Total añadido al final')
  }
  /** Un grupo nuevo empieza con su nombre en el encabezado. */
  rotularGrupo(nivel: number) {
    const r = this.informe!
    r.secciones.find((s) => s.tipo === 'grupo' && s.nivel === nivel)?.elementos.push({ id: nuevoId(), tipo: 'texto', x: nivel * 12, y: 4, ancho: anchoUtil(r) - nivel * 12, alto: 22, texto: '{grupo}', negrita: true, tamano: 14 })
    r.secciones = ordenarSecciones(r.secciones)
  }
  /** Al cambiar el nombre de un dato que se pide, lo cambia donde se usa. */
  citarDeOtraForma(antes: string, ahora: string) {
    const r = this.informe!
    if (!citasDe(r).includes(antes)) return
    const texto = (s: string) => s.replaceAll(`{${antes}}`, `{${ahora}}`)
    const si = (k: { lista: { control: string; valor: string }[] } | undefined) => k?.lista.forEach((q) => {
      if (q.control === antes) q.control = ahora
      q.valor = texto(q.valor)
    })
    r.filtro.lista.forEach((q) => (q.valor = texto(q.valor)))
    for (const s of r.secciones) si(s.ocultar)
    for (const e of elementosDe(r)) {
      for (const k of ['texto', 'a', 'b'] as const) if (e[k]) e[k] = texto(e[k])
      si(e.ocultar)
      e.resaltes?.forEach((q) => si(q.condiciones))
    }
  }

  #quitarElementos() {
    if (!this.elementos.length) return
    const ids = new Set(this.seleccion)
    this.cambiar(() => {
      for (const s of this.informe!.secciones) s.elementos = s.elementos.filter((e) => !ids.has(e.id))
    })
    this.seleccion = []
  }
  #copiarElementos() {
    if (!this.elementos.length) return
    this.#copiadosInforme = this.elementos.map((e) => {
      const s = this.#seccionDe(e.id)
      return { seccion: `${s.tipo}${s.nivel ?? ''}`, elemento: $state.snapshot(e) as Elemento }
    })
  }
  #pegarElementos() {
    const r = this.informe!
    if (!this.#copiadosInforme.length) return
    const util = anchoUtil(r)
    this.cambiar(() => {
      const elegida = this.seccion === null ? undefined : r.secciones[this.seccion]
      const nuevos = this.#copiadosInforme.map(({ seccion, elemento }) => {
        const s = elegida ?? r.secciones.find((s) => `${s.tipo}${s.nivel ?? ''}` === seccion) ?? r.secciones.find((s) => s.tipo === 'detalle')!
        const e: Elemento = { ...structuredClone(elemento), id: nuevoId(), y: elemento.y + (elegida ? 0 : 8) }
        e.ancho = Math.min(e.ancho, util)
        e.x = Math.min(util - e.ancho, elemento.x + (elegida ? 0 : 8))
        s.elementos.push(e)
        s.alto = Math.max(s.alto, e.y + e.alto)
        return e.id
      })
      this.elegirElementos(nuevos)
    })
  }
  #apilarElementos(donde: 'frente' | 'fondo') {
    if (!this.elementos.length) return
    const ids = new Set(this.seleccion)
    this.cambiar(() => {
      for (const s of this.informe!.secciones) {
        const [si, no] = [s.elementos.filter((e) => ids.has(e.id)), s.elementos.filter((e) => !ids.has(e.id))]
        if (si.length) s.elementos = donde === 'frente' ? [...no, ...si] : [...si, ...no]
      }
    })
  }
  /** En horizontal vale entre secciones; en vertical, solo dentro de la misma. */
  #alinearElementos(como: Alinear) {
    const [b, ...otros] = this.elementos
    if (!otros.length) return
    const enVertical = ['arriba', 'abajo', 'centro_v', 'repartir_v'].includes(como)
    const mismos = enVertical ? this.elementos.filter((e) => this.#seccionDe(e.id) === this.#seccionDe(b.id)) : this.elementos
    this.cambiar(() => {
      if (como === 'repartir_h' || como === 'repartir_v') {
        const [k, m] = como === 'repartir_h' ? (['x', 'ancho'] as const) : (['y', 'alto'] as const)
        const o = [...mismos].sort((p, q) => p[k] - q[k])
        if (o.length < 3) return
        const hueco = (o.at(-1)![k] - o[0][k] - o.slice(0, -1).reduce((s, c) => s + c[m], 0)) / (o.length - 1)
        let n = o[0][k] + o[0][m] + hueco
        for (const c of o.slice(1, -1)) {
          c[k] = Math.max(0, Math.round(n))
          n += c[m] + hueco
        }
        return
      }
      for (const c of mismos) {
        if (c === b) continue
        const v = {
          izquierda: { x: b.x }, derecha: { x: b.x + b.ancho - c.ancho }, centro_h: { x: Math.round(b.x + (b.ancho - c.ancho) / 2) },
          arriba: { y: b.y }, abajo: { y: b.y + b.alto - c.alto }, centro_v: { y: Math.round(b.y + (b.alto - c.alto) / 2) },
          ancho: { ancho: b.ancho }, alto: { alto: b.alto },
        }[como]
        Object.assign(c, v)
        c.x = Math.max(0, Math.min(anchoUtil(this.informe!) - c.ancho, c.x))
        c.y = Math.max(0, c.y)
        const s = this.#seccionDe(c.id)
        s.alto = Math.max(s.alto, c.y + c.alto)
      }
    })
  }

  // ---- Controles ----

  soltar(d: Arrastre, x: number, y: number) {
    const f = this.formulario
    if (!f) return
    const px = Math.max(0, ajustar(x, paso()))
    const py = Math.max(0, ajustar(y, paso()))
    if (d.que === 'control') {
      const pieza = PIEZAS.flatMap((g) => g.piezas).find((q) => q.id === d.pieza)!
      if (['menu', 'barra_herramientas', 'barra_estado'].includes(pieza.tipo) && f.controles.some((c) => c.tipo === pieza.tipo)) {
        notar(`Este formulario ya tiene ${CATALOGO[pieza.tipo].nombre.toLowerCase()}.`, 'error')
        return
      }
      this.cambiar(() => {
        const bandeja = CATALOGO[pieza.tipo].bandeja
        const dentro = bandeja ? undefined : contenedorEn(f, x, y, new Set(), this.pagina)
        const c = crearControl(f, pieza.tipo, bandeja ? 0 : px, bandeja ? 0 : py, { ...structuredClone(pieza.extra), ...(dentro && { dentro }) })
        colocar(f, c)
        this.seleccion = [c.id]
        if (c.elementos) this.editandoMenu = c.id
      })
      return
    }
    if (d.que === 'plantilla') {
      const q = this.proyecto!.plantillas?.find((o) => o.id === d.id)
      if (!q) return
      this.cambiar(() => {
        this.#insertar(f, $state.snapshot(q.controles) as Control[], px, py)
        this.reubicar([...this.seleccion])
        const puestos = f.controles.filter((c) => this.seleccion.includes(c.id))
        f.ancho = Math.max(f.ancho, ...puestos.map((c) => c.x + c.ancho))
        f.alto = Math.max(f.alto, ...puestos.map((c) => c.y + c.alto))
      })
      return
    }
    if (d.que !== 'tabla' && d.que !== 'campo') return
    const t = this.tablas.find((t) => t.nombre === d.tabla)
    if (!t) return
    // Una consulta solo se puede ver.
    if (t.vista) {
      this.cambiar(() => {
        const c = crearControl(f, 'rejilla', px, py, { tabla: t.nombre, columnas: columnasRejilla(t, this.tablas), ...(d.que === 'campo' && { columnas: [{ campo: d.campo, titulo: aTitulo(d.campo) }] }) })
        colocar(f, c)
        f.ancho = Math.max(f.ancho, c.x + c.ancho + 24)
        f.alto = Math.max(f.alto, c.y + c.alto + 24)
        this.seleccion = [c.id]
        this.reubicar([c.id])
      })
      return
    }
    // Una tabla que depende de la del formulario se añade como sus líneas.
    if (d.que === 'tabla' && f.tabla && t.nombre !== f.tabla && t.columnas.some((c) => c.referencia === f.tabla)) {
      this.cambiar(() => {
        const c = agregarDetalle(f, t, this.tablas, px, py)
        c.anclas = { izquierda: true, derecha: false, arriba: true, abajo: false }
        f.ancho = Math.max(f.ancho, c.x + c.ancho + 24)
        f.alto = Math.max(f.alto, c.y + c.alto + 24)
        this.seleccion = [c.id]
        this.reubicar([c.id])
      })
      return
    }
    if (f.tabla && f.tabla !== t.nombre) {
      notar(`Este formulario ya trabaja con «${f.tabla}». Para mostrar «${t.nombre}», usa una Tabla de datos.`, 'error')
      return
    }
    this.cambiar(() => {
      f.tabla = t.nombre
      if (d.que === 'campo') {
        const c = t.columnas.find((c) => c.nombre === d.campo)
        if (c) this.seleccion = agregarCampo(f, c, this.tablas, px, py).map((c) => c.id)
        this.reubicar(this.seleccion)
      } else {
        const { nuevos, fin } = agregarCampos(f, t, this.tablas, px, py)
        f.alto = Math.max(f.alto, fin + 24)
        f.ancho = Math.max(f.ancho, ...nuevos.map((c) => c.x + c.ancho + 24))
        this.seleccion = nuevos.map((c) => c.id)
      }
    })
  }

  /** Tras moverlos, cada control pasa a estar dentro del contenedor sobre el que ha quedado. */
  reubicar(ids: string[]) {
    const f = this.formulario!
    for (const id of ids) {
      const c = f.controles.find((c) => c.id === id)
      // Lo que se ha movido junto con su contenedor sigue en él.
      if (!c || CATALOGO[c.tipo].bandeja || (c.dentro && ids.includes(c.dentro.id))) continue
      const fuera = new Set([...conContenido(f, [id]), ...ids])
      const nuevo = contenedorEn(f, c.x + c.ancho / 2, c.y + c.alto / 2, fuera, this.pagina)
      if (nuevo) c.dentro = nuevo
      else delete c.dentro
      const padre = f.controles.findIndex((o) => o.id === nuevo?.id)
      if (padre > f.controles.indexOf(c)) this.#llevar(f, c, padre)
    }
  }
  /** Pone un control, con su contenido, justo detrás de una posición de la lista. */
  #llevar(f: Formulario, c: Control, tras: number) {
    const ancla = f.controles[tras]
    const ids = conContenido(f, [c.id])
    const grupo = f.controles.filter((o) => ids.has(o.id))
    f.controles = f.controles.filter((o) => !ids.has(o.id))
    f.controles.splice(f.controles.indexOf(ancla) + 1, 0, ...grupo)
  }

  eliminarElegidos() {
    if (this.informe) return this.#quitarElementos()
    const f = this.formulario
    if (!f || !this.seleccion.length) return
    const ids = conContenido(f, this.seleccion)
    this.cambiar(() => {
      f.controles = f.controles.filter((c) => !ids.has(c.id))
      if (f.menu && ids.has(f.menu)) delete f.menu
      for (const c of f.controles) if (c.menu && ids.has(c.menu)) delete c.menu
    })
    this.seleccion = []
  }

  get hayCopiados() {
    return this.informe ? this.#copiadosInforme.length > 0 : this.#copiados.length > 0
  }
  copiar() {
    if (this.informe) return this.#copiarElementos()
    const f = this.formulario
    if (!f || !this.seleccion.length) return
    const ids = conContenido(f, this.seleccion)
    this.#copiados = $state.snapshot(f.controles.filter((c) => ids.has(c.id))) as Control[]
  }

  pegar() {
    if (this.informe) return this.#pegarElementos()
    const f = this.formulario
    if (!f || !this.#copiados.length) return
    this.cambiar(() => {
      const nuevos = this.#insertar(f, this.#copiados, 16, 16)
      this.#copiados = nuevos.map((c) => structuredClone($state.snapshot(c)) as Control)
    })
  }
  /** Añade copias con identificadores y nombres propios, y las deja elegidas. */
  #insertar(f: Formulario, originales: Control[], dx: number, dy: number): Control[] {
      const nuevos: Control[] = []
      const id = new Map(originales.map((o) => [o.id, nuevoId()]))
      const nombres: [string, string][] = []
      for (const o of originales) {
        if (['menu', 'barra_herramientas', 'barra_estado'].includes(o.tipo) && f.controles.some((c) => c.tipo === o.tipo)) continue
        const bandeja = CATALOGO[o.tipo].bandeja
        const c: Control = { ...structuredClone(o), id: id.get(o.id)!, nombre: nombreLibre(f, o.nombre), x: o.x + (bandeja ? 0 : dx), y: o.y + (bandeja ? 0 : dy) }
        if (c.nombre !== o.nombre) nombres.push([o.nombre, c.nombre])
        const padre = o.dentro && (id.get(o.dentro.id) ?? f.controles.find((k) => k.id === o.dentro!.id)?.id)
        if (padre) c.dentro = { ...o.dentro!, id: padre }
        else delete c.dentro
        // El menú contextual y las acciones siguen a la copia o al original, si está en este formulario.
        if (c.menu && !f.controles.some((k) => k.id === c.menu)) delete c.menu
        for (const l of listasDeControl(c)) cambiarControles(l.acciones, (a) => id.get(a) ?? a)
        f.controles.push(c)
        nuevos.push(c)
      }
      // Las copias se citan entre ellas, no a los originales.
      const solo = { ...f, controles: nuevos, alAbrirse: undefined, antesGuardar: undefined, alGuardar: undefined, alCerrarse: undefined, alError: undefined }
      for (const [antes, ahora] of nombres) renombrarEnTextos(solo, antes, ahora)
      this.seleccion = nuevos.filter((c) => !nuevos.some((o) => o.id === c.dentro?.id)).map((c) => c.id)
      return nuevos
  }

  /** Orden de dibujo, que también es el de tabulación. */
  apilar(donde: 'frente' | 'fondo') {
    if (this.informe) return this.#apilarElementos(donde)
    const f = this.formulario
    if (!f || !this.elegidos.length) return
    this.cambiar(() => {
      for (const c of donde === 'frente' ? this.elegidos : [...this.elegidos].reverse()) {
        const ids = conContenido(f, [c.id])
        const grupo = f.controles.filter((o) => ids.has(o.id))
        const resto = f.controles.filter((o) => !ids.has(o.id))
        // Nunca detrás de su propio contenedor.
        const i = donde === 'frente' ? resto.length : resto.findIndex((o) => o.id === c.dentro?.id) + 1
        resto.splice(i, 0, ...grupo)
        f.controles = resto
      }
    })
  }

  alinear(como: Alinear) {
    if (this.informe) return this.#alinearElementos(como)
    const f = this.formulario!
    const l = this.elegidos.filter((c) => !CATALOGO[c.tipo].bandeja)
    const [b, ...otros] = l
    if (!otros.length) return
    this.cambiar(() => {
      if (como === 'repartir_h' || como === 'repartir_v') {
        const [k, m] = como === 'repartir_h' ? (['x', 'ancho'] as const) : (['y', 'alto'] as const)
        const o = [...l].sort((p, q) => p[k] - q[k])
        const hueco = (o.at(-1)![k] - o[0][k] - o.slice(0, -1).reduce((s, c) => s + c[m], 0)) / (o.length - 1)
        let n = o[0][k] + o[0][m] + hueco
        for (const c of o.slice(1, -1)) {
          encajar(f, c, { [k]: Math.round(n) })
          n += c[m] + hueco
        }
        return
      }
      for (const c of otros)
        encajar(f, c, {
          izquierda: { x: b.x }, derecha: { x: b.x + b.ancho - c.ancho }, centro_h: { x: Math.round(b.x + (b.ancho - c.ancho) / 2) },
          arriba: { y: b.y }, abajo: { y: b.y + b.alto - c.alto }, centro_v: { y: Math.round(b.y + (b.alto - c.alto) / 2) },
          ancho: { ancho: b.ancho }, alto: { alto: b.alto },
        }[como])
    })
  }
}

/** Al llegar aquí se deja de contar. */
export const MAXIMO_CONTADO = 100_000

export type Alinear = 'izquierda' | 'derecha' | 'arriba' | 'abajo' | 'centro_h' | 'centro_v' | 'ancho' | 'alto' | 'repartir_h' | 'repartir_v'

/** Aparta la contraseña de lo que se guarda en el proyecto. */
function separar(c: Conexion): { limpia: Conexion; contrasena: string } {
  if (c.motor === 'sqlite') return { limpia: { motor: 'sqlite', archivo: c.archivo }, contrasena: '' }
  const { contrasena = '', ...limpia } = c
  return { limpia, contrasena }
}

export const ide = new Estado()

heredados.nombres = (f) => (ide.proyecto ? antepasados(ide.proyecto, f).flatMap((o) => o.controles.map((c) => c.nombre)) : [])
