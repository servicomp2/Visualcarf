<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { DE_APLICACION } from '../nucleo/iconos'

  let { valor, alCambiar }: { valor: string | undefined; alCambiar: (v: string | undefined) => void } = $props()
  let abierto = $state(false)
  let caja: HTMLElement
  let sitio = $state({ x: 0, y: 0 })

  function abrir() {
    const r = caja.getBoundingClientRect()
    sitio = { x: Math.max(4, Math.min(r.left, innerWidth - 272)), y: r.bottom + 236 > innerHeight ? Math.max(4, r.top - 232) : r.bottom + 2 }
    abierto = !abierto
  }
  function elegir(n: string | undefined) {
    abierto = false
    alCambiar(n)
  }
</script>

<svelte:window onpointerdown={(e) => { if (abierto && !caja.contains(e.target as Node)) abierto = false }} />
<div class="selector" bind:this={caja}>
  <button type="button" class="campo" onclick={abrir} aria-expanded={abierto} aria-label="Icono">{#if valor}<Icono nombre={valor} />{valor.replaceAll('_', ' ')}{:else}Ninguno{/if}</button>
  {#if abierto}
    <div class="paleta" style="left:{sitio.x}px;top:{sitio.y}px">
      <button type="button" class="ninguno" onclick={() => elegir(undefined)}>Ninguno</button>
      {#each DE_APLICACION as n (n)}
        <button type="button" title={n.replaceAll('_', ' ')} aria-label={n} aria-pressed={n === valor} onclick={() => elegir(n)}><Icono nombre={n} medida={18} /></button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .campo { display: flex; align-items: center; gap: 7px; font-weight: 400; text-align: left; cursor: pointer; }
  .paleta { position: fixed; z-index: 75; display: grid; grid-template-columns: repeat(8, 32px); max-height: 230px; padding: 4px; overflow: auto; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); box-shadow: 0 6px 20px rgb(0 0 0 / 0.22); }
  .paleta button { display: grid; place-items: center; height: 32px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .paleta button:hover, .paleta button[aria-pressed='true'] { background: var(--resalte); }
  .paleta .ninguno { grid-column: 1 / -1; height: 26px; font-size: 13px; font-weight: 400; }
</style>
