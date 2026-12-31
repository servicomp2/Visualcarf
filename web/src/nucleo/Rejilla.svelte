<script lang="ts">
  import { claveDe, datos, mensajeError, mostrar, type Filtro } from './api'
  import { estilo } from './formato'
  import type { ColumnaRejilla, Control, Fila, Tabla } from './modelo'

  interface Props {
    control: Control
    tablas: Tabla[]
    /** Al cambiar, se vuelven a leer los datos. */
    refresco: number
    alAbrir?: (fila: Fila) => void
    alElegir?: (fila: Fila) => void
    /** Sin él, todos los registros; con `null`, ninguno. */
    filtro?: Filtro | null
  }
  let { control, tablas, refresco, alAbrir, alElegir, filtro: fijo }: Props = $props()

  const POR_PAGINA = 50
  let buscar = $state('')
  let orden = $state<string | null>(null)
  let descendente = $state(false)
  let pagina = $state(0)
  let filas = $state.raw<Fila[]>([])
  let total = $state(0)
  let error = $state('')
  let nombres = $state.raw<Record<string, string>>({})
  let elegida = $state(-1)
  let turno = 0

  const tabla = $derived(tablas.find((t) => t.nombre === control.tabla))
  const columnas = $derived(control.columnas ?? [])
  const pedido = $derived(JSON.stringify(fijo))
  const relaciones = $derived(JSON.stringify(columnas.map((c) => [c.campo, c.relacion?.tabla, c.relacion?.mostrar])))
  const tipo = (campo: string) => tabla?.columnas.find((c) => c.nombre === campo)?.tipo
  const esNumero = (c: ColumnaRejilla) => !c.relacion && ['entero', 'decimal'].includes(tipo(c.campo) ?? '')
  const paginas = $derived(Math.max(1, Math.ceil(total / POR_PAGINA)))

  async function leer(nombre: string, filtro: object) {
    const mio = ++turno
    try {
      const r = await datos.listar(nombre, filtro)
      const mapa: Record<string, string> = {}
      const buscados = new Map<string, Promise<void>>()
      for (const c of columnas) {
        if (!c.relacion) continue
        const { tabla: otra, mostrar: campo } = c.relacion
        const tipoCampo = tablas.find((t) => t.nombre === otra)?.columnas.find((k) => k.nombre === campo)?.tipo
        for (const f of r.filas) {
          const v = f[c.campo]
          const k = `${c.campo}|${v}`
          if (v === null || buscados.has(k)) continue
          buscados.set(k, datos.obtener(otra, v).then((x) => void (mapa[k] = x ? mostrar(x[campo], tipoCampo) : String(v))))
        }
      }
      await Promise.all(buscados.values())
      if (mio !== turno) return
      filas = r.filas
      total = r.total
      nombres = mapa
      error = ''
      elegida = -1
      if (pagina > 0 && !r.filas.length) pagina = Math.max(0, Math.ceil(r.total / POR_PAGINA) - 1)
    } catch (e) {
      if (mio === turno) error = mensajeError(e)
    }
  }

  $effect(() => {
    void refresco
    void relaciones
    if (!tabla) return
    if (pedido === 'null') {
      turno++
      filas = []
      total = 0
      return
    }
    const nombre = tabla.nombre
    const filtro = { ...(pedido ? JSON.parse(pedido) : {}), buscar, orden, descendente, limite: POR_PAGINA, desplazamiento: pagina * POR_PAGINA }
    const espera = setTimeout(() => leer(nombre, filtro), buscar ? 200 : 0)
    return () => clearTimeout(espera)
  })

  function ordenar(campo: string) {
    descendente = orden === campo ? !descendente : false
    orden = campo
    pagina = 0
  }

  function tecla(e: KeyboardEvent, i: number) {
    const fila = e.currentTarget as HTMLElement
    if (e.key === 'Enter') alAbrir?.(filas[i])
    else if (e.key === 'ArrowDown') (fila.nextElementSibling as HTMLElement | null)?.focus()
    else if (e.key === 'ArrowUp') (fila.previousElementSibling as HTMLElement | null)?.focus()
    else return
    e.preventDefault()
  }
</script>

<div class="rejilla">
  {#if control.buscador}
    <input class="campo" type="search" placeholder="Buscar" aria-label="Buscar" bind:value={buscar} oninput={() => (pagina = 0)} />
  {/if}
  <div class="marco" style={estilo(control.aspecto, control.cursor)}>
    <table>
      <thead>
        <tr>
          {#each columnas as c (c.campo)}
            <th class={{ num: esNumero(c) }} style:width={c.ancho ? `${c.ancho}px` : undefined}
              aria-sort={orden === c.campo ? (descendente ? 'descending' : 'ascending') : 'none'}>
              <button onclick={() => ordenar(c.campo)}>{c.titulo}<span aria-hidden="true">{orden === c.campo ? (descendente ? ' ↓' : ' ↑') : ''}</span></button>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each filas as f, i (i)}
          <tr tabindex="0" class={{ elegida: i === elegida, abre: !!alAbrir && !!claveDe(tabla) }}
            onfocus={() => { if (elegida !== i) alElegir?.(f); elegida = i }} ondblclick={() => alAbrir?.(f)} onkeydown={(e) => tecla(e, i)}>
            {#each columnas as c (c.campo)}
              <td class={{ num: esNumero(c) }}>
                {c.relacion && f[c.campo] !== null ? nombres[`${c.campo}|${f[c.campo]}`] : mostrar(f[c.campo], tipo(c.campo))}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
    {#if error}
      <p class="vacio error">{error}</p>
    {:else if !tabla}
      <p class="vacio">{control.tabla ? `La tabla «${control.tabla}» no existe.` : 'Elige una tabla en las propiedades.'}</p>
    {:else if !filas.length}
      <p class="vacio">{buscar ? 'Ningún registro coincide con la búsqueda.' : 'Todavía no hay registros.'}</p>
    {/if}
  </div>
  <div class="pie">
    <span>{total === 1 ? '1 registro' : `${total} registros`}</span>
    {#if paginas > 1}
      <span class="paginas">
        <button class="btn" disabled={pagina === 0} onclick={() => pagina--}>Anterior</button>
        {pagina + 1} de {paginas}
        <button class="btn" disabled={pagina + 1 >= paginas} onclick={() => pagina++}>Siguiente</button>
      </span>
    {/if}
  </div>
</div>

<style>
  .rejilla { display: flex; flex-direction: column; gap: 8px; height: 100%; }
  .rejilla > input { flex: none; max-width: 320px; }
  .marco { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  table { width: 100%; border-collapse: separate; border-spacing: 0; }
  th { position: sticky; top: 0; padding: 0; background: var(--fondo); border-bottom: 1px solid var(--linea); text-align: left; }
  th button { width: 100%; padding: 8px 12px; border: 0; background: none; font-weight: 500; text-align: inherit; white-space: nowrap; cursor: pointer; }
  td { padding: 7px 12px; border-bottom: 1px solid var(--linea); max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  tbody tr:hover { background: var(--fondo); }
  tbody tr.elegida { background: var(--resalte); }
  tbody tr.abre { cursor: pointer; }
  tbody tr:focus-visible { outline-offset: -2px; }
  .vacio { padding: 24px; text-align: center; color: var(--tenue); }
  .vacio.error { color: var(--error); }
  .pie { display: flex; justify-content: space-between; align-items: center; min-height: 20px; color: var(--tenue); font-size: 13px; }
  .paginas { display: flex; align-items: center; gap: 8px; }
</style>
