<script lang="ts">
  import { claveDe, datos, mensajeError, mostrar } from './api'
  import type { Control, Fila, Tabla, Valor } from './modelo'
  import Grafico from './Grafico.svelte'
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
  }
  let { control: c, tablas, valor = null, decimal = true, refresco = 0, invalido = false, diseno = false, alCambiar, alPulsar, alAbrir }: Props = $props()

  let opciones = $state.raw<{ valor: string; texto: string }[]>([])
  let error = $state('')
  const etiqueta = $derived(c.texto || c.ayuda || c.nombre)

  $effect(() => {
    void refresco
    if (c.tipo !== 'lista') return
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
  const leer = (e: Event) => alCambiar?.((e.currentTarget as HTMLInputElement).value || null)
</script>

{#if c.tipo === 'etiqueta'}
  <div class="etiqueta {c.estilo}">{c.texto}</div>
{:else if c.tipo === 'panel'}
  <div class="panel">{#if c.texto}<span>{c.texto}</span>{/if}</div>
{:else if c.tipo === 'boton'}
  <button class="btn lleno {c.estilo}" disabled={!c.activo} onclick={alPulsar} tabindex={diseno ? -1 : 0}>{c.texto}</button>
{:else if c.tipo === 'rejilla'}
  <Rejilla control={c} {tablas} {refresco} {alAbrir} />
{:else if c.tipo === 'grafico'}
  <Grafico control={c} {tablas} {refresco} />
{:else if c.tipo === 'casilla'}
  <label class="casilla">
    <input type="checkbox" checked={valor === true} disabled={!c.activo} onchange={(e) => alCambiar?.(e.currentTarget.checked)} />
    {c.texto}
  </label>
{:else if c.tipo === 'lista'}
  <select class="campo lleno" value={actual} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} title={error || null} onchange={leer}>
    <option value="">{c.ayuda || 'Elegir…'}</option>
    {#each opciones as o (o.valor)}<option value={o.valor}>{o.texto}</option>{/each}
    {#if actual && !opciones.some((o) => o.valor === actual)}<option value={actual}>{actual}</option>{/if}
  </select>
{:else if c.tipo === 'texto_largo'}
  <textarea class="campo lleno" value={actual} placeholder={c.ayuda} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} oninput={leer}></textarea>
{:else if c.tipo === 'numero'}
  <input class="campo lleno num" type="number" step={decimal ? 'any' : 1} value={numero} placeholder={c.ayuda} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} oninput={leer} />
{:else if c.tipo === 'fecha'}
  <input class="campo lleno" type="date" value={actual} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} onchange={leer} />
{:else if c.tipo === 'fecha_hora'}
  <input class="campo lleno" type="datetime-local" value={actual.replace(' ', 'T').slice(0, 16)} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} onchange={leer} />
{:else}
  <input class="campo lleno" type="text" value={actual} placeholder={c.ayuda} disabled={!c.activo} aria-label={etiqueta} aria-invalid={invalido} oninput={leer} />
{/if}

<style>
  .lleno { width: 100%; height: 100%; min-height: 0; }
  textarea { resize: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .etiqueta { height: 100%; overflow: hidden; }
  .etiqueta.titulo { font-size: 22px; font-weight: 700; line-height: 32px; letter-spacing: -0.01em; }
  .etiqueta.secundario { color: var(--tenue); font-weight: 500; }
  .panel { height: 100%; border: 1px solid var(--linea); border-radius: 7px; background: var(--superficie); }
  .panel span { display: block; padding: 10px 14px; font-weight: 700; }
  .casilla { display: flex; align-items: center; gap: 8px; height: 100%; }
  .casilla input { width: 18px; height: 18px; margin: 0; accent-color: var(--acento); }
</style>
