<script lang="ts">
  import type { Columna, Predeterminado } from '../nucleo/modelo'

  interface Props {
    columna: Columna
    etiqueta: string
    activo?: boolean
    alCambiar: (p: Predeterminado | null) => void
  }
  let { columna: c, etiqueta, activo = true, alCambiar }: Props = $props()
  const p = $derived(c.predeterminado)
  const valor = $derived(p?.que === 'valor' ? p.valor : '')
  const fecha = $derived(c.tipo === 'fecha' || c.tipo === 'fecha_hora')
  const si = $derived(['1', 'true', 't'].includes(valor))
  const poner = (s: string) => alCambiar(s ? { que: 'valor', valor: s } : null)
  const quieto = $derived(!activo || c.clave || !!c.referencia)
  let eligiendo = $state(false)
  const modo = $derived(p?.que === 'ahora' ? 'ahora' : p?.que === 'valor' || eligiendo ? 'fija' : '')
</script>

{#if p?.que === 'expresion'}
  <span class="propio" title="Es una fórmula de la base de datos, que se conserva tal cual.">Lo calcula la base<button type="button" aria-label="Quitar el valor por defecto" onclick={() => alCambiar(null)}>×</button></span>
{:else if c.tipo === 'booleano'}
  <select class="campo" aria-label={etiqueta} disabled={quieto} value={p ? (si ? 'true' : 'false') : ''} onchange={(e) => poner(e.currentTarget.value)}><option value="">—</option><option value="true">Sí</option><option value="false">No</option></select>
{:else if fecha}
  <div class="par">
    <select class="campo" aria-label={etiqueta} disabled={quieto} value={modo} onchange={(e) => { const v = e.currentTarget.value; eligiendo = v === 'fija'; if (v !== 'fija') alCambiar(v ? { que: 'ahora' } : null) }}>
      <option value="">—</option><option value="ahora">{c.tipo === 'fecha' ? 'Hoy' : 'Ahora'}</option><option value="fija">Una fecha…</option>
    </select>
    {#if modo === 'fija'}<input class="campo" aria-label="{etiqueta}: fecha" data-vacia={valor ? undefined : ''} type={c.tipo === 'fecha' ? 'date' : 'datetime-local'} value={valor.replace(' ', 'T')} onchange={(e) => poner(e.currentTarget.value.replace('T', ' '))} />{/if}
  </div>
{:else}
  <input class="campo" aria-label={etiqueta} disabled={quieto} placeholder={quieto ? '' : '—'} value={valor} onchange={(e) => { const s = e.currentTarget.value.trim(); poner(c.tipo === 'decimal' ? s.replace(',', '.') : s) }} />
{/if}

<style>
  .campo { min-height: 28px; padding-top: 3px; padding-bottom: 3px; }
  .par { display: flex; gap: 4px; }
  .propio { color: var(--tenue); font-size: 13px; }
  .propio button { border: 0; background: none; cursor: pointer; }
</style>
