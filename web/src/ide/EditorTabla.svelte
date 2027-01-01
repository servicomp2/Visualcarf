<script lang="ts">
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import { enfocar } from '../nucleo/enfocar'
  import { detallesDe } from '../nucleo/generador'
  import Icono from '../nucleo/Icono.svelte'
  import type { Opcion } from '../nucleo/ListaMenu.svelte'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import type { Columna, Tabla } from '../nucleo/modelo'
  import { invoke } from '@tauri-apps/api/core'
  import DatosTabla from './DatosTabla.svelte'
  import { ide } from './estado.svelte'
  import EstructuraTabla from './EstructuraTabla.svelte'
  import { columnaVacia, duplicarTabla, eliminarTabla, pedirNombreTabla, TIPOS, vaciarTabla } from './tablas'
  import MedidaDecimal from './MedidaDecimal.svelte'
  import ValorPorDefecto from './ValorPorDefecto.svelte'

  let { tabla }: { tabla: Tabla | null } = $props()

  let nombre = $state('')
  let campos = $state<(Columna & { unico?: boolean })[]>([{ ...columnaVacia(), nombre: 'id', tipo: 'entero', clave: true, automatica: true }, columnaVacia()])
  let error = $state('')
  let ocupado = $state(false)
  let pestana = $state<'datos' | 'estructura'>('datos')
  let menu = $state<{ x: number; y: number } | null>(null)
  const hijas = $derived(tabla ? detallesDe(tabla, ide.propias) : [])
  let hija = $state('')

  async function crear(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    ocupado = true
    const buenos = $state.snapshot(campos).filter((c) => c.nombre.trim()).map((c) => ({ ...c, nombre: c.nombre.trim() }))
    const t: Tabla = {
      nombre: nombre.trim(),
      columnas: buenos.map(({ unico: _, ...c }) => c),
      indices: buenos.filter((c) => c.unico && !c.clave).map((c) => ({ nombre: '', columnas: [c.nombre], unico: true })),
    }
    try {
      await invoke('tabla_crear', { tabla: t })
      await ide.leerTablas()
      ide.mostrar({ que: 'tabla', nombre: t.nombre })
      notar(`Tabla «${t.nombre}» creada`)
    } catch (e) {
      error = mensajeError(e)
    } finally {
      ocupado = false
    }
  }
  /** Una relación guarda la clave de la otra tabla, así que comparte su tipo. */
  function relacionar(c: Columna, otra: string) {
    c.referencia = otra || null
    const clave = ide.tablas.find((t) => t.nombre === otra)?.columnas.find((k) => k.clave)
    if (clave) c.tipo = clave.tipo
    c.predeterminado = null
  }
  function hacerClave(c: Columna) {
    for (const o of campos) Object.assign(o, { clave: o === c, automatica: o === c && o.tipo === 'entero' })
  }
  const o = (id: string, texto: string, icono?: string): Opcion => ({ id, texto, icono, activo: true })
  const MAS: Opcion[] = [o('nombre', 'Cambiar el nombre…', 'editar'), o('duplicar', 'Duplicar…', 'copiar'), o('consulta', 'Consulta nueva con esta tabla', 'consulta'), o('s', '-'), o('vaciar', 'Vaciar…', 'papelera'), o('eliminar', 'Eliminar…', 'eliminar')]
  const hacer = (q: Opcion) => {
    const t = tabla!
    const que: Record<string, () => unknown> = { nombre: () => pedirNombreTabla(t), duplicar: () => duplicarTabla(t), consulta: () => ide.nuevaConsulta(t.nombre), vaciar: () => vaciarTabla(t), eliminar: () => eliminarTabla(t) }
    que[q.id]?.()
  }
</script>

