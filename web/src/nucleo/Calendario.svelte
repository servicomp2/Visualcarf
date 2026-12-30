<script lang="ts">
  import { untrack } from 'svelte'
  import Icono from './Icono.svelte'
  import type { Valor } from './modelo'

  interface Props {
    valor: Valor
    activo: boolean
    etiqueta: string
    estilo: string
    alCambiar?: (v: Valor) => void
  }
  let { valor, activo, etiqueta, estilo, alCambiar }: Props = $props()

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const leer = (v: Valor) => (/^\d{4}-\d\d-\d\d/.test(String(v)) ? new Date(`${String(v).slice(0, 10)}T00:00`) : null)
  let mes = $state.raw(untrack(() => leer(valor)) ?? new Date())
  $effect(() => {
    const d = leer(valor)
    if (d) mes = d
  })

  const titulo = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
  const largo = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
  const corto = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
  // La semana empieza en lunes: el 1 de enero de 2024 lo fue.
  const semana = [...Array(7).keys()].map((i) => corto.format(new Date(2024, 0, i + 1)))
  const dias = $derived.by(() => {
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1)
    const hueco = (primero.getDay() + 6) % 7
    return [...Array(42).keys()].map((i) => new Date(mes.getFullYear(), mes.getMonth(), 1 - hueco + i))
  })
  const elegido = $derived(valor === null ? '' : String(valor).slice(0, 10))
  const hoy = iso(new Date())
  const ir = (n: number) => (mes = new Date(mes.getFullYear(), mes.getMonth() + n, 1))
</script>

<div class="calendario" role="group" aria-label={etiqueta} style={estilo}>
  <div class="mes">
    <button disabled={!activo} aria-label="Mes anterior" onclick={() => ir(-1)}><Icono nombre="anterior" /></button>
    <b>{titulo.format(mes)}</b>
    <button disabled={!activo} aria-label="Mes siguiente" onclick={() => ir(1)}><Icono nombre="siguiente" /></button>
  </div>
  <div class="dias">
    {#each semana as s, i (i)}<span>{s}</span>{/each}
    {#each dias as d (iso(d))}
      {const v = $derived(iso(d))}
      <button disabled={!activo} aria-label={largo.format(d)} aria-pressed={v === elegido} class={{ otro: d.getMonth() !== mes.getMonth(), hoy: v === hoy }}
        onclick={() => alCambiar?.(v)}>{d.getDate()}</button>
    {/each}
  </div>
</div>

<style>
  .calendario { display: flex; flex-direction: column; height: 100%; padding: 8px; border: 1px solid var(--borde); border-radius: var(--radio); background: var(--superficie); }
  .mes { display: flex; align-items: center; justify-content: space-between; height: 32px; }
  .mes b { font-weight: 500; }
  .mes b::first-letter { text-transform: uppercase; }
  .mes button { width: 32px; height: 28px; }
  .dias { flex: 1; display: grid; grid-template: 22px repeat(6, minmax(0, 1fr)) / repeat(7, minmax(0, 1fr)); gap: 1px; }
  .dias span { align-self: center; color: var(--tenue); font-size: 12px; text-align: center; }
  button { padding: 0; border: 0; border-radius: 4px; background: none; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--resalte); }
  .otro { opacity: 0.45; }
  .hoy { box-shadow: inset 0 0 0 1px var(--acento); }
  button[aria-pressed='true'] { background: var(--acento); color: var(--sobre-acento); opacity: 1; }
</style>
