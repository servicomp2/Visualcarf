<script lang="ts">
  import { claveDe, datos, mensajeError, mostrar, type Filtro } from './api'
  import { estilo } from './formato'
  import Icono from './Icono.svelte'
  import type { Control, Fila, Tabla } from './modelo'

  interface Props {
    control: Control
    tablas: Tabla[]
    refresco: number
    diseno: boolean
    filtro?: Filtro | null
    alElegir?: (f: Fila) => void
    alAbrir?: (f: Fila) => void
  }
  let { control: c, tablas, refresco, diseno, filtro, alElegir, alAbrir }: Props = $props()

  const TANDA = 200
  let filas = $state.raw<Fila[]>([])
  let total = $state(0)
  let cuantas = $state(TANDA)
  let elegida = $state<string | null>(null)
  let error = $state('')
  const tabla = $derived(tablas.find((t) => t.nombre === c.tabla))
  const clave = $derived(claveDe(tabla)?.nombre)
  const campo = $derived(c.mostrar || tabla?.columnas.find((k) => k.tipo === 'texto')?.nombre || clave)
  const pedido = $derived(JSON.stringify(filtro))
  const ver = (f: Fila, k: string | undefined) => (k ? mostrar(f[k], tabla?.columnas.find((o) => o.nombre === k)?.tipo) : '')
  const modo = $derived(c.modo ?? 'iconos')
  /** Solo imágenes guardadas en la base: una dirección de internet la bloquea la aplicación. */
  const imagen = (f: Fila) => {
    const v = c.campoImagen ? String(f[c.campoImagen] ?? '') : ''
    return /^data:image\/(png|jpeg|gif|webp|bmp);base64,/.test(v) ? v : ''
  }

  $effect(() => {
    void refresco
    if (!tabla || pedido === 'null') {
      filas = []
      total = 0
      return
    }
    let vigente = true
    datos.listar(tabla.nombre, { ...(pedido ? JSON.parse(pedido) : {}), orden: campo, limite: cuantas }).then(
      (r) => {
        if (!vigente) return
        filas = r.filas
        total = r.total
        error = ''
      },
      (e) => vigente && (error = mensajeError(e)),
    )
    return () => (vigente = false)
  })
  function elegir(f: Fila) {
    if (!c.activo || diseno) return
    elegida = clave ? String(f[clave]) : null
    alElegir?.(f)
  }
  function tecla(e: KeyboardEvent, f: Fila) {
    const n = e.currentTarget as HTMLElement
    const a = { ArrowRight: 'nextElementSibling', ArrowDown: 'nextElementSibling', ArrowLeft: 'previousElementSibling', ArrowUp: 'previousElementSibling' }[e.key]
    if (e.key === 'Enter') alAbrir?.(f)
    else if (a) (n[a as 'nextElementSibling'] as HTMLElement | null)?.focus()
    else return
    e.preventDefault()
  }
</script>

<div class="vista {modo}" role="listbox" aria-label={c.texto || c.nombre} style={estilo(c.aspecto, c.cursor)}>
  {#each filas as f, i (clave ? f[clave] : i)}
    <div role="option" aria-selected={clave !== undefined && String(f[clave]) === elegida} tabindex={diseno ? -1 : 0} onfocus={() => elegir(f)} ondblclick={() => alAbrir?.(f)} onkeydown={(e) => tecla(e, f)}>
      {#if c.campoImagen || modo !== 'lista'}
        <span class="dibujo">{#if imagen(f)}<img src={imagen(f)} alt="" draggable="false" />{:else}<Icono nombre={c.icono ?? 'documento'} medida={modo === 'lista' ? 18 : 32} />{/if}</span>
      {:else if c.icono}<Icono nombre={c.icono} medida={16} />{/if}
      <span class="textos"><b>{ver(f, campo) || '—'}</b>{#if c.detalle}<small>{ver(f, c.detalle)}</small>{/if}</span>
    </div>
  {/each}
  {#if error}<p class="error">{error}</p>
  {:else if !tabla}<p>{c.tabla ? `La tabla «${c.tabla}» no existe.` : 'Elige una tabla en las propiedades.'}</p>
  {:else if !filas.length}<p>Todavía no hay registros.</p>
  {:else if total > filas.length}<p><button class="btn" onclick={() => (cuantas += TANDA)}>Ver más ({total - filas.length})</button></p>{/if}
</div>

<style>
  .vista { height: 100%; overflow: auto; padding: 6px; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  .iconos, .tarjetas { display: grid; align-content: start; gap: 6px; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }
  .tarjetas { gap: 10px; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
  [role='option'] { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 5px 8px; border: 1px solid transparent; border-radius: 5px; cursor: default; }
  .iconos [role='option'] { flex-direction: column; padding: 8px 4px; text-align: center; }
  .tarjetas [role='option'] { padding: 10px; border-color: var(--linea); }
  [role='option']:hover { background: var(--fondo); }
  [role='option'][aria-selected='true'] { background: var(--resalte); border-color: var(--acento); }
  .dibujo { display: grid; flex: none; place-items: center; width: 48px; height: 48px; color: var(--tenue); }
  .lista .dibujo { width: 24px; height: 24px; }
  img { max-width: 100%; max-height: 100%; border-radius: 3px; }
  .textos { min-width: 0; max-width: 100%; }
  .textos > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-weight: 500; }
  small { color: var(--tenue); }
  p { grid-column: 1 / -1; padding: 16px; text-align: center; color: var(--tenue); }
  p.error { color: var(--error); }
</style>
