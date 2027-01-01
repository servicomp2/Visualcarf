<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { mensajeError, type Filtro } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { MOTORES, type Conexion } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  let { tabla, filtro, alCerrar }: { tabla?: string; filtro?: Filtro; alCerrar: () => void } = $props()
  const t = $derived(ide.tablas.find((t) => t.nombre === tabla))
  // svelte-ignore state_referenced_locally
  let formato = $state<'excel' | 'csv' | 'sql'>(tabla ? 'excel' : 'sql')
  let separador = $state(';')
  // svelte-ignore state_referenced_locally
  let solo = $state(!!filtro?.buscar || !!filtro?.condiciones?.length)
  // svelte-ignore state_referenced_locally
  const filtrado = solo
  let motor = $state<Conexion['motor']>(ide.proyecto!.conexion!.motor)
  let que = $state<'todo' | 'estructura' | 'registros'>('todo')
  // svelte-ignore state_referenced_locally
  let tablas = $state(tabla ? [tabla] : ide.propias.map((t) => t.nombre))
  let error = $state('')
  let ocupado = $state(false)

  async function exportar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    ocupado = true
    const f: Filtro = solo ? (filtro ?? {}) : { orden: filtro?.orden ?? null, descendente: filtro?.descendente ?? false }
    const salida = formato === 'sql'
      ? { que: 'sql', tablas: $state.snapshot(tablas), motor, estructura: que !== 'registros', registros: que !== 'estructura' }
      : formato === 'csv' ? { que: 'csv', tabla, filtro: f, separador } : { que: 'excel', tabla, filtro: f }
    try {
      const ruta = await invoke<string | null>('exportar_datos', { nombre: tabla ?? ide.proyecto!.nombre, salida })
      if (ruta) {
        notar(`Guardado en ${ruta}`)
        alCerrar()
      }
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
</script>

<Dialogo titulo={tabla ? `Exportar «${tabla}»` : 'Exportar la base de datos'} ancho="480px" {alCerrar}>
  <form onsubmit={exportar}>
    {#if tabla}
      <label>Formato
        <select class="campo" id="exportar-formato" bind:value={formato}>
          <option value="excel">Hoja de cálculo de Excel (.xlsx)</option><option value="csv">Texto separado (.csv)</option>{#if !t?.vista}<option value="sql">Órdenes SQL (.sql)</option>{/if}
        </select>
      </label>
    {/if}
    {#if formato === 'csv'}
      <label>Separador
        <select class="campo" id="exportar-separador" bind:value={separador}><option value=";">Punto y coma, como Excel en español</option><option value=",">Coma, con punto decimal</option></select>
      </label>
    {/if}
    {#if formato === 'sql'}
      <label>Para
        <select class="campo" id="exportar-motor" bind:value={motor}>{#each Object.entries(MOTORES) as [k, m] (k)}<option value={k}>{m.nombre}</option>{/each}</select>
      </label>
      <label>Qué se guarda
        <select class="campo" bind:value={que}><option value="todo">Estructura y registros</option><option value="estructura">Solo la estructura</option><option value="registros">Solo los registros</option></select>
      </label>
      {#if !tabla}
        <fieldset>
          <legend>Tablas <button type="button" onclick={() => (tablas = tablas.length ? [] : ide.propias.map((t) => t.nombre))}>{tablas.length ? 'Ninguna' : 'Todas'}</button></legend>
          <div class="lista">{#each ide.propias as o (o.nombre)}<label><input type="checkbox" value={o.nombre} bind:group={tablas} />{o.nombre}</label>{/each}</div>
        </fieldset>
      {/if}
    {:else if filtrado}
      <label class="marca"><input type="checkbox" bind:checked={solo} />Solo los registros filtrados</label>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="botones">
      <button type="button" class="btn" onclick={alCerrar}>Cancelar</button>
      <button class="btn principal" disabled={ocupado || (formato === 'sql' && !tablas.length)}>{ocupado ? 'Exportando…' : 'Exportar'}</button>
    </div>
  </form>
</Dialogo>

<style>
  form { display: grid; gap: 14px; padding: 20px; }
  form > label:not(.marca) { display: grid; gap: 4px; font-weight: 500; }
  .campo { font-weight: 400; }
  .marca, .lista label { display: flex; align-items: center; gap: 8px; }
  fieldset { margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 6px; font-weight: 500; }
  legend button { border: 0; background: none; color: var(--acento); cursor: pointer; }
  .lista { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; max-height: 190px; padding: 10px; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); }
  .botones { display: flex; justify-content: end; gap: 8px; }
</style>
