<script lang="ts">
  // Vista previa de un informe: páginas, zoom, impresión y archivos. La usan el IDE y las aplicaciones.
  import { invoke } from '@tauri-apps/api/core'
  import { onMount, tick, untrack } from 'svelte'
  import { mensajeError } from './api'
  import { dialogo, notar } from './avisos.svelte'
  import { leerFuente, LETRA, medidor, valorParametro } from './datosInforme'
  import { aCsv, aExcel, alistar, aTexto, aWord, FORMATOS, type FormatoArchivo } from './exportar'
  import { graficoPng } from './graficos'
  import Icono from './Icono.svelte'
  import MenuContextual from './MenuContextual.svelte'
  import { aArchivo, type Condiciones, type ModoInforme, type Tabla, type Valor } from './modelo'
  import { desplegar, medidaPapel, paginar, type Desplegado, type Medir, type Pagina, type Trazo } from './reporte'
  import type { Informe } from './reporte'

  interface Props {
    informe: Informe
    tablas: Tabla[]
    condiciones?: Condiciones | null
    modo?: ModoInforme
    acento: string
    alCerrar: () => void
  }
  let { informe, tablas, condiciones = null, modo = 'ver', acento, alCerrar }: Props = $props()

  let estado = $state<'leyendo' | 'listo' | 'error'>('leyendo')
  let avance = $state('Leyendo los datos…')
  let error = $state('')
  let paginas = $state.raw<Pagina[]>([])
  let desplegado = $state.raw<Desplegado | null>(null)
  let actual = $state(1)
  let zoom = $state<number | 'ancho' | 'pagina'>('ancho')
  let zona = $state<HTMLElement>()
  let anchoZona = $state(800)
  let altoZona = $state(600)
  let ocupado = $state(false)
  let menu = $state<{ x: number; y: number } | null>(null)
  let parametros: Record<string, Valor> = {}
  const dibujados = new Map<Trazo, string | null>()

  const papel = $derived(medidaPapel(informe))
  const escala = $derived(zoom === 'ancho' ? Math.min(1.6, Math.max(0.2, (anchoZona - 48) / papel.ancho)) : zoom === 'pagina' ? Math.max(0.15, Math.min((altoZona - 40) / papel.alto, (anchoZona - 48) / papel.ancho)) : zoom)
  const paso = $derived(papel.alto * escala + 16)
  const cerca = (i: number) => Math.abs(i + 1 - actual) <= 2 + Math.ceil(altoZona / paso)

  async function pedirParametros(): Promise<boolean> {
    for (const p of informe.parametros) {
      const previo = parametros[p.nombre]
      const r = await dialogo({
        titulo: informe.titulo, texto: p.texto || p.nombre, aceptar: 'Aceptar', cancelar: 'Cancelar',
        entrada: { tipo: p.entrada, opciones: p.opciones, inicial: previo === undefined ? String(valorParametro(p.inicial, p.entrada) ?? '') : String(previo ?? ''), obligatorio: p.obligatorio },
      })
      if (r === null) return false
      parametros[p.nombre] = valorParametro(r, p.entrada)
    }
    return true
  }

  let medir: Medir
  async function abrir(preguntar: boolean) {
    if (preguntar && !(await pedirParametros())) {
      if (!paginas.length) alCerrar()
      return
    }
    estado = 'leyendo'
    avance = 'Leyendo los datos…'
    try {
      medir ??= await medidor()
      const fuente = await leerFuente(informe, tablas, condiciones, { ...parametros }, (n, total) => { if (total > 1000) avance = `Leyendo ${n.toLocaleString()} de ${total.toLocaleString()} registros…` })
      avance = 'Preparando las páginas…'
      await new Promise((ok) => setTimeout(ok))
      const d = desplegar(informe, fuente)
      dibujados.clear()
      paginas = paginar(d, medir)
      desplegado = d
      actual = Math.max(1, Math.min(actual, paginas.length))
      estado = 'listo'
    } catch (e) {
      error = mensajeError(e)
      estado = 'error'
    }
  }

  /** Los gráficos se dibujan una vez y al verlos. */
  function imagenDe(t: Extract<Trazo, { que: 'imagen' | 'grafico' }>): string | null {
    if (t.que === 'imagen') return t.imagen
    if (!dibujados.has(t)) dibujados.set(t, graficoPng(t.elemento, t.filas, desplegado!.fuente, acento))
    return dibujados.get(t)!
  }
  /** El PDF y Word admiten PNG y JPEG; lo demás (SVG, WebP…) se convierte. */
  async function convertir(t: Extract<Trazo, { que: 'imagen' | 'grafico' }>): Promise<string | null> {
    const s = imagenDe(t)
    if (!s || /^data:image\/(png|jpeg);base64,/.test(s)) return s
    const i = new Image()
    i.src = s
    try {
      await i.decode()
    } catch {
      return null
    }
    const c = document.createElement('canvas')
    const lado = Math.max(i.naturalWidth || t.ancho * 3, 1)
    c.width = Math.min(2400, /svg/.test(s.slice(0, 20)) ? t.ancho * 3 : lado)
    c.height = Math.round((c.width * (i.naturalHeight || t.alto)) / (i.naturalWidth || t.ancho))
    c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  }

  async function guardar(f: FormatoArchivo) {
    if (ocupado || !desplegado) return
    ocupado = true
    try {
      const d = desplegado
      let contenido: unknown
      if (f === 'txt') contenido = { que: 'texto', texto: aTexto(paginas) }
      else if (f === 'csv') contenido = { que: 'texto', texto: aCsv(d) }
      else if (f === 'xlsx') contenido = { que: 'paquete', partes: aExcel(d) }
      else {
        const listo = await alistar(paginas, convertir)
        contenido = f === 'pdf' ? { que: 'pdf', documento: { titulo: informe.titulo, ...listo } } : { que: 'paquete', partes: aWord(d, listo.paginas, listo.imagenes) }
      }
      const ruta = await invoke<string | null>('informe_guardar', { nombre: aArchivo(informe.titulo) || 'informe', formato: f, descripcion: FORMATOS[f].nombre, contenido })
      if (ruta) notar(`Guardado en ${ruta}`)
    } catch (e) {
      notar(mensajeError(e), 'error')
    } finally {
      ocupado = false
    }
  }

  // Lo que se imprime es una copia fuera de la interfaz: solo las páginas, a su medida real.
  let impresion: HTMLElement | null = null
  let todas = $state(false)
  let hojas = $state<HTMLElement>()
  async function imprimir() {
    if (ocupado || !paginas.length) return
    ocupado = true
    try {
      todas = true
      await tick()
      impresion?.remove()
      impresion = document.createElement('div')
      impresion.id = 'impresion'
      const regla = document.createElement('style')
      regla.textContent = `@page { size: ${papel.ancho}px ${papel.alto}px; margin: 0 }
        #impresion { display: none }
        @media print {
          html, body { height: auto !important; overflow: visible !important; background: #fff !important }
          body > :not(#impresion) { display: none !important }
          #impresion { display: block }
          #impresion svg { display: block; width: ${papel.ancho}px; height: ${papel.alto - 0.5}px; break-after: page }
          #impresion svg:last-child { break-after: auto }
        }`
      impresion.append(regla, ...[...hojas!.querySelectorAll('svg')].map((s) => s.cloneNode(true)))
      document.body.append(impresion)
      await invoke('informe_imprimir', { ancho: papel.ancho, alto: papel.alto })
    } catch (e) {
      notar(mensajeError(e), 'error')
    } finally {
      todas = false
      ocupado = false
    }
  }

  function ir(n: number) {
    actual = Math.max(1, Math.min(paginas.length, Math.round(n) || 1))
    zona?.scrollTo({ top: (actual - 1) * paso })
  }
  const NIVELES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3]
  const acercar = (d: 1 | -1) => (zoom = d > 0 ? (NIVELES.find((n) => n > escala + 0.01) ?? 3) : (NIVELES.findLast((n) => n < escala - 0.01) ?? 0.25))
  function tecla(e: KeyboardEvent) {
    const ctrl = e.ctrlKey || e.metaKey
    if (ctrl && e.key.toLowerCase() === 'p') imprimir()
    else if (ctrl && (e.key === '+' || e.key === '=')) acercar(1)
    else if (ctrl && e.key === '-') acercar(-1)
    else if (ctrl && e.key === '0') zoom = 1
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  onMount(() => {
    untrack(() => abrir(true)).then(() => {
      if (estado !== 'listo') return
      if (modo === 'imprimir') imprimir()
      else if (modo !== 'ver') guardar(modo)
    })
    return () => impresion?.remove()
  })
  const opciones = Object.entries(FORMATOS).map(([id, f]) => ({ id, texto: f.nombre, icono: `archivo_${id}`, activo: true }))
  const ANCLA = { izquierda: 'start', centro: 'middle', derecha: 'end' } as const
</script>

<svelte:window onkeydowncapture={tecla} />

<div class="visor">
  <div class="barra" role="toolbar" aria-label="Informe">
    <button class="con-texto" disabled={estado !== 'listo' || ocupado} title="Imprimir (Ctrl+P)" onclick={imprimir}><Icono nombre="imprimir" />Imprimir</button>
    <button class="con-texto" disabled={estado !== 'listo' || ocupado} aria-haspopup="menu" onclick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu = { x: r.left, y: r.bottom + 2 } }}><Icono nombre="guardar" />Guardar como</button>
    <button title="Volver a leer los datos" aria-label="Actualizar" disabled={estado === 'leyendo' || ocupado} onclick={() => abrir(false)}><Icono nombre="actualizar" /></button>
    {#if informe.parametros.length}<button class="con-texto" disabled={estado === 'leyendo' || ocupado} onclick={() => abrir(true)}><Icono nombre="filtro" />Cambiar datos</button>{/if}
    <i></i>
    <button title="Página anterior" aria-label="Página anterior" disabled={actual <= 1} onclick={() => ir(actual - 1)}><Icono nombre="anterior" /></button>
    <label class="pagina"><input class="campo" aria-label="Página" inputmode="numeric" value={actual} disabled={!paginas.length} onchange={(e) => { ir(Number(e.currentTarget.value)); e.currentTarget.value = String(actual) }} />de {paginas.length}</label>
    <button title="Página siguiente" aria-label="Página siguiente" disabled={actual >= paginas.length} onclick={() => ir(actual + 1)}><Icono nombre="siguiente" /></button>
    <i></i>
    <button title="Alejar (Ctrl+-)" aria-label="Alejar" onclick={() => acercar(-1)}><Icono nombre="alejar" /></button>
    <select class="campo zoom" aria-label="Zoom" value={typeof zoom === 'number' ? String(zoom) : zoom} onchange={(e) => { const v = e.currentTarget.value; zoom = v === 'ancho' || v === 'pagina' ? v : Number(v) }}>
      <option value="ancho">Ancho</option><option value="pagina">Página entera</option>
      {#each NIVELES as n (n)}<option value={String(n)}>{n * 100} %</option>{/each}
    </select>
    <button title="Acercar (Ctrl++)" aria-label="Acercar" onclick={() => acercar(1)}><Icono nombre="acercar" /></button>
    <div class="final">
      <span class="cuantos">{desplegado && estado === 'listo' ? `${desplegado.fuente.filas.length.toLocaleString()} registros` : ''}</span>
      <button title="Cerrar" aria-label="Cerrar la vista previa" onclick={alCerrar}><Icono nombre="cerrar" medida={14} /></button>
    </div>
  </div>

  <div class="zona" bind:this={zona} bind:clientWidth={anchoZona} bind:clientHeight={altoZona} onscroll={() => (actual = Math.min(paginas.length, Math.floor((zona!.scrollTop + altoZona / 3) / paso) + 1) || 1)}>
    {#if estado === 'error'}
      <div class="nota" role="alert"><p>{error}</p><button class="btn" onclick={() => abrir(true)}>Volver a intentar</button></div>
    {:else if estado === 'leyendo' && !paginas.length}
      <div class="nota" role="status">{avance}</div>
    {:else}
      <div class="hojas" bind:this={hojas}>
        {#each paginas as p, i (i)}
          <div class="hoja" style="width:{p.ancho * escala}px;height:{p.alto * escala}px">
            {#if todas || cerca(i)}
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {p.ancho} {p.alto}" data-pagina={i + 1} role="img" aria-label="Página {i + 1}">
                <rect width={p.ancho} height={p.alto} fill="#fff" />
                {#each p.trazos as t, k (k)}
                  {#if t.que === 'texto'}
                    <text x={t.alineacion === 'izquierda' ? t.x : t.alineacion === 'centro' ? t.x + t.ancho / 2 : t.x + t.ancho} y={t.y} text-anchor={ANCLA[t.alineacion]} xml:space="preserve"
                      font-family={LETRA} font-size={t.tamano} font-weight={t.negrita ? 700 : 400} font-style={t.cursiva ? 'italic' : 'normal'} text-decoration={t.subrayado ? 'underline' : undefined} fill={t.color}>{t.texto}</text>
                  {:else if t.que === 'recuadro'}
                    {#if t.fondo}<rect x={t.x} y={t.y} width={t.ancho} height={t.alto} fill={t.fondo} />{/if}
                    {#if t.borde && t.grosor}<rect x={t.x + t.grosor / 2} y={t.y + t.grosor / 2} width={Math.max(0, t.ancho - t.grosor)} height={Math.max(0, t.alto - t.grosor)} fill="none" stroke={t.borde} stroke-width={t.grosor} />{/if}
                  {:else}
                    {const s = $derived(imagenDe(t))}
                    {#if s}<image href={s} x={t.x} y={t.y} width={t.ancho} height={t.alto} preserveAspectRatio="none" />{/if}
                  {/if}
                {/each}
              </svg>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
{#if menu}<MenuContextual x={menu.x} y={menu.y} {opciones} alElegir={(o) => guardar(o.id as FormatoArchivo)} alCerrar={() => setTimeout(() => (menu = null))} />{/if}

<style>
  .visor { display: flex; flex-direction: column; height: 100%; min-height: 0; background: color-mix(in srgb, var(--fondo) 80%, var(--borde)); }
  .barra { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 2px; min-height: 40px; padding: 4px 8px; background: var(--superficie); border-bottom: 1px solid var(--linea); font-size: 13px; }
  .barra button { display: flex; flex: none; align-items: center; justify-content: center; gap: 6px; min-width: 30px; height: 30px; padding: 0 5px; border: 1px solid transparent; border-radius: 3px; background: none; white-space: nowrap; cursor: pointer; }
  .barra button:hover:not(:disabled) { border-color: var(--linea); background: var(--resalte); }
  .barra button:disabled { opacity: 0.4; cursor: default; }
  .barra .con-texto { padding: 0 9px; }
  .barra i { flex: none; width: 1px; height: 20px; margin: 0 6px; background: var(--linea); }
  .pagina { display: flex; flex: none; align-items: center; gap: 6px; white-space: nowrap; }
  .pagina input { width: 52px; min-height: 28px; padding: 2px 6px; text-align: center; }
  .zoom { flex: none; width: 122px; min-height: 28px; padding: 2px 26px 2px 8px; }
  .final { display: flex; align-items: center; margin-left: auto; }
  .cuantos { padding: 0 8px; color: var(--tenue); white-space: nowrap; }
  .zona { flex: 1; min-height: 0; overflow: auto; }
  .hojas { display: grid; justify-content: safe center; gap: 16px; padding: 16px 24px; }
  .hoja { background: #fff; box-shadow: 0 1px 6px rgb(0 0 0 / 0.28); }
  svg { display: block; width: 100%; height: 100%; }
  .nota { display: grid; place-content: center; justify-items: center; gap: 12px; height: 100%; padding: 24px; text-align: center; }
</style>
