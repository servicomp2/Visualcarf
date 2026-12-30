<script lang="ts">
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { ajustar, estirar, mover, PASO, seTocan, type Asa, type Caja } from '../nucleo/geometria'
  import type { Control } from '../nucleo/modelo'
  import { ide } from './estado.svelte'

  const ASAS: Asa[] = ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o']
  let hoja = $state<HTMLElement>()
  let marco = $state<Caja | null>(null)

  const f = $derived(ide.formulario!)
  const caja = (c: Caja): Caja => ({ x: c.x, y: c.y, ancho: c.ancho, alto: c.alto })

  function punto(e: PointerEvent) {
    const r = hoja!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  /** Sigue el puntero hasta soltarlo. */
  function seguir(e: PointerEvent, al: (dx: number, dy: number, e: PointerEvent) => void, fin?: () => void) {
    const { clientX: x0, clientY: y0 } = e
    const m = (e: PointerEvent) => al(e.clientX - x0, e.clientY - y0, e)
    const s = () => {
      removeEventListener('pointermove', m)
      removeEventListener('pointerup', s)
      removeEventListener('pointercancel', s)
      fin?.()
    }
    addEventListener('pointermove', m)
    addEventListener('pointerup', s)
    addEventListener('pointercancel', s)
  }

  function tomar(e: PointerEvent, c: Control) {
    if (e.button !== 0) return
    e.stopPropagation()
    hoja!.focus()
    const esta = ide.seleccion.includes(c.id)
    if (e.shiftKey || e.ctrlKey) {
      ide.seleccion = esta ? ide.seleccion.filter((i) => i !== c.id) : [...ide.seleccion, c.id]
      return
    }
    if (!esta) ide.seleccion = [c.id]
    const grupo = ide.elegidos
    const antes = grupo.map(caja)
    let movido = false
    seguir(e, (dx, dy, ev) => {
      if (!movido && Math.hypot(dx, dy) < 4) return
      if (!movido) ide.anotar()
      movido = true
      mover(antes, dx, dy, ev.altKey ? 1 : PASO).forEach((n, i) => Object.assign(grupo[i], n))
    })
  }

  function tomarAsa(e: PointerEvent, c: Control, asa: Asa) {
    e.stopPropagation()
    e.preventDefault()
    const antes = caja(c)
    ide.anotar()
    seguir(e, (dx, dy, ev) => Object.assign(c, estirar(antes, asa, dx, dy, ev.altKey ? 1 : PASO)))
  }

  function tomarFondo(e: PointerEvent) {
    if (e.button !== 0) return
    hoja!.focus()
    const o = punto(e)
    const previos = e.shiftKey || e.ctrlKey ? ide.seleccion : []
    ide.seleccion = previos
    seguir(
      e,
      (dx, dy) => {
        marco = { x: Math.min(o.x, o.x + dx), y: Math.min(o.y, o.y + dy), ancho: Math.abs(dx), alto: Math.abs(dy) }
        const dentro = f.controles.filter((c) => seTocan(c, marco!)).map((c) => c.id)
        ide.seleccion = [...new Set([...previos, ...dentro])]
      },
      () => (marco = null),
    )
  }

  function tomarBorde(e: PointerEvent) {
    e.stopPropagation()
    e.preventDefault()
    const { ancho, alto } = f
    ide.anotar()
    seguir(e, (dx, dy) => {
      f.ancho = Math.max(160, ajustar(ancho + dx))
      f.alto = Math.max(120, ajustar(alto + dy))
    })
  }

  function tecla(e: KeyboardEvent) {
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const d = flechas[e.key]
    if (d && ide.elegidos.length) {
      e.preventDefault()
      const n = e.altKey ? 1 : PASO
      const grupo = ide.elegidos
      ide.cambiar(() => {
        if (e.shiftKey) {
          for (const c of grupo) {
            c.ancho = Math.max(16, c.ancho + d[0] * n)
            c.alto = Math.max(16, c.alto + d[1] * n)
          }
        } else {
          mover(grupo.map(caja), d[0] * n, d[1] * n, 1).forEach((q, i) => Object.assign(grupo[i], q))
        }
      }, 'flechas')
    } else if (e.key === 'Tab' && f.controles.length) {
      // Recorre los controles en su orden de tabulación.
      const i = f.controles.findIndex((c) => c.id === ide.seleccion[0])
      const s = i + (e.shiftKey ? -1 : 1)
      if (s < 0 || s >= f.controles.length) return
      e.preventDefault()
      ide.seleccion = [f.controles[s].id]
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      ide.eliminarElegidos()
    } else if (e.key === 'Escape') {
      ide.seleccion = []
    } else return
    e.stopPropagation()
  }

  /** Destino de lo que se arrastra desde los paneles. */
  export function soltarEn(x: number, y: number): boolean {
    const r = hoja!.getBoundingClientRect()
    if (x < r.left || y < r.top || x > r.right || y > r.bottom) return false
    ide.soltar(ide.arrastre!.dato, x - r.left, y - r.top)
    hoja!.focus()
    return true
  }
</script>

<div class="mesa">
  <div class="ventana" style:width="{f.ancho + 2}px">
    <div class="barra">{f.titulo}</div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class={['hoja', { destino: ide.arrastre }]} role="application" aria-label="Diseño de {f.nombre}" tabindex="0"
      style:height="{f.alto}px" bind:this={hoja} onpointerdown={tomarFondo} onkeydown={tecla}>
      {#each f.controles as c (c.id)}
        {const elegido = $derived(ide.seleccion.includes(c.id))}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class={['control', { elegido, oculto: !c.visible }]} data-nombre={c.nombre}
          style="left:{c.x}px;top:{c.y}px;width:{c.ancho}px;height:{c.alto}px" onpointerdown={(e) => tomar(e, c)}>
          <div class="muestra" inert><ControlVista control={c} tablas={ide.tablas} refresco={ide.refresco} diseno /></div>
          {#if elegido && ide.seleccion.length === 1}
            {#each ASAS as a (a)}<span class="asa {a}" onpointerdown={(e) => tomarAsa(e, c, a)}></span>{/each}
          {/if}
        </div>
      {/each}
      {#if marco}<div class="marco" style="left:{marco.x}px;top:{marco.y}px;width:{marco.ancho}px;height:{marco.alto}px"></div>{/if}
      {#if !f.controles.length}
        <p class="vacio">Arrastra aquí un control, un campo o una tabla completa.</p>
      {/if}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="esquina" onpointerdown={tomarBorde}></span>
    </div>
  </div>
</div>

<style>
  .mesa { height: 100%; overflow: auto; padding: 28px; }
  .ventana { border: 1px solid var(--borde); border-radius: 7px; background: var(--fondo); box-shadow: 0 4px 18px rgb(0 0 0 / 0.1); }
  .barra { padding: 7px 14px; border-bottom: 1px solid var(--linea); border-radius: 7px 7px 0 0; background: var(--superficie); font-weight: 500; }
  .hoja {
    position: relative; outline: none; touch-action: none; user-select: none; -webkit-user-select: none;
    background-image: radial-gradient(circle, color-mix(in srgb, var(--borde) 38%, transparent) 0.75px, transparent 1px);
    background-size: 16px 16px; background-position: -8px -8px;
  }
  .hoja.destino { box-shadow: inset 0 0 0 2px var(--acento); }
  .control { position: absolute; cursor: move; }
  .control:hover { outline: 1px dashed var(--borde); }
  .control.elegido { outline: 2px solid var(--acento); outline-offset: 1px; z-index: 1; }
  .control.oculto .muestra { opacity: 0.35; }
  .muestra { width: 100%; height: 100%; pointer-events: none; }
  .asa { position: absolute; width: 10px; height: 10px; border: 2px solid var(--acento); border-radius: 2px; background: var(--superficie); transform: translate(-50%, -50%); }
  .no, .n, .ne { top: -2px; }
  .e, .o { top: 50%; }
  .se, .s, .so { top: calc(100% + 2px); }
  .no, .o, .so { left: -2px; }
  .n, .s { left: 50%; }
  .ne, .e, .se { left: calc(100% + 2px); }
  .no, .se { cursor: nwse-resize; }
  .ne, .so { cursor: nesw-resize; }
  .n, .s { cursor: ns-resize; }
  .e, .o { cursor: ew-resize; }
  .marco { position: absolute; border: 1px solid var(--acento); background: color-mix(in srgb, var(--acento) 12%, transparent); }
  .vacio { position: absolute; inset: 0; display: grid; place-items: center; color: var(--tenue); pointer-events: none; }
  .esquina { position: absolute; right: -1px; bottom: -1px; width: 16px; height: 16px; cursor: nwse-resize; border-right: 4px solid var(--borde); border-bottom: 4px solid var(--borde); border-radius: 0 0 7px 0; }
</style>
