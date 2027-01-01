<script lang="ts">
  import { preguntar } from '../nucleo/avisos.svelte'
  import { claveDe } from '../nucleo/api'
  import Icono from '../nucleo/Icono.svelte'
  import type { AlBorrar, Columna, Tabla, Tipo } from '../nucleo/modelo'
  import { ide } from './estado.svelte'
  import { cambiarBase, columnaVacia, nombreTipo, renombrarColumna, TIPOS } from './tablas'
  import MedidaDecimal from './MedidaDecimal.svelte'
  import ValorPorDefecto from './ValorPorDefecto.svelte'

  let { tabla }: { tabla: Tabla } = $props()
  const AL_BORRAR: [AlBorrar, string][] = [['impedir', 'No dejar'], ['cascada', 'Borrarlo también'], ['vaciar', 'Dejarlo sin relación']]

  let ocupado = $state(false)
  /** Si algo falla, los campos vuelven a enseñar lo que hay en la base. */
  let intento = $state(0)
  let nuevo = $state<Columna>(columnaVacia())
  let paraIndice = $state<string[]>([])
  let sinRepetir = $state(false)

  async function una(tarea: () => Promise<boolean>) {
    ocupado = true
    const bien = await tarea()
    ocupado = false
    if (!bien) intento++
    return bien
  }
  const hacer = (orden: string, datos: Record<string, unknown>, despues?: () => void) => una(() => cambiarBase(orden, { tabla: tabla.nombre, ...datos }, despues))

  const cambiar = (c: Columna, v: Partial<Columna>) => hacer('columna_cambiar', { nombre: c.nombre, columna: { ...$state.snapshot(c), ...v } })
  async function cambiarTipo(c: Columna, tipo: Tipo) {
    const seguro = await preguntar('Cambiar el tipo', `«${c.nombre}» pasará a ser ${TIPOS.find(([t]) => t === tipo)![1].toLowerCase()}. Si algún registro tiene un valor que no sirve, no se cambia nada.`, 'Cambiar')
    if (seguro) await cambiar(c, { tipo, predeterminado: null })
    else intento++
  }
  const unico = (c: Columna) => tabla.indices?.find((i) => i.unico && !i.especial && i.columnas.length === 1 && i.columnas[0] === c.nombre)
  const ponerUnico = (c: Columna, si: boolean) => (si ? hacer('indice_crear', { columnas: [c.nombre], unico: true }) : hacer('indice_eliminar', { nombre: unico(c)!.nombre }))
  function renombrar(c: Columna, e: Event & { currentTarget: HTMLInputElement }) {
    const otro = e.currentTarget.value.trim()
    if (!otro || otro === c.nombre) return void (e.currentTarget.value = c.nombre)
    una(() => renombrarColumna(tabla.nombre, c.nombre, otro))
  }
  async function quitar(c: Columna) {
    if (await preguntar('Eliminar campo', `Se borrará «${c.nombre}» con todos sus datos. No se puede deshacer.`, 'Eliminar campo', true)) hacer('columna_eliminar', { columna: c.nombre })
  }
  function agregar(e: SubmitEvent) {
    e.preventDefault()
    hacer('columna_agregar', { columna: { ...$state.snapshot(nuevo), nombre: nuevo.nombre.trim() } }, () => (nuevo = columnaVacia()))
  }
  function relacionNueva(otra: string) {
    nuevo.referencia = otra || null
    const clave = claveDe(ide.tablas.find((t) => t.nombre === otra))
    if (clave) nuevo.tipo = clave.tipo
  }
  async function crearIndice(e: SubmitEvent) {
    e.preventDefault()
    if (await hacer('indice_crear', { columnas: $state.snapshot(paraIndice), unico: sinRepetir })) {
      paraIndice = []
      sinRepetir = false
    }
  }
  const entrantes = $derived(ide.propias.flatMap((t) => t.columnas.filter((c) => c.referencia === tabla.nombre).map((c) => ({ tabla: t.nombre, campo: c.nombre }))))
</script>

