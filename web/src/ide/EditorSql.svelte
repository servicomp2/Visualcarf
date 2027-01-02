<script lang="ts">
  import { enfocar } from '../nucleo/enfocar'
  import { notar } from '../nucleo/avisos.svelte'
  import Icono from '../nucleo/Icono.svelte'
  import { MOTORES } from '../nucleo/modelo'
  import { ide } from './estado.svelte'
  import { aTabla, copiarTexto } from './portapapeles'
  import { consola, type Respuesta } from './sql.svelte'
  import { pref } from './preferencias.svelte'
  import { registros } from './tablas'

  consola.entrar()
  let area = $state<HTMLTextAreaElement>()
  let conHistorial = $state(false)
  /** Lo seleccionado o, sin selección, todo. */
  const ejecutar = () => {
    const [a, b] = [area!.selectionStart, area!.selectionEnd]
    consola.ejecutar(a !== b ? consola.texto.slice(a, b) : consola.texto)
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      ejecutar()
    }
  }
  async function copiar(r: Respuesta) {
    await copiarTexto(aTabla([r.columnas, ...r.filas.map((f) => f.map((v) => v ?? ''))]))
    notar('Resultado copiado')
  }
</script>

<div class="editor">
  <header>
    <h2><Icono nombre="sql" medida={20} />Órdenes SQL</h2>
    <button class="btn principal" disabled={consola.ocupado || !consola.texto.trim()} title="Ctrl+Intro" onclick={ejecutar}><Icono nombre="ejecutar" />Ejecutar</button>
    <button class="btn" disabled={!consola.ocupado} onclick={consola.detener}><Icono nombre="detener" />Detener</button>
    <button class="btn" aria-pressed={conHistorial} onclick={() => (conHistorial = !conHistorial)}>Historial</button>
  </header>
  <div class="zona">
    <textarea class="campo" aria-label="Orden SQL" spellcheck="false" autocomplete="off" bind:this={area} bind:value={consola.texto} onkeydown={tecla} {@attach enfocar}
      placeholder="SELECT * FROM clientes"></textarea>
    {#if conHistorial}
      <div class="historial">
        {#each consola.historial as h (h)}<button title={h} onclick={() => { consola.texto = h; area?.focus() }}>{h}</button>{:else}<p>Todavía no hay órdenes.</p>{/each}
        {#if consola.historial.length}<button class="olvidar" onclick={() => consola.olvidar()}>Borrar el historial</button>{/if}
      </div>
    {/if}
  </div>
  <label class="comun"><input type="checkbox" bind:checked={pref.sqlComun} />El mismo SQL en todas las bases</label>
  <p>{pref.sqlComun ? 'Da lo mismo en SQLite, PostgreSQL y MariaDB. Los textos y las fechas van entre comillas dobles o simples: fecha >= "31/12/2026".' : `El SQL propio de ${MOTORES[ide.proyecto!.conexion!.motor].nombre}: puede no servir en las demás bases.`} Ctrl+Intro ejecuta lo seleccionado o, sin selección, todo. Separa varias órdenes con punto y coma: si una falla, no se guarda ninguna.</p>
  <div class="resultados">
    {#if consola.ocupado}<p role="status">Ejecutando…</p>{/if}
    {#if consola.error}<p class="error" role="alert">{consola.error}</p>{/if}
    {#each consola.respuestas as r, n (n)}
      <section>
        <div class="resumen">
          {#if consola.respuestas.length > 1}<code>{r.sql}</code>{/if}
          <span>{r.columnas.length ? `${r.mas ? 'Primeros ' : ''}${registros(r.filas.length)}` : `${registros(r.afectados)} con cambios`}, {r.milisegundos} ms</span>
          {#if r.filas.length}<button class="btn" onclick={() => copiar(r)}><Icono nombre="copiar" />Copiar</button>{/if}
        </div>
        {#if r.columnas.length}
          <div class="marco">
            <table>
              <thead><tr>{#each r.columnas as c, i (i)}<th>{c}</th>{/each}</tr></thead>
              <tbody>{#each r.filas as f, i (i)}<tr>{#each f as v, k (k)}<td class={{ nulo: v === null }}>{v ?? 'vacío'}</td>{/each}</tr>{/each}</tbody>
            </table>
          </div>
        {/if}
      </section>
    {/each}
  </div>
</div>

<style>
  .editor { display: flex; flex-direction: column; gap: 10px; height: 100%; padding: 20px 24px; }
  header { display: flex; align-items: center; gap: 8px; }
  h2 { display: flex; flex: 1; align-items: center; gap: 8px; font-size: 20px; }
  .comun { display: flex; align-items: center; gap: 6px; font-size: 13px; }
  .zona { display: flex; flex: none; gap: 8px; height: 190px; }
  textarea { flex: 1; min-width: 0; resize: none; font-family: ui-monospace, 'DejaVu Sans Mono', monospace; font-size: 13px; line-height: 1.5; tab-size: 2; }
  .historial { width: 300px; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  .historial button { display: block; width: 100%; padding: 6px 10px; border: 0; border-bottom: 1px solid var(--linea); background: none; overflow: hidden; font-family: ui-monospace, 'DejaVu Sans Mono', monospace; font-size: 12px; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
  .historial button:hover { background: var(--resalte); }
  .historial .olvidar { border: 0; color: var(--error); font-family: inherit; }
  .historial p { padding: 12px; }
  .resultados { flex: 1; min-height: 0; overflow: auto; }
  section { margin-bottom: 16px; }
  .resumen { display: flex; align-items: center; gap: 12px; margin-bottom: 6px; color: var(--tenue); font-size: 13px; }
  .resumen code { max-width: 50%; overflow: hidden; color: var(--texto); text-overflow: ellipsis; white-space: nowrap; }
  .resumen .btn { min-height: 26px; }
  .marco { max-height: 420px; overflow: auto; border: 1px solid var(--linea); border-radius: var(--radio); background: var(--superficie); }
  table { border-collapse: separate; border-spacing: 0; font-size: 13px; }
  th { position: sticky; top: 0; padding: 5px 10px; border-bottom: 1px solid var(--linea); background: var(--fondo); font-weight: 500; text-align: left; white-space: nowrap; }
  td { max-width: 420px; padding: 4px 10px; border-bottom: 1px solid var(--linea); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nulo { color: var(--tenue); font-style: italic; }
  p { color: var(--tenue); font-size: 13px; }
  p.error { color: var(--error); white-space: pre-wrap; }
</style>
