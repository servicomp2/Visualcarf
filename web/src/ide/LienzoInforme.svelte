<script lang="ts">
  // Diseñador de informes: una franja por sección, como en Crystal Reports.
  import { estirar, type Asa, type Caja } from '../nucleo/geometria'
  import Icono from '../nucleo/Icono.svelte'
  import type { Opcion } from '../nucleo/ListaMenu.svelte'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { anchoUtil, INTERLINEA, medidaPapel, nombreSeccion, TAMANO, type Elemento, type Seccion } from '../nucleo/reporte'
  import VistaInforme from '../nucleo/VistaInforme.svelte'
  import { ide } from './estado.svelte'
  import { aTitulo, CALCULOS, seTocanCajas } from './informes'
  import { paso, pref } from './preferencias.svelte'

  const ASAS: Asa[] = ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o']
  const r = $derived(ide.informe!)
  const ancho = $derived(anchoUtil(r))
  const cm = 96 / 2.54
  let hojas = $state<HTMLElement>()
  let foco = $state<HTMLElement>()
  let marco = $state<(Caja & { seccion: number }) | null>(null)
  let contextual = $state<{ x: number; y: number } | null>(null)
  const cuerpos = () => [...hojas!.querySelectorAll<HTMLElement>('[data-cuerpo]')]
  /** La mitad que en los formularios: en el papel se afina más. */
  const fino = () => Math.max(1, paso() / 2)
  const aPaso = (n: number, p: number) => Math.round(n / p) * p
  const seccionDe = (id: string) => r.secciones.findIndex((s) => s.elementos.some((e) => e.id === id))
  const caja = (c: Caja): Caja => ({ x: c.x, y: c.y, ancho: c.ancho, alto: c.alto })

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

  function tomar(e: PointerEvent, el: Elemento) {
    if (e.button !== 0) return
    e.stopPropagation()
    foco!.focus()
    const esta = ide.seleccion.includes(el.id)
    if (e.shiftKey || e.ctrlKey) {
      ide.seleccion = esta ? ide.seleccion.filter((i) => i !== el.id) : [...ide.seleccion, el.id]
      return
    }
    if (!esta) ide.elegirElementos([el.id])
    const grupo = ide.elementos
    const antes = grupo.map(caja)
    const izq = Math.min(...antes.map((c) => c.x))
    const der = Math.max(...antes.map((c) => c.x + c.ancho))
    let movido = false
    seguir(e, (dx, dy, ev) => {
      if (!movido && Math.hypot(dx, dy) < 4) return
      if (!movido) ide.anotar()
      movido = true
      const p = ev.altKey ? 1 : fino()
      // El primero queda en la cuadrícula y los demás conservan su distancia.
      const mx = Math.max(-izq, Math.min(ancho - der, aPaso(antes[0].x + dx, p) - antes[0].x))
      const my = aPaso(antes[0].y + dy, p) - antes[0].y
      grupo.forEach((q, i) => Object.assign(q, { x: antes[i].x + mx, y: antes[i].y + my }))
    }, () => movido && ide.recolocar(cuerpos().map((c) => c.offsetTop)))
  }

  function tomarAsa(e: PointerEvent, el: Elemento, asa: Asa) {
    e.stopPropagation()
    e.preventDefault()
    const antes = caja(el)
    const s = r.secciones[seccionDe(el.id)]
    ide.anotar()
    seguir(e, (dx, dy, ev) => {
      const c = estirar(antes, asa, dx, dy, ev.altKey ? 1 : fino(), el.tipo === 'linea' ? 1 : 8)
      if (el.tipo === 'linea') Object.assign(c, el.vertical ? { ancho: antes.ancho, x: antes.x } : { alto: antes.alto, y: antes.y })
      c.ancho = Math.min(c.ancho, ancho - c.x)
      Object.assign(el, c)
      s.alto = Math.max(s.alto, c.y + c.alto)
    })
  }

  function tomarFondo(e: PointerEvent, i: number) {
    if (e.button !== 0) return
    foco!.focus()
    const c = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const o = { x: e.clientX - c.left, y: e.clientY - c.top }
    ide.elegirSeccion(i)
    seguir(e, (dx, dy) => {
      if (Math.hypot(dx, dy) < 4) return
      marco = { seccion: i, x: Math.min(o.x, o.x + dx), y: Math.min(o.y, o.y + dy), ancho: Math.abs(dx), alto: Math.abs(dy) }
      const dentro = r.secciones[i].elementos.filter((q) => seTocanCajas(q, marco!)).map((q) => q.id)
      if (dentro.length) ide.elegirElementos(dentro)
      else ide.elegirSeccion(i)
    }, () => (marco = null))
  }

  function tomarAlto(e: PointerEvent, s: Seccion) {
    e.stopPropagation()
    e.preventDefault()
    const antes = s.alto
    const minimo = Math.max(0, ...s.elementos.map((q) => q.y + q.alto))
    ide.anotar()
    seguir(e, (_, dy, ev) => (s.alto = Math.max(minimo, 8, aPaso(antes + dy, ev.altKey ? 1 : fino()))))
  }

  function tecla(e: KeyboardEvent) {
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const d = flechas[e.key]
    if (d && ide.elementos.length) {
      const n = e.altKey ? 1 : fino()
      ide.cambiar(() => {
        for (const q of ide.elementos) {
          if (e.shiftKey) Object.assign(q, { ancho: Math.min(ancho - q.x, Math.max(1, q.ancho + d[0] * n)), alto: Math.max(1, q.alto + d[1] * n) })
          else Object.assign(q, { x: Math.max(0, Math.min(ancho - q.ancho, q.x + d[0] * n)), y: Math.max(0, q.y + d[1] * n) })
          const s = r.secciones[seccionDe(q.id)]
          s.alto = Math.max(s.alto, q.y + q.alto)
        }
      }, 'flechas')
    } else if (e.key === 'Tab') {
      const todos = r.secciones.flatMap((s) => s.elementos)
      const i = todos.findIndex((q) => q.id === ide.seleccion[0]) + (e.shiftKey ? -1 : 1)
      if (!todos[i]) return
      ide.elegirElementos([todos[i].id])
    } else if (e.key === 'Delete' || e.key === 'Backspace') ide.eliminarElegidos()
    else if (e.key === 'Escape') ide.elegirElementos([])
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  /** Destino de lo que se arrastra desde los paneles. */
  export function soltarEn(x: number, y: number): boolean {
    if (!hojas) return false
    const i = cuerpos().findIndex((c) => {
      const q = c.getBoundingClientRect()
      return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom
    })
    if (i < 0) return false
    const q = cuerpos()[i].getBoundingClientRect()
    ide.soltarEnInforme(ide.arrastre!.dato, i, x - q.left, y - q.top)
    foco!.focus()
    return true
  }

  function abrirMenu(e: MouseEvent, i: number, el?: Elemento) {
    e.preventDefault()
    e.stopPropagation()
    if (el && !ide.seleccion.includes(el.id)) ide.elegirElementos([el.id])
    else if (!el) ide.elegirSeccion(i)
    contextual = { x: e.clientX, y: e.clientY }
  }
  const opciones = $derived.by<Opcion[]>(() => {
    const hay = ide.elementos.length > 0
    const o = (id: string, texto: string, icono?: string, atajo?: string, activo = true): Opcion => ({ id, texto, icono, atajo, activo })
    return [
      o('cortar', 'Cortar', 'cortar', 'Ctrl+X', hay), o('copiar', 'Copiar', 'copiar', 'Ctrl+C', hay), o('pegar', 'Pegar', 'pegar', 'Ctrl+V', ide.hayCopiados), o('eliminar', 'Eliminar', 'eliminar', 'Supr', hay),
      o('s1', '-'), o('totales', 'Añadir totales de este campo', 'suma', undefined, ide.puedeTotalizar),
      o('s2', '-'), o('frente', 'Traer al frente', 'al_frente', undefined, hay), o('fondo', 'Enviar al fondo', 'al_fondo', undefined, hay),
      o('s3', '-'), o('informe', 'Propiedades del informe', 'reporte'),
    ]
  })
  function hacer(o: Opcion) {
    const que: Record<string, () => unknown> = {
      cortar: () => (ide.copiar(), ide.eliminarElegidos()), copiar: () => ide.copiar(), pegar: () => ide.pegar(), eliminar: () => ide.eliminarElegidos(),
      totales: () => ide.totalizar(), frente: () => ide.apilar('frente'), fondo: () => ide.apilar('fondo'), informe: () => ide.elegirElementos([]),
    }
    que[o.id]?.()
  }

  const SIGNO = { '+': '+', '-': '−', '*': '×', '/': '÷', '%': '% de' }
  function muestra(e: Elemento): string {
    if (e.tipo === 'texto') return e.texto || 'Texto'
    if (e.tipo === 'campo') return e.campo ? aTitulo(e.campo) + (e.relacion ? `: ${e.relacion.mostrar}` : '') : 'Elige un campo'
    if (e.tipo === 'total') return `${e.acumulado ? 'Acumulado: ' : ''}${CALCULOS.find(([k]) => k === (e.calculo ?? 'sumar'))![1]}${e.campo ? ` ${e.campo}` : ''}`
    return `${e.a || '…'} ${SIGNO[e.operacion ?? '*']} ${e.b || '…'}`
  }
  const numerico = (e: Elemento) => e.tipo === 'total' || e.tipo === 'formula' || (e.tipo === 'campo' && !e.relacion && ['entero', 'decimal'].includes(ide.tablas.find((t) => t.nombre === r.tabla)?.columnas.find((c) => c.nombre === e.campo)?.tipo ?? ''))
  const estilo = (e: Elemento) => {
    const tamano = e.tamano ?? TAMANO
    const lado = e.alineacion ?? (numerico(e) ? 'derecha' : 'izquierda')
    return `font-size:${tamano}px;line-height:${INTERLINEA};color:${e.color ?? '#1d2529'};background:${e.fondo ?? 'none'};font-weight:${e.negrita ? 700 : 400};font-style:${e.cursiva ? 'italic' : 'normal'};text-decoration:${e.subrayado ? 'underline' : 'none'};text-align:${{ izquierda: 'left', centro: 'center', derecha: 'right' }[lado]};align-content:${e.alto >= tamano * INTERLINEA * 2 ? 'start' : 'center'}`
  }
</script>

<div class="disenador">
  <div class="modo" role="tablist" aria-label="Informe">
    <button role="tab" aria-selected={!ide.previa} onclick={() => (ide.previa = false)}><Icono nombre="editar" medida={14} />Diseño</button>
    <button role="tab" aria-selected={ide.previa} disabled={!ide.conectado || !r.tabla} onclick={() => (ide.previa = true)}><Icono nombre="reporte" medida={14} />Vista previa</button>
    {#if !ide.previa}
      <span></span>
      <button class="propio" onclick={() => ide.elegirElementos([])}><Icono nombre="propiedades" medida={14} />Tabla, grupos, orden y filtro</button>
    {/if}
  </div>
  {#if ide.previa}
    <div class="previa"><VistaInforme informe={$state.snapshot(r) as typeof r} tablas={ide.tablas} acento={ide.proyecto!.tema.acento} alCerrar={() => (ide.previa = false)} /></div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="mesa" role="application" aria-label="Diseño de {r.nombre}" tabindex="0" bind:this={foco} onkeydown={tecla} onpointerdown={(e) => { if (e.target === e.currentTarget) ide.elegirElementos([]) }}>
      <div class="papel" style:width="{ancho}px">
        <div class="regla" style="background-size:{cm}px 100%" aria-hidden="true">
          {#each { length: Math.floor(ancho / cm) }, i (i)}<i style:left="{(i + 1) * cm}px">{i + 1}</i>{/each}
        </div>
        <div class="hojas" bind:this={hojas}>
          {#each r.secciones as s, i (`${s.tipo}${s.nivel ?? ''}`)}
            <div class={['seccion', { elegida: ide.seccion === i, apagada: !s.visible }]}>
              <button class="titulo" onclick={() => ide.elegirSeccion(i)}>{nombreSeccion(r, s)}{#if !s.visible}<em>No se imprime</em>{/if}</button>
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class={['cuerpo', { destino: ide.arrastre, puntos: pref.mostrarCuadricula }]} data-cuerpo={i} data-seccion="{s.tipo}{s.nivel ?? ''}" style="height:{s.alto}px;--fondo-seccion:{s.fondo ?? '#fff'}"
                onpointerdown={(e) => tomarFondo(e, i)} oncontextmenu={(e) => abrirMenu(e, i)}>
                {#each s.elementos as e (e.id)}
                  <!-- svelte-ignore a11y_no_static_element_interactions -->
                  <div class={['elemento', `de-${e.tipo}`, { elegido: ide.seleccion.includes(e.id) }]} data-elemento={e.tipo} data-campo={e.campo} title={e.tipo === 'campo' && e.relacion ? `${e.campo}: ${e.relacion.mostrar} de ${e.relacion.tabla}` : undefined}
                    style="left:{e.x}px;top:{e.y}px;width:{e.ancho}px;height:{e.alto}px" onpointerdown={(ev) => tomar(ev, e)} oncontextmenu={(ev) => abrirMenu(ev, i, e)}>
                    {#if e.tipo === 'linea'}<div class="trazo" style="{e.vertical ? 'width' : 'height'}:{e.grosor ?? 1}px;background:{e.color ?? '#1d2529'}"></div>
                    {:else if e.tipo === 'recuadro'}<div class="caja" style="background:{e.fondo ?? 'none'};border:{e.grosor ?? 1}px solid {e.colorBorde ?? '#1d2529'}"></div>
                    {:else if e.tipo === 'imagen'}{#if e.imagen}<img src={e.imagen} alt="" draggable="false" />{:else}<div class="hueco"><Icono nombre="imagen" />Elige la imagen</div>{/if}
                    {:else if e.tipo === 'grafico'}<div class="hueco"><Icono nombre="grafico" medida={28} />{e.grafico?.grupo ? `Gráfico por ${e.grafico.grupo}` : 'Elige el campo del gráfico'}</div>
                    {:else}<div class="letra" style={estilo(e)}>{muestra(e)}</div>{/if}
                  </div>
                {/each}
                {#if ide.elementos.length === 1 && seccionDe(ide.elementos[0].id) === i}
                  {const e = $derived(ide.elementos[0])}
                  <div class="asas" style="left:{e.x}px;top:{e.y}px;width:{e.ancho}px;height:{e.alto}px">
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    {#each ASAS as a (a)}<span class="asa {a}" onpointerdown={(ev) => tomarAsa(ev, e, a)}></span>{/each}
                  </div>
                {/if}
                {#if marco?.seccion === i}<div class="marco" style="left:{marco.x}px;top:{marco.y}px;width:{marco.ancho}px;height:{marco.alto}px"></div>{/if}
              </div>
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="borde" title="Arrastra para cambiar el alto" data-alto="{s.tipo}{s.nivel ?? ''}" onpointerdown={(e) => tomarAlto(e, s)}></div>
            </div>
          {/each}
        </div>
      </div>
      <p class="medidas">{medidaPapel(r).ancho > medidaPapel(r).alto ? 'Horizontal' : 'Vertical'}. Arrastra campos desde «Campos» a la sección en la que deben salir.</p>
    </div>
  {/if}
</div>
{#if contextual}<MenuContextual {opciones} x={contextual.x} y={contextual.y} alElegir={hacer} alCerrar={() => (contextual = null)} />{/if}

<style>
  .disenador { display: flex; flex-direction: column; height: 100%; min-height: 0; user-select: none; -webkit-user-select: none; }
  .modo { display: flex; flex: none; gap: 2px; align-items: center; padding: 3px 8px; background: var(--superficie); border-bottom: 1px solid var(--linea); font-size: 13px; }
  .modo span { flex: 1; }
  .modo button { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px; border: 1px solid transparent; border-radius: 3px; background: none; cursor: pointer; }
  .modo button:hover:not(:disabled) { background: var(--resalte); }
  .modo button:disabled { opacity: 0.45; cursor: default; }
  .modo button[aria-selected='true'] { border-color: var(--acento); background: var(--resalte); font-weight: 500; }
  .previa { flex: 1; min-height: 0; }
  .mesa { flex: 1; min-height: 0; padding: 16px 24px; overflow: auto; outline: none; }
  .papel { box-shadow: 0 2px 12px rgb(0 0 0 / 0.16); }
  .regla { position: relative; height: 18px; overflow: hidden; border-bottom: 1px solid var(--linea); background-color: var(--superficie); background-image: linear-gradient(to left, var(--borde) 1px, transparent 1px); background-repeat: repeat-x; background-position: 0 12px; }
  .regla i { position: absolute; top: 0; padding-right: 3px; color: var(--tenue); font-size: 10px; font-style: normal; transform: translateX(-100%); }
  .hojas { position: relative; }
  .titulo { display: flex; gap: 10px; width: 100%; height: 20px; padding: 0 8px; border: 0; background: #dfe8e9; color: #162e33; font-size: 12px; line-height: 20px; text-align: left; cursor: pointer; }
  .titulo em { color: #486166; }
  .elegida > .titulo { background: var(--acento); color: var(--sobre-acento); }
  .elegida > .titulo em { color: inherit; }
  .cuerpo { position: relative; touch-action: none; user-select: none; -webkit-user-select: none; background-color: var(--fondo-seccion); }
  .cuerpo.puntos { background-image: radial-gradient(circle, rgb(119 137 139 / 0.45) 0.75px, transparent 1px); background-size: 16px 16px; background-position: -8px -8px; }
  .cuerpo.destino:hover { box-shadow: inset 0 0 0 2px var(--acento); }
  .apagada .cuerpo { opacity: 0.45; }
  .borde { height: 7px; margin: -2px 0; position: relative; z-index: 3; cursor: ns-resize; }
  .borde::after { content: ''; position: absolute; inset: 3px 0 auto; border-top: 1px solid #afc5c8; }
  .borde:hover::after { border-top: 2px solid var(--acento); }
  .elemento { position: absolute; cursor: move; color: #1d2529; }
  .elemento:hover { outline: 1px dashed #77898b; z-index: 1; }
  .elemento:is(.de-campo, .de-total, .de-formula) { box-shadow: inset 0 0 0 1px #cddbdd; }
  .elemento.de-linea { min-width: 3px; min-height: 3px; }
  .elemento.elegido { outline: 2px solid var(--acento); outline-offset: 1px; }
  .letra, .caja, .hueco { width: 100%; height: 100%; overflow: hidden; }
  .letra { white-space: pre-wrap; overflow-wrap: anywhere; }
  .elemento:is(.de-campo, .de-total, .de-formula) .letra { white-space: nowrap; text-overflow: ellipsis; }
  .trazo { width: 100%; height: 100%; }
  .hueco { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border: 1px dashed #77898b; background: rgb(244 248 248 / 0.8); color: #486166; font-size: 12px; text-align: center; }
  img { width: 100%; height: 100%; pointer-events: none; }
  .asas { position: absolute; z-index: 4; pointer-events: none; }
  .asa { position: absolute; width: 9px; height: 9px; border: 2px solid var(--acento); border-radius: 2px; background: var(--superficie); transform: translate(-50%, -50%); pointer-events: auto; }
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
  .marco { position: absolute; border: 1px solid var(--acento); background: color-mix(in srgb, var(--acento) 12%, transparent); pointer-events: none; }
  .medidas { margin-top: 12px; color: var(--tenue); font-size: 12.5px; }
</style>
