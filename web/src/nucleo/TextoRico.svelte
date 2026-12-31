<script lang="ts">
  import { untrack } from 'svelte'
  import Icono from './Icono.svelte'
  import type { Valor } from './modelo'
  import { sanear } from './rico'

  interface Props {
    valor: Valor
    activo: boolean
    soloLectura?: boolean
    invalido: boolean
    etiqueta: string
    ayuda?: string
    estilo: string
    diseno: boolean
    alCambiar?: (v: Valor) => void
  }
  let { valor, activo, soloLectura, invalido, etiqueta, ayuda, estilo, diseno, alCambiar }: Props = $props()
  let hoja = $state<HTMLElement>()
  let puesto: string | null = null
  const editable = $derived(activo && !soloLectura && !diseno)

  // Lo que se está escribiendo no se vuelve a poner: el cursor saltaría.
  $effect(() => {
    const v = String(valor ?? '')
    if (!hoja || v === puesto) return
    puesto = v
    untrack(() => (hoja!.innerHTML = sanear(v)))
  })
  function cambio() {
    puesto = sanear(hoja!.innerHTML)
    alCambiar?.(puesto || null)
  }
  function dar(orden: string, dato?: string) {
    hoja?.focus()
    document.execCommand(orden, false, dato)
    cambio()
  }
  function pegar(e: ClipboardEvent) {
    e.preventDefault()
    const html = e.clipboardData?.getData('text/html')
    if (html) document.execCommand('insertHTML', false, sanear(html))
    else document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '')
  }
  const BOTONES = [
    ['bold', 'negrita', 'Negrita'], ['italic', 'cursiva', 'Cursiva'], ['underline', 'subrayado', 'Subrayado'],
    ['insertUnorderedList', 'vinetas', 'Lista'], ['insertOrderedList', 'numeracion', 'Lista numerada'],
    ['justifyLeft', 'texto_izquierda', 'A la izquierda'], ['justifyCenter', 'texto_centro', 'Centrado'], ['justifyRight', 'texto_derecha', 'A la derecha'],
    ['removeFormat', 'sin_formato', 'Quitar el formato'],
  ] as const
</script>

<div class={['rico', { invalido, apagado: !activo }]} style={estilo}>
  {#if !soloLectura}
    <div class="barra" role="toolbar" aria-label="Formato del texto">
      {#each BOTONES as [orden, icono, texto] (orden)}
        <!-- Sin perder la selección del texto. -->
        <button type="button" title={texto} aria-label={texto} disabled={!editable} onpointerdown={(e) => e.preventDefault()} onclick={() => dar(orden)}><Icono nombre={icono} /></button>
      {/each}
      <input type="color" title="Color del texto" aria-label="Color del texto" disabled={!editable} onchange={(e) => dar('foreColor', e.currentTarget.value)} />
    </div>
  {/if}
  <div class="hoja" bind:this={hoja} contenteditable={editable} role="textbox" tabindex={activo && !diseno ? 0 : -1} aria-multiline="true" aria-label={etiqueta} aria-invalid={invalido}
    data-ayuda={ayuda} oninput={cambio} onpaste={pegar} onclick={(e) => e.preventDefault()} onkeydown={() => {}}></div>
</div>

<style>
  .rico { display: flex; flex-direction: column; height: 100%; overflow: hidden; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); }
  .rico:focus-within { outline: 2px solid var(--acento); outline-offset: -1px; }
  .invalido { box-shadow: 0 0 0 1px var(--error); }
  .apagado { opacity: 0.6; }
  .barra { display: flex; flex: none; flex-wrap: wrap; gap: 1px; padding: 3px; border-bottom: 1px solid var(--linea); }
  .barra button { display: grid; place-items: center; width: 26px; height: 24px; padding: 0; border: 0; border-radius: 3px; background: none; cursor: pointer; }
  .barra button:hover:not(:disabled) { background: var(--resalte); }
  .barra input { width: 26px; height: 24px; padding: 2px; border: 0; background: none; }
  .hoja { flex: 1; min-height: 0; overflow: auto; padding: 8px 10px; outline: none; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
  .hoja:empty::before { content: attr(data-ayuda); color: var(--tenue); }
  .hoja :global(:is(p, ul, ol, h1, h2, h3)) { margin: 0 0 6px; }
  .hoja :global(:is(ul, ol)) { padding-left: 24px; }
</style>
