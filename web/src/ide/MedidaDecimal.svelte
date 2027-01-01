<script lang="ts">
  import type { Columna } from '../nucleo/modelo'
  import { conMedida, medidaDe } from './tablas'

  let { columna, etiqueta, activo = true, alCambiar }: { columna: Pick<Columna, 'nativo'>; etiqueta: string; activo?: boolean; alCambiar: (nativo: string) => void } = $props()
  const m = $derived(medidaDe(columna.nativo))
  const MAXIMO = 38
  function poner(e: Event & { currentTarget: HTMLInputElement }, k: 'enteras' | 'decimales') {
    const n = Math.round(Number(e.currentTarget.value))
    const otra = k === 'enteras' ? m.decimales : m.enteras
    const bien = e.currentTarget.value.trim() !== '' && n >= (k === 'enteras' ? 1 : 0) && n + otra <= MAXIMO && (k === 'enteras' || n <= 30)
    if (!bien || n === m[k]) return void (e.currentTarget.value = String(m[k]))
    alCambiar(conMedida({ ...m, [k]: n }))
  }
</script>

<span class="medida" title="Cifras delante y detrás de la coma. Lo que no quepa no se guarda: se avisa.">
  <input class="campo" type="number" min="1" max={MAXIMO - m.decimales} aria-label="{etiqueta}: cifras enteras" value={m.enteras} disabled={!activo} onchange={(e) => poner(e, 'enteras')} />
  <b>,</b>
  <input class="campo" type="number" min="0" max={Math.min(30, MAXIMO - m.enteras)} aria-label="{etiqueta}: decimales" value={m.decimales} disabled={!activo} onchange={(e) => poner(e, 'decimales')} />
</span>

<style>
  .medida { display: flex; align-items: center; gap: 3px; margin-top: 3px; }
  .medida input { width: 0; flex: 1; min-width: 52px; }
</style>
