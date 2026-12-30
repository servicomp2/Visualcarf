<script lang="ts">
  import { claveDe, datos, mensajeError, mostrar } from './api'
  import type { Accion, Control, Fila, Tabla, Valor } from './modelo'
  import Calendario from './Calendario.svelte'
  import { estilo, limpiar } from './formato'
  import Grafico from './Grafico.svelte'
  import Icono from './Icono.svelte'
  import Rejilla from './Rejilla.svelte'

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
  }
  let { control: c, tablas, valor = null, decimal = true, refresco = 0, invalido = false, diseno = false, alCambiar, alPulsar, alAbrir, alNavegar, pagina = 0, alPagina }: Props = $props()

  const CON_OPCIONES = ['lista', 'lista_visible', 'opciones']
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
{:else if c.tipo === 'rejilla'}
  <Rejilla control={c} {tablas} {refresco} {alAbrir} />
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
    value={c.decimales !== undefined && numero !== '' && diseno ? Number(numero).toFixed(c.decimales) : numero} {...comun} oninput={leer}
    onchange={(e) => {
      if (c.decimales === undefined || !e.currentTarget.value) return
      const fijo = Number(e.currentTarget.value).toFixed(c.decimales)
      e.currentTarget.value = fijo
      alCambiar?.(fijo)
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
  <input class="campo lleno" type="date" value={actual} readonly={c.soloLectura} {...comun} onchange={leer} />
{:else if c.tipo === 'hora'}
  <input class="campo lleno" type="time" value={actual} readonly={c.soloLectura} {...comun} onchange={leer} />
{:else if c.tipo === 'fecha_hora'}
  <input class="campo lleno" type="datetime-local" value={actual.replace(' ', 'T').slice(0, 16)} readonly={c.soloLectura} {...comun} onchange={leer} />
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
  .invalido { box-shadow: 0 0 0 1px var(--error); }
  .deslizador { width: 100%; height: 100%; margin: 0; accent-color: var(--acento); }
  .progreso { height: 100%; overflow: hidden; border-radius: 8px; background: var(--linea); }
  .progreso i { display: block; height: 100%; transition: width 0.2s; }
</style>
