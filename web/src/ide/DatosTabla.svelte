<script lang="ts">
  import { invoke } from '@tauri-apps/api/core'
  import { tick, untrack } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { claveDe, datos, mensajeError, mostrar, type Filtro } from '../nucleo/api'
  import { avisar, notar, preguntar } from '../nucleo/avisos.svelte'
  import Combo from '../nucleo/Combo.svelte'
  import { Detalle, POR_PAGINA, type FilaDetalle } from '../nucleo/detalle.svelte'
  import { relacionDe } from '../nucleo/generador'
  import Icono from '../nucleo/Icono.svelte'
  import { crearControl, crearFormulario, type ColumnaRejilla, type Fila, type Operador, type Tabla, type Valor } from '../nucleo/modelo'
  import { ide } from './estado.svelte'
  import FiltroColumna from './FiltroColumna.svelte'
  import { llevaValor, operadoresDeCampo } from './logica'
  import { aTabla, copiarTexto, deTabla } from './portapapeles'
  import { registros } from './tablas'

  let { tabla }: { tabla: Tabla } = $props()

  const clave = $derived(claveDe(tabla)?.nombre)
  const editable = $derived(!!clave && !tabla.vista)
  const control = $derived(crearControl(crearFormulario('f', 'f'), 'rejilla', 0, 0, {
    tabla: tabla.nombre,
    columnas: tabla.columnas.map((c) => ({ campo: c.nombre, titulo: c.nombre, relacion: relacionDe(c, ide.tablas) })),
  }))
  const d = new Detalle(() => control, () => ide.tablas)

  // ---- Orden, filtros y búsqueda ----

  let filtros = $state<Record<string, { operador: Operador; valor: string }>>({})
  let filtrando = $state<{ campo: string; x: number; y: number } | null>(null)
  const condiciones = $derived(Object.entries(filtros).map(([campo, f]) => ({ campo, ...f })))
  const filtro = $derived<Filtro>({ condiciones })
  let espera: ReturnType<typeof setTimeout> | undefined
  const releer = () => d.cargar($state.snapshot(filtro) as Filtro)
  $effect(() => {
    void [ide.refresco, d.pagina, d.orden, filtro]
    untrack(() => { if (!d.pendiente) releer() })
  })
  $effect(() => () => clearTimeout(espera))
  function buscar() {
    d.pagina = 0
    clearTimeout(espera)
    espera = setTimeout(releer, 250)
  }
  function ordenar(campo: string, descendente?: boolean) {
    const o = d.orden
    // Con el mismo encabezado: de menor a mayor, de mayor a menor y como estaba.
    if (descendente !== undefined) d.orden = { campo, descendente }
    else d.orden = o?.campo !== campo ? { campo, descendente: false } : o.descendente ? null : { campo, descendente: true }
    d.pagina = 0
  }
  function filtrar(campo: string, f: { operador: Operador; valor: string } | null) {
    if (f) filtros[campo] = f
    else delete filtros[campo]
    d.pagina = 0
    filtrando = null
  }
  const leer = (campo: string, f: { operador: Operador; valor: string }) => `${campo} ${operadoresDeCampo(d.tipo(campo)).find(([k]) => k === f.operador)?.[1] ?? ''}${llevaValor(f.operador) ? ` «${f.valor}»` : ''}`

  // ---- Selección ----

  /** Filas marcadas con su casilla. */
  const marcadas = new SvelteSet<number>()
  /** Celdas elegidas arrastrando o con Mayúsculas. */
  let rango = $state<{ f1: number; c1: number; f2: number; c2: number } | null>(null)
  let arrastrando = false
  let activa = { f: 0, c: 0 }
  let ultima = 0
  const zona = $derived(rango && { f1: Math.min(rango.f1, rango.f2), f2: Math.max(rango.f1, rango.f2), c1: Math.min(rango.c1, rango.c2), c2: Math.max(rango.c1, rango.c2) })
  const varias = $derived(!!zona && (zona.f1 !== zona.f2 || zona.c1 !== zona.c2))
  const elegidas = $derived(d.filas.filter((f) => marcadas.has(f.n)))
  $effect(() => {
    // Las que ya no están a la vista dejan de estar marcadas.
    const vistas = new Set(d.filas.map((f) => f.n))
    untrack(() => { for (const n of marcadas) if (!vistas.has(n)) marcadas.delete(n) })
  })
  function marcar(i: number, e: MouseEvent) {
    const n = d.filas[i].n
    const si = !marcadas.has(n)
    const [a, b] = e.shiftKey ? [Math.min(i, ultima), Math.max(i, ultima)] : [i, i]
    for (const f of d.filas.slice(a, b + 1)) if (si) marcadas.add(f.n); else marcadas.delete(f.n)
    ultima = i
    rango = null
  }
  const marcarTodas = (si: boolean) => { for (const f of d.filas) if (si) marcadas.add(f.n); else marcadas.delete(f.n) }
  function pulsar(e: PointerEvent, f: number, c: number) {
    if (e.button !== 0) return
    if (e.shiftKey) {
      e.preventDefault()
      rango = { f1: activa.f, c1: activa.c, f2: f, c2: c }
      return
    }
    activa = { f, c }
    rango = { f1: f, c1: c, f2: f, c2: c }
    arrastrando = true
  }
  function pasar(f: number, c: number) {
    if (!arrastrando || !rango || (rango.f2 === f && rango.c2 === c)) return
    rango = { ...rango, f2: f, c2: c }
    getSelection()?.removeAllRanges()
  }

  // ---- Copiar y pegar ----

  const numerica = (campo: string) => ['entero', 'decimal'].includes(d.tipo(campo) ?? '') && !tabla.columnas.find((c) => c.nombre === campo)?.referencia
  const COMA = (1.5).toLocaleString().charAt(1)
  const deNumero = (v: Valor) => { const s = String(v ?? ''); return (s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace('.', COMA) }
  const aDecimal = (s: string) => (s.includes(',') ? s.replaceAll('.', '').replace(',', '.') : s).trim()
  const celda = (f: FilaDetalle, c: ColumnaRejilla) => {
    const v = f.valores[c.campo] ?? null
    return d.tipo(c.campo) === 'booleano' ? mostrar(v, 'booleano') : numerica(c.campo) ? deNumero(v) : String(v ?? '')
  }
  async function copiar(titulos = false) {
    const filas = elegidas.length ? elegidas : zona ? d.filas.slice(zona.f1, zona.f2 + 1) : d.filas
    const columnas = elegidas.length || !zona || titulos ? d.columnas : d.columnas.slice(zona.c1, zona.c2 + 1)
    const t = filas.map((f) => columnas.map((c) => celda(f, c)))
    try {
      await copiarTexto(aTabla(titulos ? [columnas.map((c) => c.campo), ...t] : t))
      notar(elegidas.length || titulos ? `${registros(filas.length)} en el portapapeles` : 'Celdas copiadas')
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
  }
  async function pegar(e: ClipboardEvent) {
    const t = deTabla(e.clipboardData?.getData('text/plain') ?? '')
    if (!editable || (t.length === 1 && t[0].length === 1)) return
    e.preventDefault()
    let filas = t.map((f) => [...f])
    const ancho = Math.max(...filas.map((f) => f.length))
    let columnas = d.columnas.slice(activa.c, activa.c + ancho).map((c) => c.campo)
    if (ancho > columnas.length)
      return avisar('No cabe lo que se pega', `Son ${ancho} columnas y desde «${d.columnas[activa.c].campo}» solo quedan ${columnas.length}. Empieza en una columna anterior.`, 'aviso')
    // Si se copiaron con sus títulos, no son un registro.
    if (columnas.every((c, i) => c.toLowerCase() === (filas[0][i] ?? '').trim().toLowerCase())) filas.shift()
    const automatica = (campo: string) => tabla.columnas.find((c) => c.nombre === campo)!.automatica
    const utiles = columnas.map((c, i) => ({ c, i })).filter(({ c }) => !automatica(c))
    filas = filas.map((f) => utiles.map(({ i }) => f[i] ?? ''))
    columnas = utiles.map(({ c }) => c)
    if (!filas.length || !columnas.length) return
    try {
      const r = await invoke<{ filas: Valor[][]; fallos: { fila: number; campo: string | null; motivo: string }[] }>('datos_interpretar', { tabla: tabla.nombre, columnas, filas })
      if (r.fallos.length) {
        const l = r.fallos.slice(0, 8).map((f) => `• Fila ${f.fila}${f.campo ? `, ${f.campo}` : ''}: ${f.motivo}`)
        return void avisar('Hay datos que no valen', `No se ha cambiado nada.\n${l.join('\n')}${r.fallos.length > 8 ? `\ny ${r.fallos.length - 8} más.` : ''}`, 'error')
      }
      const destino = d.filas.slice(activa.f).filter((f) => f.original)
      const cambiar = r.filas.slice(0, destino.length).map((f, i) => ({
        clave: destino[i].original![clave!],
        valores: Object.fromEntries(columnas.map((c, k) => [c, f[k]] as const).filter(([c, v]) => String(v ?? '') !== String(destino[i].original![c] ?? ''))) as Fila,
      })).filter((c) => Object.keys(c.valores).length)
      // Sin un valor, el registro nuevo toma el que tenga el campo por defecto.
      const anadir = r.filas.slice(destino.length).map((f) => Object.fromEntries(columnas.map((c, k) => [c, f[k]]).filter(([, v]) => v !== null)) as Fila)
      const partes = [cambiar.length && `se cambiarán ${registros(cambiar.length)}`, anadir.length && `se añadirán ${anadir.length}`].filter(Boolean).join(' y ')
      if (!partes) return void notar('Lo que se pega es igual que lo que hay', 'informacion')
      if (!(await preguntar('Pegar en la tabla', `${partes[0].toUpperCase()}${partes.slice(1)}. No se puede deshacer.`, 'Pegar'))) return
      await aplicar({ cambiar, anadir })
      notar('Datos pegados')
    } catch (x) {
      await avisar('No se ha pegado nada', mensajeError(x), 'error')
    }
  }
  /** Todo o nada. Después se lee lo que ha quedado. */
  async function aplicar(cambios: { borrar?: Valor[]; cambiar?: { clave: Valor; valores: Fila }[]; anadir?: Fila[] }) {
    await invoke('datos_aplicar', { tabla: tabla.nombre, cambios })
    for (const f of d.filas.filter((f) => !f.original)) d.quitar(f)
    rango = null
    await releer()
    ide.refresco++
  }

  // ---- Escribir ----

  let cuerpo = $state<HTMLElement>()
  const guardando = new Set<number>()
  let escrito = $state<{ n: number; campo: string; texto: string } | null>(null)
  const fija = (campo: string) => !editable || !!tabla.columnas.find((c) => c.nombre === campo)?.automatica

  async function poner(f: FilaDetalle, campo: string, v: Valor) {
    await d.cambiar(f, campo, v)
  }
  async function nueva() {
    d.agregar()
    await tick()
    enfocarCelda(d.filas.length - 1, 0)
  }
  function enfocarCelda(fila: number, columna: number) {
    const l = [...(cuerpo?.children[fila]?.querySelectorAll<HTMLElement>('td[data-columna]') ?? [])]
    for (const t of [...l.slice(columna), ...l]) {
      const e = t.querySelector<HTMLInputElement>('input:not(:disabled):not([readonly])')
      if (!e) continue
      e.focus()
      if (e.type === 'text') e.select()
      return
    }
  }
  function tecla(e: KeyboardEvent, i: number, k: number) {
    const texto = (e.target as HTMLInputElement).type === 'text'
    if (e.key === 'Enter' && i === d.filas.length - 1 && editable) nueva()
    else if (e.key === 'Enter' || (e.key === 'ArrowDown' && texto && !e.shiftKey)) enfocarCelda(i + 1, k)
    else if (e.key === 'ArrowUp' && texto && !e.shiftKey) enfocarCelda(i - 1, k)
    else if (e.key === 'Escape') rango = null
    else return
    e.preventDefault()
  }
  /** Los atajos del IDE no son para lo que se escribe aquí. */
  function atajos(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return
    const k = e.key.toLowerCase()
    if (!['c', 'v', 'x', 'a', 'z', 'y'].includes(k)) return
    e.stopPropagation()
    if (k === 'c' && (elegidas.length || varias)) {
      e.preventDefault()
      copiar()
    }
  }
  /** Cada fila se guarda al salir de ella. */
  async function salir(e: FocusEvent, f: FilaDetalle) {
    const tr = e.currentTarget as HTMLElement
    if (tr.contains(e.relatedTarget as Node | null)) return
    await tick()
    if (!f.tocada || guardando.has(f.n) || !d.filas.some((o) => o.n === f.n)) return
    guardando.add(f.n)
    try {
      do await d.guardarFila(datos, f)
      while (f.tocada && !tr.contains(document.activeElement))
      ide.refresco++
    } catch (x) {
      f.error = mensajeError(x)
    } finally {
      guardando.delete(f.n)
    }
  }
  async function borrar(l: FilaDetalle[]) {
    const guardadas = l.filter((f) => f.original)
    if (!guardadas.length) return l.forEach((f) => d.quitar(f))
    if (!(await preguntar(l.length === 1 ? 'Eliminar registro' : `Eliminar ${registros(l.length)}`, 'No se puede deshacer.', 'Eliminar', true))) return
    try {
      await aplicar({ borrar: guardadas.map((f) => f.original![clave!]) })
      marcadas.clear()
    } catch (x) {
      await avisar('No se ha eliminado nada', mensajeError(x), 'error')
    }
  }

  const paginas = $derived(Math.max(1, Math.ceil(d.total / POR_PAGINA)))
  const texto = (e: Event) => (e.currentTarget as HTMLInputElement).value
</script>

<svelte:window onpointerup={() => (arrastrando = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="datos" onkeydown={atajos} onpaste={pegar}>
  <div class="mandos">
    <input class="campo buscar" type="search" placeholder="Buscar en todos los campos" aria-label="Buscar" bind:value={d.buscar} oninput={buscar} />
    {#if editable}<button class="btn" type="button" onclick={nueva}><Icono nombre="mas" medida={12} />Agregar fila</button>{/if}
    {#if elegidas.length}
      <button class="btn" type="button" onclick={() => copiar(true)}><Icono nombre="copiar" />Copiar con títulos</button>
      {#if editable}<button class="btn peligro" type="button" onclick={() => borrar(elegidas)}><Icono nombre="eliminar" />Eliminar {elegidas.length}</button>{/if}
    {/if}
    <span class="hueco"></span>
    {#if !tabla.vista}<button class="btn" type="button" onclick={() => (ide.importando = { tabla: tabla.nombre })}>Importar…</button>{/if}
    <button class="btn" type="button" onclick={() => (ide.exportando = { tabla: tabla.nombre, filtro: { buscar: d.buscar, condiciones: $state.snapshot(condiciones), orden: d.orden?.campo ?? null, descendente: d.orden?.descendente ?? false } })}>Exportar…</button>
  </div>
  {#if condiciones.length}
    <div class="filtros">
      {#each Object.entries(filtros) as [campo, f] (campo)}<button type="button" title="Quitar este filtro" onclick={() => filtrar(campo, null)}>{leer(campo, f)}<Icono nombre="cerrar" medida={10} /></button>{/each}
      {#if condiciones.length > 1}<button type="button" class="todos" onclick={() => { filtros = {}; d.pagina = 0 }}>Quitar todos</button>{/if}
    </div>
  {/if}
  <div class="marco">
    <table>
      <thead><tr>
        <th class="marca"><input type="checkbox" aria-label="Marcar todas las filas" checked={d.filas.length > 0 && elegidas.length === d.filas.length} indeterminate={elegidas.length > 0 && elegidas.length < d.filas.length} onchange={(e) => marcarTodas(e.currentTarget.checked)} /></th>
        {#each tabla.columnas as c (c.nombre)}
          <th class={{ num: numerica(c.nombre), filtrada: !!filtros[c.nombre] }} aria-sort={d.orden?.campo === c.nombre ? (d.orden.descendente ? 'descending' : 'ascending') : 'none'}>
            <div>
              <button type="button" title="Ordenar por {c.nombre}" onclick={() => ordenar(c.nombre)}>{c.nombre}{d.orden?.campo === c.nombre ? (d.orden.descendente ? ' ▼' : ' ▲') : ''}</button>
              <button type="button" class="embudo" aria-label="Filtrar {c.nombre}" title="Filtrar" onclick={(e) => { const r = e.currentTarget.getBoundingClientRect(); filtrando = { campo: c.nombre, x: r.left - 120, y: r.bottom + 4 } }}><Icono nombre="filtro" medida={13} /></button>
            </div>
          </th>
        {/each}
        {#if editable}<th class="accion"><span class="oculto">Quitar</span></th>{/if}
      </tr></thead>
      <tbody bind:this={cuerpo}>
        {#each d.filas as f, i (f.n)}
          <tr class={{ marcada: marcadas.has(f.n), mala: !!f.error, nueva: !f.original }} title={f.error || null} onfocusin={() => (d.elegida = f.n)} onfocusout={(e) => salir(e, f)}>
            <td class="marca"><input type="checkbox" aria-label="Marcar la fila {i + 1}" checked={marcadas.has(f.n)} onclick={(e) => marcar(i, e)} /></td>
            {#each d.columnas as k, j (k.campo)}
              {const v = $derived(d.valor(f, k))}
              {const tipo = $derived(d.tipo(k.campo))}
              {const etiqueta = $derived(`${k.titulo}, fila ${i + 1}`)}
              {const quieta = $derived(fija(k.campo))}
              <td data-columna={k.campo} class={{ num: numerica(k.campo), quieta, rango: varias && zona && i >= zona.f1 && i <= zona.f2 && j >= zona.c1 && j <= zona.c2 }}
                onkeydown={(e) => tecla(e, i, j)} onpointerdown={(e) => pulsar(e, i, j)} onpointerenter={() => pasar(i, j)} onfocusin={() => { if (!arrastrando) { activa = { f: i, c: j }; rango = null } }}>
                {#if tipo === 'booleano'}
                  <input type="checkbox" aria-label={etiqueta} checked={v === true} disabled={quieta} onchange={(e) => poner(f, k.campo, e.currentTarget.checked)} />
                {:else if k.relacion}
                  <Combo celda valor={v} tablas={ide.tablas} relacion={k.relacion} refresco={ide.refresco} {etiqueta} soloLectura={quieta} alCambiar={(n) => poner(f, k.campo, n)} />
                {:else if quieta}
                  <input type="text" aria-label={etiqueta} readonly value={tabla.vista && !numerica(k.campo) ? mostrar(v, tipo) : celda(f, k)} />
                {:else if tipo === 'fecha' || tipo === 'fecha_hora'}
                  <input data-vacia={v ? undefined : ''} type={tipo === 'fecha' ? 'date' : 'datetime-local'} aria-label={etiqueta} value={String(v ?? '').replace(' ', 'T').slice(0, tipo === 'fecha' ? 10 : 16)} onchange={(e) => poner(f, k.campo, texto(e) || null)} />
                {:else}
                  <input type="text" aria-label={etiqueta} inputmode={numerica(k.campo) ? 'decimal' : undefined} value={escrito?.n === f.n && escrito.campo === k.campo ? escrito.texto : celda(f, k)}
                    onblur={() => (escrito = null)}
                    oninput={(e) => { const s = texto(e); escrito = { n: f.n, campo: k.campo, texto: s }; poner(f, k.campo, (numerica(k.campo) ? aDecimal(s) : s) || null) }} />
                {/if}
              </td>
            {/each}
            {#if editable}<td class="accion"><button type="button" title="Eliminar este registro" aria-label="Quitar la fila {i + 1}" onclick={() => borrar([f])}><Icono nombre="eliminar" medida={14} /></button></td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
    {#if d.error}<p class="error">{d.error}</p>
    {:else if !d.filas.length}<p>{d.buscar || condiciones.length ? 'Ningún registro coincide.' : 'Todavía no hay registros.'}</p>{/if}
  </div>
  <div class="pie">
    <span>{registros(d.total)}{elegidas.length ? `, ${elegidas.length} marcados` : ''}</span>
    <span class="error" role="alert">{d.filas.find((f) => f.error)?.error ?? ''}</span>
    {#if !tabla.vista && !editable}<span>Esta tabla no tiene un campo clave: sus registros solo se pueden ver.</span>{/if}
    {#if paginas > 1}
      <span class="paginas">
        <button class="btn" disabled={d.pagina === 0} onclick={() => d.pagina--}>Anterior</button>
        {d.pagina + 1} de {paginas}
        <button class="btn" disabled={d.pagina + 1 >= paginas} onclick={() => d.pagina++}>Siguiente</button>
      </span>
    {/if}
  </div>
</div>
{#if filtrando}
  {const c = $derived(tabla.columnas.find((c) => c.nombre === filtrando!.campo))}
  {#if c}{#key c.nombre}<FiltroColumna columna={c} x={filtrando.x} y={filtrando.y} filtro={filtros[c.nombre]} alAplicar={(f) => filtrar(c.nombre, f)} alOrdenar={(b) => { ordenar(c.nombre, b); filtrando = null }} alCerrar={() => (filtrando = null)} />{/key}{/if}
{/if}

<style>
  .datos { display: flex; flex-direction: column; gap: 8px; height: 100%; min-height: 0; }
  .mandos { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; }
  .buscar { width: 260px; }
  .hueco { flex: 1; }
  .filtros { display: flex; flex: none; flex-wrap: wrap; gap: 6px; }
  .filtros button { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border: 1px solid var(--acento); border-radius: 3px; background: var(--resalte); font-size: 12.5px; cursor: pointer; }
  .filtros .todos { border-color: transparent; background: none; color: var(--acento); }
  .marco { flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  table { min-width: 100%; border-collapse: separate; border-spacing: 0; }
  th { position: sticky; top: 0; z-index: 1; height: 32px; padding: 0; background: var(--fondo); border-bottom: 1px solid var(--linea); border-right: 1px solid var(--linea); font-weight: 500; text-align: left; white-space: nowrap; }
  th div { display: flex; align-items: center; }
  th button { height: 31px; padding: 0 4px 0 10px; border: 0; background: none; font-weight: 500; text-align: inherit; cursor: pointer; }
  th button:first-child { flex: 1; }
  th .embudo { display: grid; place-items: center; padding: 0 7px; opacity: 0.45; }
  th .embudo:hover, .filtrada .embudo { opacity: 1; }
  .filtrada { background: var(--resalte); }
  td { height: 30px; min-width: 96px; padding: 0; border-bottom: 1px solid var(--linea); border-right: 1px solid var(--linea); }
  td > input:not([type='checkbox']) { width: 100%; height: 29px; padding: 0 10px; border: 0; outline: none; background: none; color: inherit; font: inherit; text-align: inherit; }
  td > input[type='checkbox'], th > input { display: block; width: 15px; height: 15px; margin: 0 auto; }
  td:focus-within { box-shadow: inset 0 0 0 2px var(--acento); }
  td.quieta { background: color-mix(in srgb, var(--fondo) 60%, transparent); }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .marca { width: 34px; min-width: 34px; }
  td.marca:focus-within { box-shadow: none; }
  tr.marcada td, td.rango { background: var(--resalte); }
  tr.nueva td { background: color-mix(in srgb, var(--i-verde) 9%, var(--superficie)); }
  tr.mala td { background: color-mix(in srgb, var(--error) 14%, var(--superficie)); }
  .accion { width: 32px; min-width: 32px; border-right: 0; text-align: center; }
  .accion button { padding: 5px; border: 0; background: none; color: var(--tenue); cursor: pointer; }
  .accion button:hover { color: var(--error); }
  p { padding: 20px; text-align: center; color: var(--tenue); }
  p.error { color: var(--error); }
  .pie { display: flex; flex: none; align-items: center; gap: 14px; min-height: 28px; color: var(--tenue); font-size: 13px; }
  .pie .error { color: var(--error); }
  .paginas { display: flex; align-items: center; gap: 8px; margin-left: auto; }
  .paginas .btn { min-height: 28px; }
  .oculto { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
</style>
