<script lang="ts">
  import ControlVista from '../nucleo/ControlVista.svelte'
  import { aplicarTema } from '../nucleo/api'
  import BarraHerramientas from '../nucleo/BarraHerramientas.svelte'
  import { ajustar, encajar, estirar, guias, mover, redimensionar, seTocan, type Asa, type Caja, type Guia } from '../nucleo/geometria'
  import { antepasados } from '../nucleo/herencia'
  import Icono from '../nucleo/Icono.svelte'
  import type { Opcion } from '../nucleo/ListaMenu.svelte'
  import MenuContextual from '../nucleo/MenuContextual.svelte'
  import { ANCHO_BARRA, cajaInterior, CATALOGO, conContenido, divisionDe, seVe, ventanaDe, type Control } from '../nucleo/modelo'
  import iconoApp from './icono.svg'
  import { paso, pref } from './preferencias.svelte'
  import { ide } from './estado.svelte'

  const ASAS: Asa[] = ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o']
  let hoja = $state<HTMLElement>()
  let marco = $state<Caja | null>(null)
  /** Líneas que se ven mientras algo queda alineado. */
  let lineas = $state.raw<Guia[]>([])

  const f = $derived(ide.formulario!)
  const p = $derived(ide.proyecto!)
  const v = $derived(ventanaDe(f))
  const titulo = $derived({ formulario: f.titulo, aplicacion: p.nombre, ambos: `${f.titulo} - ${p.nombre}` }[v.rotulo])
  /** Con lo que hereda, que se ve pero se cambia en su formulario. */
  const todo = $derived(ide.contexto)
  const propio = (c: Control) => f.controles.some((k) => k.id === c.id)
  const ajenos = $derived(todo === f ? [] : todo.controles.filter((c) => !propio(c)))
  const suyo = (c: Control) => antepasados(p, f).find((o) => o.controles.some((k) => k.id === c.id))
  const deBarra = (t: Control['tipo']) => todo.controles.find((c) => c.tipo === t)
  const enBandeja = $derived(f.controles.filter((c) => CATALOGO[c.tipo].bandeja))
  const seVeAqui = (c: Control) => !CATALOGO[c.tipo].bandeja && seVe(todo, c, ide.pagina, () => true)
  let marcoVentana = $state<HTMLElement>()
  let contextual = $state<{ x: number; y: number } | null>(null)

  // El lienzo usa los colores de la aplicación, no los del IDE.
  $effect(() => {
    if (marcoVentana) aplicarTema(marcoVentana, p.tema)
  })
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

  const contorno = (l: Caja[]): Caja => {
    const x = Math.min(...l.map((c) => c.x))
    const y = Math.min(...l.map((c) => c.y))
    return { x, y, ancho: Math.max(...l.map((c) => c.x + c.ancho)) - x, alto: Math.max(...l.map((c) => c.y + c.alto)) - y }
  }
  /** Con qué se alinea algo: los controles a la vista que no se mueven y el sitio en el que está. */
  function vecinos(c: Control, moviendo: Set<string>) {
    const dentro = c.dentro
    const padre = f.controles.find((k) => k.id === dentro?.id)
    return {
      otras: todo.controles.filter((k) => !moviendo.has(k.id) && k.id !== dentro?.id && seVeAqui(k)).map(caja),
      marco: padre ? cajaInterior(padre, dentro!.pagina) : { x: 0, y: 0, ancho: f.ancho, alto: f.alto },
    }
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
    if (c.tipo === 'pestanas') {
      const t = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-pagina]')].find((t) => {
        const r = t.getBoundingClientRect()
        return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom
      })
      if (t) ide.paginas[c.id] = Number(t.dataset.pagina)
    }
    const ids = conContenido(f, ide.seleccion)
    const grupo = f.controles.filter((c) => ids.has(c.id))
    const antes = grupo.map(caja)
    const inicio = contorno(f.controles.filter((k) => ide.seleccion.includes(k.id)).map(caja))
    const cerca = vecinos(c, ids)
    let movido = false
    seguir(e, (dx, dy, ev) => {
      if (!movido && Math.hypot(dx, dy) < 4) return
      if (!movido) ide.anotar()
      movido = true
      // Con Alt se mueve libre, sin guías ni cuadrícula.
      const libre = { ...inicio, x: inicio.x + dx, y: inicio.y + dy }
      const g = pref.guias && !ev.altKey ? guias(libre, cerca.otras, cerca.marco) : { dx: 0, dy: 0, lineas: [] }
      const conGuia = { x: g.lineas.some((l) => l.eje === 'x'), y: g.lineas.some((l) => l.eje === 'y') }
      const cuadros = mover(antes, dx, dy, ev.altKey ? 1 : paso())
      const justos = mover(antes, Math.round(dx + g.dx), Math.round(dy + g.dy), 1)
      grupo.forEach((k, i) => Object.assign(k, cuadros[i], { x: conGuia.x ? justos[i].x : cuadros[i].x, y: conGuia.y ? justos[i].y : cuadros[i].y }))
      lineas = g.lineas
    }, () => {
      lineas = []
      if (movido) ide.reubicar([...ide.seleccion])
    })
  }

  /** Las medidas de partida: cada paso del arrastre se calcula desde ellas y no se acumulan redondeos. */
  function foto() {
    const cajas = f.controles.map(caja)
    return () => f.controles.forEach((c, i) => Object.assign(c, cajas[i]))
  }

  function tomarAsa(e: PointerEvent, c: Control, asa: Asa) {
    e.stopPropagation()
    e.preventDefault()
    const antes = caja(c)
    const volver = foto()
    const cerca = vecinos(c, conContenido(f, [c.id]))
    ide.anotar()
    seguir(e, (dx, dy, ev) => {
      volver()
      const cuadro = estirar(antes, asa, dx, dy, ev.altKey ? 1 : paso(), 8)
      const lados = { x: asa.includes('e') ? ['fin' as const] : asa.includes('o') ? ['ini' as const] : [], y: asa.startsWith('s') ? ['fin' as const] : asa.startsWith('n') ? ['ini' as const] : [] }
      const g = pref.guias && !ev.altKey ? guias(estirar(antes, asa, dx, dy, 1, 8), cerca.otras, cerca.marco, 5, lados) : { dx: 0, dy: 0, lineas: [] }
      const justo = estirar(antes, asa, Math.round(dx + g.dx), Math.round(dy + g.dy), 1, 8)
      if (g.lineas.some((l) => l.eje === 'x')) Object.assign(cuadro, { x: justo.x, ancho: justo.ancho })
      if (g.lineas.some((l) => l.eje === 'y')) Object.assign(cuadro, { y: justo.y, alto: justo.alto })
      encajar(f, c, cuadro)
      lineas = g.lineas
    }, () => (lineas = []))
  }

  /** Barra de un divisor: reparte el sitio entre sus dos partes. */
  function tomarBarra(e: PointerEvent, c: Control) {
    e.stopPropagation()
    e.preventDefault()
    const antes = divisionDe(c)
    const volver = foto()
    ide.anotar()
    seguir(e, (dx, dy, ev) => {
      volver()
      c.division = antes
      encajar(f, c, { division: divisionDe(c, undefined, ajustar(antes + (c.vertical ? dx : dy), ev.altKey ? 1 : paso())) })
    })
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
        const dentro = f.controles.filter((c) => seVeAqui(c) && seTocan(c, marco!)).map((c) => c.id)
        ide.seleccion = [...new Set([...previos, ...dentro])]
      },
      () => (marco = null),
    )
  }

  function tomarBorde(e: PointerEvent) {
    e.stopPropagation()
    e.preventDefault()
    const { ancho, alto } = f
    const volver = foto()
    ide.anotar()
    seguir(e, (dx, dy) => {
      volver()
      Object.assign(f, { ancho, alto })
      redimensionar(f, Math.max(80, ajustar(ancho + dx, paso())), Math.max(40, ajustar(alto + dy, paso())))
    })
  }

  function tecla(e: KeyboardEvent) {
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const d = flechas[e.key]
    if (d && ide.elegidos.length) {
      e.preventDefault()
      const n = e.altKey ? 1 : paso()
      const ids = conContenido(f, ide.seleccion)
      const grupo = e.shiftKey ? ide.elegidos : f.controles.filter((c) => ids.has(c.id))
      ide.cambiar(() => {
        if (e.shiftKey) {
          for (const c of grupo) {
            encajar(f, c, { ancho: Math.max(8, c.ancho + d[0] * n), alto: Math.max(8, c.alto + d[1] * n) })
          }
        } else {
          mover(grupo.map(caja), d[0] * n, d[1] * n, 1).forEach((q, i) => Object.assign(grupo[i], q))
          ide.reubicar([...ide.seleccion])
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

  function elegir(e: PointerEvent, c: Control) {
    e.stopPropagation()
    hoja!.focus()
    if (!propio(c)) return void (ide.seleccion = [])
    ide.seleccion = e.shiftKey || e.ctrlKey ? [...new Set([...ide.seleccion, c.id])] : [c.id]
  }
  /** Como en Visual Basic: doble clic lleva a lo que hace el control. */
  function dobleClic(c: Control) {
    const otro = !propio(c) && suyo(c)
    if (otro) {
      ide.mostrar({ que: 'formulario', id: otro.id })
      ide.seleccion = [c.id]
      return
    }
    ide.seleccion = [c.id]
    if (c.elementos) ide.editandoMenu = c.id
    else {
      pref.propiedades = true
      ide.pestanaPropiedades = 'eventos'
    }
  }

  function abrirMenu(e: MouseEvent, c?: Control) {
    e.preventDefault()
    e.stopPropagation()
    if (c && !propio(c)) ide.seleccion = []
    else if (c && !ide.seleccion.includes(c.id)) ide.seleccion = [c.id]
    else if (!c) ide.seleccion = []
    contextual = { x: e.clientX, y: e.clientY }
  }
  const opciones = $derived.by<Opcion[]>(() => {
    const hay = ide.elegidos.length > 0
    const o = (id: string, texto: string, icono: string | undefined, atajo: string | undefined, activo = true): Opcion => ({ id, texto, icono, atajo, activo })
    return [
      o('cortar', 'Cortar', 'cortar', 'Ctrl+X', hay), o('copiar', 'Copiar', 'copiar', 'Ctrl+C', hay), o('pegar', 'Pegar', 'pegar', 'Ctrl+V', ide.hayCopiados), o('eliminar', 'Eliminar', 'eliminar', 'Supr', hay),
      o('s1', '-', undefined, undefined), o('frente', 'Traer al frente', 'al_frente', undefined, hay), o('fondo', 'Enviar al fondo', 'al_fondo', undefined, hay), o('propio', 'Guardar como control propio…', 'estrella', undefined, hay),
      o('s2', '-', undefined, undefined), o('eventos', 'Eventos', 'eventos', undefined), o('propiedades', 'Propiedades', 'propiedades', 'F4'),
    ]
  })
  function hacer(o: Opcion) {
    const ver = (q: 'eventos' | 'propiedades') => {
      pref.propiedades = true
      ide.pestanaPropiedades = q
    }
    const que: Record<string, () => unknown> = {
      cortar: () => (ide.copiar(), ide.eliminarElegidos()), copiar: () => ide.copiar(), pegar: () => ide.pegar(), eliminar: () => ide.eliminarElegidos(),
      frente: () => ide.apilar('frente'), fondo: () => ide.apilar('fondo'), propio: () => (ide.guardandoPlantilla = true), eventos: () => ver('eventos'), propiedades: () => ver('propiedades'),
    }
    que[o.id]?.()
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

{#snippet franja(c: Control | undefined, clase: string, contenido: import('svelte').Snippet)}
  {#if c}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class={['franja', clase, { elegido: ide.seleccion.includes(c.id), oculto: !c.visible }]} data-nombre={c.nombre}
      onpointerdown={(e) => elegir(e, c)} ondblclick={() => dobleClic(c)} oncontextmenu={(e) => abrirMenu(e, c)}>
      <div inert>{@render contenido()}</div>
    </div>
  {/if}
{/snippet}
{#snippet menuDe()}
  <div class="menus">{#each deBarra('menu')?.elementos ?? [] as e (e.id)}<span>{e.texto}</span>{:else}<em>Menú vacío: haz doble clic para editarlo</em>{/each}</div>
{/snippet}
{#snippet herramientasDe()}
  {#if deBarra('barra_herramientas')?.elementos?.length}<BarraHerramientas elementos={deBarra('barra_herramientas')!.elementos!} />
  {:else}<div class="menus alta"><em>Barra vacía: haz doble clic para editarla</em></div>{/if}
{/snippet}
{#snippet estadoDe()}<div class="estado">{deBarra('barra_estado')?.texto}</div>{/snippet}

<div class="diseno">
  <div class="mesa">
    <div class={['ventana', { 'sin-borde': v.borde === 'sin_borde' }]} style:width="{f.ancho + 2}px" bind:this={marcoVentana}>
      {#if v.borde !== 'sin_borde'}
        <div class="barra">
          <img src={v.icono ?? p.icono ?? iconoApp} alt="" /><span>{titulo}</span>
          {#if v.minimizar}<i class="min"></i>{/if}
          {#if v.maximizar && v.borde === 'redimensionable'}<i class="max"></i>{/if}
          <i class="equis"><Icono nombre="cerrar" medida={12} /></i>
        </div>
      {/if}
      {@render franja(deBarra('menu'), 'menu', menuDe)}
      {@render franja(deBarra('barra_herramientas'), 'botones', herramientasDe)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div class={['hoja', { destino: ide.arrastre, puntos: pref.mostrarCuadricula }]} role="application" aria-label="Diseño de {f.nombre}" tabindex="0"
        style="height:{f.alto}px;--fondo-formulario:{f.colorFondo ?? 'var(--fondo)'};--paso:{Math.max(8, pref.cuadricula) * (pref.cuadricula < 8 ? 1 : pref.cuadricula < 12 ? 2 : 1)}px"
        bind:this={hoja} onpointerdown={tomarFondo} onkeydown={tecla} oncontextmenu={(e) => abrirMenu(e)}>
        {#each ajenos as c (c.id)}
          {#if seVeAqui(c)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="control heredado" title="{c.nombre}, de «{suyo(c)?.nombre}». Doble clic para cambiarlo allí" data-heredado={c.nombre}
              style="left:{c.x}px;top:{c.y}px;width:{c.ancho}px;height:{c.alto}px" ondblclick={() => dobleClic(c)}>
              <div class="muestra" inert><ControlVista control={c} tablas={ide.tablas} refresco={ide.refresco} pagina={ide.pagina(c.id)} diseno valor={null} /></div>
            </div>
          {/if}
        {/each}
        {#each f.controles as c (c.id)}
          {#if seVeAqui(c)}
            {const elegido = $derived(ide.seleccion.includes(c.id))}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class={['control', { elegido, oculto: !c.visible, contenedor: CATALOGO[c.tipo].contenedor }]} data-nombre={c.nombre}
              style="left:{c.x}px;top:{c.y}px;width:{c.ancho}px;height:{c.alto}px" onpointerdown={(e) => tomar(e, c)} ondblclick={() => dobleClic(c)} oncontextmenu={(e) => abrirMenu(e, c)}>
              <div class="muestra" inert><ControlVista control={c} tablas={ide.tablas} refresco={ide.refresco} pagina={ide.pagina(c.id)} diseno
                valor={c.tipo === 'casilla' || c.tipo === 'interruptor' ? c.inicial === 'true' : ['hoy', 'ahora'].includes(c.inicial ?? '') ? null : (c.inicial ?? null)} /></div>
            </div>
          {/if}
        {/each}
        {#if ide.elegidos.length === 1 && seVeAqui(ide.elegidos[0])}
          {const c = $derived(ide.elegidos[0])}
          <!-- Encima de todo: las asas de un contenedor no deben quedar tapadas por su contenido. -->
          <div class="asas" style="left:{c.x}px;top:{c.y}px;width:{c.ancho}px;height:{c.alto}px">
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            {#each ASAS as a (a)}<span class="asa {a}" onpointerdown={(e) => tomarAsa(e, c, a)}></span>{/each}
            {#if c.tipo === 'divisor'}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <span class={['barra-divisor', { vertical: c.vertical }]} title="Mover el divisor" style="{c.vertical ? 'left' : 'top'}:{divisionDe(c)}px;{c.vertical ? 'width' : 'height'}:{ANCHO_BARRA}px" onpointerdown={(e) => tomarBarra(e, c)}></span>
            {/if}
          </div>
        {/if}
        {#each lineas as g, i (i)}
          <div class={['guia', g.eje, { hueco: g.hueco }]} style={g.eje === 'x' ? (g.hueco ? `left:${g.desde}px;top:${g.en}px;width:${g.hasta - g.desde}px` : `left:${g.en}px;top:${g.desde}px;height:${g.hasta - g.desde}px`) : g.hueco ? `top:${g.desde}px;left:${g.en}px;height:${g.hasta - g.desde}px` : `top:${g.en}px;left:${g.desde}px;width:${g.hasta - g.desde}px`}></div>
        {/each}
        {#if marco}<div class="marco" style="left:{marco.x}px;top:{marco.y}px;width:{marco.ancho}px;height:{marco.alto}px"></div>{/if}
        {#if !todo.controles.length}
          <p class="vacio">Arrastra aquí un control, un campo o una tabla completa.</p>
        {/if}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <span class="esquina" onpointerdown={tomarBorde}></span>
      </div>
      {@render franja(deBarra('barra_estado'), 'pie', estadoDe)}
    </div>
  </div>
  {#if enBandeja.length}
    <div class="bandeja" role="toolbar" aria-label="Componentes">
      {#each enBandeja as c (c.id)}
        <button aria-pressed={ide.seleccion.includes(c.id)} data-nombre={c.nombre} onpointerdown={(e) => elegir(e, c)} ondblclick={() => dobleClic(c)} oncontextmenu={(e) => abrirMenu(e, c)}>
          <Icono nombre={c.tipo} />{c.nombre}
        </button>
      {/each}
    </div>
  {/if}
</div>
{#if contextual}<MenuContextual {opciones} x={contextual.x} y={contextual.y} alElegir={hacer} alCerrar={() => (contextual = null)} />{/if}

<style>
  .diseno { display: flex; flex-direction: column; height: 100%; }
  .mesa { flex: 1; min-height: 0; overflow: auto; padding: 24px; }
  .bandeja { display: flex; flex: none; flex-wrap: wrap; gap: 4px; max-height: 96px; padding: 6px 10px; overflow: auto; border-top: 1px solid var(--linea); background: var(--superficie); }
  .bandeja button { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border: 1px solid transparent; border-radius: 3px; background: none; font-size: 13px; cursor: pointer; }
  .bandeja button:hover { background: var(--resalte); }
  .bandeja button[aria-pressed='true'] { border-color: var(--acento); background: var(--resalte); }
  .franja { cursor: pointer; }
  .franja:hover { outline: 1px dashed var(--borde); outline-offset: -1px; }
  .franja.elegido { outline: 2px solid var(--acento); outline-offset: -2px; }
  .menus { display: flex; align-items: center; height: 30px; padding: 0 4px; background: var(--superficie); font-size: 13px; }
  .menus.alta { height: 40px; border-bottom: 1px solid var(--linea); }
  .menus span { padding: 0 9px; }
  .menus em { padding: 0 9px; color: var(--tenue); font-style: normal; }
  .estado { height: 26px; padding: 3px 10px; overflow: hidden; border-top: 1px solid var(--linea); background: var(--superficie); font-size: 13px; }
  .ventana { border: 1px solid var(--borde); border-radius: 7px; background: var(--fondo); box-shadow: 0 4px 18px rgb(0 0 0 / 0.1); }
  .ventana.sin-borde { border-style: dashed; border-radius: 0; }
  .barra { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 4px 0 10px; border-bottom: 1px solid var(--linea); border-radius: 7px 7px 0 0; background: var(--superficie); }
  .barra img { width: 16px; height: 16px; object-fit: contain; }
  .barra span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .barra i { position: relative; display: grid; place-items: center; width: 28px; height: 24px; color: var(--tenue); }
  .barra .min::after { content: ''; width: 10px; border-top: 1px solid; }
  .barra .max::after { content: ''; width: 10px; height: 10px; border: 1px solid; }
  .hoja {
    position: relative; overflow: clip; outline: none; touch-action: none; user-select: none; -webkit-user-select: none; background-color: var(--fondo-formulario);
  }
  .hoja.puntos {
    background-image: radial-gradient(circle, color-mix(in srgb, var(--borde) 38%, transparent) 0.75px, transparent 1px);
    background-size: var(--paso) var(--paso); background-position: calc(var(--paso) / -2) calc(var(--paso) / -2);
  }
  .hoja.destino { box-shadow: inset 0 0 0 2px var(--acento); }
  .control { position: absolute; cursor: move; }
  .control:hover { outline: 1px dashed var(--borde); }
  .control.elegido { outline: 2px solid var(--acento); outline-offset: 1px; }
  .control.contenedor { outline-offset: -1px; }
  .asas { position: absolute; z-index: 2; pointer-events: none; }
  .asa { pointer-events: auto; }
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
  .heredado { opacity: 0.6; outline: 1px dotted var(--borde); }
  .guia { position: absolute; z-index: 3; pointer-events: none; border: 0 solid #d6336c; }
  .guia.x, .guia.y.hueco { border-left-width: 1px; }
  .guia.y, .guia.x.hueco { border-top-width: 1px; }
  .guia.x.hueco { border-left-width: 0; border-top-width: 3px; margin-top: -1px; }
  .guia.y.hueco { border-top-width: 0; border-left-width: 3px; margin-left: -1px; }
  .barra-divisor { position: absolute; left: 0; right: 0; background: color-mix(in srgb, var(--acento) 35%, transparent); pointer-events: auto; cursor: row-resize; }
  .barra-divisor.vertical { right: auto; top: 0; bottom: 0; cursor: col-resize; }
  .marco { position: absolute; border: 1px solid var(--acento); background: color-mix(in srgb, var(--acento) 12%, transparent); }
  .vacio { position: absolute; inset: 0; display: grid; place-items: center; color: var(--tenue); pointer-events: none; }
  .esquina { position: absolute; right: -1px; bottom: -1px; width: 16px; height: 16px; cursor: nwse-resize; border-right: 4px solid var(--borde); border-bottom: 4px solid var(--borde); border-radius: 0 0 7px 0; }
</style>
