<script lang="ts">
  import { actualizar } from './actualizar.svelte'

  const nueva = $derived(actualizar.nueva?.version !== actualizar.pospuesta ? actualizar.nueva : null)
</script>

{#if nueva}
  <section class="actualizacion" aria-label="Actualización disponible">
    <h2>VisualCarf {nueva.version} está lista</h2>
    {#if nueva.notas}
      <details><summary>Novedades</summary><p>{nueva.notas}</p></details>
    {/if}
    <div>
      <button class="btn" onclick={() => (actualizar.pospuesta = nueva.version)} disabled={actualizar.instalando}>Más tarde</button>
      <button class="btn principal" onclick={() => actualizar.instalar()} disabled={actualizar.instalando}>
        {actualizar.instalando ? 'Instalando…' : 'Actualizar y reiniciar'}
      </button>
    </div>
  </section>
{/if}

<style>
  .actualizacion {
    position: fixed; right: 16px; bottom: 16px; z-index: 70; width: 320px; display: grid; gap: 12px; padding: 16px;
    border: 1px solid var(--borde); border-radius: 8px; background: var(--superficie); box-shadow: 0 6px 24px rgb(0 0 0 / 0.2);
  }
  h2 { font-size: 15px; }
  summary { color: var(--acento); cursor: pointer; }
  p { max-height: 200px; margin-top: 8px; overflow: auto; white-space: pre-line; overflow-wrap: anywhere; font-size: 13px; }
  div { display: flex; justify-content: flex-end; gap: 8px; }
</style>
