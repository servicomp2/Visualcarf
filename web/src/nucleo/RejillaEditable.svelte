<script lang="ts">
  import { tick } from 'svelte'
  import { datos, mensajeError, mostrar } from './api'
  import Combo from './Combo.svelte'
  import { POR_PAGINA, type Detalle, type FilaDetalle } from './detalle.svelte'
  import { estilo } from './formato'
  import Icono from './Icono.svelte'
  import type { ColumnaRejilla, Control, Tabla, Valor } from './modelo'

  interface Props {
    control: Control
    detalle: Detalle
    tablas: Tabla[]
    refresco?: number
    /** Se avisa de cada cambio que queda por guardar con el formulario. */
    alCambiar?: () => void
    /** Se ha guardado algo directamente en la base. */
    alGuardar?: () => void
    alElegir?: (f: FilaDetalle) => void
    alBuscar?: () => void
    preguntar?: () => Promise<boolean>
    puede?: { crear: boolean; cambiar: boolean; eliminar: boolean }
  }
  let { control: c, detalle: d, tablas, refresco = 0, alCambiar, alGuardar, alElegir, alBuscar, preguntar, puede = { crear: true, cambiar: true, eliminar: true } }: Props = $props()

  let cuerpo = $state<HTMLElement>()
  let guardando = new Set<number>()
  /** Lo que se teclea se respeta hasta salir de la celda: «10,0» puede acabar siendo «10,05». */
  let escrito = $state<{ n: number; campo: string; texto: string } | null>(null)
  const COMA = (1.5).toLocaleString().charAt(1)
  const deNumero = (v: Valor) => { const s = String(v ?? ''); return (s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace('.', COMA) }
  const aDecimal = (s: string) => (s.includes(',') ? s.replaceAll('.', '').replace(',', '.') : s).trim()
  const paginas = $derived(d.enlazado ? 1 : Math.max(1, Math.ceil(d.total / POR_PAGINA)))
  const numerica = (k: ColumnaRejilla) => !k.relacion && (['entero', 'decimal'].includes(d.tipo(k.campo) ?? '') || (!!k.formula && !d.tipo(k.campo)))
  const fija = (k: ColumnaRejilla) => !!k.formula || !!k.soloLectura || !!d.tabla?.columnas.find((o) => o.nombre === k.campo)?.automatica
  const agregar = $derived(c.activo && !c.sinAgregar && puede.crear && !!d.tabla)
  const bloqueada = (f: FilaDetalle) => !c.activo || (f.original !== null && !puede.cambiar)

  async function poner(f: FilaDetalle, campo: string, v: Valor) {
    try {
      await d.cambiar(f, campo, v)
    } catch (e) {
      f.error = mensajeError(e)
    }
    alCambiar?.()
  }
  function elegir(f: FilaDetalle) {
    if (d.elegida === f.n) return
    d.elegida = f.n
    alElegir?.(f)
  }
  async function nueva() {
    d.agregar()
    await tick()
    enfocar(d.filas.length - 1, 0)
  }
  function enfocar(fila: number, columna: number) {
    const l = cuerpo?.children[fila]?.querySelectorAll<HTMLElement>('td[data-columna]')
    const celdas = [...(l ?? [])].slice(columna).concat([...(l ?? [])])
    for (const t of celdas) {
      const e = t.querySelector<HTMLInputElement>('input:not(:disabled):not([readonly])')
      if (!e) continue
      e.focus()
      if (e.type === 'text') e.select()
      return
    }
  }
  function tecla(e: KeyboardEvent, i: number, k: number) {
    if (e.key === 'Enter' && i === d.filas.length - 1 && agregar) nueva()
    else if (e.key === 'Enter' || (e.key === 'ArrowDown' && (e.target as HTMLInputElement).type === 'text')) enfocar(i + 1, k)
    else if (e.key === 'ArrowUp' && (e.target as HTMLInputElement).type === 'text') enfocar(i - 1, k)
    else return
    e.preventDefault()
  }
  /** Sin formulario que las guarde, cada fila se guarda al salir de ella. */
  async function salir(e: FocusEvent, f: FilaDetalle) {
    const tr = e.currentTarget as HTMLElement
    if (d.enlazado || tr.contains(e.relatedTarget as Node | null)) return
    await tick()
    if (!f.tocada || guardando.has(f.n) || !d.filas.some((o) => o.n === f.n)) return
    guardando.add(f.n)
    try {
      // Si se volvió a la fila mientras se guardaba y ya se ha salido otra vez, queda algo por guardar.
      do await d.guardarFila(datos, f)
      while (f.tocada && !tr.contains(document.activeElement))
      alGuardar?.()
    } catch (x) {
      f.error = mensajeError(x)
    } finally {
      guardando.delete(f.n)
    }
  }
  async function quitar(f: FilaDetalle) {
    if (d.enlazado || !f.original) {
      d.quitar(f)
      return alCambiar?.()
    }
    if (preguntar && !(await preguntar())) return
    try {
      await d.borrarFila(datos, f)
      alGuardar?.()
    } catch (x) {
      f.error = mensajeError(x)
    }
  }
  const texto = (e: Event) => (e.currentTarget as HTMLInputElement).value
</script>

<div class="editable">
  {#if c.buscador && !d.enlazado}
    <input class="campo buscar" type="search" placeholder="Buscar" aria-label="Buscar" bind:value={d.buscar} oninput={() => { d.pagina = 0; alBuscar?.() }} />
  {/if}
  <div class="marco" style={estilo(c.aspecto, c.cursor)}>
    <table>
      <thead><tr>
        {#each d.columnas as k (k.campo)}<th class={{ num: numerica(k) }} style:width={k.ancho ? `${k.ancho}px` : undefined}>{k.titulo}</th>{/each}
        <th class="accion"><span class="oculto">Quitar</span></th>
      </tr></thead>
      <tbody bind:this={cuerpo}>
        {#each d.filas as f, i (f.n)}
          <tr class={{ elegida: d.elegida === f.n, mala: !!f.error, nueva: !f.original }} title={f.error || null} onfocusin={() => elegir(f)} onfocusout={(e) => salir(e, f)}>
            {#each d.columnas as k, j (k.campo)}
              {const v = $derived(d.valor(f, k))}
              {const tipo = $derived(d.tipo(k.campo))}
              {const etiqueta = $derived(`${k.titulo}, fila ${i + 1}`)}
              {const quieta = $derived(bloqueada(f) || fija(k))}
              <td data-columna={k.campo} class={{ num: numerica(k), quieta }} onkeydown={(e) => tecla(e, i, j)}>
                {#if tipo === 'booleano'}
                  <input type="checkbox" aria-label={etiqueta} checked={v === true} disabled={quieta} onchange={(e) => poner(f, k.campo, e.currentTarget.checked)} />
                {:else if k.relacion}
                  <Combo celda valor={v} {tablas} relacion={k.relacion} {refresco} {etiqueta} soloLectura={quieta} alCambiar={(n) => poner(f, k.campo, n)} />
                {:else if tipo === 'fecha' || tipo === 'fecha_hora'}
                  <input data-vacia={v ? undefined : ''} type={tipo === 'fecha' ? 'date' : 'datetime-local'} aria-label={etiqueta} value={String(v ?? '').replace(' ', 'T').slice(0, tipo === 'fecha' ? 10 : 16)} readonly={quieta} onchange={(e) => poner(f, k.campo, texto(e) || null)} />
                {:else if quieta}
                  <input type="text" aria-label={etiqueta} readonly value={numerica(k) ? mostrar(v, 'decimal') : mostrar(v, tipo)} />
                {:else}
                  <input type="text" aria-label={etiqueta} inputmode={numerica(k) ? 'decimal' : undefined} value={escrito?.n === f.n && escrito.campo === k.campo ? escrito.texto : numerica(k) ? deNumero(v) : String(v ?? '')}
                    onblur={() => (escrito = null)}
                    oninput={(e) => { const s = texto(e); escrito = { n: f.n, campo: k.campo, texto: s }; poner(f, k.campo, (numerica(k) ? aDecimal(s) : s) || null) }} />
                {/if}
              </td>
            {/each}
            <td class="accion">
              {#if c.activo && !c.sinBorrar && (puede.eliminar || !f.original)}<button type="button" title="Quitar la fila" aria-label="Quitar la fila {i + 1}" onclick={() => quitar(f)}><Icono nombre="eliminar" medida={14} /></button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if d.error}<p class="error">{d.error}</p>
    {:else if !d.tabla}<p>{c.tabla ? `La tabla «${c.tabla}» no existe.` : 'Elige una tabla en las propiedades.'}</p>
    {:else if !d.filas.length}<p>{d.buscar ? 'Ningún registro coincide con la búsqueda.' : 'Todavía no hay filas.'}</p>{/if}
  </div>
  <div class="pie">
    {#if agregar}<button class="btn" type="button" onclick={nueva}>Agregar fila</button>{/if}
    <span>{d.filas.find((f) => f.error)?.error ?? ''}</span>
    {#if paginas > 1}
      <span class="paginas">
        <button class="btn" disabled={d.pagina === 0} onclick={() => { d.pagina--; alBuscar?.() }}>Anterior</button>
        {d.pagina + 1} de {paginas}
        <button class="btn" disabled={d.pagina + 1 >= paginas} onclick={() => { d.pagina++; alBuscar?.() }}>Siguiente</button>
      </span>
    {/if}
  </div>
</div>

<style>
  .editable { display: flex; flex-direction: column; gap: 6px; height: 100%; }
  .buscar { flex: none; max-width: 320px; }
  .marco { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  table { width: 100%; border-collapse: separate; border-spacing: 0; }
  th { position: sticky; top: 0; z-index: 1; padding: 7px 10px; background: var(--fondo); border-bottom: 1px solid var(--linea); border-right: 1px solid var(--linea); font-weight: 500; text-align: left; white-space: nowrap; }
  td { height: 32px; min-width: 84px; padding: 0; border-bottom: 1px solid var(--linea); border-right: 1px solid var(--linea); }
  td > input:not([type='checkbox']) { width: 100%; height: 31px; padding: 0 10px; border: 0; outline: none; background: none; color: inherit; font: inherit; text-align: inherit; }
  td > input[type='checkbox'] { display: block; width: 16px; height: 16px; margin: 0 auto; }
  td:focus-within { box-shadow: inset 0 0 0 2px var(--acento); }
  td.quieta { background: color-mix(in srgb, var(--fondo) 60%, transparent); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.elegida td { background: var(--resalte); }
  tr.mala td { background: color-mix(in srgb, var(--error) 14%, var(--superficie)); }
  .accion { width: 32px; min-width: 32px; border-right: 0; text-align: center; }
  .accion button { padding: 5px; border: 0; background: none; color: var(--tenue); cursor: pointer; }
  .accion button:hover { color: var(--error); }
  p { padding: 20px; text-align: center; color: var(--tenue); }
  p.error, .pie > span:not(.paginas) { color: var(--error); }
  .pie { display: flex; align-items: center; gap: 10px; min-height: 28px; font-size: 13px; }
  .paginas { display: flex; align-items: center; gap: 8px; margin-left: auto; color: var(--tenue); }
  .oculto { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
</style>
