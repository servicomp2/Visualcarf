<script lang="ts">
  import ListaMenu, { type Opcion } from './ListaMenu.svelte'

  let { opciones, alElegir }: { opciones: Opcion[]; alElegir: (o: Opcion) => void } = $props()
  let barra: HTMLElement
  let abierto = $state<{ i: number; x: number; y: number } | null>(null)

  function abrir(i: number) {
    const b = barra.querySelectorAll<HTMLElement>(':scope > button')[i]
    if (!b) return
    const r = b.getBoundingClientRect()
    abierto = opciones[i].hijos?.length ? { i, x: r.left, y: r.bottom } : null
  }
  function pulsar(o: Opcion, i: number) {
    if (!o.hijos?.length) alElegir(o)
    else if (abierto?.i === i) abierto = null
    else abrir(i)
  }
  function lado(paso: number) {
    for (let k = 1; k <= opciones.length; k++) {
      const i = (abierto!.i + paso * k + opciones.length * k) % opciones.length
      if (opciones[i].activo && opciones[i].hijos?.length) return abrir(i)
    }
  }
  function tecla(e: KeyboardEvent) {
    const botones = [...barra.querySelectorAll<HTMLElement>(':scope > button')]
    const i = botones.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    if (e.key === 'ArrowRight') botones[(i + 1) % botones.length].focus()
    else if (e.key === 'ArrowLeft') botones[(i || botones.length) - 1].focus()
    else if (e.key === 'ArrowDown') abrir(i)
    else return
    e.preventDefault()
  }
</script>

<svelte:window onpointerdown={(e) => { if (abierto && !(e.target as Element).closest?.('.barra-menu')) abierto = null }} onblur={() => (abierto = null)} onresize={() => (abierto = null)} />

<div class="barra-menu">
  <div class="fila" role="menubar" tabindex="-1" bind:this={barra} onkeydown={tecla}>
    {#each opciones as o, i (o.id)}
      <button role="menuitem" disabled={!o.activo} aria-haspopup={o.hijos?.length ? 'menu' : undefined} class={{ abierto: abierto?.i === i }}
        onclick={() => pulsar(o, i)} onpointerenter={() => abierto && abierto.i !== i && abrir(i)}>{o.texto}</button>
    {/each}
  </div>
  {#if abierto}
    {#key abierto.i}
      <ListaMenu opciones={opciones[abierto.i].hijos ?? []} x={abierto.x} y={abierto.y} alCerrar={() => (abierto = null)} alLado={lado}
        alElegir={(o) => { abierto = null; alElegir(o) }} />
    {/key}
  {/if}
</div>

<style>
  .fila { display: flex; align-items: center; height: 30px; padding: 0 4px; background: var(--superficie); outline: none; }
  .fila > button { height: 26px; padding: 0 9px; border: 0; border-radius: 3px; background: none; font-size: 13px; white-space: nowrap; }
  .fila > button:hover:not(:disabled), .fila > button.abierto { background: var(--resalte); }
  .fila > button:disabled { opacity: 0.5; }
</style>
