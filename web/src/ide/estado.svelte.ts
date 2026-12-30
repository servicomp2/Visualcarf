import { invoke } from '@tauri-apps/api/core'
import { cambiarControles, listasDeControl } from '../nucleo/acciones'
import { datos, mensajeError } from '../nucleo/api'
import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
import { agregarCampo, agregarCampos, generarPantallas, nombreFormulario, revisar, tablasUsadas } from '../nucleo/generador'
import { ajustar, contenedorEn, encajar } from '../nucleo/geometria'
import {
  aArchivo, CATALOGO, colocar, conContenido, crearControl, crearFormulario, nombreLibre, nuevoId, PIEZAS,
  type Conexion, type Control, type Formulario, type Proyecto, type Tabla,
} from '../nucleo/modelo'
import { paso } from './preferencias.svelte'
import { aplicarAlProyecto, columnaDe, comprobar, tablaDe, type Operacion } from './plan'

/** Lo que se arrastra desde la caja de controles o desde las tablas. */
export type Arrastre =
  | { que: 'control'; pieza: string }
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
  /** Pestañas de documentos abiertos. */
  abiertas = $state<NonNullable<Vista>[]>([])
  /** Pestaña que se está diseñando en cada control de pestañas. */
  paginas = $state<Record<string, number>>({})
  pestanaPropiedades = $state<'propiedades' | 'eventos'>('propiedades')
  /** Menú abierto en su editor. */
  editandoMenu = $state<string | null>(null)
  probando = $state(false)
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

  #volver(de: string[]): string[] {
    this.proyecto = JSON.parse(de[de.length - 1])
    this.#grupo = ''
    this.seleccion = []
    this.#limpiarPestanas()
    return de.slice(0, -1)
  }
  /** Quita las pestañas de lo que ya no existe. */
  #limpiarPestanas() {
    const existe = (v: NonNullable<Vista>) =>
      v.que === 'formulario' ? this.proyecto?.formularios.some((f) => f.id === v.id) : v.que === 'tabla' ? !this.conectado || this.tablas.some((t) => t.nombre === v.nombre) : true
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
      this.probando = true
      const mirar = async () => {
        this.probando = await invoke<boolean>('prueba_activa').catch(() => false)
        if (this.probando) setTimeout(mirar, 1000)
      }
      setTimeout(mirar, 1000)
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
  }

  async detener() {
    await invoke('prueba_detener')
    this.probando = false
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
    this.cambiar(() => p.formularios.push(copia))
    this.mostrar({ que: 'formulario', id: copia.id })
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
    if (v) {
      const ya = this.abiertas.find((o) => JSON.stringify(o) === JSON.stringify(v))
      // La tabla recién creada ocupa la pestaña en la que se creó.
      const nueva = this.abiertas.findIndex((o) => o.que === 'tabla_nueva')
      if (!ya && v.que === 'tabla' && this.vista?.que === 'tabla_nueva' && nueva >= 0) this.abiertas[nueva] = v
      else if (!ya) this.abiertas.push(v)
    }
    this.vista = v
    this.seleccion = []
  }

  cerrarPestana(v: NonNullable<Vista>) {
    const i = this.abiertas.findIndex((o) => JSON.stringify(o) === JSON.stringify(v))
    const activa = JSON.stringify(this.vista) === JSON.stringify(v)
    this.abiertas.splice(i, 1)
    if (activa) this.mostrar(this.abiertas[Math.min(i, this.abiertas.length - 1)] ?? null)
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
    return this.#copiados.length > 0
  }
  copiar() {
    const f = this.formulario
    if (!f || !this.seleccion.length) return
    const ids = conContenido(f, this.seleccion)
    this.#copiados = $state.snapshot(f.controles.filter((c) => ids.has(c.id))) as Control[]
  }

  pegar() {
    const f = this.formulario
    if (!f || !this.#copiados.length) return
    this.cambiar(() => {
      const nuevos: Control[] = []
      const id = new Map(this.#copiados.map((o) => [o.id, nuevoId()]))
      for (const o of this.#copiados) {
        if (['menu', 'barra_herramientas', 'barra_estado'].includes(o.tipo) && f.controles.some((c) => c.tipo === o.tipo)) continue
        const bandeja = CATALOGO[o.tipo].bandeja
        const c: Control = { ...structuredClone(o), id: id.get(o.id)!, nombre: nombreLibre(f, o.nombre), x: o.x + (bandeja ? 0 : 16), y: o.y + (bandeja ? 0 : 16) }
        const padre = o.dentro && (id.get(o.dentro.id) ?? f.controles.find((k) => k.id === o.dentro!.id)?.id)
        if (padre) c.dentro = { ...o.dentro!, id: padre }
        else delete c.dentro
        // El menú contextual y las acciones siguen a la copia o al original, si está en este formulario.
        if (c.menu && !f.controles.some((k) => k.id === c.menu)) delete c.menu
        for (const l of listasDeControl(c)) cambiarControles(l.acciones, (a) => id.get(a) ?? a)
        f.controles.push(c)
        nuevos.push(c)
      }
      this.#copiados = nuevos.map((c) => structuredClone($state.snapshot(c)) as Control)
      this.seleccion = nuevos.filter((c) => !nuevos.some((o) => o.id === c.dentro?.id)).map((c) => c.id)
    })
  }

  /** Orden de dibujo, que también es el de tabulación. */
  apilar(donde: 'frente' | 'fondo') {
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

export type Alinear = 'izquierda' | 'derecha' | 'arriba' | 'abajo' | 'centro_h' | 'centro_v' | 'ancho' | 'alto' | 'repartir_h' | 'repartir_v'

/** Aparta la contraseña de lo que se guarda en el proyecto. */
function separar(c: Conexion): { limpia: Conexion; contrasena: string } {
  if (c.motor === 'sqlite') return { limpia: { motor: 'sqlite', archivo: c.archivo }, contrasena: '' }
  const { contrasena = '', ...limpia } = c
  return { limpia, contrasena }
}

export const ide = new Estado()
