<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'

  let { alCerrar }: { alCerrar: () => void } = $props()
  let actual = $state('')
  let nueva = $state('')
  let repetida = $state('')
  let error = $state('')

  async function cambiar(e: SubmitEvent) {
    e.preventDefault()
    if (nueva !== repetida) return void (error = 'Las dos contraseñas nuevas no son iguales.')
    try {
      await invoke('sesion_cambiar_clave', { actual, nueva })
      notar('Contraseña cambiada')
      alCerrar()
    } catch (x) {
      error = mensajeError(x)
    }
  }
</script>

<Dialogo titulo="Cambiar la contraseña" ancho="380px" {alCerrar}>
  <form onsubmit={cambiar}>
    <label>Contraseña actual<input class="campo" type="password" bind:value={actual} required autocomplete="current-password" /></label>
    <label>Contraseña nueva<input class="campo" type="password" bind:value={nueva} required minlength="6" autocomplete="new-password" /></label>
    <label>Repite la nueva<input class="campo" type="password" bind:value={repetida} required autocomplete="new-password" /></label>
    {#if error}<p role="alert">{error}</p>{/if}
    <button class="btn principal">Cambiar</button>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 12px; padding: 16px; }
  label { display: grid; gap: 4px; font-weight: 500; }
  input { font-weight: 400; }
  p { color: var(--error); }
</style>
