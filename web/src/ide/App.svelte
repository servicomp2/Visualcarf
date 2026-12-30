<script lang="ts">
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { mensajeError } from '../nucleo/api'
  import { notar, preguntar } from '../nucleo/avisos.svelte'
  import Avisos from '../nucleo/Avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { CATALOGO, type Conexion, type TipoControl } from '../nucleo/modelo'
  import AcercaDe from './AcercaDe.svelte'
  import Actualizacion from './Actualizacion.svelte'
  import { actualizar } from './actualizar.svelte'
  import Asistente from './Asistente.svelte'
  import CamposConexion from './CamposConexion.svelte'
  import EditorTabla from './EditorTabla.svelte'
  import { ide, type Arrastre } from './estado.svelte'
  import Generar from './Generar.svelte'
  import Inicio from './Inicio.svelte'
  import Lienzo from './Lienzo.svelte'
  import Propiedades from './Propiedades.svelte'

  let lienzo = $state<Lienzo>()
  let dialogo = $state<'generar' | 'conexion' | 'aplicacion' | null>(null)
  let conexion = $state<Conexion>({ motor: 'sqlite', archivo: 'datos.db' })
  let errorConexion = $state('')
  let conectando = $state(false)
  let ocupado = $state(false)
  let asistente = $state(false)
  let acerca = $state(false)

  const p = $derived(ide.proyecto)
  const vista = $derived(ide.vista)
  const tabla = $derived(vista?.que === 'tabla' ? (ide.tablas.find((t) => t.nombre === vista.nombre) ?? null) : null)
  const ventana = getCurrentWindow()
  actualizar.iniciar()

  $effect(() => {
    ventana.setTitle(p ? `${ide.sucio ? '• ' : ''}${p.nombre} - VisualCarf` : 'VisualCarf').catch(() => {})
  })
  ventana.onCloseRequested(async (e) => {
    e.preventDefault()
    if (!ide.sucio || (await preguntar('Hay cambios sin guardar', 'Si sales ahora, se perderán.', 'Salir sin guardar', true))) await ventana.destroy()
  })

  // PostgreSQL pide la contraseña al abrir el proyecto.
  let atendido = ''
  $effect(() => {
    if (p?.conexion?.motor === 'postgres' && !ide.conectado && atendido !== ide.ruta) {
      atendido = ide.ruta
      abrirConexion()
    }
    if (!p) atendido = ''
  })

  function abrirConexion() {
    const c = $state.snapshot(p!.conexion) as Conexion | null
    conexion = c ? (c.motor === 'postgres' ? { ...c, contrasena: '' } : c) : { motor: 'sqlite', archivo: 'datos.db' }
    errorConexion = ''
    dialogo = 'conexion'
  }

  async function conectar(e: SubmitEvent) {
    e.preventDefault()
    conectando = true
    errorConexion = ''
    try {
      await ide.cambiarConexion($state.snapshot(conexion) as Conexion)
      dialogo = null
      notar('Conectado')
    } catch (e) {
      errorConexion = mensajeError(e)
    } finally {
      conectando = false
    }
  }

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
  const ejecutar = () => unaVez(() => ide.ejecutar())
  const generar = () => unaVez(async () => {
    if (await ide.preparar()) dialogo = 'generar'
  })

  function arrastrar(e: PointerEvent, dato: Arrastre) {
    if (e.button !== 0 || !ide.formulario) return
    const { clientX, clientY } = e
    const mover = (e: PointerEvent) => {
      if (ide.arrastre || Math.hypot(e.clientX - clientX, e.clientY - clientY) > 4) ide.arrastre = { dato, x: e.clientX, y: e.clientY }
    }
    const fin = (e: PointerEvent) => {
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', fin)
      removeEventListener('pointercancel', fin)
      if (ide.arrastre && e.type === 'pointerup') lienzo?.soltarEn(e.clientX, e.clientY)
      ide.arrastre = null
    }
    addEventListener('pointermove', mover)
    addEventListener('pointerup', fin)
    addEventListener('pointercancel', fin)
  }

  /** Doble clic o Intro: lo coloca debajo de lo que ya hay. */
  function colocar(dato: Arrastre) {
    const f = ide.formulario
    if (!f) return
    const y = Math.max(0, ...f.controles.map((c) => c.y + c.alto))
    ide.soltar(dato, 24, y + 24 > f.alto - 32 ? 24 : y + 24)
  }
  const teclaColocar = (e: KeyboardEvent, d: Arrastre) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      colocar(d)
    }
  }
  const rotulo = (d: Arrastre) => (d.que === 'control' ? CATALOGO[d.tipo].nombre : d.que === 'tabla' ? d.tabla : d.campo)

  function tecla(e: KeyboardEvent) {
    if (!p || dialogo || acerca) return
    if (e.key === 'F5') {
      e.preventDefault()
      return void ejecutar()
    }
    if (!e.ctrlKey && !e.metaKey) return
    const k = e.key.toLowerCase()
    if (k === 's') {
      e.preventDefault()
      return void guardar()
    }
    // En un campo de texto, copiar, pegar y deshacer son los del propio campo.
    if ((e.target as HTMLElement).matches('input:not([type=checkbox], [type=radio]), textarea')) return
    const hacer: Record<string, () => void> = {
      z: () => (e.shiftKey ? ide.rehacer() : ide.deshacer()),
      y: () => ide.rehacer(),
      c: () => ide.copiar(),
      x: () => (ide.copiar(), ide.eliminarElegidos()),
      v: () => ide.pegar(),
      d: () => (ide.copiar(), ide.pegar()),
      a: () => (ide.seleccion = ide.formulario?.controles.map((c) => c.id) ?? []),
    }
    if (!hacer[k]) return
    e.preventDefault()
    hacer[k]()
  }
