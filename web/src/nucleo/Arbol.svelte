<script lang="ts">
  import { tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { claveDe, datos, mensajeError, mostrar, type Filtro } from './api'
  import { deFilas, deLineas, type Rama } from './arbol'
  import { estilo } from './formato'
  import type { Control, Fila, Tabla, Valor } from './modelo'

  interface Props {
    control: Control
    tablas: Tabla[]
    valor: Valor
    refresco: number
    invalido: boolean
    diseno: boolean
    /** Sin él, todos los registros; con `null`, ninguno. */
    filtro?: Filtro | null
    alCambiar?: (v: Valor) => void
    alElegir?: (f: Fila) => void
    alAbrir?: (f: Fila) => void
  }
  let { control: c, tablas, valor, refresco, invalido, diseno, filtro, alCambiar, alElegir, alAbrir }: Props = $props()

  let ramas = $state.raw<Rama[]>([])
  let error = $state('')
  const cerradas = new SvelteSet<string>()
  let raiz = $state<HTMLElement>()
  const tabla = $derived(tablas.find((t) => t.nombre === c.tabla))
  const clave = $derived(claveDe(tabla)?.nombre)
  const pedido = $derived(JSON.stringify(filtro))

  $effect(() => {
    void refresco
    if (!c.tabla) return void (ramas = deLineas(c.opciones ?? []))
    const campo = c.mostrar || tabla?.columnas.find((k) => k.tipo === 'texto')?.nombre || clave
    if (!tabla || !clave || !campo || pedido === 'null') return void (ramas = [])
    const tipo = tabla.columnas.find((k) => k.nombre === campo)?.tipo
    let vigente = true
    const [k, p] = [clave, c.padre]
    datos.todas(tabla.nombre, { ...(pedido ? JSON.parse(pedido) : {}), orden: campo }).then(
      (l) => {
        if (!vigente) return
        ramas = deFilas(l, k, p, (f) => mostrar(f[campo], tipo) || `(${f[k]})`)
        error = ''
      },
      (e) => vigente && (error = mensajeError(e)),
    )
    return () => (vigente = false)
  })

  const actual = $derived(valor === null ? '' : String(valor))
  const lista = $derived.by(() => {
    const r: { r: Rama; nivel: number; camino: string }[] = []
    const ir = (l: Rama[], nivel: number, antes: string) => l.forEach((x, i) => {
      const camino = `${antes}/${x.fila ? x.valor : `${i}-${x.texto}`}`
      r.push({ r: x, nivel, camino })
      if (!cerradas.has(camino)) ir(x.hijos, nivel + 1, camino)
    })
    ir(ramas, 1, '')
    return r
  })
  /** Solo se llega con el tabulador al elegido o, sin él, al primero. */
  const foco = $derived(Math.max(0, lista.findIndex((o) => String(o.r.valor) === actual)))

  function elegir(r: Rama) {
    if (!c.activo || diseno) return
    if (String(r.valor) !== actual) alCambiar?.(r.valor)
    if (r.fila) alElegir?.(r.fila)
  }
  const plegar = (k: string) => (cerradas.has(k) ? cerradas.delete(k) : cerradas.add(k))
  async function tecla(e: KeyboardEvent, i: number) {
    const { r, nivel, camino } = lista[i]
    let a = i
    if (e.key === 'ArrowDown') a = i + 1
    else if (e.key === 'ArrowUp') a = i - 1
    else if (e.key === 'Home') a = 0
    else if (e.key === 'End') a = lista.length - 1
    else if (e.key === 'ArrowRight' && r.hijos.length) cerradas.has(camino) ? cerradas.delete(camino) : (a = i + 1)
    else if (e.key === 'ArrowLeft') {
      if (r.hijos.length && !cerradas.has(camino)) cerradas.add(camino)
      else while (a > 0 && lista[a].nivel >= nivel) a--
    } else if (e.key === 'Enter' && r.fila) alAbrir?.(r.fila)
    else return
    e.preventDefault()
    a = Math.max(0, Math.min(lista.length - 1, a))
    if (a !== i) elegir(lista[a].r)
    await tick()
    raiz?.querySelectorAll<HTMLElement>('[role=treeitem]')[a]?.focus()
  }
</script>

<div class={['arbol', { invalido, apagado: !c.activo }]} role="tree" aria-label={c.texto || c.nombre} style={estilo(c.aspecto, c.cursor)} bind:this={raiz}>
  {#each lista as { r, nivel, camino }, i (camino)}
    <div role="treeitem" aria-level={nivel} aria-selected={String(r.valor) === actual} aria-expanded={r.hijos.length ? !cerradas.has(camino) : undefined} tabindex={i === foco && !diseno && c.activo ? 0 : -1}
      style:padding-left="{(nivel - 1) * 18 + 4}px" onclick={() => elegir(r)} ondblclick={() => r.fila && alAbrir?.(r.fila)} onkeydown={(e) => tecla(e, i)}>
      <button type="button" class={{ abierta: !cerradas.has(camino), hoja: !r.hijos.length }} tabindex="-1" aria-label={cerradas.has(camino) ? 'Desplegar' : 'Plegar'}
        onclick={(e) => { e.stopPropagation(); plegar(camino) }}></button>{r.texto}
    </div>
  {/each}
  {#if error}<p class="error">{error}</p>{:else if !lista.length}<p>{c.tabla ? 'Todavía no hay registros.' : 'Escribe las ramas en las propiedades.'}</p>{/if}
</div>

<style>
  .arbol { height: 100%; overflow: auto; padding: 4px; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); }
  .invalido { box-shadow: 0 0 0 1px var(--error); }
  .apagado { opacity: 0.6; }
  [role='treeitem'] { display: flex; align-items: center; height: 26px; padding-right: 8px; border-radius: 4px; white-space: nowrap; cursor: default; }
  [role='treeitem']:hover { background: var(--fondo); }
  [role='treeitem'][aria-selected='true'] { background: var(--resalte); color: var(--acento); font-weight: 500; }
  [role='treeitem']:focus-visible { outline-offset: -2px; }
  button { flex: none; width: 18px; height: 18px; padding: 0; border: 0; background: none; cursor: pointer; }
  button::after { content: ''; display: block; width: 0; margin: 0 0 0 7px; border: 4px solid transparent; border-left-color: var(--tenue); border-right: 0; transition: transform 0.12s; }
  button.abierta::after { transform: rotate(90deg); }
  button.hoja { visibility: hidden; }
  p { padding: 16px; text-align: center; color: var(--tenue); }
  p.error { color: var(--error); }
</style>
