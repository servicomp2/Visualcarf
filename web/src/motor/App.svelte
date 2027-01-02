<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { emit, listen } from '@tauri-apps/api/event'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { numerar } from '../nucleo/acciones'
  import { completar } from '../nucleo/herencia'
  import { aplicarTema, claveDe, datos, Lote, mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import Avisos from '../nucleo/Avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { altoBarras, type Condiciones, type ModoInforme, MOTORES, ventanaDe, type Fila, type Formulario, type Proyecto, type Servidor, type Tabla } from '../nucleo/modelo'
  import VistaInforme from '../nucleo/VistaInforme.svelte'
  import { abrirGlobales } from '../nucleo/globales.svelte'
  import { CodigoVentana } from '../nucleo/codigo/ventana'
  import CambiarClave from './CambiarClave.svelte'
  import { crearDepurador, type Depurar } from './depurador'
  import Entrar from './Entrar.svelte'
  import FormularioVivo from './FormularioVivo.svelte'
  import Usuarios from './Usuarios.svelte'
  import { nombreRol, permisosDe, type Usuario } from './usuarios'

  interface Abierto {
    n: number
    formulario: Formulario
    registro: Fila | null
    inicio?: Record<string, string>
    cambios: boolean
    titulo: string
    vista?: FormularioVivo
  }

  let proyecto = $state.raw<Proyecto | null>(null)
  let tablas = $state.raw<Tabla[]>([])
  let fallo = $state('')
  let pedir = $state<Servidor | null>(null)
  let recordar = $state(true)
  let conectando = $state(false)
  let errorConexion = $state('')
  // Sin proxy: se compara por identidad con los formularios del menú.
  let actual = $state.raw<Formulario | null>(null)
  let cambiosActual = $state(false)
  let abiertos = $state<Abierto[]>([])
  let refresco = $state(0)
  let serie = 0
  let vistaActual = $state<FormularioVivo>()
  let sesion = $state<'ninguna' | 'primero' | 'pedir' | 'abierta'>('ninguna')
  let usuario = $state.raw<Usuario | null>(null)
  /** Quien ha entrado, con el nombre de su rol: la clave con la que se guarda no le dice nada a nadie. */
  const quien = $derived(usuario && { ...usuario, rol: nombreRol(proyecto!, usuario.rol) })
  let administrar = $state<'usuarios' | 'cambiar_clave' | null>(null)
  let depurar = $state.raw<Depurar>()
  /** El código del proyecto. Cada ventana tiene el suyo en marcha. */
  let codigo = $state.raw<CodigoVentana>()
  /** Esta ventana es la de un formulario abierto desde otro. */
  let secundaria = $state.raw<{ formulario: string; registro: Fila | null; inicio: Record<string, string> | null; informe?: undefined } | { informe: string; condiciones: Condiciones; modo: ModoInforme } | null>(null)
  /** Esta ventana es la vista previa de un informe. */
  const vista = $derived.by(() => {
    const v = secundaria
    const informe = v?.informe && proyecto?.informes?.find((i) => i.id === v.informe)
    return v?.informe && informe ? { ...v, informe } : null
  })
  const deFormulario = $derived(secundaria && !secundaria.informe ? secundaria as { formulario: string; registro: Fila | null; inicio: Record<string, string> | null } : null)
  const ventana = getCurrentWindow()

  listen<string>('datos-cambiados', (e) => {
    if (e.payload !== ventana.label) refresco++
  })
  function avisarCambio() {
    refresco++
    emit('datos-cambiados', ventana.label)
  }
  /** Con el icono junto al reloj, cerrar la ventana principal solo la esconde. */
  let seOculta = false
  async function puedeCerrar() {
    if (vistaActual && !(await vistaActual.cerrarse())) return false
    return !(cambiosActual || abiertos.some((a) => a.cambios)) || (await descartar())
  }
  ventana.onCloseRequested(async (e) => {
    // Escondida no se pierde nada: lo que se estaba escribiendo sigue ahí.
    if (seOculta && !secundaria) {
      e.preventDefault()
      return ventana.hide()
    }
    if (!(await puedeCerrar())) e.preventDefault()
  })
  listen('bandeja-salir', async () => {
    if (!secundaria && (await puedeCerrar())) ventana.destroy()
  })

  const menu = $derived(proyecto?.formularios.filter((f) => f.enMenu && permisosDe(proyecto!, usuario, f.id).includes('ver')) ?? [])
  const conNavegacion = $derived(!secundaria && menu.length > 1 && proyecto?.navegacion !== 'ninguna')

  async function iniciar() {
    try {
      const p = await invoke<Proyecto & { fallo?: string }>('app_proyecto')
      if (p.fallo) throw p.fallo
      proyecto = p
      document.title = p.nombre
      aplicarTema(document.documentElement, p.tema)
      depurar = await crearDepurador()
      if (depurar) numerar(p)
      p.formularios = p.formularios.map((f) => completar(p, f))
      seOculta = await invoke('bandeja_oculta')
      await abrirGlobales()
      if (p.programa)
        codigo = new CodigoVentana({
          proyecto: p,
          base: { datos, tablas: () => tablas, iniciar: () => Lote.iniciar(), alCambiar: avisarCambio },
          usuario: () => quien,
          abrir: async (f, registro, datos) => abrir(f.id, typeof registro === 'string' ? await buscarRegistro(f.id, registro) : registro, datos),
          informe: (informe, condiciones, modo) => invoke('ventana_informe', { informe, condiciones, modo }),
          paso: depurar?.linea,
          salir: () => invoke('app_salir'),
        })
      secundaria = await invoke('ventana_inicial')
      if (secundaria) return await entrar(!!p.conexion)
      const r = await invoke<{ estado: string; conexion?: Servidor; error?: string }>('app_iniciar')
      if (r.estado === 'pedir') {
        pedir = { ...r.conexion!, contrasena: r.conexion!.contrasena ?? '' }
        errorConexion = r.error ?? ''
      } else {
        await entrar(r.estado === 'conectado')
      }
    } catch (e) {
      fallo = mensajeError(e)
    }
  }

  /** Con usuarios, primero hay que identificarse. */
  async function entrar(conDatos: boolean) {
    if (conDatos) {
      const s = await invoke<{ estado: typeof sesion; usuario?: Usuario }>('sesion_estado')
      sesion = s.estado
      usuario = s.usuario ?? null
      if (sesion === 'primero' || sesion === 'pedir') return
      tablas = await datos.esquema()
    }
    if (secundaria?.informe) return
    const inicio = deFormulario?.formulario ?? proyecto!.inicio
    const visibles = proyecto!.formularios.filter((f) => permisosDe(proyecto!, usuario, f.id).includes('ver'))
    actual = visibles.find((f) => f.id === inicio) ?? menu[0] ?? visibles[0] ?? null
  }
  async function identificado(u: Usuario) {
    usuario = u
    await entrar(true)
    await ajustar()
  }
  listen('sesion-cerrada', () => {
    actual = null
    abiertos = []
    administrar = null
    cambiosActual = false
    usuario = null
    sesion = 'pedir'
  })
  async function alAdministrar(a: 'usuarios' | 'cambiar_clave' | 'cerrar_sesion') {
    if (!proyecto?.roles?.length) throw new Error('Esta aplicación no tiene usuarios. Se activan en su configuración.')
    if (a !== 'cerrar_sesion') return void (administrar = a)
    if ((cambiosActual || abiertos.some((o) => o.cambios)) && !(await descartar())) return
    await invoke('sesion_salir')
  }
  async function buscarRegistro(id: string, clave: string): Promise<Fila> {
    const t = tablas.find((t) => t.nombre === proyecto!.formularios.find((f) => f.id === id)?.tabla)
    if (!claveDe(t)) throw new Error('El formulario que se abre no tiene una tabla con un campo clave.')
    const fila = clave ? await datos.obtener(t!.nombre, clave) : null
    if (!fila) throw new Error('No se encontró el registro que se quiere abrir.')
    return fila
  }

  async function conectar(e: SubmitEvent) {
    e.preventDefault()
    conectando = true
    errorConexion = ''
    try {
      await invoke('app_conectar', { conexion: pedir, recordar })
      await entrar(true)
      pedir = null
      await ajustar()
    } catch (e) {
      errorConexion = mensajeError(e)
    } finally {
      conectando = false
    }
  }

  const descartar = () => preguntar('Hay cambios sin guardar', 'Si continúas, se perderán.', 'Descartar cambios', true)

  // Cada formulario conserva su medida y su tipo de ventana.
  const ajustar = async () => actual && invoke('ventana_ajustar', { formulario: actual.id })

  async function irA(f: Formulario) {
    if (f === actual || (vistaActual && !(await vistaActual.cerrarse())) || (cambiosActual && !(await descartar()))) return
    cambiosActual = false
    actual = f
    ajustar().catch((e) => notar(mensajeError(e), 'error'))
  }

  function abrir(id: string, registro: Fila | null, inicio?: Record<string, string>) {
    const formulario = proyecto!.formularios.find((f) => f.id === id)
    if (!formulario) throw new Error('Ese formulario ya no existe.')
    if (!permisosDe(proyecto!, usuario, id).includes('ver')) return notar('No tienes permiso para ver esta pantalla.', 'error')
    if (ventanaDe(formulario).apertura === 'ventana')
      invoke('ventana_abrir', { formulario: id, registro: $state.snapshot(registro), inicio: inicio ?? null }).catch((e) => notar(mensajeError(e), 'error'))
    else abiertos.push({ n: ++serie, formulario, registro, inicio, cambios: false, titulo: formulario.titulo })
  }

  const quitar = (n: number) => (abiertos = abiertos.filter((a) => a.n !== n))
  async function cerrarConCuidado(a: Abierto) {
    if (a.vista && !(await a.vista.cerrarse())) return
    if (!a.cambios || (await descartar())) quitar(a.n)
  }

  /** «Cerrar este formulario»: con navegación, el formulario principal no tiene nada que cerrar. */
  function cerrarActual() {
    if (!conNavegacion) ventana.destroy()
  }

  iniciar()
</script>

<!-- Recargar la página perdería lo escrito, y el menú del navegador no pinta nada aquí. -->
<svelte:window
  onkeydown={(e) => { if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) e.preventDefault() }}
  oncontextmenu={(e) => { if (!(e.target as Element).closest('input, textarea')) e.preventDefault() }} />

