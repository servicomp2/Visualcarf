<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import type { Asignacion } from '../nucleo/modelo'
  import CampoValor from './CampoValor.svelte'

  interface Props {
    lista: Asignacion[]
    /** Lo que se puede rellenar. */
    nombres: string[]
    /** También vale un nombre que no está: será una variable del otro formulario. */
    libre?: boolean
    bucles?: string[]
    anadir: string
    alCambiar: (l: Asignacion[]) => void
  }
  let { lista, nombres, libre = false, bucles = [], anadir, alCambiar }: Props = $props()
  const id = $props.id()
  const quedan = $derived(nombres.filter((n) => !lista.some((a) => a.nombre === n)))
  const en = (i: number, v: Partial<Asignacion>) => alCambiar($state.snapshot(lista).map((a, n) => (n === i ? { ...a, ...v } : a)))
</script>

<div class="asignaciones condiciones">
  {#each lista as a, i (i)}
    <div class="una">
      {#if libre}
        <input class="campo" aria-label="Dato {i + 1}" list="{id}-nombres" value={a.nombre} aria-invalid={!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(a.nombre)} onchange={(e) => en(i, { nombre: e.currentTarget.value.trim() })} />
      {:else}
        <select class="campo" aria-label="Campo {i + 1}" value={a.nombre} onchange={(e) => en(i, { nombre: e.currentTarget.value })}>
          <option>{a.nombre}</option>{#each quedan as n (n)}<option>{n}</option>{/each}
        </select>
      {/if}
      <span aria-hidden="true">=</span>
      <CampoValor valor={a.valor} {bucles} etiqueta="Valor de {a.nombre}" placeholder="Valor" alCambiar={(valor) => en(i, { valor })} />
      <button type="button" title="Quitar" aria-label="Quitar {a.nombre}" onclick={() => alCambiar($state.snapshot(lista).filter((_, n) => n !== i))}><Icono nombre="cerrar" medida={12} /></button>
    </div>
  {/each}
  {#if libre}<datalist id="{id}-nombres">{#each quedan as n (n)}<option value={n}></option>{/each}</datalist>{/if}
  <button type="button" class="mas" disabled={!libre && !quedan.length} onclick={() => alCambiar([...$state.snapshot(lista), { nombre: quedan[0] ?? 'dato', valor: '' }])}><Icono nombre="mas" medida={12} />{anadir}</button>
</div>

<style>
  .asignaciones { display: grid; gap: 4px; min-width: 0; }
  .una { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .una > .campo { flex: 1 1 90px; min-width: 0; }
  .una > :global(.valor) { flex: 2 1 130px; }
  button { display: inline-flex; align-items: center; gap: 4px; padding: 5px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--resalte); }
  .mas { justify-self: start; color: var(--acento); font-size: 12.5px; }
  .mas:disabled { opacity: 0.5; }
</style>
