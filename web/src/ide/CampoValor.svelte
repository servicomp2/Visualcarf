<script lang="ts">
  import { variablesDe } from '../nucleo/acciones'
  import { CATALOGO } from '../nucleo/modelo'
  import { errorDeFormula, esFormula } from '../nucleo/formula'
  import Icono from '../nucleo/Icono.svelte'
  import EditorFormula from './EditorFormula.svelte'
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
  /** Sin formulario, como en un procedimiento, no hay controles que citar. */
  const conTabla = $derived(ide.contexto.controles.filter((c) => c.tabla && ['rejilla', 'arbol', 'vista_lista'].includes(c.tipo)))
  const variables = $derived([...new Set([...ide.parametros, ...variablesDe(ide.contexto)])])
  let editando = $state(false)
  const mal = $derived(!citas && esFormula(valor) ? errorDeFormula(valor) : null)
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
  {#if parrafo}<textarea class="campo" rows="2" aria-label={etiqueta} aria-invalid={!!mal} title={mal} {placeholder} value={valor} bind:this={caja} oninput={(e) => alCambiar(e.currentTarget.value)}></textarea>
  {:else}<input class="campo" aria-label={etiqueta} aria-invalid={!!mal} title={mal} {placeholder} value={valor} bind:this={caja} oninput={(e) => alCambiar(e.currentTarget.value)} />{/if}
  <span class="insertar" title="Insertar un dato">
    <Icono nombre="mas" medida={14} />
    <select aria-label="Insertar un dato en: {etiqueta}" value="" onchange={insertar}>
      <option value="" disabled hidden></option>
      {#if citas}
        {#each citas as [g, l] (g)}<optgroup label={g}>{#each l as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>{/each}
      {:else}
      <optgroup label="Controles">{#each ide.contexto.controles.filter((c) => CATALOGO[c.tipo].dato || c.tipo === 'etiqueta') as c (c.id)}<option value={c.nombre}>{c.nombre}</option>{/each}</optgroup>
      {#if variables.length}<optgroup label="Variables">{#each variables as v (v)}<option value={v}>{v}</option>{/each}</optgroup>{/if}
      {#if ide.proyecto?.variables?.length}<optgroup label="De toda la aplicación">{#each ide.proyecto.variables as v (v.nombre)}<option value="${v.nombre}">{v.nombre}</option>{/each}</optgroup>{/if}
      {#each conTabla as c (c.id)}<optgroup label="Elegido en {c.nombre}">{#each tablaDe(ide.tablas, c.tabla!)?.columnas ?? [] as k (k.nombre)}<option value="{c.nombre}.{k.nombre}">{c.nombre}.{k.nombre}</option>{/each}</optgroup>{/each}
      {#each bucles as t (t)}<optgroup label="Registro de {t}">{#each tablaDe(ide.tablas, t)?.columnas ?? [] as k (k.nombre)}<option value="{t}.{k.nombre}">{t}.{k.nombre}</option>{/each}</optgroup>{/each}
      <optgroup label="Del programa">{#each SISTEMA as [k, t] (k)}<option value={k}>{t}</option>{/each}</optgroup>
      {/if}
    </select>
  </span>
  {#if !citas}<button type="button" class="fx" title={mal ?? 'Escribir una fórmula'} aria-label="Fórmula en: {etiqueta}" onclick={() => (editando = true)}>fx</button>{/if}
</span>
{#if editando}<EditorFormula {valor} {etiqueta} {bucles} alCerrar={() => (editando = false)} alAceptar={(v) => { editando = false; alCambiar(v) }} />{/if}

<style>
  .fx { flex: none; width: 22px; padding: 0; border: 0; border-radius: 3px; background: none; color: var(--acento); font: italic 600 12px Georgia, serif; cursor: pointer; }
  .fx:hover { background: var(--resalte); }
  .valor { display: flex; gap: 2px; min-width: 0; }
  .valor > :global(.campo) { flex: 1; min-width: 0; }
  textarea { resize: vertical; }
  .insertar { position: relative; flex: none; display: grid; place-items: center; width: 24px; border-radius: 3px; }
  .insertar:hover, .insertar:focus-within { background: var(--resalte); }
  .insertar select { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
</style>
