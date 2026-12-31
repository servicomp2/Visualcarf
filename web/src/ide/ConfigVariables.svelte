<script lang="ts">
  import Icono from '../nucleo/Icono.svelte'
  import { ide } from './estado.svelte'

  const lista = $derived(ide.proyecto!.variables ?? [])
  let error = $state('')

  function nombrar(i: number, e: Event & { currentTarget: HTMLInputElement }) {
    const n = e.currentTarget.value.trim()
    const antes = lista[i].nombre
    if (n === antes) return
    error = !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) ? 'Usa letras y números, sin espacios.' : lista.some((v, k) => k !== i && v.nombre.toLowerCase() === n.toLowerCase()) ? 'Ese nombre ya está en uso.' : ''
    if (error) e.currentTarget.value = antes
    else ide.renombrarGlobal(antes, n)
  }
  function anadir() {
    let n = 1
    while (lista.some((v) => v.nombre === `variable${n}`)) n++
    ide.cambiar(() => (ide.proyecto!.variables = [...lista, { nombre: `variable${n}`, inicial: '' }]))
  }
</script>

<p>Guardan un dato que comparten todas las ventanas mientras la aplicación está abierta. Se citan con un signo delante: {'{$nombre}'}.</p>
{#if lista.length}
  <table>
    <thead><tr><th>Nombre</th><th>Valor al empezar</th><th></th></tr></thead>
    <tbody>
      {#each lista as v, i (i)}
        <tr>
          <td><input class="campo" aria-label="Nombre de la variable {i + 1}" value={v.nombre} onchange={(e) => nombrar(i, e)} /></td>
          <td><input class="campo" aria-label="Valor inicial de {v.nombre}" value={v.inicial} oninput={(e) => { const t = e.currentTarget.value; ide.cambiar(() => (ide.proyecto!.variables![i].inicial = t), `variable.${i}`) }} /></td>
          <td><button title="Quitar" aria-label="Quitar {v.nombre}" onclick={() => ide.cambiar(() => ide.proyecto!.variables!.splice(i, 1))}><Icono nombre="cerrar" medida={12} /></button></td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
<button class="btn" onclick={anadir}><Icono nombre="mas" />Añadir variable</button>

<style>
  p { color: var(--tenue); font-size: 13px; }
  p.error { color: var(--error); }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 4px; color: var(--tenue); font-weight: 500; text-align: left; }
  td { padding: 3px 4px; }
  td .campo { width: 100%; }
  td button { padding: 6px; border: 0; background: none; cursor: pointer; }
  .btn { justify-self: start; }
</style>
