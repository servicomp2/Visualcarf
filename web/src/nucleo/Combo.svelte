<script lang="ts">
  import { claveDe, datos, mensajeError, mostrar } from './api'
  import type { Relacion, Tabla, Valor } from './modelo'

  interface Props {
    valor: Valor
    tablas: Tabla[]
    relacion?: Relacion
    opciones?: string[]
    activo?: boolean
    soloLectura?: boolean
    invalido?: boolean
    etiqueta: string
    ayuda?: string
    estilo?: string
    refresco?: number
    /** Sin borde propio, dentro de una tabla. */
    celda?: boolean
    alCambiar?: (v: Valor) => void
  }
  let { valor, tablas, relacion, opciones = [], activo = true, soloLectura = false, invalido = false, etiqueta, ayuda, estilo = '', refresco = 0, celda = false, alCambiar }: Props = $props()

  const MAXIMO = 50
  /** Se busca sin distinguir mayúsculas ni acentos. */
  const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const id = $props.id()
  let entrada = $state<HTMLInputElement>()
  let abierta = $state(false)
  /** Lo que se está escribiendo; sin escribir, se ve el valor. */
  let escrito = $state<string | null>(null)
  let nombre = $state('')
  let lista = $state.raw<{ valor: Valor; texto: string }[]>([])
  let marcada = $state(0)
  let sitio = $state('')
  let error = $state('')
  let turno = 0

  const otra = $derived(tablas.find((t) => t.nombre === relacion?.tabla))
  const clave = $derived(claveDe(otra)?.nombre)
  const tipo = $derived(otra?.columnas.find((c) => c.nombre === relacion?.mostrar)?.tipo)
  const visible = $derived(escrito ?? (relacion ? nombre : String(valor ?? '')))

  $effect(() => {
    void refresco
    const v = valor
    const r = relacion
    if (!r || !clave) return
    if (v === null || v === '') return void (nombre = '')
    let vigente = true
    datos.obtener(r.tabla, v).then(
      (f) => vigente && (nombre = f ? mostrar(f[r.mostrar], tipo) : String(v)),
      (e) => vigente && (error = mensajeError(e)),
    )
    return () => (vigente = false)
  })

  async function buscar(texto: string) {
    const mio = ++turno
    marcada = 0
    if (!relacion) {
      const t = llano(texto)
      lista = opciones.filter((o) => llano(o).includes(t)).map((o) => ({ valor: o, texto: o }))
      return
    }
    if (!clave) return
    try {
      const condiciones = texto ? [{ campo: relacion.mostrar, operador: 'contiene' as const, valor: texto }] : []
      const r = await datos.listar(relacion.tabla, { condiciones, orden: relacion.mostrar, limite: MAXIMO })
      if (mio !== turno) return
      lista = r.filas.map((f) => ({ valor: f[clave], texto: mostrar(f[relacion.mostrar], tipo) }))
      error = ''
    } catch (e) {
      if (mio === turno) error = mensajeError(e)
    }
  }
  function colocar() {
    if (!entrada) return
    const c = entrada.getBoundingClientRect()
    const alto = 230
    const arriba = c.bottom + alto > innerHeight && c.top > innerHeight - c.bottom
    sitio = `left:${c.left}px;width:${Math.max(c.width, 160)}px;${arriba ? `bottom:${innerHeight - c.top + 2}px` : `top:${c.bottom + 2}px`};max-height:${Math.min(alto, (arriba ? c.top : innerHeight - c.bottom) - 8)}px`
  }
  function abrir(texto = '') {
    if (!activo || soloLectura || !entrada) return
    colocar()
    abierta = true
    buscar(texto)
  }
  function cerrar() {
    abierta = false
    escrito = null
    turno++
  }
  function elegir(o: { valor: Valor; texto: string }) {
    if (relacion) nombre = o.texto
    cerrar()
    if (o.valor !== valor) alCambiar?.(o.valor)
  }
  function confirmar() {
    if (escrito === null) return cerrar()
    const t = escrito.trim()
    if (!t) {
      cerrar()
      if (valor !== null) alCambiar?.(null)
      return
    }
    const igual = lista.find((o) => o.texto.toLocaleLowerCase() === t.toLocaleLowerCase())
    // De una tabla solo vale lo que está en ella; en una lista propia se admite otro texto.
    if (igual) elegir(igual)
    else if (relacion) cerrar()
    else elegir({ valor: t, texto: t })
  }
  function escribir(e: Event) {
    escrito = (e.currentTarget as HTMLInputElement).value
    if (abierta) buscar(escrito)
    else abrir(escrito)
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!abierta) {
        if (celda && !e.altKey) return
        abrir()
      } else marcada = Math.max(0, Math.min(lista.length - 1, marcada + (e.key === 'ArrowDown' ? 1 : -1)))
    } else if (e.key === 'Enter' && abierta) {
      if (lista[marcada] && (relacion || escrito === null || llano(lista[marcada].texto).startsWith(llano(escrito)))) elegir(lista[marcada])
      else confirmar()
    } else if (e.key === 'Escape' && abierta) cerrar()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  const aLaVista = (si: boolean) => (n: HTMLElement) => {
    if (si) n.scrollIntoView({ block: 'nearest' })
  }
