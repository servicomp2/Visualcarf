<script lang="ts" module>
  import type { Operacion } from './plan'

  interface Entrada {
    rol: 'usuario' | 'asistente'
    texto: string
    plan?: Operacion[]
    estado?: 'pendiente' | 'aplicado' | 'descartado'
    /** Propuesta llegada por MCP, que espera respuesta. */
    id?: string
  }
  // Fuera del componente: la conversación sigue al cerrar y abrir el panel.
  const charla = $state<{ ruta: string; entradas: Entrada[] }>({ ruta: '', entradas: [] })
</script>

<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { onDestroy, tick } from 'svelte'
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import { ide } from './estado.svelte'
  import { contexto, describir, tocaDatos } from './plan'

  let { alCerrar }: { alCerrar: () => void } = $props()

  type Via = 'codex' | 'claude_code' | 'claude' | 'compatible'
  interface Ajustes {
    via: Via | null
    modelos: Record<string, string>
    url: string
  }
  const leer = (): Ajustes => {
    const base: Ajustes = { via: null, modelos: {}, url: 'https://api.openai.com/v1' }
    try {
      return { ...base, ...JSON.parse(localStorage.getItem('asistente') ?? '{}') }
    } catch {
      return base
    }
  }

  let ajustes = $state(leer())
  let editando = $state(ajustes.via === null)
  interface Equipo { codex: boolean; claude_code: boolean; clave_claude: boolean; clave_compatible: boolean }
  // Sin valor hasta que se comprueba, para no avisar de algo que aún no se sabe.
  let hay = $state<Equipo>()
  let clave = $state('')
  let ordenes = $state<{ claude: string; codex: string } | null>(null)
  let texto = $state('')
  let ocupado = $state(false)
  let error = $state('')
  let lista = $state<HTMLElement>()
  const ruta = ide.ruta

  if (charla.ruta !== ruta) Object.assign(charla, { ruta, entradas: [] })

  const revisarEquipo = () => invoke<Equipo>('ia_estado').then((h) => (hay = h), (e) => (error = mensajeError(e)))
  revisarEquipo()

  $effect(() => localStorage.setItem('asistente', JSON.stringify(ajustes)))
  $effect(() => {
    void charla.entradas.length
    void ocupado
    tick().then(() => lista?.scrollTo({ top: lista.scrollHeight }))
  })

  const VIAS: { via: Via; titulo: string; detalle: string }[] = [
    { via: 'codex', titulo: 'Codex, con tu suscripción', detalle: 'Usa la sesión de ChatGPT de este equipo.' },
    { via: 'claude_code', titulo: 'Claude Code, con tu suscripción', detalle: 'Escribes en Claude Code y apruebas los cambios aquí.' },
    { via: 'claude', titulo: 'API de Claude', detalle: 'Pago por uso, con tu clave.' },
    { via: 'compatible', titulo: 'Otra API', detalle: 'OpenAI, OpenRouter, Ollama y otros servicios compatibles.' },
  ]
  const nombreVia = $derived(VIAS.find((v) => v.via === ajustes.via)?.titulo ?? '')
  const tieneClave = $derived(ajustes.via === 'claude' ? hay?.clave_claude : hay?.clave_compatible)

  async function guardarClave() {
    if (!clave.trim()) return
    error = ''
    try {
      const guardada = await invoke<boolean>('ia_guardar_clave', { proveedor: ajustes.via, clave })
      clave = ''
      await revisarEquipo()
      notar(guardada ? 'Clave guardada en el almacén de contraseñas del sistema' : 'Este equipo no tiene almacén de contraseñas: la clave durará hasta cerrar VisualCarf')
    } catch (e) {
      error = mensajeError(e)
    }
  }
  async function borrarClave() {
    try {
      await invoke('ia_borrar_clave', { proveedor: ajustes.via })
      await revisarEquipo()
    } catch (e) {
      error = mensajeError(e)
    }
  }

  const actual = () => contexto(ide.proyecto!, ide.tablas, ide.formulario?.nombre ?? null)

  async function enviar(e?: SubmitEvent) {
    e?.preventDefault()
    const pedido = texto.trim()
    if (!pedido || ocupado) return
    error = ''
    texto = ''
    charla.entradas.push({ rol: 'usuario', texto: pedido })
    ocupado = true
    try {
      // La IA sabe qué pasó con sus propuestas anteriores.
      const mensajes = charla.entradas.slice(-12).map((m) => ({
        rol: m.rol,
        texto: m.texto + (m.plan?.length ? `\n[Propuesta: ${m.plan.map(describir).join('; ')}. Estado: ${m.estado}]` : ''),
      }))
      while (mensajes[0].rol !== 'usuario') mensajes.shift()
      const r = await invoke<{ respuesta: string; operaciones: Operacion[] }>('ia_pedir', {
        proveedor: ajustes.via, modelo: ajustes.modelos[ajustes.via!] ?? '', url: ajustes.url, contexto: actual(), mensajes,
      })
      recibir(r.respuesta, r.operaciones)
    } catch (e) {
      error = mensajeError(e)
      charla.entradas.pop()
      texto = pedido
    } finally {
      ocupado = false
    }
  }

  function recibir(respuesta: string, plan: Operacion[], id?: string) {
    charla.entradas.push({ rol: 'asistente', texto: respuesta, ...(plan.length && { plan, estado: 'pendiente' as const }), id })
  }

  const responder = (m: Entrada, resultado: string) =>
    m.id ? invoke('mcp_responder', { ruta, id: m.id, resultado }).catch((e) => (error = mensajeError(e))) : undefined

  async function aplicar(m: Entrada) {
    ocupado = true
    error = ''
    try {
      await ide.aplicarPlan($state.snapshot(m.plan!) as Operacion[])
      m.estado = 'aplicado'
      notar('Cambios aplicados')
      responder(m, 'La persona aceptó la propuesta y los cambios ya están aplicados.')
    } catch (e) {
      error = mensajeError(e)
      responder(m, `No se pudo aplicar: ${error}`)
    } finally {
      ocupado = false
    }
  }
  function descartar(m: Entrada) {
    m.estado = 'descartado'
    responder(m, 'La persona rechazó la propuesta. Pregúntale qué quiere cambiar.')
  }

  // Claude Code: mientras el panel está abierto se publica el proyecto y se recogen propuestas.
  $effect(() => {
    if (ajustes.via !== 'claude_code') return
    invoke<{ claude: string; codex: string }>('mcp_ordenes', { ruta }).then((o) => (ordenes = o), (e) => (error = mensajeError(e)))
    let vivo = true
    const vuelta = async () => {
      try {
        const p = await invoke<{ id: string; respuesta: string; operaciones: Operacion[] } | null>('mcp_publicar', { ruta, contexto: actual() })
        if (p && vivo) recibir(p.respuesta, p.operaciones, p.id)
      } catch (e) {
        error = mensajeError(e)
      }
      if (vivo) setTimeout(vuelta, 1500)
      else invoke('mcp_cerrar', { ruta })
    }
    vuelta()
    return () => {
      vivo = false
      invoke('mcp_cerrar', { ruta })
    }
  })
  onDestroy(() => (clave = ''))

  async function copiar(t: string) {
    try {
      await navigator.clipboard.writeText(t)
      notar('Copiado')
    } catch {
      notar('No se pudo copiar. Selecciona el texto y pulsa Ctrl+C.', 'error')
    }
  }
