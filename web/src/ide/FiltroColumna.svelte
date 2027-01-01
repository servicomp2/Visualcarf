<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import type { Columna, Operador } from '../nucleo/modelo'
  import { llevaValor, operadoresDeCampo } from './logica'

  interface Props {
    columna: Columna
    x: number
    y: number
    filtro?: { operador: Operador; valor: string }
    alAplicar: (f: { operador: Operador; valor: string } | null) => void
    alOrdenar: (descendente: boolean) => void
    alCerrar: () => void
  }
  let { columna: c, x, y, filtro, alAplicar, alOrdenar, alCerrar }: Props = $props()
  // svelte-ignore state_referenced_locally
  const operadores = operadoresDeCampo(c.tipo)
  // Lo más habitual al buscar en un texto es una parte de él.
  // svelte-ignore state_referenced_locally
  let operador = $state<Operador>(filtro?.operador ?? (operadores.some(([k]) => k === 'contiene') ? 'contiene' : c.tipo === 'booleano' ? 'marcado' : 'igual'))
  // svelte-ignore state_referenced_locally
  let valor = $state(filtro?.valor ?? '')
  let caja: HTMLElement
  const fecha = $derived(c.tipo === 'fecha' || c.tipo === 'fecha_hora')

  function aplicar(e: SubmitEvent) {
    e.preventDefault()
    alAplicar({ operador, valor: llevaValor(operador) ? valor : '' })
  }
</script>

<svelte:window onpointerdown={(e) => { if (!caja.contains(e.target as Node)) alCerrar() }} onresize={alCerrar} />
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="filtro" bind:this={caja} style:left="{Math.min(x, innerWidth - 268)}px" style:top="{Math.min(y, innerHeight - 220)}px" onkeydown={(e) => { if (e.key === 'Escape') alCerrar(); e.stopPropagation() }}>
  <div class="par">
    <button class="btn" onclick={() => alOrdenar(false)}>▲ De menor a mayor</button>
    <button class="btn" onclick={() => alOrdenar(true)}>▼ De mayor a menor</button>
  </div>
  <form onsubmit={aplicar}>
    <b>Ver solo si «{c.nombre}»</b>
    <select class="campo" aria-label="Comparación" bind:value={operador}>{#each operadores as [k, t] (k)}<option value={k}>{t}</option>{/each}</select>
    {#if llevaValor(operador)}
      <input class="campo" aria-label="Valor del filtro" data-vacia={valor ? undefined : ''} type={fecha ? 'date' : 'text'} inputmode={['entero', 'decimal'].includes(c.tipo) ? 'decimal' : undefined} bind:value={valor} {@attach enfocar} />
    {/if}
    <div class="par">
      <button type="button" class="btn" disabled={!filtro} onclick={() => alAplicar(null)}>Quitar filtro</button>
      <button class="btn principal">Filtrar</button>
    </div>
  </form>
</div>

<style>
  .filtro { position: fixed; z-index: 60; display: grid; gap: 10px; width: 260px; padding: 12px; border: 1px solid var(--linea); border-radius: 6px; background: var(--superficie); box-shadow: 0 8px 28px rgb(0 0 0 / 0.22); font-size: 13px; }
  form { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--linea); }
  b { font-weight: 500; }
  .par { display: grid; gap: 6px; }
  form .par { grid-template-columns: 1fr 1fr; }
  .btn { min-height: 28px; padding: 0 8px; }
</style>
