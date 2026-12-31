<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { ide } from './estado.svelte'

  let { alCerrar }: { alCerrar: () => void } = $props()
  let nombre = $state('')
  const repetido = $derived(ide.proyecto?.plantillas?.some((p) => p.nombre.toLowerCase() === nombre.trim().toLowerCase()))
  function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!nombre.trim()) return
    ide.guardarPlantilla(nombre.trim())
    alCerrar()
  }
</script>

<Dialogo titulo="Guardar como control propio" ancho="440px" {alCerrar}>
  <form onsubmit={guardar}>
    <label>Nombre<input class="campo" id="nombre-plantilla" bind:value={nombre} maxlength="40" required {@attach enfocar} placeholder="Por ejemplo, Dirección completa" /></label>
    <p>{repetido ? 'Ya existe uno con ese nombre: se sustituirá.' : 'Aparecerá en «Mis controles», en la caja de herramientas, con sus propiedades y sus acciones.'}</p>
    <button class="btn principal">Guardar</button>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 14px; padding: 20px; }
  label { display: grid; gap: 4px; font-weight: 500; }
  label input { font-weight: 400; }
  p { color: var(--tenue); }
  .btn { justify-self: end; }
</style>
