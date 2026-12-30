<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    titulo: string
    ancho?: string
    alCerrar: () => void
    children: Snippet
  }
  let { titulo, ancho = '460px', alCerrar, children }: Props = $props()
  let caja: HTMLElement
  const id = $props.id()

  $effect(() => {
    const previo = document.activeElement as HTMLElement | null
    const primero = caja.querySelector<HTMLElement>('[data-foco], .cuerpo :is(input, select, textarea, button):not(:disabled)')
    ;(primero ?? caja).focus()
    return () => previo?.focus?.()
  })

  function tecla(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      alCerrar()
    } else if (e.key === 'Tab') {
      const focos = [...caja.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]')].filter(
        (n) => !n.matches(':disabled') && n.offsetParent,
      )
      const borde = e.shiftKey ? focos[0] : focos[focos.length - 1]
      if (document.activeElement === borde || document.activeElement === caja) {
        e.preventDefault()
        ;(e.shiftKey ? focos[focos.length - 1] : focos[0])?.focus()
      }
    }
    e.stopPropagation()
  }
</script>

<div class="fondo-dialogo">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="dialogo" role="dialog" aria-modal="true" aria-labelledby={id} tabindex="-1" style:width={ancho} bind:this={caja} onkeydown={tecla}>
    <header>
      <h2 {id}>{titulo}</h2>
      <button class="cerrar" onclick={alCerrar} aria-label="Cerrar">×</button>
    </header>
    <div class="cuerpo">{@render children()}</div>
  </div>
</div>

<style>
  .cuerpo { overflow: auto; min-height: 0; }
</style>
