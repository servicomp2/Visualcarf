<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import { variablesDe } from '../nucleo/acciones'
  import type { Control } from '../nucleo/modelo'
  import CampoValor from './CampoValor.svelte'
  import { ide } from './estado.svelte'
  import { SISTEMA, tablaDe } from './logica'

  interface Props {
    valor: string
    controles: Control[]
    etiqueta: string
    alCambiar: (v: string) => void
    /** Admite variables, también nuevas. */
    variables?: boolean
    /** Para leer: añade lo que sabe el programa y los registros que se recorren. */
    lectura?: boolean
    /** Tablas de los bucles que rodean a la acción. */
    bucles?: string[]
    /** Sin elegir también vale. */
    opcional?: boolean
  }
  let { valor, controles, etiqueta, alCambiar, variables = false, lectura = false, bucles = [], opcional = false }: Props = $props()
  let creando = $state(false)
  let error = $state('')
  const existentes = $derived([...new Set([...ide.parametros, ...variablesDe(ide.contexto)])])
  const globales = $derived(ide.proyecto?.variables ?? [])
  const conTabla = $derived(ide.contexto.controles.filter((c) => c.tabla && ['rejilla', 'arbol', 'vista_lista'].includes(c.tipo)))
  const calculado = $derived(/^\s*=/.test(valor))
  const deSistema = $derived(valor.startsWith('@') && (SISTEMA.some(([k]) => k === valor.slice(1)) || valor.includes('.')))

  function crear(e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    if (!n) return void (creando = false)
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n)) error = 'Usa letras y números, sin espacios.'
    else if (SISTEMA.some(([k]) => k === n) || ide.contexto.controles.some((c) => c.nombre.toLowerCase() === n.toLowerCase())) error = 'Ese nombre ya está en uso.'
    else {
      creando = false
      error = ''
      alCambiar(`@${n}`)
    }
  }
</script>

{#if creando}
  <span class="nueva">
    <input class="campo" aria-label="Nombre de la variable" placeholder="Nombre, por ejemplo total" {@attach enfocar} aria-invalid={!!error} onchange={crear}
      onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crear(e) } else if (e.key === 'Escape') { e.stopPropagation(); creando = false } }} onblur={(e) => { if (!e.currentTarget.value.trim()) creando = false }} />
    {#if error}<small>{error}</small>{/if}
  </span>
{:else}
  {#if calculado}
  <CampoValor valor={valor} {bucles} etiqueta={etiqueta} alCambiar={(v) => alCambiar(/^\s*=/.test(v) ? v : '')} />
  {:else}
  <select class="campo" aria-label={etiqueta} value={valor} aria-invalid={(!valor && !opcional) || valor === '@'}
    onchange={(e) => { const v = e.currentTarget.value; if (v === '=') alCambiar('= '); else if (v === '@') { creando = true; e.currentTarget.value = valor } else alCambiar(v) }}>
    {#if opcional}<option value="">No guardarlo</option>{:else if !valor}<option value="">Elegir…</option>{/if}
    {#if controles.length}<optgroup label="Controles">{#each controles as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}</optgroup>{/if}
    {#if variables || lectura}
      <optgroup label="Variables">
        {#each existentes as v (v)}<option value="@{v}">{v}</option>{/each}
        {#if valor.startsWith('@') && !deSistema && !valor.startsWith('@$') && !existentes.includes(valor.slice(1))}<option value={valor}>{valor.slice(1)}</option>{/if}
        {#if variables}<option value="@">Variable nueva…</option>{/if}
      </optgroup>
      {#if globales.length}<optgroup label="De toda la aplicación">{#each globales as v (v.nombre)}<option value="@${v.nombre}">{v.nombre}</option>{/each}</optgroup>{/if}
    {/if}
    {#if lectura}
      {#each conTabla as c (c.id)}<optgroup label="Elegido en {c.nombre}">{#each tablaDe(ide.tablas, c.tabla!)?.columnas ?? [] as k (k.nombre)}<option value="@{c.nombre}.{k.nombre}">{c.nombre}.{k.nombre}</option>{/each}</optgroup>{/each}
      {#each bucles as t (t)}<optgroup label="Registro de {t}">{#each tablaDe(ide.tablas, t)?.columnas ?? [] as k (k.nombre)}<option value="@{t}.{k.nombre}">{t}.{k.nombre}</option>{/each}</optgroup>{/each}
      <optgroup label="Del programa">{#each SISTEMA as [k, t] (k)}<option value="@{k}">{t}</option>{/each}</optgroup>
      <option value="=">Una fórmula…</option>
    {/if}
    {#if valor && !valor.startsWith('@') && !controles.some((c) => c.id === valor)}<option value={valor}>{ide.contexto.controles.find((c) => c.id === valor)?.nombre ?? '(ya no existe)'}</option>{/if}
  </select>
  {/if}
{/if}

<style>
  .nueva { display: grid; }
  small { color: var(--error); }
</style>
