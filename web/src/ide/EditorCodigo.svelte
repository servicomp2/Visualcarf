<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { completar } from '../nucleo/herencia'
  import { mensajeError } from '../nucleo/api'
  import { notar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { contextoDe, unidadesDe } from '../nucleo/codigo/proyecto'
  import type { Accion, Control, Proyecto } from '../nucleo/modelo'
  import { codigo } from './codigo.svelte'
  import { depuracion } from './depuracion.svelte'
  import { alSaltar, colorear, controlDe, eventoPrincipal, eventosCodigo, rutinasDe, sangradoDeCierre, sugerir, type EventoCodigo, type Sugerencia } from './escritura'
  import { ide, type UnidadAbierta } from './estado.svelte'

  let { unidad: u }: { unidad: UnidadAbierta } = $props()
  const p = $derived(ide.proyecto!)
  const f = $derived(p.formularios.find((o) => o.id === u.id) ?? null)
  const modulo = $derived(p.modulos?.find((m) => m.id === u.id) ?? null)
  const entero = $derived(f && completar(p, f))

  const ALTO = 20
  const LADO = 8
  const ARRIBA = 6
  let caja = $state<HTMLTextAreaElement>()
  let zona = $state<HTMLDivElement>()
  let regla = $state<HTMLSpanElement>()
  let letra = $state(7.8)
  let posicion = $state(0)
  const lineas = $derived(colorear(u.codigo))
  const sitio = $derived.by(() => {
    const antes = u.codigo.slice(0, posicion)
    return { linea: antes.split('\n').length, columna: posicion - antes.lastIndexOf('\n') }
  })
  const suyos = $derived(codigo.errores.filter((e) => e.unidad === u.nombre))
  const conError = $derived(new Map(suyos.toReversed().map((e) => [e.linea, e.mensaje])))
  const paradas = $derived(new Set(codigo.paradas[u.nombre]))
  const parada = $derived(depuracion.parada?.codigo?.unidad === u.nombre ? depuracion.parada.codigo.linea : 0)

  $effect(() => {
    if (regla) letra = regla.getBoundingClientRect().width / 100
  })
  // Quien abre el código puede pedir una línea.
  $effect(() => {
    const ir = codigo.ir
    if (ir?.id !== u.id || !caja) return
    untrack(() => {
      codigo.ir = null
      const l = u.codigo.split('\n')
      const n = Math.min(ir.linea, l.length)
      const desde = l.slice(0, n - 1).reduce((s, x) => s + x.length + 1, 0)
      const sangria = /^\s*/.exec(l[n - 1])![0].length
      tick().then(() => poner(desde + Math.min(l[n - 1].length, ir.columna ? ir.columna - 1 : sangria), true))
    })
  })

  function poner(k: number, centrar = false) {
    if (!caja) return
    caja.focus({ preventScroll: true })
    caja.setSelectionRange(k, k)
    posicion = k
    asomar(centrar)
  }
  /** La línea en la que se escribe queda siempre a la vista. */
  async function asomar(centrar = false) {
    await tick()
    if (!zona) return
    const y = (sitio.linea - 1) * ALTO + ARRIBA
    if (centrar && (y < zona.scrollTop || y > zona.scrollTop + zona.clientHeight - ALTO * 3)) zona.scrollTop = y - zona.clientHeight / 3
    else if (y < zona.scrollTop) zona.scrollTop = y - ARRIBA
    else if (y + ALTO + ARRIBA > zona.scrollTop + zona.clientHeight) zona.scrollTop = y + ALTO + ARRIBA - zona.clientHeight
    const x = (sitio.columna - 1) * letra
    const ancho = zona.clientWidth - 70
    if (x < zona.scrollLeft) zona.scrollLeft = Math.max(0, x - 40)
    else if (x > zona.scrollLeft + ancho) zona.scrollLeft = x - ancho + 40
  }

  function alEscribir() {
    const texto = caja!.value
    const n = texto.split('\n').length - lineas.length
    ide.cambiarCodigo(u.id, texto)
    posicion = caja!.selectionStart
    if (n) {
      codigo.mover(u.nombre, sitio.linea - Math.max(0, n), n)
      if (depuracion.activa) depuracion.enviarParadas()
    }
    asomar()
    ofrecer()
  }
  /** Así, Deshacer del propio campo sigue funcionando. */
  function escribir(texto: string, desde = caja!.selectionStart, hasta = caja!.selectionEnd) {
    caja!.focus()
    caja!.setSelectionRange(desde, hasta)
    if (texto) document.execCommand('insertText', false, texto)
    else if (desde !== hasta) document.execCommand('delete')
  }

  // ---- Sugerencias ----

  let opciones = $state.raw<Sugerencia[]>([])
  let elegida = $state(0)
  let desde = 0
  let lista = $state<HTMLDivElement>()
  const cerrar = () => (opciones = [])
  function ofrecer(pedidas = false) {
    cerrar()
    const k = caja!.selectionStart
    if (k !== caja!.selectionEnd || (!pedidas && !/[\p{L}\p{N}_.!]$/u.test(u.codigo.slice(0, k)))) return
    const q = $state.snapshot(p) as Proyecto
    const todas = unidadesDe(q)
    const r = sugerir({ nombre: u.nombre, clase: u.clase, codigo: u.codigo }, k, todas, contextoDe(q, ide.tablas))
    if (r.exacta && !pedidas) return
    opciones = r.lista
    desde = r.desde
    elegida = 0
  }
  function aceptar(s: Sugerencia) {
    const hasta = caja!.selectionStart
    cerrar()
    escribir(s.texto, desde, hasta)
    cerrar()
  }
  function mover(d: number) {
    elegida = (elegida + d + opciones.length) % opciones.length
    tick().then(() => lista?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }))
  }

  // ---- Teclado ----

  /** Con Esc y después Tab se sale del editor sin ratón. */
  let soltar = false
  function sangrar(menos: boolean) {
    const { value, selectionStart: a, selectionEnd: b } = caja!
    const ini = value.lastIndexOf('\n', a - 1) + 1
    if (!menos && !value.slice(a, b).includes('\n')) return escribir(' '.repeat(4 - ((a - ini) % 4)))
    const fin = value.indexOf('\n', Math.max(a, b - 1))
    const antes = value.slice(ini, fin < 0 ? undefined : fin)
    const ahora = antes.split('\n').map((l) => (menos ? l.replace(/^(?: {1,4}|\t)/, '') : l && `    ${l}`)).join('\n')
    if (ahora === antes) return
    escribir(ahora, ini, ini + antes.length)
    if (antes.includes('\n')) caja!.setSelectionRange(ini, ini + ahora.length)
    else caja!.setSelectionRange(Math.max(ini, a + ahora.length - antes.length), Math.max(ini, b + ahora.length - antes.length))
  }
  /** «End If», «Next» o «Else» se colocan a la altura de lo que cierran. */
  function alinear() {
    const k = caja!.selectionStart
    const nuevo = sangradoDeCierre(u.codigo, k)
    if (nuevo === null) return
    const ini = u.codigo.lastIndexOf('\n', k - 1) + 1
    const suyo = /^\s*/.exec(u.codigo.slice(ini, k))![0]
    if (suyo === nuevo) return
    escribir(nuevo, ini, ini + suyo.length)
    caja!.setSelectionRange(k + nuevo.length - suyo.length, k + nuevo.length - suyo.length)
  }
  function tecla(e: KeyboardEvent) {
    if (e.isComposing) return
    const saliendo = soltar
    soltar = false
    const listo = () => (e.preventDefault(), e.stopPropagation())
    if (opciones.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') return listo(), mover(e.key === 'ArrowDown' ? 1 : -1)
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') return listo(), aceptar(opciones[elegida])
      if (e.key === 'Escape') return listo(), cerrar()
    }
    if (e.key === 'Escape') soltar = true
    else if (e.key === ' ' && e.ctrlKey) return listo(), ofrecer(true)
    else if (e.key === 'F9') return listo(), alternar(sitio.linea)
    else if (e.key === 'Tab' && !saliendo && !e.ctrlKey && !e.altKey) return listo(), sangrar(e.shiftKey)
    else if (e.key === 'Enter' && !e.ctrlKey && !e.altKey) {
      listo()
      if (caja!.selectionStart === caja!.selectionEnd) alinear()
      const { sangrado, cierre } = alSaltar(u.codigo, caja!.selectionStart)
      escribir(`\n${sangrado}${cierre && `\n${cierre}`}`)
      if (cierre) poner(caja!.selectionStart - cierre.length - 1)
      cerrar()
    }
  }
  const SIN_PARADA = /^\s*(?:'.*|rem\b.*|(?:dim|const|private|public|sub|function|property|option)\b.*|end\s+(?:sub|function|property)\b.*)?$/i
  function alternar(n: number) {
    if (!paradas.has(n) && SIN_PARADA.test(u.codigo.split('\n')[n - 1] ?? '')) return notar('Ahí no se puede parar: esa línea no hace nada al ejecutarse.', 'aviso')
    depuracion.alternarParada(u.nombre, n)
  }

  // ---- Controles y eventos ----

  const rutinas = $derived(rutinasDe(u.codigo))
  const actual = $derived(rutinas.find((r) => sitio.linea >= r.linea && sitio.linea <= r.fin))
  const FORMULARIO = 'Form'
  /** De quién es una rutina: un control, el formulario o nadie. */
  const duenoDe = (r: string) => (!entero ? '' : (controlDe(entero, r)?.nombre ?? (eventosCodigo(null).some((e) => e.rutina.toLowerCase() === r.toLowerCase()) ? FORMULARIO : '')))
  let escogido = $state<string | null>(null)
  const objeto = $derived(escogido ?? (actual ? duenoDe(actual.nombre) : ''))
  const control = $derived<Control | null>(entero?.controles.find((c) => c.nombre === objeto) ?? null)
  const eventos = $derived<EventoCodigo[]>(!entero || !objeto ? [] : eventosCodigo(control))
  const escritas = $derived(new Set(rutinas.map((r) => r.nombre.toLowerCase())))
  const evento = $derived(actual && eventos.find((e) => e.rutina.toLowerCase() === actual.nombre.toLowerCase()))
  const propio = $derived(!control || !!f?.controles.some((c) => c.id === control.id))
  const bloques = $derived.by<Accion[]>(() => {
    if (!evento || !f || !propio) return []
    return evento.elemento ? evento.elemento.acciones : (((control ?? f) as unknown as Record<string, Accion[] | undefined>)[evento.evento] ?? [])
  })
  function elegirObjeto(n: string) {
    escogido = n
    const c = entero?.controles.find((c) => c.nombre === n) ?? null
    // Como en VB6, elegir un control lleva a su evento principal; aquí, solo si ya está escrito.
    const e = n ? eventoPrincipal(c) : undefined
    if (e && escritas.has(e.rutina.toLowerCase())) elegirEvento(e.rutina)
  }
  function elegirEvento(rutina: string) {
    const r = rutinas.find((r) => r.nombre.toLowerCase() === rutina.toLowerCase())
    if (r) codigo.ir = { id: u.id, linea: Math.min(r.linea + 1, r.fin) }
    else {
      const e = eventos.find((e) => e.rutina === rutina)
      if (e && f) ide.escribirEvento({ formulario: f, evento: e.evento, control: control ?? undefined, elemento: e.elemento })
    }
    escogido = null
  }
  const pasar = () => ide.eventoACodigo({ formulario: f!, evento: evento!.evento, control: control ? f!.controles.find((c) => c.id === control.id) : undefined, elemento: evento!.elemento })
  function verBloques() {
    ide.mostrar({ que: 'formulario', id: u.id })
    ide.seleccion = control ? [control.id] : []
    if (evento?.elemento) ide.editandoMenu = control!.id
    else ide.pestanaPropiedades = 'eventos'
  }
  let mal = $state('')
  function renombrar(e: Event & { currentTarget: HTMLInputElement }) {
    try {
      mal = ide.renombrarModulo(modulo!, e.currentTarget.value.trim())
    } catch (x) {
      mal = mensajeError(x)
    }
    if (mal) e.currentTarget.value = modulo!.nombre
  }
  const enLinea = $derived(conError.get(sitio.linea))
</script>

<div class="editor-codigo">
  <header>
    {#if modulo}
      <Icono nombre={modulo.clase === 'clase' ? 'clase' : 'codigo'} />
      <input class="campo nombre" id="modulo-nombre" aria-label={modulo.clase === 'clase' ? 'Nombre de la clase' : 'Nombre del módulo'} value={modulo.nombre} onchange={renombrar} />
    {:else if entero}
      <select class="campo" id="codigo-objeto" aria-label="Control" value={objeto} onchange={(e) => elegirObjeto(e.currentTarget.value)}>
        <option value="">(General)</option><option value={FORMULARIO}>Formulario</option>
        {#each entero.controles.filter((c) => eventosCodigo(c).length) as c (c.id)}<option value={c.nombre}>{c.nombre}</option>{/each}
      </select>
    {/if}
    {#if objeto}
      <select class="campo" id="codigo-evento" aria-label="Evento" value={evento?.rutina ?? ''} onchange={(e) => elegirEvento(e.currentTarget.value)}>
        {#if !evento}<option value="">Elige un evento…</option>{/if}
        {#each eventos as e (e.rutina)}<option value={e.rutina}>{e.texto}{escritas.has(e.rutina.toLowerCase()) ? ' •' : ''}</option>{/each}
      </select>
    {:else}
      <select class="campo" id="codigo-rutina" aria-label="Rutina" value={actual?.nombre ?? ''} onchange={(e) => elegirEvento(e.currentTarget.value)}>
        <option value="">(Declaraciones)</option>
        {#each rutinas as r, i (i)}<option value={r.nombre}>{r.nombre}</option>{/each}
      </select>
    {/if}
    {#if f}<button class="btn" title="Mayús+F7" onclick={() => ide.mostrar({ que: 'formulario', id: f.id })}><Icono nombre="formulario" />Ver formulario</button>{/if}
  </header>
  {#if mal}<p class="error" role="alert">{mal}</p>{/if}
  {#if bloques.length}
    <p class="bloques"><Icono nombre="informacion" medida={14} />Antes de este código se {bloques.length === 1 ? 'hace una acción' : `hacen ${bloques.length} acciones`} de los bloques.
      <button onclick={verBloques}>Ver los bloques</button><button onclick={pasar}>Pasar a código</button></p>
  {/if}
  <div class="zona" bind:this={zona} onscroll={cerrar}>
    <div class="margen" aria-hidden="true">
      {#each lineas as _, i (i)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class={{ mal: conError.has(i + 1), para: paradas.has(i + 1), aqui: parada === i + 1 }} data-linea={i + 1} title={conError.get(i + 1) ?? 'Detenerse aquí (F9)'} onclick={() => alternar(i + 1)}>{i + 1}</div>
      {/each}
    </div>
    <div class="hoja">
      <span class="regla" bind:this={regla} aria-hidden="true">{'0'.repeat(100)}</span>
      <div class="fondo" aria-hidden="true">
        {#if parada}<div class="barra aqui" style="top:{(parada - 1) * ALTO + ARRIBA}px"></div>{:else}<div class="barra" style="top:{(sitio.linea - 1) * ALTO + ARRIBA}px"></div>{/if}
        {#each suyos as e, i (i)}<i style="top:{e.linea * ALTO + ARRIBA - 4}px;left:{LADO + (e.columna - 1) * letra}px;width:{Math.max(1, e.largo) * letra}px"></i>{/each}
      </div>
      <pre aria-hidden="true">{#each lineas as l, i (i)}<div>{#each l as t, k (k)}<span class={t.c}>{t.t}</span>{/each}</div>{/each}</pre>
      <textarea bind:this={caja} id="codigo" aria-label="Código de {u.nombre}" value={u.codigo} wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off"
        oninput={alEscribir} onkeydown={tecla} onselect={() => (posicion = caja!.selectionStart)} onkeyup={() => { posicion = caja!.selectionStart; escogido = null }}
        onpointerup={() => { posicion = caja!.selectionStart; escogido = null; cerrar() }} onblur={() => setTimeout(cerrar, 150)}></textarea>
      {#if opciones.length}
        <div class="opciones" role="listbox" aria-label="Sugerencias" bind:this={lista} style="top:{sitio.linea * ALTO + ARRIBA + 2}px;left:{LADO + (sitio.columna - 1) * letra}px">
          {#each opciones as s, i (s.texto)}
            <button role="option" tabindex="-1" aria-selected={i === elegida} title={s.ayuda} onpointerdown={(e) => { e.preventDefault(); aceptar(s) }}><span>{s.texto}</span>{#if i === elegida && s.ayuda}<small>{s.ayuda}</small>{/if}</button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
  <footer>
    {#if enLinea}<span class="falla" role="status"><Icono nombre="error" medida={13} />{enLinea}</span>
    {:else if suyos.length}<button onclick={() => (codigo.ir = { id: u.id, linea: suyos[0].linea, columna: suyos[0].columna })}><Icono nombre="error" medida={13} />{suyos.length === 1 ? '1 error' : `${suyos.length} errores`}: ir al primero</button>
    {:else}<span>Ctrl+Espacio: sugerencias. F9: detenerse en la línea.</span>{/if}
    <span class="donde">Línea {sitio.linea}, columna {sitio.columna}</span>
  </footer>
</div>

<style>
  .editor-codigo { --palabra: #1d4fa8; --cadena: #9a3b12; --cifra: #17673d; --nota: #5d7378; --llamada: #7a3a94; display: flex; flex-direction: column; height: 100%; background: var(--superficie); }
  :global([data-modo='oscuro']) .editor-codigo { --palabra: #8ab8ff; --cadena: #ffb38a; --cifra: #8fe0a8; --nota: #94abaf; --llamada: #dca6f5; }
  header { display: flex; flex: none; gap: 8px; align-items: center; padding: 6px 8px; border-bottom: 1px solid var(--linea); background: var(--fondo); }
  header .campo { flex: 1; min-width: 0; min-height: 28px; max-width: 320px; }
  header .btn { min-height: 28px; margin-left: auto; white-space: nowrap; }
  .error { padding: 6px 12px; }
  .bloques { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 12px; border-bottom: 1px solid var(--linea); background: var(--resalte); font-size: 13px; }
  .bloques button { padding: 0; border: 0; background: none; color: var(--acento); text-decoration: underline; cursor: pointer; }
  .zona { position: relative; display: flex; flex: 1; min-height: 0; overflow: auto; font-family: ui-monospace, 'DejaVu Sans Mono', monospace; font-size: 13px; line-height: 20px; font-variant-ligatures: none; }
  .margen { position: sticky; left: 0; z-index: 3; flex: none; min-width: 52px; height: max-content; min-height: 100%; padding: 6px 0; border-right: 1px solid var(--linea); background: var(--fondo); color: var(--tenue); text-align: right; user-select: none; -webkit-user-select: none; }
  .margen div { position: relative; height: 20px; padding: 0 8px 0 20px; cursor: pointer; }
  .margen div::before { content: ''; position: absolute; top: 5px; left: 5px; width: 10px; height: 10px; border-radius: 50%; }
  .margen div:hover::before { background: color-mix(in srgb, var(--i-rojo) 35%, transparent); }
  .margen .para::before, .margen .para:hover::before { background: var(--i-rojo); }
  .margen .mal { color: var(--error); font-weight: 700; }
  .margen .aqui { background: var(--i-ambar); color: #10171a; }
  .hoja { position: relative; flex: 1 0 auto; height: max-content; min-height: 100%; }
  .regla { position: absolute; visibility: hidden; white-space: pre; }
  .fondo { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
  .barra { position: absolute; right: 0; left: 0; height: 20px; background: color-mix(in srgb, var(--acento) 6%, transparent); }
  .barra.aqui { background: color-mix(in srgb, var(--i-ambar) 32%, transparent); }
  .fondo i { position: absolute; height: 3px; border-bottom: 2px dotted var(--error); }
  pre, textarea { margin: 0; padding: 6px 60px 60px 8px; border: 0; font: inherit; letter-spacing: 0; tab-size: 4; white-space: pre; }
  pre { position: relative; pointer-events: none; }
  pre div { height: 20px; }
  textarea { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; overflow: hidden; resize: none; outline: none; background: none; color: transparent; caret-color: var(--texto); }
  textarea::selection { background: color-mix(in srgb, var(--acento) 30%, transparent); color: transparent; }
  .palabra { color: var(--palabra); }
  .texto { color: var(--cadena); }
  .numero { color: var(--cifra); }
  .comentario { color: var(--nota); font-style: italic; }
  .funcion { color: var(--llamada); }
  .opciones { position: absolute; z-index: 4; width: max-content; max-width: 440px; max-height: 210px; overflow: auto; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); }
  .opciones button { display: block; width: 100%; padding: 2px 10px; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .opciones button[aria-selected='true'] { background: var(--resalte); color: var(--acento); }
  .opciones small { display: block; color: var(--tenue); font-family: system-ui, sans-serif; font-size: 12px; line-height: 16px; white-space: normal; }
  footer { display: flex; flex: none; align-items: center; gap: 12px; min-height: 26px; padding: 3px 12px; border-top: 1px solid var(--linea); background: var(--fondo); color: var(--tenue); font-size: 12.5px; }
  footer button { display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0; background: none; color: var(--error); cursor: pointer; }
  .falla { display: inline-flex; align-items: center; gap: 6px; color: var(--error); }
  .donde { margin-left: auto; white-space: nowrap; }
</style>
