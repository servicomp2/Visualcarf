<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import Icono from '../nucleo/Icono.svelte'
  import type { Conexion } from '../nucleo/modelo'
  import { actualizar } from './actualizar.svelte'
  import CamposConexion from './CamposConexion.svelte'
  import { ide } from './estado.svelte'
  import icono from './icono.svg'

  let { alAcercaDe, alConfigurar }: { alAcercaDe: () => void; alConfigurar: () => void } = $props()
  let recientes = $state<string[]>([])
  let nombre = $state('')
  let carpeta = $state('')
  let conexion = $state<Conexion>({ motor: 'sqlite', archivo: 'datos.db' })
  let error = $state('')
  let ocupado = $state(false)

  invoke<string[]>('recientes').then((r) => (recientes = r), (e) => (error = mensajeError(e)))

  async function hacer(tarea: () => Promise<unknown>) {
    error = ''
    ocupado = true
    try {
      await tarea()
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }

  const elegir = () => hacer(async () => {
    const ruta = await invoke<string | null>('elegir_proyecto')
    if (ruta) await ide.abrir(ruta)
  })
  const buscarCarpeta = () => hacer(async () => {
    carpeta = (await invoke<string | null>('elegir_carpeta', { titulo: 'Dónde guardar el proyecto' })) ?? carpeta
  })
  const crear = (e: SubmitEvent) => {
    e.preventDefault()
    hacer(() => ide.crear(nombre.trim(), carpeta, $state.snapshot(conexion) as Conexion))
  }
  const archivo = (r: string) => r.split(/[\\/]/).pop()!.replace(/\.vcarf$/, '')
</script>

<main>
  <section class="abrir">
    <h1><img src={icono} alt="" width="40" height="40" />VisualCarf</h1>
    <button class="btn" onclick={elegir} disabled={ocupado}><Icono nombre="abrir" />Abrir proyecto</button>
      <button class="btn" onclick={alConfigurar}><Icono nombre="ajustes" />Configuración</button>
    {#if recientes.length}
      <h2>Recientes</h2>
      <ul>
        {#each recientes as r (r)}
          <li><button onclick={() => hacer(() => ide.abrir(r))} disabled={ocupado}><Icono nombre="proyecto" medida={24} /><span><b>{archivo(r)}</b><small>{r}</small></span></button></li>
        {/each}
      </ul>
    {/if}
    <footer>
      <span>Versión {actualizar.version}</span>
      <button onclick={alAcercaDe}>Acerca de VisualCarf</button>
    </footer>
  </section>
  <form onsubmit={crear}>
    <h2><Icono nombre="nuevo" medida={20} />Proyecto nuevo</h2>
    <label>Nombre<input class="campo" id="nombre-proyecto" bind:value={nombre} required maxlength="60" /></label>
    <label>Guardar en
      <span class="par"><input class="campo" id="carpeta-proyecto" bind:value={carpeta} required /><button type="button" class="btn" onclick={buscarCarpeta}>Elegir…</button></span>
    </label>
    <CamposConexion bind:conexion />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="btn principal" disabled={ocupado}>{ocupado ? 'Un momento…' : 'Crear proyecto'}</button>
  </form>
</main>

<style>
  main { height: 100%; display: grid; grid-template-columns: minmax(0, 380px) minmax(0, 460px); justify-content: center; align-content: center; gap: 72px; padding: 32px; overflow: auto; }
  h1 { display: flex; align-items: center; gap: 12px; margin-bottom: 28px; font-size: 28px; letter-spacing: -0.02em; }
  h2 { display: flex; align-items: center; gap: 8px; font-size: 16px; }
  .abrir h2 { margin: 28px 0 8px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; margin-left: -10px; border: 0; border-radius: var(--radio); background: none; text-align: left; cursor: pointer; }
  li button:hover { background: var(--resalte); }
  li span { min-width: 0; }
  li b, li small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li b { font-weight: 500; }
  li small { color: var(--tenue); font-size: 13px; }
  footer { display: flex; gap: 12px; margin-top: 32px; color: var(--tenue); font-size: 13px; }
  footer button { padding: 0; border: 0; background: none; color: var(--acento); cursor: pointer; }
  footer button:hover { text-decoration: underline; }
  form { display: grid; gap: 16px; padding: 24px; border: 1px solid var(--linea); border-radius: 8px; background: var(--superficie); }
  label { display: grid; gap: 4px; font-weight: 500; }
  label input { font-weight: 400; }
  .par { display: flex; gap: 8px; }
</style>
