<script lang="ts">
  import { avisos } from './avisos.svelte'
  import Dialogo from './Dialogo.svelte'
</script>

{#if avisos.pregunta}
  {const p = $derived(avisos.pregunta)}
  <div class="encima">
    <Dialogo titulo={p.titulo} ancho="420px" alCerrar={() => p.responder(false)}>
      <div class="pregunta">
        <p>{p.texto}</p>
        <div class="botones">
          {#if !p.soloAviso}<button class="btn" onclick={() => p.responder(false)}>Cancelar</button>{/if}
          <button class={['btn', p.peligro ? 'peligro' : 'principal']} onclick={() => p.responder(true)}>{p.aceptar}</button>
        </div>
      </div>
    </Dialogo>
  </div>
{/if}
<div class="nota" role="status" aria-live="polite">
  {#if avisos.nota}
    <div class={avisos.nota.tipo}>
      <span>{avisos.nota.texto}</span>
      <button class="cerrar" onclick={() => (avisos.nota = null)} aria-label="Cerrar aviso">×</button>
    </div>
  {/if}
</div>

<style>
  .encima { position: relative; z-index: 90; }
  .pregunta { padding: 20px; }
  .pregunta p { white-space: pre-line; overflow-wrap: anywhere; }
  .botones { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
  .nota { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 100; max-width: min(620px, calc(100vw - 32px)); }
  .nota > div {
    display: flex; align-items: center; gap: 12px; padding: 6px 6px 6px 16px; border-radius: 6px; border: 1px solid var(--exito);
    background: var(--superficie); color: var(--exito); box-shadow: 0 6px 24px rgb(0 0 0 / 0.2); overflow-wrap: anywhere;
  }
  .nota > .error { border-color: var(--error); color: var(--error); }
</style>
