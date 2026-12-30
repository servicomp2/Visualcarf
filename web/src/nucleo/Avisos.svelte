<script lang="ts">
  import { avisos, quitarNota } from './avisos.svelte'
  import Icono from './Icono.svelte'
  import Pregunta from './Pregunta.svelte'
  import { ICONO_CLASE } from './iconos'
</script>

{#each avisos.preguntas.slice(0, 1) as p (p.n)}<Pregunta {p} />{/each}
<div class="nota" role="status" aria-live="polite">
  {#each avisos.notas as o (o.n)}
    <div class={o.tipo}>
      <Icono nombre={ICONO_CLASE[o.tipo]} />
      <span>{o.texto}</span>
      <button class="cerrar" onclick={() => quitarNota(o.n)} aria-label="Cerrar aviso">×</button>
    </div>
  {/each}
</div>

<style>
  /* Por debajo de las preguntas (90). No tapan lo que hay debajo: se puede pulsar a través de ellas, salvo en su botón de cerrar. */
  .nota { position: fixed; bottom: 16px; right: 16px; z-index: 85; display: grid; gap: 8px; justify-items: end; pointer-events: none; width: max-content; max-width: min(620px, calc(100vw - 32px)); }
  .nota > div {
    display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 14px; border-radius: 6px; border: 1px solid var(--tono);
    background: var(--superficie); color: var(--tono); box-shadow: 0 6px 24px rgb(0 0 0 / 0.2); overflow-wrap: anywhere;
  }
  .cerrar { pointer-events: auto; }
  .exito { --tono: var(--exito); }
  .error { --tono: var(--error); }
  .aviso { --tono: var(--aviso); }
  .informacion { --tono: var(--acento); }
</style>
