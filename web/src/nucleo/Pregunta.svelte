<script lang="ts">
  import { untrack } from 'svelte'
  import { aDecimal } from './acciones'
  import { cadena } from './decimal'
  import { OTRO_BOTON, type Pregunta } from './avisos.svelte'
  import Dialogo from './Dialogo.svelte'
  import Icono from './Icono.svelte'
  import { ICONO_CLASE } from './iconos'

  let { p }: { p: Pregunta } = $props()
  const e = $derived(p.entrada)
  let valor = $state(untrack(() => p.entrada?.inicial ?? ''))
  let error = $state('')
  const id = $props.id()

  function aceptar(ev: SubmitEvent) {
    ev.preventDefault()
    if (!e) return p.responder('')
    let v = e.tipo === 'contrasena' ? valor : valor.trim()
    if (!v) {
      if (e.obligatorio) return void (error = 'Este dato es obligatorio.')
    } else if (e.tipo === 'numero') {
      try {
        v = cadena(aDecimal(v))
      } catch {
        return void (error = 'Escribe un número.')
      }
    }
    p.responder(v)
  }
</script>

<div class="encima">
  <Dialogo titulo={p.titulo} ancho="420px" alCerrar={() => p.responder(null)}>
    <form class="hoja" onsubmit={aceptar} novalidate>
      <div class="texto">
        {#if p.clase}<span class={p.clase}><Icono nombre={ICONO_CLASE[p.clase]} medida={28} /></span>{/if}
        <p id="{id}-t">{p.texto}</p>
      </div>
      {#if e}
        {const comun = $derived({ class: 'campo', 'aria-labelledby': `${id}-t`, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-e` : undefined, 'data-foco': '' })}
        {#if e.tipo === 'lista'}
          <select {...comun} bind:value={valor}>
            <option value="">Elegir…</option>
            {#each e.opciones as o (o)}<option>{o}</option>{/each}
          </select>
        {:else if e.tipo === 'parrafo'}<textarea {...comun} rows="4" bind:value={valor}></textarea>
        {:else if e.tipo === 'fecha'}<input {...comun} data-vacia={valor ? undefined : ''} type="date" bind:value={valor} />
        {:else if e.tipo === 'contrasena'}<input {...comun} type="password" autocomplete="off" bind:value={valor} />
        {:else}<input {...comun} inputmode={e.tipo === 'numero' ? 'decimal' : undefined} autocomplete="off" bind:value={valor} />{/if}
        {#if error}<p class="fallo" id="{id}-e" role="alert">{error}</p>{/if}
      {/if}
      <div class="botones">
        {#if p.cancelar}<button type="button" class="btn" onclick={() => p.responder(null)}>{p.cancelar}</button>{/if}
        {#if p.otro}<button type="button" class="btn" onclick={() => p.responder(OTRO_BOTON)}>{p.otro}</button>{/if}
        <!-- En lo que no se puede deshacer, Intro no debe aceptar sin querer. -->
        <button class={['btn', p.peligro ? 'peligro' : 'principal']} data-foco={e || p.peligro ? undefined : ''}>{p.aceptar}</button>
      </div>
    </form>
  </Dialogo>
</div>

<style>
  .encima { position: relative; z-index: 90; }
  .hoja { display: grid; gap: 10px; padding: 20px; }
  .texto { display: flex; gap: 14px; align-items: flex-start; }
  .texto p { min-width: 0; align-self: center; white-space: pre-line; overflow-wrap: anywhere; }
  .texto span { flex: none; line-height: 0; }
  .exito { color: var(--exito); }
  .error { color: var(--error); }
  .aviso { color: var(--aviso); }
  .informacion, .pregunta { color: var(--acento); }
  .fallo { color: var(--error); font-size: 13px; }
  .botones { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 10px; }
</style>
