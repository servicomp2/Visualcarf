<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { PIEZAS } from '../nucleo/modelo'
  import { ide, type Arrastre } from './estado.svelte'

  let { alArrastrar, alColocar }: { alArrastrar: (e: PointerEvent, d: Arrastre) => void; alColocar: (d: Arrastre) => void } = $props()
  let buscar = $state('')
  let cerradas = $state<string[]>([])
  const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const grupos = $derived(PIEZAS.map((g) => ({ ...g, piezas: g.piezas.filter((p) => llano(p.nombre).includes(llano(buscar.trim()))) })).filter((g) => g.piezas.length))
</script>

<div class="caja">
  <input class="campo" type="search" placeholder="Buscar" aria-label="Buscar en la caja de herramientas" bind:value={buscar} />
  <div class="lista">
    {#each grupos as g (g.categoria)}
      {const abierta = $derived(!!buscar.trim() || !cerradas.includes(g.categoria))}
      <button class="categoria" aria-expanded={abierta} onclick={() => (cerradas = abierta ? [...cerradas, g.categoria] : cerradas.filter((c) => c !== g.categoria))}><span>{abierta ? '▾' : '▸'}</span>{g.categoria}</button>
      {#if abierta}
        {#each g.piezas as p (p.id)}
          {const d = $derived({ que: 'control', pieza: p.id } as const)}
          <button class="pieza" disabled={!ide.formulario} data-control={p.id} onpointerdown={(e) => alArrastrar(e, d)} ondblclick={() => alColocar(d)}
            onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); alColocar(d) } }}><Icono nombre={p.icono} />{p.nombre}</button>
        {/each}
      {/if}
    {:else}<p>Ningún control coincide.</p>{/each}
  </div>
</div>

<style>
  .caja { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px; }
  .campo { flex: none; width: calc(100% - 12px); min-height: 28px; margin: 6px; padding: 2px 8px; }
  .lista { flex: 1; min-height: 0; overflow: auto; }
  .categoria { display: flex; gap: 4px; width: 100%; padding: 4px 6px; border: 0; background: var(--fondo); font-weight: 700; text-align: left; cursor: pointer; }
  .categoria span { width: 12px; color: var(--tenue); }
  .pieza { display: flex; align-items: center; gap: 8px; width: 100%; height: 26px; padding: 0 8px 0 20px; border: 0; background: none; text-align: left; white-space: nowrap; }
  .pieza:not(:disabled) { cursor: grab; }
  .pieza:hover:not(:disabled) { background: var(--resalte); }
  .pieza:disabled { opacity: 0.5; }
  p { padding: 8px 12px; color: var(--tenue); }
</style>
