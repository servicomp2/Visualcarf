<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import { variablesDe } from '../nucleo/acciones'
  import Dialogo from '../nucleo/Dialogo.svelte'
  import { AYUDA, errorDeFormula } from '../nucleo/formula'
  import { CATALOGO } from '../nucleo/modelo'
  import { ide } from './estado.svelte'
  import { SISTEMA, tablaDe } from './logica'

  interface Props {
    valor: string
    etiqueta: string
    bucles?: string[]
    /** Campos de la fila, en las columnas calculadas. */
    campos?: string[]
    alAceptar: (v: string) => void
    alCerrar: () => void
  }
  let { valor, etiqueta, bucles = [], campos = [], alAceptar, alCerrar }: Props = $props()
  // svelte-ignore state_referenced_locally
  let texto = $state(/^\s*=/.test(valor) ? valor.replace(/^\s*=\s*/, '') : /^\s*\{[^{}]+\}\s*$|^\s*-?\d+([.,]\d+)?\s*$/.test(valor) ? valor.trim() : valor ? `"${valor.replaceAll('"', '""')}"` : '')
  let caja = $state<HTMLTextAreaElement>()
  let buscar = $state('')
  const error = $derived(texto.trim() ? errorDeFormula(`=${texto}`) : null)

  const datos = $derived.by(() => {
    const r: [string, string[]][] = []
    if (campos.length) r.push(['Campos de la fila', campos])
    r.push(['Controles', ide.contexto.controles.filter((c) => CATALOGO[c.tipo].dato || c.tipo === 'etiqueta').map((c) => c.nombre)])
    r.push(['Variables', [...new Set([...ide.parametros, ...variablesDe(ide.contexto)])]])
    r.push(['De toda la aplicación', (ide.proyecto?.variables ?? []).map((v) => `$${v.nombre}`)])
    for (const c of ide.contexto.controles.filter((c) => c.tabla && ['rejilla', 'arbol', 'vista_lista'].includes(c.tipo)))
      r.push([`Registros de ${c.nombre}`, [...new Set([...(tablaDe(ide.tablas, c.tabla!)?.columnas.map((k) => k.nombre) ?? []), ...(c.columnas ?? []).map((k) => k.campo)])].map((k) => `${c.nombre}.${k}`)])
    for (const t of bucles) r.push([`Registro de ${t}`, tablaDe(ide.tablas, t)?.columnas.map((k) => `${t}.${k.nombre}`) ?? []])
    r.push(['Del programa', SISTEMA.map(([k]) => k)])
    return r.map(([g, l]) => [g, l.filter((n) => n.toLowerCase().includes(buscar.toLowerCase()))] as const).filter(([, l]) => l.length)
  })
  const funciones = $derived(AYUDA.map(([g, l]) => [g, l.filter(([u, a]) => (u + a).toLowerCase().includes(buscar.toLowerCase()))] as const).filter(([, l]) => l.length))

  function insertar(t: string, atras = 0) {
    const [i, j] = [caja!.selectionStart, caja!.selectionEnd]
    texto = texto.slice(0, i) + t + texto.slice(j)
    setTimeout(() => {
      caja?.focus()
      caja?.setSelectionRange(i + t.length - atras, i + t.length - atras)
    })
  }
</script>

<div class="encima">
  <Dialogo titulo="Fórmula: {etiqueta}" ancho="760px" {alCerrar}>
    <div class="cuerpo">
      <div class="escribir"><span aria-hidden="true">=</span>
        <textarea class="campo" rows="3" aria-label="Fórmula" {@attach enfocar} spellcheck="false" bind:value={texto} bind:this={caja}></textarea>
      </div>
      <div class="signos">{#each ['+', '-', '*', '/', '%', '^', '&', '=', '<>', '<', '>', '<=', '>=', '(', ')', ';'] as s (s)}<button type="button" class="btn" onclick={() => insertar(s)}>{s}</button>{/each}</div>
      <p class={{ error }} role="status">{error ?? 'Los datos van entre llaves y los textos entre comillas. Pulsa abajo para insertarlos.'}</p>
      <input class="campo" type="search" placeholder="Buscar un dato o una función" aria-label="Buscar" bind:value={buscar} />
      <div class="listas">
        <section aria-label="Datos">
          {#each datos as [g, l] (g)}<h3>{g}</h3>{#each l as n (n)}<button type="button" onclick={() => insertar(`{${n}}`)}>{n}</button>{/each}{/each}
        </section>
        <section aria-label="Funciones">
          {#each funciones as [g, l] (g)}<h3>{g}</h3>{#each l as [uso, ayuda] (uso)}<button type="button" title={ayuda} onclick={() => insertar(uso.replace(/\(.*/, '()'), uso.endsWith('()') ? 0 : 1)}><b>{uso}</b><small>{ayuda}</small></button>{/each}{/each}
        </section>
      </div>
    </div>
    <div class="pie">
      <button class="btn" type="button" onclick={() => alAceptar('')}>Quitar la fórmula</button>
      <button class="btn" type="button" onclick={alCerrar}>Cancelar</button>
      <button class="btn principal" type="button" disabled={!!error || !texto.trim()} onclick={() => alAceptar(`=${texto.trim()}`)}>Aceptar</button>
    </div>
  </Dialogo>
</div>

<style>
  .encima { position: relative; z-index: 85; }
  .cuerpo { display: grid; gap: 8px; padding: 16px; }
  .escribir { display: flex; gap: 8px; font-size: 18px; }
  textarea { flex: 1; font-family: monospace; font-size: 14px; resize: vertical; }
  .signos { display: flex; flex-wrap: wrap; gap: 3px; }
  .signos .btn { min-width: 34px; min-height: 28px; padding: 0 6px; }
  p { min-height: 20px; color: var(--tenue); font-size: 13px; }
  p.error { color: var(--error); }
  .listas { display: grid; grid-template-columns: 2fr 3fr; gap: 10px; height: 280px; }
  section { overflow: auto; padding: 4px; border: 1px solid var(--linea); border-radius: var(--radio); }
  h3 { padding: 6px 6px 2px; color: var(--tenue); font-size: 12px; }
  section button { display: block; width: 100%; padding: 4px 6px; border: 0; border-radius: 3px; background: none; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
  section button:hover { background: var(--resalte); }
  b { display: block; font-weight: 500; }
  small { color: var(--tenue); }
  .pie { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--linea); }
  .pie > :first-child { margin-right: auto; }
</style>