<div class={['editor', { llena: tabla }]}>
  {#if !tabla}
    <form onsubmit={crear}>
      <h2>Tabla nueva</h2>
      <label class="nombre">Nombre<input class="campo" id="tabla-nombre" bind:value={nombre} required {@attach enfocar} placeholder="clientes" /></label>
      <table>
        <thead><tr><th>Campo</th><th>Tipo</th><th>Se relaciona con</th><th>Valor por defecto</th><th>Obligatorio</th><th>Sin repetir</th><th>Clave</th><th></th></tr></thead>
        <tbody>
          {#each campos as c, i (c)}
            <tr>
              <td><input class="campo" aria-label="Nombre del campo {i + 1}" bind:value={c.nombre} /></td>
              <td>
                <select class="campo" aria-label="Tipo" bind:value={c.tipo} disabled={!!c.referencia} onchange={() => { c.automatica = c.clave && c.tipo === 'entero'; c.predeterminado = null }}>{#each TIPOS as [v, t] (v)}<option value={v}>{t}</option>{/each}</select>
                {#if c.tipo === 'decimal'}<MedidaDecimal columna={c} etiqueta="Campo {i + 1}" alCambiar={(n) => (c.nativo = n)} />{/if}
              </td>
              <td>
                <select class="campo" aria-label="Se relaciona con" value={c.referencia ?? ''} disabled={c.clave} onchange={(e) => relacionar(c, e.currentTarget.value)}><option value="">—</option>{#each ide.propias as t (t.nombre)}<option>{t.nombre}</option>{/each}</select>
              </td>
              <td><ValorPorDefecto columna={c} etiqueta="Valor por defecto {i + 1}" alCambiar={(p) => (c.predeterminado = p)} /></td>
              <td class="centro"><input type="checkbox" aria-label="Obligatorio" bind:checked={c.obligatoria} disabled={c.clave} /></td>
              <td class="centro"><input type="checkbox" aria-label="Sin repetir" checked={c.clave || !!c.unico} onchange={(e) => (c.unico = e.currentTarget.checked)} disabled={c.clave} /></td>
              <td class="centro"><input type="radio" name="clave" aria-label="Clave" checked={c.clave} onchange={() => hacerClave(c)} /></td>
              <td><button type="button" class="cerrar" aria-label="Quitar campo {i + 1}" disabled={c.clave} onclick={() => campos.splice(i, 1)}>×</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="ayuda">La clave identifica cada registro. Si es un número entero, se numera sola.</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="botones">
        <button type="button" class="btn" onclick={() => campos.push(columnaVacia())}>Añadir campo</button>
        <button class="btn principal" disabled={ocupado}>Crear tabla</button>
      </div>
    </form>
  {:else}
    <header>
      <h2><Icono nombre={tabla.vista ? 'consulta' : 'tabla'} medida={20} />{tabla.nombre}</h2>
      {#if !tabla.vista}
        {#if hijas.length}
          <label class="hija">Con las líneas de<select class="campo" aria-label="Tabla de detalle" bind:value={hija}><option value="">Ninguna</option>{#each hijas as t (t.nombre)}<option>{t.nombre}</option>{/each}</select></label>
        {/if}
        <button class="btn principal" onclick={() => ide.generar(tabla!, hijas.find((t) => t.nombre === hija))}><Icono nombre="formulario" />Generar pantallas</button>
      {/if}
      <button class="btn" onclick={() => (ide.creandoInforme = { tabla: tabla!.nombre })}><Icono nombre="reporte" />Crear informe</button>
      {#if !tabla.vista}<button class="btn" aria-haspopup="menu" onclick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu = { x: r.right - 250, y: r.bottom + 2 } }}>Más ▾</button>{/if}
    </header>
    {#if tabla.vista}
      <p class="nota">Es una consulta de la base que no pertenece a este proyecto. Sus registros solo se pueden ver.</p>
    {:else}
      <div class="pestanas" role="tablist">
        <button role="tab" aria-selected={pestana === 'datos'} onclick={() => (pestana = 'datos')}>Registros</button>
        <button role="tab" aria-selected={pestana === 'estructura'} onclick={() => (pestana = 'estructura')}>Estructura</button>
      </div>
    {/if}
    {#if pestana === 'datos'}<div class="cuerpo"><DatosTabla {tabla} /></div>
    {:else}<div class="cuerpo rueda"><EstructuraTabla {tabla} /></div>{/if}
  {/if}
</div>
{#if menu}<MenuContextual x={menu.x} y={menu.y} opciones={MAS} alElegir={hacer} alCerrar={() => setTimeout(() => (menu = null))} />{/if}

<style>
  .editor { height: 100%; padding: 20px 24px; overflow: auto; }
  .llena { display: flex; flex-direction: column; padding-bottom: 8px; overflow: hidden; }
  form { max-width: 1060px; }
  header { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  h2 { font-size: 20px; }
  header h2 { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 160px; overflow: hidden; text-overflow: ellipsis; }
  .nombre { display: grid; gap: 4px; width: 300px; margin: 14px 0; font-weight: 500; }
  .nombre input { font-weight: 400; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 6px 8px; border-bottom: 1px solid var(--linea); color: var(--tenue); font-weight: 500; text-align: left; white-space: nowrap; }
  td { padding: 4px 8px; border-bottom: 1px solid var(--linea); }
  td .campo { min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
  .centro { text-align: center; }
  .ayuda { margin: 12px 0; color: var(--tenue); }
  .botones { display: flex; justify-content: space-between; margin-top: 16px; }
  .hija { display: flex; align-items: center; gap: 6px; font-size: 13px; white-space: nowrap; }
  .nota { margin-bottom: 10px; color: var(--tenue); font-size: 13px; }
  .pestanas { display: flex; flex: none; gap: 2px; margin-bottom: 12px; border-bottom: 1px solid var(--linea); }
  .pestanas button { padding: 6px 14px; border: 0; border-bottom: 2px solid transparent; background: none; cursor: pointer; }
  .pestanas button[aria-selected='true'] { border-color: var(--acento); color: var(--acento); font-weight: 500; }
  .cuerpo { flex: 1; min-height: 0; }
  .rueda { overflow: auto; }
  .error { margin: 0 0 12px; }
  .cerrar:disabled { opacity: 0.3; cursor: default; }
</style>
