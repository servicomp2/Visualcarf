<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { depuracion as d } from './depuracion.svelte'
  import { ide } from './estado.svelte'
  import { ACCIONES } from './logica'

  let consulta = $state('')
  const accion = $derived(ACCIONES.flatMap(([, l]) => l).find(([k]) => k === d.parada?.tipo)?.[1] ?? '')
  function consultar(e: SubmitEvent) {
    e.preventDefault()
    const t = consulta.trim()
    // «{total}», «total * 2» o una fórmula completa.
    if (t) d.pedir('evaluar', t.startsWith('=') ? t : /^[$\p{L}_][\p{L}\p{N}_.]*$/u.test(t) ? `={${t}}` : `=${t}`)
  }
</script>

<div class="depuracion">
  <section class="datos" aria-label="Datos">
    {#if d.parada}
      <p class="donde"><Icono nombre="pausa" medida={14} />Antes de {d.donde?.n}: <b>{accion}</b> <span>{d.parada.donde}</span></p>
      <table>
        <tbody>{#each d.parada.datos as v (v.nombre)}<tr><th>{v.nombre}</th><td>{v.valor}</td></tr>{:else}<tr><td>No hay datos en este momento.</td></tr>{/each}</tbody>
      </table>
    {:else}
      <p>{d.activa ? 'La aplicación está en marcha. Pulsa el punto rojo junto a una acción para que se detenga en ella.' : ide.probando ? 'Se está ejecutando sin depurar.' : 'Pulsa el punto junto a una acción para detenerte en ella y ejecuta con F5.'}</p>
    {/if}
  </section>
  <section aria-label="Consultas">
    <form onsubmit={consultar}>
      <input class="campo" aria-label="Consultar un dato o una fórmula" placeholder="Consultar: {'{total}'} * 2" bind:value={consulta} disabled={!d.parada} />
      <button class="btn" disabled={!d.parada}>Ver</button>
    </form>
    {#each d.consultas as c (c.texto)}<p class="consulta"><code>{c.texto}</code><b>{c.valor}</b></p>{/each}
  </section>
  <section class="salida" aria-label="Salida">
    {#each d.notas as n (n.n)}<p class={n.tipo}><Icono nombre={n.tipo === 'error' ? 'error' : 'informacion'} medida={14} /><time>{n.hora}</time>{#if n.donde}<b>{n.donde}</b>{/if}<span>{n.texto}</span></p>
    {:else}<p>Aquí aparecen los avisos y los errores de la aplicación.</p>{/each}
  </section>
</div>

<style>
  .depuracion { display: grid; grid-template-columns: 5fr 3fr 4fr; min-height: 0; overflow: hidden !important; }
  section { min-width: 0; overflow: auto; border-right: 1px solid var(--linea); }
  p { display: flex; align-items: center; gap: 6px; padding: 5px 10px; color: var(--tenue); }
  .donde { position: sticky; top: 0; background: color-mix(in srgb, var(--i-ambar) 22%, var(--superficie)); color: var(--texto); }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 3px 10px; border-bottom: 1px solid var(--linea); font-weight: 400; text-align: left; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
  th { width: 40%; color: var(--acento); }
  form { display: flex; gap: 4px; padding: 6px; }
  form .campo { flex: 1; min-width: 0; min-height: 28px; }
  form .btn { min-height: 28px; }
  .consulta { justify-content: space-between; color: var(--texto); }
  .salida p { align-items: baseline; user-select: text; -webkit-user-select: text; }
  .salida .error { color: var(--error); }
  time { flex: none; color: var(--tenue); font-size: 12px; }
</style>
