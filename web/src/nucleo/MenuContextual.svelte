<script lang="ts">
  import ListaMenu, { type Opcion } from './ListaMenu.svelte'

  interface Props {
    opciones: Opcion[]
    x: number
    y: number
    alElegir: (o: Opcion) => void
    alCerrar: () => void
  }
  let { opciones, x, y, alElegir, alCerrar }: Props = $props()
  let caja: HTMLElement
</script>

<svelte:window onpointerdown={(e) => { if (!caja.contains(e.target as Node)) alCerrar() }} onblur={alCerrar} onresize={alCerrar} />
<div class="contextual" bind:this={caja}><ListaMenu {opciones} {x} {y} {alCerrar} alElegir={(o) => { alCerrar(); alElegir(o) }} /></div>