{#if fallo}
  <main class="centro"><div><h1>No se pudo iniciar la aplicación</h1><p>{fallo}</p></div></main>
{:else if pedir}
  <main class="centro">
    <form onsubmit={conectar}>
      <h1>{proyecto?.nombre}</h1>
      <p>Datos para conectar con {MOTORES[pedir.motor].nombre}.</p>
      <div class="par">
        <label>Servidor<input class="campo" bind:value={pedir.servidor} required /></label>
        <label class="puerto">Puerto<input class="campo" type="number" min="1" max="65535" bind:value={pedir.puerto} required /></label>
      </div>
      <label>Base de datos<input class="campo" bind:value={pedir.base} required /></label>
      <label>Usuario<input class="campo" bind:value={pedir.usuario} required autocomplete="off" /></label>
      <label>Contraseña<input class="campo" type="password" bind:value={pedir.contrasena} /></label>
      <label class="linea"><input type="checkbox" bind:checked={recordar} />Recordar en este equipo</label>
      {#if errorConexion}<p class="error" role="alert">{errorConexion}</p>{/if}
      <button class="btn principal" disabled={conectando}>{conectando ? 'Conectando…' : 'Conectar'}</button>
    </form>
  </main>
{:else if proyecto && (sesion === 'primero' || sesion === 'pedir')}
  <Entrar nombre={proyecto.nombre} primero={sesion === 'primero'} alEntrar={identificado} />
{:else if vista}
  <!-- Las tablas llegan después que la ventana. -->
  {#if tablas.length}<VistaInforme informe={vista.informe} {tablas} condiciones={vista.condiciones} modo={vista.modo} acento={proyecto!.tema.acento} alCerrar={() => ventana.destroy()} />{/if}
{:else if proyecto}
  <div class={['app', { 'con-menu': conNavegacion }]}>
    {#if conNavegacion}
      <nav aria-label="Menú">
        <strong>{proyecto.nombre}</strong>
        {#each menu as f (f.id)}
          <button aria-current={f === actual ? 'page' : undefined} onclick={() => irA(f)}>{f.titulo}</button>
        {/each}
      </nav>
    {/if}
    <main>
      {#if actual}
        {#key actual.id}
          <FormularioVivo formulario={actual} {tablas} {refresco} registro={deFormulario?.registro} inicio={deFormulario?.inicio ?? undefined} bind:this={vistaActual}
            procedimientos={proyecto.procedimientos} permisos={permisosDe(proyecto, usuario, actual.id)} usuario={quien} {depurar} {codigo} alTitular={(t) => ventana.setTitle(t)} {buscarRegistro} {alAdministrar} alAbrir={abrir} alCerrar={cerrarActual}
            alCambiarDatos={avisarCambio} alEditar={(c) => (cambiosActual = c)} />
        {/key}
      {/if}
    </main>
  </div>
  {#each abiertos as a (a.n)}
    <Dialogo titulo={a.titulo} ancho="{a.formulario.ancho + 2}px" alCerrar={() => cerrarConCuidado(a)}>
      <div style:height="{a.formulario.alto + altoBarras(a.formulario)}px">
        <FormularioVivo dentro formulario={a.formulario} registro={a.registro} inicio={a.inicio} bind:this={a.vista}
          procedimientos={proyecto.procedimientos} permisos={permisosDe(proyecto, usuario, a.formulario.id)} usuario={quien} {depurar} {codigo} alTitular={(t) => void (a.titulo = t)} {buscarRegistro} {alAdministrar} {tablas} {refresco} alAbrir={abrir}
          alCerrar={() => quitar(a.n)} alCambiarDatos={avisarCambio} alEditar={(c) => (a.cambios = c)} />
      </div>
    </Dialogo>
  {/each}
{/if}
{#if administrar === 'usuarios' && proyecto}<Usuarios {proyecto} yo={usuario} alCerrar={() => (administrar = null)} />
{:else if administrar === 'cambiar_clave'}<CambiarClave alCerrar={() => (administrar = null)} />{/if}
<Avisos />

<style>
  .app { display: grid; height: 100%; }
  .app.con-menu { grid-template-columns: 212px 1fr; }
  nav { display: flex; flex-direction: column; gap: 2px; padding: 20px 10px; background: var(--superficie); border-right: 1px solid var(--linea); overflow: auto; }
  nav strong { padding: 0 12px 14px; font-size: 16px; overflow-wrap: anywhere; }
  nav button { padding: 8px 12px; border: 0; border-radius: var(--radio); background: none; text-align: left; cursor: pointer; }
  nav button:hover { background: var(--fondo); }
  nav button[aria-current] { background: var(--resalte); color: var(--acento); font-weight: 500; }
  .app main { min-width: 0; min-height: 0; }
  .centro { height: 100%; display: grid; place-items: center; padding: 24px; overflow: auto; }
  .centro > * { width: min(400px, 100%); }
  .centro h1 { font-size: 22px; margin-bottom: 4px; }
  form { display: grid; gap: 14px; }
  form p { color: var(--tenue); margin-top: -10px; }
  form p.error { color: var(--error); margin: 0; }
  label { display: grid; gap: 4px; font-weight: 500; }
  label input { font-weight: 400; }
  .linea { display: flex; align-items: center; gap: 8px; font-weight: 400; }
  .par { display: flex; gap: 12px; }
  .par label:first-child { flex: 1; }
  .puerto { width: 96px; }
  @media (max-width: 720px) {
    .app.con-menu { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    nav { flex-direction: row; padding: 8px; border-right: 0; border-bottom: 1px solid var(--linea); }
    nav strong { display: none; }
    nav button { white-space: nowrap; }
  }
</style>
