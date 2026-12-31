<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { aArchivo } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  let { alCerrar }: { alCerrar: () => void } = $props()
  let carpeta = $state('')
  let linux = $state(true)
  let windows = $state(true)
  let instalador = $state(true)
  let error = $state('')
  let ocupado = $state(false)
  let hechos = $state<{ ruta: string; bytes: number }[]>([])
  const mb = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

  async function buscar() {
    carpeta = (await invoke<string | null>('elegir_carpeta', { titulo: 'Dónde dejar la aplicación' })) ?? carpeta
  }

  async function generar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    hechos = []
    ocupado = true
    try {
      for (const plataforma of [linux && 'linux', windows && 'windows'].filter(Boolean))
        {
          const h = await invoke<{ ejecutable: string; bytes: number; instalador?: { ruta: string; bytes: number } }>('exportar', { instalador, carpeta, archivo: aArchivo(ide.proyecto!.nombre), plataforma, proyecto: $state.snapshot(ide.proyecto) })
          hechos.push({ ruta: h.ejecutable, bytes: h.bytes }, ...(h.instalador ? [h.instalador] : []))
        }
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
</script>

<Dialogo titulo="Generar aplicación" ancho="560px" {alCerrar}>
  <form onsubmit={generar}>
    <fieldset>
      <legend>Para</legend>
      <label><input type="checkbox" bind:checked={linux} />Linux (64 bits)</label>
      <label><input type="checkbox" bind:checked={windows} />Windows (64 bits)</label>
    </fieldset>
    <label class="instalador"><input type="checkbox" bind:checked={instalador} />Crear también el instalador<small>.deb para Linux y .exe para Windows, con acceso en el menú y opción de quitarla</small></label>
    <label class="carpeta">Guardar en
      <span><input class="campo" id="carpeta-salida" bind:value={carpeta} required /><button type="button" class="btn" onclick={buscar}>Elegir…</button></span>
    </label>
    {#if ide.proyecto?.conexion?.motor === 'sqlite'}
      <p>Cada equipo empezará con su propia base de datos vacía. Los registros de prueba no se incluyen.</p>
    {:else}
      <p>La primera vez, la aplicación pedirá la contraseña del servidor. No se incluye en el ejecutable.</p>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#each hechos as h (h.ruta)}
      <p class="hecho"><b>{mb.format(h.bytes / 1048576)} MB</b> {h.ruta}</p>
    {/each}
    <div class="botones"><button class="btn principal" disabled={ocupado || !(linux || windows)}>{ocupado ? 'Generando…' : 'Generar'}</button></div>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 16px; padding: 20px; }
  fieldset { display: flex; gap: 20px; margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 6px; font-weight: 500; }
  fieldset label { display: flex; align-items: center; gap: 7px; }
  .instalador { display: grid; grid-template-columns: auto 1fr; gap: 0 7px; }
  .instalador small { grid-column: 2; color: var(--tenue); }
  .carpeta { display: grid; gap: 4px; font-weight: 500; }
  .carpeta span { display: flex; gap: 8px; }
  .carpeta input { font-weight: 400; }
  p { color: var(--tenue); }
  .hecho { padding: 10px 12px; border: 1px solid var(--linea); border-radius: var(--radio); color: var(--texto); overflow-wrap: anywhere; user-select: text; }
  .hecho b { color: var(--exito); }
  .botones { display: flex; justify-content: flex-end; }
</style>
