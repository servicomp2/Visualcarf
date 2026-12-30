import { invoke } from '@tauri-apps/api/core'
import { datos, mensajeError } from '../nucleo/api'
import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
import { agregarCampo, agregarCampos, generarPantallas, nombreFormulario, revisar, tablasUsadas } from '../nucleo/generador'
import { ajustar } from '../nucleo/geometria'
import {
  aArchivo, crearControl, crearFormulario, nombreLibre, nuevoId,
  type Conexion, type Control, type Formulario, type Proyecto, type Tabla, type TipoControl,
} from '../nucleo/modelo'
import { aplicarAlProyecto, columnaDe, comprobar, tablaDe, type Operacion } from './plan'

/** Lo que se arrastra desde la caja de controles o desde las tablas. */
export type Arrastre =
  | { que: 'control'; tipo: TipoControl }
  | { que: 'tabla'; tabla: string }
  | { que: 'campo'; tabla: string; campo: string }

export type Vista = { que: 'formulario'; id: string } | { que: 'tabla'; nombre: string } | { que: 'tabla_nueva' } | null

class Estado {
  proyecto = $state<Proyecto | null>(null)
  ruta = $state('')
  tablas = $state.raw<Tabla[]>([])
  conectado = $state(false)
  vista = $state<Vista>(null)
  seleccion = $state<string[]>([])
  arrastre = $state<{ dato: Arrastre; x: number; y: number } | null>(null)
  /** Cambia cuando se modifican datos, para refrescar las vistas previas. */
  refresco = $state(0)
  #atras = $state.raw<string[]>([])
  #adelante = $state.raw<string[]>([])
  #guardado = $state('')
  #grupo = ''
  #hora = 0
  #copiados: Control[] = []

  formulario = $derived.by<Formulario | null>(() => {
    const v = this.vista
    return v?.que === 'formulario' ? (this.proyecto?.formularios.find((f) => f.id === v.id) ?? null) : null
  })
  elegidos = $derived(this.formulario?.controles.filter((c) => this.seleccion.includes(c.id)) ?? [])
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

