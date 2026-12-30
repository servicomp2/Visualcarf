<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import type { Control, Operador, Regla } from '../nucleo/modelo'
  import CampoValor from './CampoValor.svelte'
  import { operadoresDeRegla } from './logica'

  let { control, reglas, alCambiar }: { control: Control; reglas: Regla[]; alCambiar: (r: Regla[]) => void } = $props()
  const operadores = $derived(operadoresDeRegla(control))
  const en = (i: number, v: Partial<Regla>) => alCambiar($state.snapshot(reglas).map((r, k) => (k === i ? { ...r, ...v } : r)))
</script>

<div class="reglas">
  {#each reglas as r, i (i)}
    <div class="regla">
      <div class="linea">
        <select class="campo" aria-label="Regla {i + 1}" value={r.operador} onchange={(e) => en(i, { operador: e.currentTarget.value as Operador })}>
          {#each operadores as [k, t] (k)}<option value={k}>{t}</option>{/each}
        </select>
        <button type="button" title="Quitar" aria-label="Quitar regla {i + 1}" onclick={() => alCambiar($state.snapshot(reglas).filter((_, k) => k !== i))}><Icono nombre="cerrar" medida={12} /></button>
      </div>
      <CampoValor valor={r.valor} etiqueta="Valor de la regla {i + 1}" placeholder="Valor" alCambiar={(valor) => en(i, { valor })} />
      <input class="campo" aria-label="Mensaje de la regla {i + 1}" placeholder="Mensaje si no se cumple" value={r.texto} oninput={(e) => en(i, { texto: e.currentTarget.value })} />
    </div>
  {/each}
  <button type="button" class="mas" onclick={() => alCambiar([...$state.snapshot(reglas), { operador: operadores[0][0], valor: '', texto: '' }])}><Icono nombre="mas" medida={12} />Añadir regla</button>
</div>

<style>
  .reglas { display: grid; gap: 8px; padding: 4px 0; min-width: 0; }
  .regla { display: grid; gap: 3px; min-width: 0; }
  .linea { display: flex; gap: 2px; }
  .linea select { flex: 1; min-width: 0; }
  button { display: inline-flex; align-items: center; gap: 4px; padding: 4px; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  button:hover { background: var(--resalte); }
  .mas { justify-self: start; color: var(--acento); font-size: 12.5px; }
</style>
