<script lang="ts">
  import { variablesDe } from '../nucleo/acciones'
  import { CATALOGO } from '../nucleo/modelo'
  import Icono from '../nucleo/Icono.svelte'
  import { ide } from './estado.svelte'
  import type { Citas } from './informes'
  import { SISTEMA, tablaDe } from './logica'

  interface Props {
    valor: string
    etiqueta: string
    alCambiar: (v: string) => void
    placeholder?: string
    parrafo?: boolean
    bucles?: string[]
    /** En los informes, lo que se puede insertar en lugar de controles y variables. */
    citas?: Citas
  }
  let { valor, etiqueta, alCambiar, placeholder = '', parrafo = false, bucles = [], citas }: Props = $props()
  let caja = $state<HTMLInputElement | HTMLTextAreaElement>()

  /** Escribe la cita donde esté el cursor. */
  function insertar(e: Event & { currentTarget: HTMLSelectElement }) {
    const cita = `{${e.currentTarget.value}}`
    e.currentTarget.value = ''
    const [i, j] = [caja!.selectionStart ?? valor.length, caja!.selectionEnd ?? valor.length]
    alCambiar(valor.slice(0, i) + cita + valor.slice(j))
    setTimeout(() => {
      caja?.focus()
      caja?.setSelectionRange(i + cita.length, i + cita.length)
    })
  }
</script>

<span class="valor">
  {#if parrafo}<textarea class="campo" rows="2" aria-label={etiqueta} {placeholder} value={valor} bind:this={caja} oninput={(e) => alCambiar(e.currentTarget.value)}></textarea>
  {:else}<input class="campo" aria-label={etiqueta} {placeholder} value={valor} bind:this={caja} oninput={(e) => alCambiar(e.currentTarget.value)} />{/if}
  <span class="insertar" title="Insertar un dato">
    <Icono nombre="mas" medida={14} />
    <select aria-label="Insertar un dato en: {etiqueta}" value="" onchange={insertar}>
      <option value="" disabled hidden></option>
      {#if citas}
        {#each citas as [g, l] (g)}<optgroup label={g}>{#each l as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>{/each}
      {:else}
      <optgroup label="Controles">{#each ide.formulario!.controles.filter((c) => CATALOGO[c.tipo].dato || c.tipo === 'etiqueta') as c (c.id)}<option value={c.nombre}>{c.nombre}</option>{/each}</optgroup>
      {#if variablesDe(ide.formulario!).length}<optgroup label="Variables">{#each variablesDe(ide.formulario!) as v (v)}<option value={v}>{v}</option>{/each}</optgroup>{/if}
      {#each bucles as t (t)}<optgroup label="Registro de {t}">{#each tablaDe(ide.tablas, t)?.columnas ?? [] as k (k.nombre)}<option value="{t}.{k.nombre}">{t}.{k.nombre}</option>{/each}</optgroup>{/each}
      <optgroup label="Del programa">{#each SISTEMA as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>
      {/if}
    </select>
  </span>
</span>

<style>
  .valor { display: flex; gap: 2px; min-width: 0; }
  .valor > :global(.campo) { flex: 1; min-width: 0; }
  textarea { resize: vertical; }
  .insertar { position: relative; flex: none; display: grid; place-items: center; width: 24px; border-radius: 3px; }
  .insertar:hover, .insertar:focus-within { background: var(--resalte); }
  .insertar select { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
</style>