</script>

<section class="asistente" aria-label="Asistente">
  <header>
    <h2>Asistente</h2>
    {#if ajustes.via}<button class="via" onclick={() => (editando = !editando)} aria-expanded={editando}>{editando ? 'Listo' : nombreVia}</button>{/if}
    <button class="cerrar" onclick={alCerrar} aria-label="Cerrar asistente">×</button>
  </header>

  {#if editando}
    <div class="ajustes">
      {#each VIAS as v (v.via)}
        {const falta = $derived((v.via === 'codex' && hay?.codex === false) || (v.via === 'claude_code' && hay?.claude_code === false))}
        <label class="opcion">
          <input type="radio" name="via" value={v.via} bind:group={ajustes.via} />
          <span><b>{v.titulo}</b>{v.detalle}{#if falta}{' '}<em>No está instalado en este equipo.</em>{/if}</span>
        </label>
      {/each}
      {#if ajustes.via === 'compatible'}
        <label>Dirección<input class="campo" id="ia-url" bind:value={ajustes.url} spellcheck="false" /></label>
      {/if}
      {#if ajustes.via && ajustes.via !== 'claude_code'}
        <label>Modelo
          <input class="campo" id="ia-modelo" spellcheck="false" value={ajustes.modelos[ajustes.via] ?? ''} oninput={(e) => (ajustes.modelos[ajustes.via!] = e.currentTarget.value.trim())}
            placeholder={{ codex: 'El de tu cuenta', claude: 'claude-opus-5-6', compatible: 'Nombre del modelo' }[ajustes.via]} />
        </label>
      {/if}
      {#if ajustes.via === 'claude' || ajustes.via === 'compatible'}
        {#if tieneClave}
          <p class="clave">Clave guardada <button class="btn" onclick={borrarClave}>Borrar clave</button></p>
        {:else}
          <label>Clave de API
            <span class="fila"><input class="campo" id="ia-clave" type="password" bind:value={clave} autocomplete="off" /><button class="btn" onclick={guardarClave}>Guardar</button></span>
          </label>
        {/if}
      {/if}
      <p class="nota">Se envía la estructura del proyecto: tablas, campos y formularios. Los registros y las contraseñas no se envían.</p>
      {#if ajustes.via}<button class="btn principal" onclick={() => (editando = false)}>Listo</button>{/if}
    </div>
  {:else}
    <div class="charla" bind:this={lista} aria-live="polite">
      {#if ajustes.via === 'claude_code'}
        <details open={!charla.entradas.length}>
          <summary>Cómo conectarlo</summary>
          <p>Pega esto en una terminal. Solo hace falta añadirlo la primera vez; después basta con abrir el programa en la carpeta del proyecto.</p>
          {#if ordenes}
            {#each [['Claude Code', ordenes.claude], ['Codex', ordenes.codex]] as [n, o] (n)}
              <p class="orden"><b>{n}</b><button class="btn" onclick={() => copiar(o)}>Copiar</button><code>{o}</code></p>
            {/each}
          {/if}
          <p>Deja este panel abierto. Las propuestas aparecerán aquí.</p>
        </details>
      {:else if !charla.entradas.length}
        <p class="vacio">Describe lo que necesitas. Por ejemplo: «Quiero llevar los clientes y las ventas de mi tienda, con un gráfico de ventas por mes».</p>
      {/if}
      {#each charla.entradas as m, i (i)}
        <div class={['mensaje', { pedido: m.rol === 'usuario' }]}>
          <p>{m.texto}</p>
          {#if m.plan}
            <ol>{#each m.plan as o, j (j)}<li>{describir(o)}</li>{/each}</ol>
            {#if m.estado === 'pendiente'}
              {#if m.plan.some(tocaDatos)}<p class="nota">Las tablas y los campos nuevos no se quitan con Deshacer.</p>{/if}
              <div class="fila">
                <button class="btn principal" onclick={() => aplicar(m)} disabled={ocupado}>Aplicar cambios</button>
                <button class="btn" onclick={() => descartar(m)} disabled={ocupado}>Descartar</button>
              </div>
            {:else}<p class="nota">{m.estado === 'aplicado' ? 'Cambios aplicados' : 'Propuesta descartada'}</p>{/if}
          {/if}
        </div>
      {/each}
      {#if ocupado}<p class="vacio">Un momento…</p>{/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </div>
    {#if ajustes.via !== 'claude_code'}
      <form onsubmit={enviar}>
        <textarea class="campo" id="ia-texto" rows="3" aria-label="Qué necesitas" bind:value={texto}
          onkeydown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar() } }}></textarea>
        <button class="btn principal" disabled={ocupado || !texto.trim()}>Enviar</button>
      </form>
    {/if}
  {/if}
</section>

<style>
  .asistente { display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--linea); background: var(--superficie); }
  header { display: flex; align-items: center; gap: 6px; padding: 8px 8px 8px 14px; border-bottom: 1px solid var(--linea); }
  h2 { font-size: 14px; }
  .via { flex: 1; min-width: 0; padding: 4px 8px; border: 0; border-radius: var(--radio); background: none; color: var(--acento); font-size: 13px; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
  .via:hover { background: var(--resalte); }
  header .cerrar { margin-left: auto; }
  .ajustes, .charla { flex: 1; min-height: 0; overflow: auto; padding: 14px; }
  .ajustes { display: grid; align-content: start; gap: 14px; }
  .ajustes > label:not(.opcion) { display: grid; gap: 4px; font-weight: 500; }
  .ajustes .campo { font-weight: 400; }
  .opcion { display: flex; align-items: baseline; gap: 9px; }
  .opcion span { color: var(--tenue); font-size: 13px; }
  .opcion b { display: block; color: var(--texto); font-size: 14px; font-weight: 500; }
  .opcion em { color: var(--aviso); font-style: normal; }
  .fila { display: flex; gap: 8px; }
  .clave { display: flex; align-items: center; justify-content: space-between; }
  .nota, .vacio { color: var(--tenue); font-size: 13px; }
  .charla { display: flex; flex-direction: column; gap: 14px; }
  .mensaje { display: grid; gap: 10px; user-select: text; -webkit-user-select: text; }
  .mensaje p { white-space: pre-line; overflow-wrap: anywhere; }
  .pedido { align-self: flex-end; max-width: 88%; padding: 8px 12px; border-radius: 7px; background: var(--resalte); }
  ol { display: grid; gap: 5px; margin: 0; padding: 10px 12px 10px 32px; border: 1px solid var(--linea); border-radius: var(--radio); font-size: 13px; overflow-wrap: anywhere; }
  form { display: grid; gap: 8px; padding: 12px; border-top: 1px solid var(--linea); }
  textarea { resize: none; }
  details { font-size: 13px; }
  details p { margin-top: 10px; }
  summary { font-weight: 500; cursor: pointer; }
  .orden { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 6px; }
  code { grid-column: 1 / -1; padding: 8px 10px; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--fondo); font-size: 12px; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
</style>