</script>

<!-- La lista va suelta sobre la ventana: sigue a su caja si algo se mueve. -->
<svelte:window onresize={() => abierta && colocar()} onscrollcapture={() => abierta && colocar()} />
<div class={['combo', { celda, invalido }]}>
  <input class={celda ? 'en-celda' : 'campo'} bind:this={entrada} type="text" role="combobox" autocomplete="off" aria-expanded={abierta} aria-controls="{id}-lista" aria-label={etiqueta} aria-invalid={invalido}
    aria-activedescendant={abierta && lista.length ? `${id}-${marcada}` : undefined}
    value={visible} placeholder={ayuda} disabled={!activo} readonly={soloLectura} style={estilo} title={error || null}
    oninput={escribir} onkeydown={tecla} onblur={confirmar} />
  <button type="button" tabindex="-1" aria-label="Ver la lista" disabled={!activo || soloLectura}
    onpointerdown={(e) => { e.preventDefault(); if (abierta) cerrar(); else { entrada?.focus(); abrir() } }}></button>
  {#if abierta}
    <div class="opciones-combo" id="{id}-lista" role="listbox" style={sitio}>
      {#each lista as o, i (o.valor)}
        <div id="{id}-{i}" role="option" tabindex="-1" aria-selected={i === marcada} {@attach aLaVista(i === marcada)} onpointerdown={(e) => { e.preventDefault(); elegir(o) }}>{o.texto || '(vacío)'}</div>
      {:else}<p>{error || 'Sin coincidencias'}</p>{/each}
      {#if relacion && lista.length === MAXIMO}<p>Escribe para ver más.</p>{/if}
    </div>
  {/if}
</div>

<style>
  .combo { position: relative; width: 100%; height: 100%; }
  input { width: 100%; height: 100%; min-height: 0; padding-right: 26px; text-overflow: ellipsis; }
  .en-celda { padding: 0 26px 0 10px; border: 0; outline: none; background: none; font: inherit; }
  .combo > button { position: absolute; right: 0; top: 0; width: 26px; height: 100%; padding: 0; border: 0; background: none; cursor: pointer; }
  .combo > button::after { content: ''; position: absolute; left: 9px; top: calc(50% - 2px); border: 4px solid transparent; border-top-color: var(--tenue); }
  .opciones-combo { position: fixed; z-index: 60; overflow: auto; padding: 4px; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); box-shadow: 0 8px 24px rgb(0 0 0 / 0.22); }
  .opciones-combo > div { padding: 5px 9px; border-radius: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
  .opciones-combo > div:hover { background: var(--fondo); }
  .opciones-combo > div[aria-selected='true'] { background: var(--resalte); color: var(--acento); }
  p { padding: 5px 9px; color: var(--tenue); font-size: 12.5px; }
</style>
