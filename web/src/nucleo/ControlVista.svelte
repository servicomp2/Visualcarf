<script lang="ts">
  import { fijo, leerNumero } from './decimal'
  import { invoke } from '@tauri-apps/api/core'
  import { claveDe, datos, mensajeError, mostrar, type Filtro } from './api'
  import Arbol from './Arbol.svelte'
  import Combo from './Combo.svelte'
  import { Detalle, type FilaDetalle } from './detalle.svelte'
  import { divisionDe, type Accion, type Control, type Fila, type Tabla, type Valor } from './modelo'
  import Calendario from './Calendario.svelte'
  import { estilo, limpiar } from './formato'
  import Grafico from './Grafico.svelte'
  import Icono from './Icono.svelte'
  import Rejilla from './Rejilla.svelte'
  import RejillaEditable from './RejillaEditable.svelte'
  import TextoRico from './TextoRico.svelte'
  import VistaLista from './VistaLista.svelte'
  import { notar } from './avisos.svelte'

  interface Props {
    control: Control
    tablas: Tabla[]
    valor?: Valor
    /** El campo admite decimales. */
    decimal?: boolean
    refresco?: number
    invalido?: boolean
    diseno?: boolean
    alCambiar?: (v: Valor) => void
    alPulsar?: () => void
    alAbrir?: (f: Fila) => void
    alNavegar?: (a: Accion) => void
    /** Pestaña a la vista. */
    pagina?: number
    alPagina?: (n: number) => void
    /** Registros que se ven en tablas, árboles y vistas de lista. */
    filtro?: Filtro | null
    /** Registro elegido en ellos. */
    alElegir?: (f: Fila) => void
    detalle?: Detalle
    alEditarDetalle?: () => void
    alGuardarDetalle?: () => void
    alBuscarDetalle?: () => void
    preguntarBorrar?: () => Promise<boolean>
    puede?: { crear: boolean; cambiar: boolean; eliminar: boolean }
    /** Medida de la primera parte de un divisor que se ha movido. */
    division?: number
    alDividir?: (n: number) => void
    /** Dirección ya compuesta de una página web. */
    direccion?: string
  }
  let { control: c, tablas, valor = null, decimal = true, refresco = 0, invalido = false, diseno = false, alCambiar, alPulsar, alAbrir, alNavegar, pagina = 0, alPagina, filtro, alElegir, detalle, alEditarDetalle, alGuardarDetalle, alBuscarDetalle, preguntarBorrar, puede, division, alDividir, direccion }: Props = $props()

  const CON_OPCIONES = ['lista', 'lista_visible', 'opciones', 'casillas']
  const NAVEGAR = [
    ['primero', 'Primero'], ['anterior', 'Anterior'], ['siguiente', 'Siguiente'], ['ultimo', 'Último'], ['nuevo', 'Nuevo'], ['guardar', 'Guardar'], ['eliminar', 'Eliminar'],
  ] as const
  const grupo = $props.id()
  let opciones = $state.raw<{ valor: string; texto: string }[]>([])
  let error = $state('')
  const etiqueta = $derived(c.texto || c.ayuda || c.nombre)

  $effect(() => {
    void refresco
    if (!CON_OPCIONES.includes(c.tipo)) return
    if (!c.relacion) {
      opciones = (c.opciones ?? []).map((o) => ({ valor: o, texto: o }))
      return
    }
    const { tabla, mostrar: campo } = c.relacion
    const t = tablas.find((t) => t.nombre === tabla)
    const clave = claveDe(t)
    if (!t || !clave) return
    let vigente = true
    datos.listar(tabla, { orden: campo, limite: 1000 }).then(
      (r) => {
        if (!vigente) return
        const tipo = t.columnas.find((k) => k.nombre === campo)?.tipo
        opciones = r.filas.map((f) => ({ valor: String(f[clave.nombre]), texto: mostrar(f[campo], tipo) }))
        error = r.total > 1000 ? 'Solo se muestran los primeros 1000.' : ''
      },
      (e) => vigente && (error = mensajeError(e)),
    )
    return () => (vigente = false)
  })

  const actual = $derived(valor === null ? '' : String(valor))
  // PostgreSQL devuelve los decimales con todos sus ceros: 7.0000.
  const numero = $derived(actual.includes('.') ? actual.replace(/\.?0+$/, '') : actual)
  const css = $derived(estilo(c.aspecto, c.cursor))
  const minimo = $derived(c.minimo ?? 0)
  const maximo = $derived(c.maximo ?? 100)
  const avance = $derived(maximo > minimo ? Math.min(100, Math.max(0, ((Number(actual) - minimo) / (maximo - minimo)) * 100)) : 0)
  /** Los campos comparten estos atributos. */
  const comun = $derived({ disabled: !c.activo, 'aria-label': etiqueta, 'aria-invalid': invalido, style: css })

  /** Deja solo lo que admite el formato, sin mover el cursor de sitio. */
  function escribir(e: Event) {
    const i = e.currentTarget as HTMLInputElement
    const limpio = limpiar(c, i.value)
    if (limpio !== i.value) {
      const cursor = limpiar(c, i.value.slice(0, i.selectionStart ?? i.value.length)).length
      i.value = limpio
      i.setSelectionRange(cursor, cursor)
    }
    alCambiar?.(limpio || null)
  }
  // En el diseñador, una tabla editable se enseña vacía, con sus columnas.
  const muestra = new Detalle(() => c, () => tablas)

  const marcadas = $derived(actual.split(';').map((s) => s.trim()).filter(Boolean))
  /** Se guardan en el orden de la lista, separadas por punto y coma. */
  function marcar(v: string, si: boolean) {
    const l = opciones.map((o) => o.valor).filter((o) => (o === v ? si : marcadas.includes(o)))
    alCambiar?.(l.join('; ') || null)
  }

  async function elegirArchivo() {
    try {
      const r = await invoke<string | null>('archivo_elegir', { tipos: c.tipos ?? [], carpeta: !!c.carpeta })
      if (r) alCambiar?.(r)
    } catch (e) {
      notar(mensajeError(e), 'error')
    }
  }

  let marco = $state<HTMLElement>()
  const puesta = $derived(division ?? divisionDe(c))
  function dividir(e: PointerEvent) {
    if (diseno || !c.activo || !marco) return
    const barra = e.currentTarget as HTMLElement
    barra.setPointerCapture(e.pointerId)
    const caja = marco.getBoundingClientRect()
    const mover = (m: PointerEvent) => alDividir?.(Math.round(divisionDe(c, c.vertical ? caja.width : caja.height, c.vertical ? m.clientX - caja.left : m.clientY - caja.top)))
    barra.addEventListener('pointermove', mover)
    barra.addEventListener('lostpointercapture', () => barra.removeEventListener('pointermove', mover), { once: true })
  }
  function teclaBarra(e: KeyboardEvent) {
    const d = { ArrowLeft: -10, ArrowUp: -10, ArrowRight: 10, ArrowDown: 10 }[e.key]
    if (!d || !marco) return
    e.preventDefault()
    alDividir?.(divisionDe(c, c.vertical ? marco.clientWidth : marco.clientHeight, puesta + d))
  }

  /** Solo páginas de internet: nunca las propias de la aplicación. */
  const paginaWeb = $derived.by(() => {
    const d = (direccion ?? c.direccion ?? '').trim()
    if (!d) return ''
    try {
      const u = new URL(/^[a-z]+:/i.test(d) ? d : `https://${d}`)
      return /^https?:$/.test(u.protocol) && !u.hostname.endsWith('tauri.localhost') ? u.href : ''
    } catch {
      return ''
    }
  })
  const leer = (e: Event) => alCambiar?.((e.currentTarget as HTMLInputElement).value || null)
