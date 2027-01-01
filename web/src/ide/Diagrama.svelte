<script lang="ts">
  import { claveDe } from '../nucleo/api'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import type { AlBorrar, Tabla } from '../nucleo/modelo'
  import { notar } from '../nucleo/avisos.svelte'
  import { altoCaja, CAJA, camposVistos, colocarTablas, lineas } from './diagrama'
  import { ide } from './estado.svelte'
  import { cambiarBase, columnaVacia, iconoCampo } from './tablas'

  const tablas = $derived(ide.propias)
  const guardados = $derived(ide.proyecto!.diagrama ?? {})
  /** Tabla que se está moviendo. */
  let moviendo = $state<{ tabla: string; x: number; y: number } | null>(null)
  const sitios = $derived.by(() => {
    const s = colocarTablas(tablas, guardados)
    return moviendo ? { ...s, [moviendo.tabla]: { x: moviendo.x, y: moviendo.y } } : s
  })
  const trazos = $derived(lineas(tablas, sitios))
  const medida = $derived({
    ancho: Math.max(600, ...tablas.map((t) => sitios[t.nombre].x + CAJA.ancho)) + 160,
    alto: Math.max(400, ...tablas.map((t) => sitios[t.nombre].y + altoCaja(t))) + 120,
  })
  let zoom = $state(1)
  let plano = $state<HTMLElement>()
  let marco = $state<HTMLElement>()
  const punto = (e: PointerEvent) => {
    const r = plano!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom }
  }
  function seguir(alMover: (e: PointerEvent) => void, alSoltar: (e: PointerEvent, bien: boolean) => void) {
    const fin = (e: PointerEvent) => {
      removeEventListener('pointermove', alMover)
      removeEventListener('pointerup', fin)
      removeEventListener('pointercancel', fin)
      alSoltar(e, e.type === 'pointerup')
    }
    addEventListener('pointermove', alMover)
    addEventListener('pointerup', fin)
    addEventListener('pointercancel', fin)
  }
  /** El primer cambio fija el sitio de todas: así no se recolocan al añadir otra tabla. */
  const fijar = (nuevos: Record<string, { x: number; y: number }>) => ide.cambiar(() => (ide.proyecto!.diagrama = nuevos))

  function mover(e: PointerEvent, t: Tabla) {
    if (e.button !== 0) return
    e.preventDefault()
    const desde = punto(e)
    const s = sitios[t.nombre]
    seguir(
      (e) => {
        const p = punto(e)
        if (moviendo || Math.hypot(p.x - desde.x, p.y - desde.y) > 3) moviendo = { tabla: t.nombre, x: Math.max(0, Math.round((s.x + p.x - desde.x) / 8) * 8), y: Math.max(0, Math.round((s.y + p.y - desde.y) / 8) * 8) }
      },
      (_, bien) => {
        const ahora = $state.snapshot(sitios)
        const movida = moviendo
        moviendo = null
        if (bien && movida) fijar(ahora)
      },
    )
  }

  // ---- Relaciones ----

  let hilo = $state<{ x1: number; y1: number; x2: number; y2: number; sobre: string | null } | null>(null)
  interface Pedido { tabla: string; campo: string; con: string; nuevo: boolean; existe: boolean; alBorrar: AlBorrar }
  let pedido = $state<Pedido | null>(null)
  let ocupado = $state(false)

  function tirar(e: PointerEvent, t: Tabla, campo: string) {
    if (e.button !== 0) return
    e.preventDefault()
    const de = punto(e)
    const bajo = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-caja]')?.dataset.caja ?? null
    seguir(
      (e) => { const p = punto(e); hilo = { x1: de.x, y1: de.y, x2: p.x, y2: p.y, sobre: bajo(e) } },
      (e, bien) => {
        const con = bien && hilo ? bajo(e) : null
        hilo = null
        const otra = tablas.find((o) => o.nombre === con)
        if (!otra || (otra === t && t.columnas.find((c) => c.nombre === campo)?.clave)) return
        // Desde la clave, la otra tabla es la que pasa a depender de esta y necesita un campo para guardarla.
        const esClave = claveDe(t)?.nombre === campo
        const [hija, madre] = esClave ? [otra, t] : [t, otra]
        if (!claveDe(madre)) return notar(`«${madre.nombre}» no tiene un campo clave con el que relacionarse.`, 'error')
        let nombre = campo
        if (esClave) {
          nombre = madre.nombre.replace(/s$/i, '') || madre.nombre
          const base = nombre
          for (let i = 2; hija.columnas.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase()); i++) nombre = `${base}${i}`
        }
        pedido = { tabla: hija.nombre, campo: nombre, con: madre.nombre, nuevo: esClave, existe: false, alBorrar: 'impedir' }
      },
    )
  }
  function abrir(tabla: string, campo: string) {
    const c = tablas.find((t) => t.nombre === tabla)!.columnas.find((c) => c.nombre === campo)!
    pedido = { tabla, campo, con: c.referencia!, nuevo: false, existe: true, alBorrar: c.al_borrar ?? 'impedir' }
  }
  const obligatorio = $derived(pedido && !pedido.nuevo && !!tablas.find((t) => t.nombre === pedido!.tabla)?.columnas.find((c) => c.nombre === pedido!.campo)?.obligatoria)
  async function guardar(quitar = false) {
    const p = $state.snapshot(pedido)!
    ocupado = true
    const bien = p.nuevo
      ? await cambiarBase('columna_agregar', { tabla: p.tabla, columna: { ...columnaVacia(), nombre: p.campo.trim(), tipo: claveDe(tablas.find((t) => t.nombre === p.con))!.tipo, referencia: p.con, al_borrar: p.alBorrar } })
      : await cambiarBase('columna_relacionar', { tabla: p.tabla, columna: p.campo, con: quitar ? null : p.con, alBorrar: p.alBorrar })
    ocupado = false
    if (bien) pedido = null
  }
  const acercar = (d: number) => (zoom = Math.min(2, Math.max(0.4, Math.round((zoom + d) * 10) / 10)))
  function encajarTodo() {
    const z = Math.min(marco!.clientWidth / (medida.ancho - 120), marco!.clientHeight / (medida.alto - 90))
    zoom = Math.min(1, Math.max(0.4, Math.floor(z * 10) / 10))
    marco!.scrollTo(0, 0)
  }