</script>

<svelte:window onkeydown={tecla} />

{#if !p}
  <Inicio alAcercaDe={() => (acerca = true)} />
{:else}
  <div class={['ide', { arrastrando: ide.arrastre, 'con-asistente': asistente }]}>
    <header>
      <button class="btn" onclick={() => ide.cerrar()}>Inicio</button>
      <button class="nombre" onclick={() => (dialogo = 'aplicacion')} title="Nombre, versión y aspecto de la aplicación">{p.nombre}{ide.sucio ? ' •' : ''}</button>
      <button class="btn" onclick={guardar} disabled={!ide.sucio}>Guardar</button>
      <button class="btn" onclick={() => ide.deshacer()} disabled={!ide.puedeDeshacer}>Deshacer</button>
      <button class="btn" onclick={() => ide.rehacer()} disabled={!ide.puedeRehacer}>Rehacer</button>
      <span class="hueco"></span>
      <button class="btn conexion" onclick={abrirConexion}>
        <i class={{ activa: ide.conectado }}></i>{p.conexion?.motor === 'postgres' ? 'PostgreSQL' : 'SQLite'}{ide.conectado ? '' : ': sin conexión'}
      </button>
      <button class="btn" aria-pressed={asistente} onclick={() => (asistente = !asistente)}>Asistente</button>
      <button class="btn" onclick={generar} disabled={ocupado}>Generar aplicación</button>
      <button class="btn principal" onclick={ejecutar} disabled={ocupado} title="F5">Ejecutar</button>
    </header>

    <aside class="izquierda">
      <section>
        <h2>Controles</h2>
        <div class="controles">
          {#each Object.entries(CATALOGO) as [tipo, ficha] (tipo)}
            {const d = $derived({ que: 'control', tipo: tipo as TipoControl } as const)}
            <button disabled={!ide.formulario} data-control={tipo} onpointerdown={(e) => arrastrar(e, d)} ondblclick={() => colocar(d)} onkeydown={(e) => teclaColocar(e, d)}>{ficha.nombre}</button>
          {/each}
        </div>
      </section>
      <section>
        <h2>Tablas <button class="mas" onclick={() => ide.mostrar({ que: 'tabla_nueva' })} disabled={!ide.conectado}>Nueva</button></h2>
        {#each ide.tablas as t (t.nombre)}
          {const d = $derived({ que: 'tabla', tabla: t.nombre } as const)}
          <details>
            <summary>
              <button class="item" aria-current={vista?.que === 'tabla' && vista.nombre === t.nombre} data-tabla={t.nombre}
                onpointerdown={(e) => arrastrar(e, d)} onclick={() => ide.mostrar({ que: 'tabla', nombre: t.nombre })}>{t.nombre}</button>
            </summary>
            {#each t.columnas as c (c.nombre)}
              {const dc = $derived({ que: 'campo', tabla: t.nombre, campo: c.nombre } as const)}
              <button class="item campo-tabla" disabled={!ide.formulario} onpointerdown={(e) => arrastrar(e, dc)} ondblclick={() => colocar(dc)} onkeydown={(e) => teclaColocar(e, dc)}>{c.nombre}</button>
            {/each}
          </details>
        {:else}
          <p>{ide.conectado ? 'Crea la primera tabla para guardar datos.' : 'Conecta la base de datos para ver sus tablas.'}</p>
        {/each}
      </section>
      <section><button class="mas" onclick={() => (acerca = true)}>Acerca de VisualCarf</button></section>
    </aside>

    <main>
      {#if ide.formulario}
        {#key ide.formulario.id}<Lienzo bind:this={lienzo} />{/key}
      {:else if vista?.que === 'tabla_nueva'}
        <EditorTabla tabla={null} />
      {:else if tabla}
        {#key tabla.nombre}<EditorTabla {tabla} />{/key}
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

    <aside class="derecha">
      <section class="formularios">
        <h2>Formularios <button class="mas" onclick={() => ide.nuevoFormulario()}>Nuevo</button></h2>
        {#each p.formularios as f (f.id)}
          <div class="linea">
            <button class="item" aria-current={ide.formulario?.id === f.id} onclick={() => ide.mostrar({ que: 'formulario', id: f.id })}>{f.nombre}</button>
            <button class="cerrar" aria-label="Eliminar {f.nombre}" onclick={() => ide.eliminarFormulario(f)}>×</button>
          </div>
        {:else}
          <p>Todavía no hay formularios.</p>
        {/each}
      </section>
      {#if ide.formulario}<section class="props"><Propiedades /></section>{/if}
    </aside>
    {#if asistente}{#key ide.ruta}<Asistente alCerrar={() => (asistente = false)} />{/key}{/if}
  </div>
  {#if ide.arrastre}<div class="fantasma" style="left:{ide.arrastre.x + 12}px;top:{ide.arrastre.y + 12}px">{rotulo(ide.arrastre.dato)}</div>{/if}

  {#if dialogo === 'generar'}
    <Generar alCerrar={() => (dialogo = null)} />
  {:else if dialogo === 'conexion'}
    <Dialogo titulo="Conexión" ancho="480px" alCerrar={() => (dialogo = null)}>
      <form onsubmit={conectar}>
        <CamposConexion bind:conexion />
        {#if errorConexion}<p class="error" role="alert">{errorConexion}</p>{/if}
        <button class="btn principal" disabled={conectando}>{conectando ? 'Conectando…' : 'Conectar'}</button>
      </form>
    </Dialogo>
  {:else if dialogo === 'aplicacion'}
    <Dialogo titulo="Aplicación" ancho="400px" alCerrar={() => (dialogo = null)}>
      <form onsubmit={(e) => (e.preventDefault(), (dialogo = null))}>
        <label>Nombre<input class="campo" value={p.nombre} maxlength="60" onchange={(e) => {
          const n = e.currentTarget.value.trim()
          if (n) ide.cambiar(() => (p.nombre = n))
          e.currentTarget.value = p.nombre
        }} /></label>
        <label>Versión<input class="campo" value={p.version} onchange={(e) => ide.cambiar(() => (p.version = e.currentTarget.value.trim() || '1.0.0'))} /></label>
        <label>Aspecto
          <select class="campo" value={p.tema.modo} onchange={(e) => ide.cambiar(() => (p.tema.modo = e.currentTarget.value as 'claro'))}>
            <option value="claro">Claro</option><option value="oscuro">Oscuro</option><option value="sistema">Como el sistema</option>
          </select>
        </label>
        <label>Color principal<input type="color" value={p.tema.acento} onchange={(e) => ide.cambiar(() => (p.tema.acento = e.currentTarget.value))} /></label>
        <button class="btn principal">Listo</button>
      </form>
    </Dialogo>
  {/if}
{/if}
{#if acerca}<AcercaDe alCerrar={() => (acerca = false)} />{/if}
<Actualizacion />
<Avisos />

<style>
  .ide { display: grid; height: 100%; grid-template: auto minmax(0, 1fr) / 208px minmax(0, 1fr) 272px; }
  .ide.con-asistente { grid-template-columns: 208px minmax(0, 1fr) 272px 340px; }
  .btn[aria-pressed='true'] { background: var(--resalte); border-color: var(--acento); color: var(--acento); }
  .ide.arrastrando { cursor: grabbing; user-select: none; -webkit-user-select: none; }
  header { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; padding: 8px 12px; background: var(--superficie); border-bottom: 1px solid var(--linea); }
  .nombre { padding: 4px 12px; border: 0; border-radius: var(--radio); background: none; font-size: 15px; font-weight: 700; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nombre:hover { background: var(--resalte); }
  .hueco { flex: 1; }
  .conexion i { width: 8px; height: 8px; border-radius: 50%; background: var(--error); }
  .conexion i.activa { background: var(--exito); }
  aside { min-height: 0; overflow: auto; background: var(--superficie); }
  .izquierda { border-right: 1px solid var(--linea); }
  .derecha { display: flex; flex-direction: column; overflow: hidden; border-left: 1px solid var(--linea); }
  .formularios { flex: none; max-height: 36%; overflow: auto; border-bottom: 1px solid var(--linea); }
  .props { flex: 1; min-height: 0; overflow: auto; }
  aside h2 { display: flex; align-items: center; justify-content: space-between; min-height: 28px; padding: 0 4px 0 8px; font-size: 13px; }
  aside section:not(.props) { padding: 10px 6px; }
  .izquierda section + section { border-top: 1px solid var(--linea); }
  aside p { padding: 4px 8px; color: var(--tenue); font-size: 13px; }
  .mas { padding: 3px 8px; border: 0; border-radius: var(--radio); background: none; color: var(--acento); font-size: 13px; font-weight: 500; cursor: pointer; }
  .mas:hover:not(:disabled) { background: var(--resalte); }
  .mas:disabled { opacity: 0.5; }
  .controles button, .item { width: 100%; padding: 5px 8px; border: 0; border-radius: var(--radio); background: none; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .controles button:not(:disabled) { cursor: grab; }
  .controles button:hover:not(:disabled), .item:hover:not(:disabled) { background: var(--fondo); }
  .controles button:disabled { opacity: 0.5; }
  .item { cursor: pointer; }
  .item[aria-current='true'] { background: var(--resalte); color: var(--acento); font-weight: 500; }
  summary { display: flex; align-items: center; list-style: none; cursor: pointer; }
  summary::before { content: '▸'; flex: none; width: 16px; color: var(--tenue); text-align: center; }
  details[open] summary::before { content: '▾'; }
  .campo-tabla { padding-left: 24px; color: var(--tenue); cursor: grab; }
  .linea { display: flex; }
  .linea .item { flex: 1; min-width: 0; }
  main { min-width: 0; min-height: 0; background: color-mix(in srgb, var(--fondo) 88%, var(--borde)); }
  main > :global(.editor) { background: var(--fondo); }
  .nada { height: 100%; display: grid; place-content: center; gap: 16px; text-align: center; }
  .nada div { display: flex; justify-content: center; gap: 8px; }
  .fantasma { position: fixed; z-index: 80; padding: 5px 10px; border-radius: var(--radio); background: var(--acento); color: var(--sobre-acento); font-weight: 500; pointer-events: none; }
  form { display: grid; gap: 16px; padding: 20px; }
  form > label { display: grid; gap: 4px; font-weight: 500; }
  form > label .campo { font-weight: 400; }
  input[type='color'] { width: 64px; height: 32px; padding: 2px; border: 1px solid var(--borde); border-radius: var(--radio); background: none; }
</style>