{#snippet destinos()}<option value="">—</option>{#each ide.propias as t (t.nombre)}<option>{t.nombre}</option>{/each}{/snippet}

<div class="estructura">
  <form onsubmit={agregar}>
    <table>
      <thead><tr><th>Campo</th><th>Tipo</th><th>Obligatorio</th><th>Sin repetir</th><th>Por defecto</th><th>Relación con</th><th title="Qué pasa al borrar el registro relacionado">Al borrarlo</th><th></th></tr></thead>
      {#key intento}
        <tbody>
          {#each tabla.columnas as c (c.nombre)}
            <tr>
              <td><input class="campo" aria-label="Nombre del campo {c.nombre}" value={c.nombre} disabled={ocupado} onchange={(e) => renombrar(c, e)} /></td>
              <td>
                {#if c.clave}<span class="fijo"><Icono nombre="candado" medida={14} />{c.automatica ? 'Se numera sola' : nombreTipo(c)}</span>
                {:else}
                  <select class="campo" aria-label="Tipo de {c.nombre}" disabled={ocupado || !!c.referencia} value={c.tipo} onchange={(e) => cambiarTipo(c, e.currentTarget.value as Tipo)}>
                    {#each TIPOS as [v, t] (v)}<option value={v}>{t}</option>{/each}{#if c.tipo === 'otro'}<option value="otro">{c.nativo}</option>{/if}
                  </select>
                  {#if c.tipo === 'decimal'}<MedidaDecimal columna={c} etiqueta={c.nombre} activo={!ocupado && !c.referencia} alCambiar={(nativo) => cambiar(c, { nativo })} />{/if}
                {/if}
              </td>
              <td class="centro"><input type="checkbox" aria-label="{c.nombre}: obligatorio" checked={c.obligatoria || c.clave} disabled={c.clave || ocupado} onchange={(e) => cambiar(c, { obligatoria: e.currentTarget.checked })} /></td>
              <td class="centro"><input type="checkbox" aria-label="{c.nombre}: sin repetir" checked={c.clave || !!unico(c)} disabled={c.clave || ocupado} onchange={(e) => ponerUnico(c, e.currentTarget.checked)} /></td>
              <td><ValorPorDefecto columna={c} etiqueta="Valor por defecto de {c.nombre}" activo={!ocupado} alCambiar={(p) => cambiar(c, { predeterminado: p })} /></td>
              <td><select class="campo" aria-label="Relación de {c.nombre}" value={c.referencia ?? ''} disabled={c.clave || ocupado} onchange={(e) => hacer('columna_relacionar', { columna: c.nombre, con: e.currentTarget.value || null, alBorrar: c.al_borrar ?? 'impedir' })}>{@render destinos()}</select></td>
              <td>{#if c.referencia}<select class="campo" aria-label="Al borrar el relacionado de {c.nombre}" value={c.al_borrar ?? 'impedir'} disabled={ocupado} onchange={(e) => hacer('columna_relacionar', { columna: c.nombre, con: c.referencia, alBorrar: e.currentTarget.value })}>{#each AL_BORRAR as [k, t] (k)}{#if k !== 'vaciar' || !c.obligatoria}<option value={k}>{t}</option>{/if}{/each}</select>{/if}</td>
              <td><button type="button" class="cerrar" aria-label="Eliminar campo {c.nombre}" disabled={c.clave || ocupado} onclick={() => quitar(c)}>×</button></td>
            </tr>
          {/each}
          <tr class="otro">
            <td><input class="campo" aria-label="Campo nuevo" placeholder="Campo nuevo" bind:value={nuevo.nombre} required /></td>
            <td><select class="campo" aria-label="Tipo" bind:value={nuevo.tipo} disabled={!!nuevo.referencia} onchange={() => (nuevo.predeterminado = null)}>{#each TIPOS as [v, t] (v)}<option value={v}>{t}</option>{/each}</select>{#if nuevo.tipo === 'decimal'}<MedidaDecimal columna={nuevo} etiqueta="Campo nuevo" alCambiar={(n) => (nuevo.nativo = n)} />{/if}</td>
            <td class="centro"><input type="checkbox" aria-label="Obligatorio" bind:checked={nuevo.obligatoria} /></td>
            <td></td>
            <td><ValorPorDefecto columna={nuevo} etiqueta="Valor por defecto" alCambiar={(p) => (nuevo.predeterminado = p)} /></td>
            <td><select class="campo" aria-label="Se relaciona con" value={nuevo.referencia ?? ''} onchange={(e) => relacionNueva(e.currentTarget.value)}>{@render destinos()}</select></td>
            <td colspan="2"><button class="btn" disabled={ocupado}>Añadir campo</button></td>
          </tr>
        </tbody>
      {/key}
    </table>
  </form>

  {#if entrantes.length}
    <h3>Tablas que dependen de esta</h3>
    <p>{#each entrantes as r, i (r.tabla + r.campo)}{i ? ', ' : ''}<button type="button" class="enlace" onclick={() => ide.mostrar({ que: 'tabla', nombre: r.tabla })}>{r.tabla}.{r.campo}</button>{/each}</p>
  {/if}

  <h3>Índices</h3>
  <p>Un índice acelera las búsquedas por sus campos. Sin repetir, tampoco deja guardar dos veces la misma combinación.</p>
  {#if tabla.indices?.length}
    <table class="indices">
      <thead><tr><th>Campos</th><th>Sin repetir</th><th>Nombre</th><th></th></tr></thead>
      <tbody>
        {#each tabla.indices as i (i.nombre)}
          <tr><td>{i.especial ? 'Propio de la base' : i.columnas.join(', ')}</td><td>{i.unico ? 'Sí' : 'No'}</td><td>{i.nombre}</td><td><button type="button" class="cerrar" aria-label="Eliminar índice {i.nombre}" disabled={ocupado} onclick={() => hacer('indice_eliminar', { nombre: i.nombre })}>×</button></td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  <form class="indice" onsubmit={crearIndice}>
    <fieldset>
      <legend>Índice nuevo, con los campos en este orden: {paraIndice.join(', ') || 'elige al menos uno'}</legend>
      {#each tabla.columnas.filter((c) => !c.clave && c.tipo !== 'texto_largo') as c (c.nombre)}
        <label><input type="checkbox" checked={paraIndice.includes(c.nombre)} onchange={(e) => (paraIndice = e.currentTarget.checked ? [...paraIndice, c.nombre] : paraIndice.filter((n) => n !== c.nombre))} />{c.nombre}</label>
      {/each}
    </fieldset>
    <label><input type="checkbox" bind:checked={sinRepetir} />Sin repetir</label>
    <button class="btn" disabled={ocupado || !paraIndice.length}>Crear índice</button>
  </form>
</div>

<style>
  .estructura { max-width: 1180px; }
  table { width: 100%; border-collapse: collapse; }
  .indices { width: auto; min-width: 520px; }
  th { padding: 6px 5px; border-bottom: 1px solid var(--linea); color: var(--tenue); font-weight: 500; text-align: left; white-space: nowrap; }
  td { min-width: 100px; padding: 4px 5px; border-bottom: 1px solid var(--linea); }
  td:first-child { min-width: 126px; }
  td:nth-child(2) { min-width: 146px; }
  td:last-child, .centro, .indices td { min-width: 0; }
  td .campo { min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
  td .btn { min-height: 28px; }
  .centro { text-align: center; }
  .fijo { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
  .otro td { border-bottom: 0; padding-top: 8px; }
  h3 { margin: 28px 0 6px; font-size: 15px; }
  p { margin-bottom: 8px; color: var(--tenue); font-size: 13px; }
  .enlace { padding: 0; border: 0; background: none; color: var(--acento); cursor: pointer; }
  .enlace:hover { text-decoration: underline; }
  .indice { display: flex; flex-wrap: wrap; align-items: end; gap: 16px; margin-top: 14px; }
  fieldset { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0; padding: 0; border: 0; }
  legend { padding: 0 0 6px; font-weight: 500; }
  label { display: flex; align-items: center; gap: 6px; }
  .cerrar:disabled { opacity: 0.3; cursor: default; }
</style>