</script>

<div class="editor">
  <header>
    <h2><Icono nombre="diagrama" medida={20} />Diagrama</h2>
    <button class="btn" aria-label="Alejar" title="Alejar" onclick={() => acercar(-0.1)}><Icono nombre="alejar" /></button>
    <span class="zoom">{Math.round(zoom * 100)} %</span>
    <button class="btn" aria-label="Acercar" title="Acercar" onclick={() => acercar(0.1)}><Icono nombre="acercar" /></button>
    <button class="btn" onclick={encajarTodo}>Ver todo</button>
    <button class="btn" disabled={!tablas.length} onclick={() => fijar(colocarTablas(tablas))}>Ordenar</button>
    <button class="btn" onclick={() => ide.mostrar({ que: 'tabla_nueva' })}><Icono nombre="tabla" />Tabla nueva</button>
  </header>
  <p>Para relacionar dos tablas, arrastra un campo de una hasta la otra. Si arrastras la clave, se crea el campo que falta.</p>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="marco" bind:this={marco} onwheel={(e) => { if (e.ctrlKey) { e.preventDefault(); acercar(e.deltaY < 0 ? 0.1 : -0.1) } }}>
    <div style:width="{medida.ancho * zoom}px" style:height="{medida.alto * zoom}px">
      <div class="plano" bind:this={plano} style:width="{medida.ancho}px" style:height="{medida.alto}px" style:transform="scale({zoom})">
        <svg width={medida.ancho} height={medida.alto} role="group" aria-label="Relaciones">
          {#each trazos as l (`${l.tabla}.${l.campo}`)}
            <g class="relacion" role="button" tabindex="0" aria-label="Relación de {l.tabla}.{l.campo} con {l.con}" onclick={() => abrir(l.tabla, l.campo)} onkeydown={(e) => { if (e.key === 'Enter') abrir(l.tabla, l.campo) }}>
              <path class="ancha" d={l.d} /><path d={l.d} /><circle cx={l.fin.x} cy={l.fin.y} r="4" />
            </g>
          {/each}
          {#if hilo}<path class="hilo" d="M{hilo.x1} {hilo.y1}L{hilo.x2} {hilo.y2}" />{/if}
        </svg>
        {#each tablas as t (t.nombre)}
          <section class={{ destino: hilo?.sobre === t.nombre }} data-caja={t.nombre} style:left="{sitios[t.nombre].x}px" style:top="{sitios[t.nombre].y}px" style:width="{CAJA.ancho}px">
            <h3 style:height="{CAJA.titulo}px" title="Arrástrala para moverla. Doble clic para abrirla." onpointerdown={(e) => mover(e, t)} ondblclick={() => ide.mostrar({ que: 'tabla', nombre: t.nombre })}><Icono nombre="tabla" medida={14} /><span>{t.nombre}</span></h3>
            {#each camposVistos(t) as c (c.nombre)}
              <div class="campo-caja" data-campo={c.nombre} style:height="{CAJA.campo}px" onpointerdown={(e) => tirar(e, t, c.nombre)}><Icono nombre={iconoCampo(c)} medida={13} /><span>{c.nombre}</span></div>
            {/each}
            {#if t.columnas.length > CAJA.maximo}<div class="campo-caja mas" style:height="{CAJA.campo}px">y {t.columnas.length - CAJA.maximo} más</div>{/if}
          </section>
        {/each}
      </div>
    </div>
    {#if !tablas.length}<p class="vacio">Todavía no hay tablas.</p>{/if}
  </div>
</div>

{#if pedido}
  {const p = $derived(pedido)}
  <Dialogo titulo={p.existe ? 'Relación' : 'Relación nueva'} ancho="460px" alCerrar={() => (pedido = null)}>
    <form onsubmit={(e) => { e.preventDefault(); guardar() }}>
      <p>Cada registro de «{p.tabla}» apunta a uno de «{p.con}».</p>
      {#if p.nuevo}<label>Campo nuevo en «{p.tabla}»<input class="campo" id="relacion-campo" bind:value={p.campo} required /></label>
      {:else}<p>Lo guarda el campo «{p.campo}».</p>{/if}
      <label>Al borrar un registro de «{p.con}» que se esté usando
        <select class="campo" id="relacion-borrar" bind:value={p.alBorrar}><option value="impedir">No dejar que se borre</option><option value="cascada">Borrar también los de «{p.tabla}»</option>{#if !obligatorio}<option value="vaciar">Dejarlos sin relación</option>{/if}</select>
      </label>
      <div class="botones">
        {#if p.existe}<button type="button" class="btn peligro" disabled={ocupado} onclick={() => guardar(true)}>Quitar la relación</button>{/if}
        <button class="btn principal" disabled={ocupado}>{p.existe ? 'Guardar' : 'Relacionar'}</button>
      </div>
    </form>
  </Dialogo>
{/if}

<style>
  .editor { display: flex; flex-direction: column; gap: 8px; height: 100%; padding: 20px 24px; }
  header { display: flex; align-items: center; gap: 8px; }
  h2 { display: flex; flex: 1; align-items: center; gap: 8px; font-size: 20px; }
  .zoom { width: 46px; text-align: center; font-size: 13px; }
  p { color: var(--tenue); font-size: 13px; }
  .marco { display: grid; flex: 1; min-height: 0; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: radial-gradient(var(--linea) 1px, transparent 1px) 0 0 / 16px 16px local var(--superficie); }
  .plano { position: relative; transform-origin: 0 0; user-select: none; -webkit-user-select: none; }
  svg { position: absolute; inset: 0; }
  path { fill: none; stroke: var(--borde); stroke-width: 1.5; }
  circle { fill: var(--acento); }
  .relacion { cursor: pointer; outline: none; }
  .relacion .ancha { stroke: transparent; stroke-width: 12; }
  .relacion:hover path:not(.ancha), .relacion:focus-visible path:not(.ancha) { stroke: var(--acento); stroke-width: 2.5; }
  .hilo { stroke: var(--acento); stroke-dasharray: 5 4; stroke-width: 2; }
  section { position: absolute; padding-bottom: 4px; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); box-shadow: 0 2px 6px rgb(0 0 0 / 0.1); }
  section.destino { outline: 2px solid var(--acento); }
  h3 { display: flex; align-items: center; gap: 6px; padding: 0 8px; border-bottom: 1px solid var(--linea); border-radius: var(--radio) var(--radio) 0 0; background: var(--resalte); font-size: 13px; font-weight: 700; cursor: move; }
  .campo-caja { display: flex; align-items: center; gap: 6px; padding: 0 8px; font-size: 12.5px; cursor: crosshair; }
  .campo-caja:hover { background: var(--resalte); }
  .mas { color: var(--tenue); cursor: default; }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vacio { padding: 40px; text-align: center; }
  form { display: grid; gap: 14px; padding: 20px; }
  form p { font-size: 14px; }
  label { display: grid; gap: 4px; font-weight: 500; }
  .campo { font-weight: 400; }
  .botones { display: flex; justify-content: end; gap: 8px; }
</style>
