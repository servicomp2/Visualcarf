<script lang="ts">
  import { ICONOS } from './iconos'

  let { nombre, medida = 16 }: { nombre: string; medida?: number } = $props()
</script>

<!-- Los dibujos son constantes del programa, no datos del proyecto. -->
<svg viewBox="0 0 16 16" width={medida} height={medida} aria-hidden="true">{@html ICONOS[nombre] ?? ''}</svg>

<style>
  svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.15; stroke-linecap: round; stroke-linejoin: round; }
  svg :global(.f) { fill: var(--i-azul); stroke: none; }
  svg :global(.g) { fill: color-mix(in srgb, var(--i-azul) 24%, transparent); }
  svg :global(.o) { fill: var(--i-ambar); stroke: none; }
  svg :global(.e) { fill: var(--i-rojo); stroke: none; }
  svg :global(.v) { fill: var(--i-verde); stroke: none; }
  svg :global(.b) { fill: var(--superficie); }
  svg :global(.n) { fill: currentColor; stroke: none; }
  svg :global(.l) { stroke: var(--i-azul); stroke-width: 1.5; }
  svg :global(.le) { stroke: var(--i-rojo); stroke-width: 1.7; }
  svg :global(.lv) { stroke: var(--i-verde); stroke-width: 1.7; }
  svg :global(.lb) { stroke: #fff; stroke-width: 1.5; }
</style>
