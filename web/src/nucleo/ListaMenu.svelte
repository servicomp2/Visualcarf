<script lang="ts" module>
  /** Lo mínimo que necesita un menú: vale para los de las aplicaciones y para los del IDE. */
  export interface Opcion {
    id: string
    texto: string
    icono?: string
    atajo?: string
    activo: boolean
    marcado?: boolean
    hijos?: Opcion[]
  }
</script>

<script lang="ts">
  import Icono from './Icono.svelte'
  import ListaMenu from './ListaMenu.svelte'

  interface Props {
    opciones: Opcion[]
    x: number
    y: number
    /** Lado del que cuelga un submenú que no cabe a la derecha. */
    alterna?: number
    alElegir: (o: Opcion) => void
    alCerrar: () => void
    alLado?: (paso: number) => void
  }
  let { opciones, x, y, alterna, alElegir, alCerrar, alLado }: Props = $props()
  let caja: HTMLElement
  let abierto = $state<{ id: string; x: number; y: number; alterna: number } | null>(null)
  let sitio = $state({ x: 0, y: 0 })

  $effect(() => {
    const r = caja.getBoundingClientRect()
    const cabe = x + r.width <= innerWidth - 4
    sitio = { x: Math.max(4, cabe ? x : (alterna ?? innerWidth - 4) - r.width), y: Math.max(4, Math.min(y, innerHeight - r.height - 4)) }
  })
  $effect(() => {
    const antes = document.activeElement as HTMLElement | null
    caja.focus({ preventScroll: true })
    return () => antes?.isConnected && antes.focus({ preventScroll: true })
  })

  function abrir(o: Opcion, el: HTMLElement) {
    const r = el.getBoundingClientRect()
    abierto = o.hijos?.length ? { id: o.id, x: r.right - 2, y: r.top - 4, alterna: r.left + 2 } : null
  }
  function pulsar(o: Opcion, el: HTMLElement) {
    if (o.hijos?.length) abrir(o, el)
    else alElegir(o)
  }
  function tecla(e: KeyboardEvent) {
    const botones = [...caja.querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)')]
    const i = botones.indexOf(document.activeElement as HTMLButtonElement)
    const o = opciones.find((o) => o.id === botones[i]?.dataset.id)
    if (e.key === 'ArrowDown') botones[(i + 1) % botones.length]?.focus()
    else if (e.key === 'ArrowUp') botones[(i <= 0 ? botones.length : i) - 1]?.focus()
    else if (e.key === 'ArrowRight') o?.hijos?.length ? abrir(o, botones[i]) : alLado?.(1)
    else if (e.key === 'ArrowLeft') alLado ? alLado(-1) : alCerrar()
    else if (e.key === 'Escape') alCerrar()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
</script>

<div class="lista" role="menu" tabindex="-1" style="left:{sitio.x}px;top:{sitio.y}px" bind:this={caja} onkeydown={tecla}>
  {#each opciones as o (o.id)}
    {#if o.texto === '-'}
      <hr />
    {:else}
      <button role="menuitem" data-id={o.id} disabled={!o.activo} aria-haspopup={o.hijos?.length ? 'menu' : undefined} class={{ abierto: abierto?.id === o.id }}
        onpointerenter={(e) => abrir(o, e.currentTarget)} onclick={(e) => pulsar(o, e.currentTarget)}>
        <span class="icono">{#if o.marcado}<Icono nombre="correcto" />{:else if o.icono}<Icono nombre={o.icono} />{/if}</span>
        <span class="texto">{o.texto}</span>
        <kbd>{o.hijos?.length ? '▸' : (o.atajo ?? '')}</kbd>
      </button>
    {/if}
  {/each}
</div>
{#if abierto}
  {const padre = $derived(opciones.find((o) => o.id === abierto?.id))}
  {#if padre?.hijos}
    {#key abierto.id}
      <ListaMenu opciones={padre.hijos} x={abierto.x} y={abierto.y} alterna={abierto.alterna} {alElegir} alCerrar={() => (abierto = null)} />
    {/key}
  {/if}
{/if}

<style>
  .lista {
    position: fixed; z-index: 70; min-width: 190px; max-height: calc(100vh - 8px); overflow: auto; padding: 4px; outline: none;
    border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); color: var(--texto); box-shadow: 0 6px 20px rgb(0 0 0 / 0.22);
  }
  button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 28px; padding: 3px 8px; border: 0; border-radius: 3px; background: none; font-size: 13px; text-align: left; }
  button:hover:not(:disabled), button:focus-visible, button.abierto { background: var(--resalte); outline: none; }
  button:disabled { opacity: 0.5; }
  .icono { flex: none; width: 16px; height: 16px; }
  .texto { flex: 1; white-space: nowrap; }
  kbd { padding-left: 20px; color: var(--tenue); font: inherit; font-size: 12px; }
  hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--linea); }
</style>