</script>

{#if c.tipo === 'etiqueta'}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="etiqueta {c.estilo}" style={css} onclick={alPulsar}>{c.texto}</div>
{:else if c.tipo === 'panel'}
  <div class="panel" style={css}>{#if c.texto}<span>{c.texto}</span>{/if}</div>
{:else if c.tipo === 'grupo'}
  <div class="grupo"><div class="contorno" style={css}></div><span style:color={c.aspecto?.colorTexto}>{c.texto}</span></div>
{:else if c.tipo === 'pestanas'}
  <div class="pestanas">
    <div role="tablist" aria-label={etiqueta}>
      {#each c.paginas ?? [] as t, i (i)}
        <button role="tab" data-pagina={i} aria-selected={i === pagina} disabled={!c.activo} onclick={() => alPagina?.(i)}>{t}</button>
      {/each}
    </div>
    <div class="hoja-pestana" style={css}></div>
  </div>
{:else if c.tipo === 'boton'}
  <button class="btn lleno {c.estilo}" style={css} disabled={!c.activo} onclick={alPulsar} tabindex={diseno ? -1 : 0}>
    {#if c.icono}<Icono nombre={c.icono} />{/if}{c.texto}
  </button>
{:else if c.tipo === 'enlace'}
  <button class="enlace" style={css} disabled={!c.activo} onclick={alPulsar}>{c.texto}</button>
{:else if c.tipo === 'imagen'}
  {#if c.imagen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <img class="lleno" src={c.imagen} alt={c.sugerencia ?? ''} draggable="false" onclick={alPulsar}
      style="object-fit:{{ contener: 'contain', cubrir: 'cover', estirar: 'fill' }[c.ajuste ?? 'contener']};{css}" />
  {:else if diseno}<div class="sin-imagen"><Icono nombre="imagen" medida={32} />Elige la imagen</div>{/if}
{:else if c.tipo === 'separador'}
  <div class={['separador', { vertical: c.vertical }]}><i style="border-color:{c.aspecto?.colorBorde ?? 'var(--borde)'};--grosor:{c.aspecto?.anchoBorde ?? 1}px;border-style:{{ guiones: 'dashed', puntos: 'dotted', doble: 'double' }[c.aspecto?.borde as string] ?? 'solid'}"></i></div>
{:else if c.tipo === 'figura'}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={['figura', { elipse: c.figura === 'elipse' }]} style={css} onclick={alPulsar}></div>
{:else if c.tipo === 'rejilla' && c.editable}
  <RejillaEditable control={c} detalle={detalle ?? muestra} {tablas} {refresco} {puede} alCambiar={alEditarDetalle} alGuardar={alGuardarDetalle} alBuscar={alBuscarDetalle} preguntar={preguntarBorrar}
    alElegir={(f: FilaDetalle) => alElegir?.((detalle ?? muestra).completa(f))} />
{:else if c.tipo === 'rejilla'}
  <Rejilla control={c} {tablas} {refresco} {alAbrir} {alElegir} {filtro} />
{:else if c.tipo === 'vista_lista'}
  <VistaLista control={c} {tablas} {refresco} {diseno} {filtro} {alElegir} {alAbrir} />
{:else if c.tipo === 'arbol'}
  <Arbol control={c} {tablas} {valor} {refresco} {invalido} {diseno} {filtro} {alCambiar} {alElegir} {alAbrir} />
{:else if c.tipo === 'combo'}
  <Combo {valor} {tablas} relacion={c.relacion} opciones={c.opciones} activo={c.activo} soloLectura={c.soloLectura} {invalido} {etiqueta} ayuda={c.ayuda} estilo={css} {refresco} {alCambiar} />
{:else if c.tipo === 'texto_rico'}
  <TextoRico {valor} activo={c.activo} soloLectura={c.soloLectura} {invalido} {etiqueta} ayuda={c.ayuda} estilo={css} {diseno} {alCambiar} />
{:else if c.tipo === 'casillas'}
  <div class={['visible casillas', { invalido }]} role="group" aria-label={etiqueta} style={css} title={error || null}>
    {#each opciones as o (o.valor)}
      <label><input type="checkbox" checked={marcadas.includes(o.valor)} disabled={!c.activo || c.soloLectura} onchange={(e) => marcar(o.valor, e.currentTarget.checked)} />{o.texto}</label>
    {/each}
  </div>
{:else if c.tipo === 'archivo'}
  <div class="archivo">
    <input class="campo lleno" value={actual} readonly placeholder={c.ayuda ?? (c.carpeta ? 'Ninguna carpeta elegida' : 'Ningún archivo elegido')} {...comun} title={actual || null} />
    {#if actual && !c.soloLectura}<button class="btn" type="button" aria-label="Quitar" disabled={!c.activo} onclick={() => alCambiar?.(null)}>✕</button>{/if}
    <button class="btn" type="button" disabled={!c.activo || c.soloLectura || diseno} onclick={elegirArchivo}>{c.texto || 'Examinar…'}</button>
  </div>
{:else if c.tipo === 'web'}
  {#if paginaWeb && !diseno}
    <iframe class="lleno" title={etiqueta} src={paginaWeb} style={css} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerpolicy="no-referrer"></iframe>
  {:else}<div class="sin-imagen"><Icono nombre="web" medida={32} />{paginaWeb || (c.direccion ? 'La dirección no es válida' : 'Escribe la dirección')}</div>{/if}
{:else if c.tipo === 'divisor'}
  <div class={['divisor', { vertical: c.vertical }]} style={css} bind:this={marco}>
    <div style="{c.vertical ? 'width' : 'height'}:{puesta}px"></div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="barra-divisor" role="separator" aria-label="Mover el divisor" aria-orientation={c.vertical ? 'vertical' : 'horizontal'} aria-valuenow={puesta} tabindex={diseno ? -1 : 0} onpointerdown={dividir} onkeydown={teclaBarra}></div>
    <div class="resto"></div>
  </div>
{:else if c.tipo === 'grafico'}
  <Grafico control={c} {tablas} {refresco} />
{:else if c.tipo === 'navegador'}
  <div class="navegador" style={css}>
    {#each NAVEGAR as [tipo, texto] (tipo)}
      <button title={texto} aria-label={texto} disabled={!c.activo} onclick={() => alNavegar?.({ tipo })}><Icono nombre={tipo} /></button>
    {/each}
  </div>
{:else if c.tipo === 'casilla' || c.tipo === 'interruptor'}
  <label class={c.tipo} style={css}>
    <input type="checkbox" role={c.tipo === 'interruptor' ? 'switch' : undefined} checked={valor === true} disabled={!c.activo} onchange={(e) => alCambiar?.(e.currentTarget.checked)} />
    {c.texto}
  </label>
{:else if c.tipo === 'opciones'}
  <div class={['opciones', { invalido }]} role="radiogroup" aria-label={etiqueta} style={css} title={error || null}>
    {#each opciones as o (o.valor)}
      <label><input type="radio" name={grupo} checked={actual === o.valor} disabled={!c.activo} onchange={() => alCambiar?.(o.valor)} />{o.texto}</label>
    {/each}
  </div>
{:else if c.tipo === 'lista'}
  <select class="campo lleno" value={actual} {...comun} title={error || null} onchange={leer}>
    <option value="">{c.ayuda || 'Elegir…'}</option>
    {#each opciones as o (o.valor)}<option value={o.valor}>{o.texto}</option>{/each}
    {#if actual && !opciones.some((o) => o.valor === actual)}<option value={actual}>{actual}</option>{/if}
  </select>
{:else if c.tipo === 'lista_visible'}
  <div class={['visible', { invalido }]} role="listbox" aria-label={etiqueta} style={css} title={error || null}>
    {#each opciones as o (o.valor)}
      <button role="option" aria-selected={o.valor === actual} disabled={!c.activo} onclick={() => alCambiar?.(o.valor)}>{o.texto}</button>
    {/each}
  </div>
{:else if c.tipo === 'texto_largo'}
  <textarea class="campo lleno" value={actual} placeholder={c.ayuda} readonly={c.soloLectura} maxlength={c.largo} {...comun} oninput={leer}></textarea>
{:else if c.tipo === 'numero'}
  <input class="campo lleno num" type="number" step={c.paso ?? (decimal ? 'any' : 1)} min={c.minimo} max={c.maximo} placeholder={c.ayuda} readonly={c.soloLectura}
    value={c.decimales !== undefined && numero !== '' && diseno ? fijo(leerNumero(String(numero)) ?? 0, c.decimales) : numero} {...comun} oninput={leer}
    onchange={(e) => {
      if (c.decimales === undefined || !e.currentTarget.value) return
      const justo = fijo(leerNumero(e.currentTarget.value) ?? 0, c.decimales)
      e.currentTarget.value = justo
      alCambiar?.(justo)
    }} />
{:else if c.tipo === 'deslizador'}
  <input class="deslizador" type="range" min={minimo} max={maximo} step={c.paso ?? 1} value={actual || minimo} {...comun} oninput={leer} />
{:else if c.tipo === 'progreso'}
  <div class="progreso" role="progressbar" aria-label={etiqueta} aria-valuemin={minimo} aria-valuemax={maximo} aria-valuenow={Number(actual)} style={css}>
    <i style="width:{avance}%;background:{c.aspecto?.colorTexto ?? 'var(--acento)'}"></i>
  </div>
{:else if c.tipo === 'color'}
  <input class="campo lleno" type="color" value={actual || '#000000'} {...comun} onchange={leer} />
{:else if c.tipo === 'fecha'}
  <input class="campo lleno" data-vacia={actual ? undefined : ''} type="date" value={actual} readonly={c.soloLectura} {...comun} onchange={leer} />
{:else if c.tipo === 'hora'}
  <input class="campo lleno" data-vacia={actual ? undefined : ''} type="time" value={actual} readonly={c.soloLectura} {...comun} onchange={leer} />
{:else if c.tipo === 'fecha_hora'}
  <input class="campo lleno" data-vacia={actual ? undefined : ''} type="datetime-local" value={actual.replace(' ', 'T').slice(0, 16)} readonly={c.soloLectura} {...comun} onchange={leer} />
{:else if c.tipo === 'calendario'}
  <Calendario {valor} activo={c.activo} {etiqueta} estilo={css} {alCambiar} />
{:else if c.tipo === 'texto'}
  <input class="campo lleno" type={c.formato === 'contrasena' ? 'password' : 'text'} autocomplete={c.formato === 'contrasena' ? 'new-password' : 'off'} value={actual}
    inputmode={c.formato === 'solo_numeros' ? 'numeric' : c.formato === 'telefono' ? 'tel' : c.formato === 'correo' ? 'email' : undefined}
    placeholder={c.ayuda ?? (c.formato === 'mascara' ? c.mascara?.replace(/[0LA]/g, '_') : undefined)} readonly={c.soloLectura} {...comun} oninput={escribir} />
{/if}

<style>
  .lleno { width: 100%; height: 100%; min-height: 0; }
  .btn.lleno { overflow: hidden; }
  textarea { resize: none; }
  img { display: block; user-select: none; -webkit-user-select: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .etiqueta { display: block; height: 100%; overflow: hidden; }
  .etiqueta.titulo { font-size: 22px; font-weight: 700; line-height: 32px; letter-spacing: -0.01em; }
  .etiqueta.secundario { color: var(--tenue); font-weight: 500; }
  .panel, .hoja-pestana { height: 100%; border: 1px solid var(--linea); border-radius: 7px; background: var(--superficie); }
  .panel span { display: block; padding: 10px 14px; font-weight: 700; }
  .grupo { position: relative; height: 100%; }
  .contorno { position: absolute; inset: 9px 0 0; border: 1px solid var(--borde); border-radius: var(--radio); }
  .grupo span { position: absolute; left: 10px; top: 0; max-width: calc(100% - 20px); padding: 0 5px; overflow: hidden; background: var(--fondo-formulario, var(--fondo)); font-size: 13px; line-height: 18px; white-space: nowrap; }
  .pestanas { display: flex; flex-direction: column; height: 100%; }
  .pestanas > [role='tablist'] { display: flex; flex: none; gap: 2px; height: 32px; overflow: hidden; }
  .pestanas [role='tab'] { position: relative; top: 1px; padding: 0 14px; border: 1px solid transparent; border-radius: 5px 5px 0 0; background: none; color: var(--tenue); white-space: nowrap; cursor: pointer; }
  .pestanas [role='tab'][aria-selected='true'] { border-color: var(--linea); border-bottom-color: var(--superficie); background: var(--superficie); color: var(--texto); font-weight: 500; }
  .hoja-pestana { flex: 1; border-radius: 0 7px 7px 7px; }
  .enlace { width: 100%; height: 100%; padding: 0; overflow: hidden; border: 0; background: none; color: var(--acento); text-align: left; text-decoration: underline; cursor: pointer; }
  .sin-imagen { display: grid; place-content: center; justify-items: center; gap: 4px; height: 100%; border: 1px dashed var(--borde); color: var(--tenue); font-size: 12px; }
  .separador { display: flex; align-items: center; height: 100%; }
  .separador i { width: 100%; border-width: var(--grosor) 0 0; }
  .separador.vertical { justify-content: center; }
  .separador.vertical i { width: 0; height: 100%; border-width: 0 0 0 var(--grosor); }
  .figura { height: 100%; border: 1px solid var(--borde); background: var(--superficie); }
  .figura.elipse { border-radius: 50% !important; }
  .navegador { display: flex; height: 100%; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  .navegador button { flex: 1; min-width: 0; display: grid; place-items: center; padding: 0; border: 0; background: none; cursor: pointer; }
  .navegador button:hover:not(:disabled) { background: var(--resalte); }
  .casilla, .interruptor { display: flex; align-items: center; gap: 8px; height: 100%; }
  .casilla input { width: 18px; height: 18px; margin: 0; }
  .interruptor input { appearance: none; -webkit-appearance: none; position: relative; flex: none; width: 36px; height: 20px; margin: 0; border-radius: 10px; background: var(--borde); transition: background 0.15s; }
  .interruptor input::after { content: ''; position: absolute; left: 3px; top: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--superficie); transition: transform 0.15s; }
  .interruptor input:checked { background: var(--acento); }
  .interruptor input:checked::after { transform: translateX(16px); }
  .opciones { display: flex; flex-direction: column; justify-content: space-around; height: 100%; overflow: auto; }
  .opciones label { display: flex; align-items: center; gap: 8px; }
  .opciones input { width: 16px; height: 16px; margin: 0; }
  .visible { height: 100%; overflow: auto; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); }
  .visible button { display: block; width: 100%; padding: 4px 9px; border: 0; background: none; text-align: left; }
  .visible button:hover:not(:disabled) { background: var(--fondo); }
  .visible button[aria-selected='true'] { background: var(--resalte); color: var(--acento); font-weight: 500; }
  .casillas { padding: 4px 9px; }
  .casillas label { display: flex; align-items: center; gap: 8px; min-height: 26px; }
  .casillas input { width: 16px; height: 16px; margin: 0; }
  .archivo { display: flex; gap: 6px; height: 100%; }
  .archivo input { flex: 1; min-width: 0; text-overflow: ellipsis; }
  .archivo .btn { flex: none; min-height: 0; height: 100%; }
  iframe { display: block; border: 1px solid var(--linea); background: #fff; }
  .divisor { display: flex; flex-direction: column; height: 100%; }
  .divisor.vertical { flex-direction: row; }
  .divisor > div { flex: none; border: 1px solid var(--linea); border-radius: 4px; background: var(--superficie); }
  .divisor > .resto { flex: 1; min-width: 0; min-height: 0; }
  .divisor > .barra-divisor { height: 6px; border: 0; background: none; cursor: row-resize; touch-action: none; }
  .divisor.vertical > .barra-divisor { width: 6px; height: auto; cursor: col-resize; }
  .divisor > .barra-divisor:is(:hover, :focus-visible) { background: var(--acento); }
  .invalido { box-shadow: 0 0 0 1px var(--error); }
  .deslizador { width: 100%; height: 100%; margin: 0; accent-color: var(--acento); }
  .progreso { height: 100%; overflow: hidden; border-radius: 8px; background: var(--linea); }
  .progreso i { display: block; height: 100%; transition: width 0.2s; }
</style>