  #volver(de: string[]): string[] {
    this.proyecto = JSON.parse(de[de.length - 1])
    this.#grupo = ''
    this.seleccion = []
    if (this.vista?.que === 'formulario' && !this.formulario) this.vista = null
    return de.slice(0, -1)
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
    await this.#cargar(p, ruta)
    await this.conectar(contrasena)
  }

  async abrir(ruta: string) {
    await this.#cargar(await invoke<Proyecto>('proyecto_abrir', { ruta }), ruta)
    // PostgreSQL necesita la contraseña, que no se guarda en el proyecto.
    if (this.proyecto?.conexion?.motor === 'sqlite') await this.conectar()
  }

  async #cargar(p: Proyecto, ruta: string) {
    await invoke('desconectar')
    this.proyecto = p
    this.ruta = ruta
    this.#guardado = JSON.stringify(p)
    this.#atras = []
    this.#adelante = []
    this.tablas = []
    this.conectado = false
    this.seleccion = []
    this.vista = p.formularios[0] ? { que: 'formulario', id: p.formularios[0].id } : null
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
  }

  /** Prueba la conexión nueva antes de aceptarla. */
  async cambiarConexion(conexion: Conexion) {
    const { limpia } = separar(conexion)
    await invoke('conectar', { ruta: this.ruta, conexion })
    if (JSON.stringify(limpia) !== JSON.stringify(this.proyecto!.conexion)) this.cambiar(() => (this.proyecto!.conexion = limpia))
    this.conectado = true
    await this.leerTablas()
  }

  async leerTablas() {
    this.tablas = await datos.esquema()
    this.refresco++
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
    const fallos = revisar(this.proyecto, this.tablas)
    if (fallos.length) {
      await avisar('Revisa esto antes de continuar', fallos.slice(0, 8).map((f) => `• ${f}`).join('\n') + (fallos.length > 8 ? `\ny ${fallos.length - 8} más.` : ''))
      return false
    }
    return this.guardar()
  }

  async ejecutar() {
    if (!(await this.preparar())) return
    try {
      await invoke('ejecutar', { ruta: this.ruta, proyecto: $state.snapshot(this.proyecto) })
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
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
      if (this.vista?.que === 'formulario' && this.vista.id === f.id) this.mostrar(null)
    })
  }

  generar(t: Tabla) {
    const p = this.proyecto!
    this.cambiar(() => {
      const nuevos = generarPantallas(p, t, this.tablas)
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
    const antes = new Set(p.formularios.map((f) => f.id))
    this.cambiar(() => {
      for (const o of plan) aplicarAlProyecto(p, this.tablas, o)
    })
    const nuevo = p.formularios.findLast((f) => !antes.has(f.id) && f.enMenu)
    if (nuevo) this.mostrar({ que: 'formulario', id: nuevo.id })
  }

  mostrar(v: Vista) {
    this.vista = v
    this.seleccion = []
  }

  // ---- Controles ----

  soltar(d: Arrastre, x: number, y: number) {
    const f = this.formulario
    if (!f) return
    const px = Math.max(0, ajustar(x))
    const py = Math.max(0, ajustar(y))
    if (d.que === 'control') {
      this.cambiar(() => {
        const c = crearControl(f, d.tipo, px, py)
        // Los paneles van detrás para no tapar a los demás controles.
        if (d.tipo === 'panel') f.controles.unshift(c)
        else f.controles.push(c)
        this.seleccion = [c.id]
      })
      return
    }
    const t = this.tablas.find((t) => t.nombre === d.tabla)
    if (!t) return
    if (f.tabla && f.tabla !== t.nombre) {
      notar(`Este formulario ya trabaja con «${f.tabla}». Para mostrar «${t.nombre}», usa una Tabla de datos.`, 'error')
      return
    }
    this.cambiar(() => {
      f.tabla = t.nombre
      if (d.que === 'campo') {
        const c = t.columnas.find((c) => c.nombre === d.campo)
        if (c) this.seleccion = agregarCampo(f, c, this.tablas, px, py).map((c) => c.id)
      } else {
        const { nuevos, fin } = agregarCampos(f, t, this.tablas, px, py)
        f.alto = Math.max(f.alto, fin + 24)
        f.ancho = Math.max(f.ancho, ...nuevos.map((c) => c.x + c.ancho + 24))
        this.seleccion = nuevos.map((c) => c.id)
      }
    })
  }

  eliminarElegidos() {
    const f = this.formulario
    if (!f || !this.seleccion.length) return
    this.cambiar(() => (f.controles = f.controles.filter((c) => !this.seleccion.includes(c.id))))
    this.seleccion = []
  }

  copiar() {
    if (this.elegidos.length) this.#copiados = $state.snapshot(this.elegidos) as Control[]
  }

  pegar() {
    const f = this.formulario
    if (!f || !this.#copiados.length) return
    this.cambiar(() => {
      const nuevos: Control[] = []
      for (const o of this.#copiados) {
        const c = { ...structuredClone(o), id: nuevoId(), nombre: nombreLibre(f, o.nombre), x: o.x + 16, y: o.y + 16 }
        f.controles.push(c)
        nuevos.push(c)
      }
      this.#copiados = nuevos.map((c) => structuredClone($state.snapshot(c)) as Control)
      this.seleccion = nuevos.map((c) => c.id)
    })
  }

  /** Orden de tabulación, que también decide qué control queda encima. */
  reordenar(id: string, paso: number) {
    const lista = this.formulario?.controles
    const i = lista?.findIndex((c) => c.id === id) ?? -1
    if (!lista || i < 0 || i + paso < 0 || i + paso >= lista.length) return
    this.cambiar(() => {
      const [c] = lista.splice(i, 1)
      lista.splice(i + paso, 0, c)
    })
  }

  alinear(como: 'izquierda' | 'arriba' | 'ancho' | 'alto') {
    const [base, ...otros] = this.elegidos
    if (!otros.length) return
    this.cambiar(() => {
      for (const c of otros) {
        if (como === 'izquierda') c.x = base.x
        else if (como === 'arriba') c.y = base.y
        else c[como] = base[como]
      }
    })
  }
}

/** Aparta la contraseña de lo que se guarda en el proyecto. */
function separar(c: Conexion): { limpia: Conexion; contrasena: string } {
  if (c.motor === 'sqlite') return { limpia: { motor: 'sqlite', archivo: c.archivo }, contrasena: '' }
  const { contrasena = '', ...limpia } = c
  return { limpia, contrasena }
}

export const ide = new Estado()
