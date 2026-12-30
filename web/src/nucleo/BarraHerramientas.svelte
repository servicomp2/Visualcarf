<script lang="ts">
  import Icono from './Icono.svelte'
  import type { ElementoMenu } from './modelo'

  let { elementos, alElegir }: { elementos: ElementoMenu[]; alElegir?: (e: ElementoMenu) => void } = $props()
</script>

<div class="herramientas" role="toolbar">
  {#each elementos as e (e.id)}
    {#if e.texto === '-'}<i></i>
    {:else}
      <button disabled={!e.activo} title={e.atajo ? `${e.texto} (${e.atajo})` : e.texto} onclick={() => alElegir?.(e)}>
        {#if e.icono}<Icono nombre={e.icono} medida={18} />{/if}<span>{e.texto}</span>
      </button>
    {/if}
  {/each}
</div>

<style>
  .herramientas { display: flex; align-items: center; gap: 2px; height: 40px; padding: 0 6px; overflow: hidden; background: var(--superficie); border-bottom: 1px solid var(--linea); }
  button { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 9px; border: 1px solid transparent; border-radius: 4px; background: none; font-size: 13px; white-space: nowrap; cursor: pointer; }
  button:hover:not(:disabled) { border-color: var(--linea); background: var(--resalte); }
  button:disabled { opacity: 0.5; cursor: default; }
  i { width: 1px; height: 22px; margin: 0 5px; background: var(--linea); }
</style>
